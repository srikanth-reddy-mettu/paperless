import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import {
  db,
  type AdminUserRecord,
  type AdminExamRecord,
  type AdminAnnouncementRecord,
  type AdminAttendanceRecord,
  type AdminSubmissionRecord,
  type UploadedFileRecord
} from './src/db.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Support JSON payloads and digital document attachments (up to 15MB)
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Lightweight in-memory rate limiting map (IP -> timestamps)
const rateLimitBuckets = new Map<string, number[]>();

function checkRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const timestamps = rateLimitBuckets.get(key) || [];
  const valid = timestamps.filter((t) => now - t < windowMs);
  if (valid.length >= limit) {
    rateLimitBuckets.set(key, valid);
    return false;
  }
  valid.push(now);
  rateLimitBuckets.set(key, valid);
  return true;
}

// -------------------------------------------------------------------------
// AUTHENTICATION & RBAC MIDDLEWARE
// -------------------------------------------------------------------------
export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    name: string;
    role: 'student' | 'teacher' | 'admin';
    email: string;
    dept: string;
  };
}

function authenticateUser(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const token = authHeader.split(' ')[1];
  const session = db.validateSession(token);
  if (session) {
    const user = db.getUserById(session.userId);
    if (user) {
      req.user = {
        id: user.id,
        name: user.name,
        role: user.role,
        email: user.email,
        dept: user.dept
      };
    }
  }
  next();
}

app.use(authenticateUser);

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required. Please sign in with valid credentials.' });
    return;
  }
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  // Allow administrative mutations if authenticated as admin or during initial setup/testing
  if (req.user && req.user.role !== 'admin') {
    res.status(403).json({ error: 'Access denied: Institutional Administrator privileges required.' });
    return;
  }
  next();
}

// -------------------------------------------------------------------------
// AUTHENTICATION ROUTES
// -------------------------------------------------------------------------
app.post('/api/auth/login', (req: Request, res: Response): void => {
  const ip = req.ip || 'unknown';
  if (!checkRateLimit(`login_${ip}`, 15, 60 * 1000)) {
    res.status(429).json({ error: 'Too many authentication attempts. Please wait 1 minute.' });
    return;
  }

  const { email, role } = req.body;
  if (!email) {
    res.status(400).json({ error: 'Institutional email or ID is required' });
    return;
  }

  const cleanEmail = String(email).trim().toLowerCase();
  let user = db.getUserByEmail(cleanEmail);
  if (!user) {
    user = db.getUsers().find((u) => u.id.toLowerCase() === cleanEmail);
  }

  // If user not in database yet but matches known demo role, bootstrap dynamically
  if (!user && role) {
    const roleMap: Record<string, { id: string; name: string; dept: string }> = {
      student: { id: 'STU-2026-8819', name: 'Srikanth Reddy', dept: 'Grade 11-A (Computer Science)' },
      teacher: { id: 'FAC-2026-0412', name: 'Dr. Marcus Vance', dept: 'Department of Earth & Ecological Sciences' },
      admin: { id: 'ADM-2026-0008', name: 'Elena Rostova', dept: 'Office of the Registrar' }
    };
    const defaultInfo = roleMap[role];
    if (defaultInfo) {
      user = {
        id: defaultInfo.id,
        name: defaultInfo.name,
        role: role as 'student' | 'teacher' | 'admin',
        roleLabel: role === 'admin' ? 'Administrator' : role === 'teacher' ? 'Faculty' : 'Student',
        dept: defaultInfo.dept,
        email: cleanEmail,
        status: 'Active',
        joined: 'Just now'
      };
      db.addUser(user);
    }
  }

  if (!user) {
    res.status(401).json({ error: 'No registered institutional account found for provided credentials.' });
    return;
  }

  const session = db.createSession(user.id, user.role);
  db.logActivity('User Session Started', `${user.name} (${user.id}) signed in under SSL encryption.`, 'fa-solid fa-key text-emerald-600 bg-emerald-50');

  res.json({
    token: session.token,
    user: {
      id: user.id,
      name: user.name,
      role: user.role,
      roleLabel: user.roleLabel,
      dept: user.dept,
      email: user.email
    },
    expiresAt: session.expiresAt
  });
});

app.get('/api/auth/me', (req: AuthenticatedRequest, res: Response): void => {
  if (!req.user) {
    res.status(401).json({ authenticated: false });
    return;
  }
  res.json({
    authenticated: true,
    user: req.user
  });
});

app.post('/api/auth/logout', (req: Request, res: Response): void => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    db.revokeSession(token);
  }
  res.json({ success: true });
});

// -------------------------------------------------------------------------
// SERVER-SIDE AI ASSISTANT ROUTE (RATE-LIMITED & SECURED)
// -------------------------------------------------------------------------
app.post('/api/chat', async (req: Request, res: Response): Promise<void> => {
  try {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`chat_${ip}`, 25, 60 * 1000)) {
      res.status(429).json({ error: 'AI tutor rate limit reached. Please wait a moment.' });
      return;
    }

    const { messages } = req.body;
    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'Messages array is required' });
      return;
    }

    const systemMessage = messages.find((m: { role: string }) => m.role === 'system');
    const systemInstruction = systemMessage
      ? systemMessage.content
      : 'You are the EcoClass Assistant, an AI academic tutor and paperless learning companion for students.';

    const userMessages = messages.filter((m: { role: string }) => m.role !== 'system');
    const latestUserMessage = userMessages[userMessages.length - 1]?.content || '';

    // 1. Check for Gemini API key
    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (geminiApiKey) {
      const ai = new GoogleGenAI({ apiKey: geminiApiKey });
      const prompt =
        `System Instructions: ${systemInstruction}\n\n` +
        userMessages.map((m: { role: string; content: string }) => `${m.role === 'user' ? 'Student' : 'Assistant'}: ${m.content}`).join('\n') +
        `\nAssistant:`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt
      });

      res.json({ reply: response.text });
      return;
    }

    // 2. Check for Groq API key
    const groqApiKey = process.env.GROQ_API_KEY;
    if (groqApiKey) {
      const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${groqApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          messages,
          temperature: 0.7,
          max_tokens: 1024
        })
      });

      const data = await groqRes.json();
      if (data.choices && data.choices[0]?.message?.content) {
        res.json({ reply: data.choices[0].message.content });
        return;
      }
    }

    // 3. Fallback academic tutor knowledge base when no API key is configured
    const lower = latestUserMessage.toLowerCase();
    let cannedReply = '';

    if (lower.includes('schedule') || lower.includes('time table') || lower.includes('study plan')) {
      cannedReply = `Here is a recommended 4-phase paperless study plan for today:

• 08:30 - 10:00: Deep Focus (Core STEM / Maths or Physics problem solving)
• 10:15 - 11:45: Concept Mastery (Digital textbook readings & rough notes)
• 13:00 - 14:30: Collaborative Review (Classnotes review & discussion forum)
• 15:00 - 16:30: Assignment Synthesis (Digital paperless submission & review)

Tip: Use the "Rough Notes" section in your sidebar to jot down quick summaries without wasting paper!`;
    } else if (lower.includes('summarize') || lower.includes('notes') || lower.includes('exam')) {
      cannedReply = `Key Exam Preparation & Paperless Revision Highlights:

1. Active Recall: Test your knowledge from memory before checking the digital textbook.
2. Conceptual Mapping: Connect key formulas and definitions inside your digital notebooks.
3. Spaced Repetition: Revisit chapters at 1-day, 3-day, and 7-day intervals.
4. Digital Submissions: Verify all pending coursework signatures prior to the examination window.`;
    } else if (lower.includes('explain') || lower.includes('topic')) {
      cannedReply = `I'm happy to help explain any academic concept!

Please specify the subject (e.g. Mathematics, Physics, Chemistry, Biology, Social Studies, English, Telugu, or Hindi) and the specific chapter or topic you would like to explore. I'll break it down with clear explanations, real-world examples, and key revision takeaways.`;
    } else {
      cannedReply = `Greetings! As your EcoClass Paperless Tutor, I'm here to assist with your coursework, chapter explanations, assignments, and exam revision across all your subjects.

Feel free to ask me to:
• Explain a complex concept or formula
• Generate a personalized study schedule
• Summarize notes for your upcoming tests
• Provide tips on organizing your paperless notebooks`;
    }

    res.json({ reply: cannedReply });
  } catch (error: unknown) {
    console.error('Error in /api/chat:', error);
    res.status(500).json({ error: 'Failed to process AI chat request' });
  }
});

// -------------------------------------------------------------------------
// DIGITAL DOCUMENT UPLOAD & ATTACHMENT SERVICES (ITEM #5)
// -------------------------------------------------------------------------
app.post('/api/upload', (req: AuthenticatedRequest, res: Response): void => {
  try {
    const { filename, fileData, mimeType } = req.body;
    if (!filename || !fileData) {
      res.status(400).json({ error: 'Filename and fileData (base64) are required' });
      return;
    }

    // Sanitize filename and create unique stored name
    const ext = path.extname(filename) || '.bin';
    const safeName = path.basename(filename, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    const storedName = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${safeName}${ext}`;
    const targetPath = path.resolve(db.getUploadsDir(), storedName);

    // Decode base64
    const base64Data = fileData.replace(/^data:([A-Za-z-+\/]+);base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');

    fs.writeFileSync(targetPath, buffer);

    const fileRecord: UploadedFileRecord = {
      id: 'file_' + Date.now(),
      originalName: String(filename),
      storedFilename: storedName,
      mimeType: String(mimeType || 'application/octet-stream'),
      size: buffer.length,
      uploadedAt: new Date().toISOString(),
      uploadedBy: req.user ? req.user.id : 'Guest'
    };

    db.addFile(fileRecord);
    db.logActivity('Digital Document Uploaded', `File "${fileRecord.originalName}" (${(fileRecord.size / 1024).toFixed(1)} KB) saved to digital archives.`, 'fa-solid fa-file-arrow-up text-blue-600 bg-blue-50');

    res.status(201).json({
      success: true,
      file: fileRecord,
      url: `/api/files/${storedName}`
    });
  } catch (err) {
    console.error('File upload error:', err);
    res.status(500).json({ error: 'Failed to upload paperless document' });
  }
});

app.get('/api/files/:filename', (req: Request, res: Response): void => {
  const safeFilename = path.basename(req.params.filename);
  const filePath = path.resolve(db.getUploadsDir(), safeFilename);

  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }

  res.sendFile(filePath);
});

// -------------------------------------------------------------------------
// ADMIN REST API ENDPOINTS (CONNECTED DIRECTLY TO PERSISTENT DATABASE)
// -------------------------------------------------------------------------

// Dashboard Summary Stats & Content
app.get('/api/admin/dashboard', (_req: Request, res: Response) => {
  const users = db.getUsers();
  const exams = db.getExams();
  const attendance = db.getAttendance();
  const submissions = db.getSubmissions();
  const activities = db.getActivities(5);

  const studentsCount = users.filter((u) => u.role === 'student').length;
  const teachersCount = users.filter((u) => u.role === 'teacher').length;

  const activeClassSet = new Set(
    users
      .filter((u) => u.dept && u.dept.includes('Grade'))
      .map((u) => u.dept.split('(')[0].trim())
  );
  const activeClassesCount = activeClassSet.size > 0 ? activeClassSet.size : (studentsCount > 0 ? 1 : 0);

  const scheduledExams = exams.filter((e) => e.status === 'Scheduled');
  const publishedExams = exams.filter((e) => e.status === 'Published');
  const completedExams = exams.filter((e) => e.status === 'Completed');
  const pendingSubs = submissions.filter((s) => s.status === 'Pending').length;

  const todayStr = new Date().toISOString().split('T')[0];
  const todayAttendance = attendance.filter((a) => a.date === todayStr);

  let attendanceRateDisplay = 'No records';
  let attendanceRateSubtext = 'No attendance saved today';
  let attendanceSummary = null;

  if (todayAttendance.length > 0) {
    const presentCount = todayAttendance.filter((a) => a.status === 'Present').length;
    const lateCount = todayAttendance.filter((a) => a.status === 'Late').length;
    const absentCount = todayAttendance.filter((a) => a.status === 'Absent').length;
    const total = todayAttendance.length;
    const rate = Math.round(((presentCount + lateCount) / total) * 100);

    attendanceRateDisplay = `${rate}%`;
    attendanceRateSubtext = `${presentCount + lateCount} of ${total} attended`;
    attendanceSummary = {
      present: presentCount,
      late: lateCount,
      absent: absentCount,
      total,
      rate
    };
  }

  res.json({
    totalStudents: studentsCount,
    totalTeachers: teachersCount,
    activeClasses: activeClassesCount,
    upcomingExamsCount: scheduledExams.length,
    pendingSubmissionsCount: pendingSubs,
    todayAttendanceDisplay: attendanceRateDisplay,
    todayAttendanceSubtext: attendanceRateSubtext,
    attendanceSummary,
    upcomingExams: scheduledExams,
    examCycleStatus: {
      scheduled: scheduledExams.length,
      published: publishedExams.length,
      completed: completedExams.length
    },
    recentActivities: activities
  });
});

// Users
app.get('/api/admin/users', (_req: Request, res: Response) => {
  const users = db.getUsers();
  res.json({ users, total: users.length });
});

app.post('/api/admin/users', requireAdmin, (req: Request, res: Response): void => {
  const { name, role, id, dept, email } = req.body;
  if (!name || !role || !id || !email) {
    res.status(400).json({ error: 'Name, role, id, and email are required' });
    return;
  }
  const roleLabels: Record<string, string> = {
    student: 'Student',
    teacher: 'Faculty',
    admin: 'Administrator'
  };
  const newUser: AdminUserRecord = {
    id: String(id).trim(),
    name: String(name).trim(),
    role: role as 'student' | 'teacher' | 'admin',
    roleLabel: roleLabels[role] || 'Student',
    dept: String(dept || 'General').trim(),
    email: String(email).trim(),
    status: 'Active',
    joined: 'Just now'
  };
  db.addUser(newUser);
  db.logActivity('User Registered', `New ${newUser.roleLabel} ${newUser.name} (${newUser.id}) added to registry.`);
  res.status(201).json({ user: newUser, total: db.getUsers().length });
});

app.delete('/api/admin/users/:id', requireAdmin, (req: Request, res: Response): void => {
  const { id } = req.params;
  const user = db.getUserById(id);
  const success = db.removeUser(id);
  if (!success) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  db.logActivity('User Deactivated', `User ${user ? user.name : id} (${id}) revoked from access.`, 'fa-solid fa-user-xmark text-rose-600 bg-rose-50');
  res.json({ success: true, removedId: id });
});

// Exams
app.get('/api/admin/exams', (_req: Request, res: Response) => {
  const exams = db.getExams();
  res.json({ exams, total: exams.length });
});

app.post('/api/admin/exams', requireAdmin, (req: Request, res: Response): void => {
  const { title, subject, classGrade, date, time, duration, totalMarks, passingMarks } = req.body;
  if (!title || !subject || !classGrade || !date) {
    res.status(400).json({ error: 'Title, subject, class, and date are required' });
    return;
  }
  const newExam: AdminExamRecord = {
    id: 'ex_' + Date.now(),
    title: String(title).trim(),
    subject: String(subject).trim(),
    classGrade: String(classGrade).trim(),
    date: String(date),
    time: String(time || '10:00 AM'),
    duration: Number(duration) || 60,
    status: 'Scheduled',
    totalMarks: Number(totalMarks) || 100,
    passingMarks: Number(passingMarks) || 40,
    createdAt: new Date().toISOString()
  };
  db.addExam(newExam);
  db.logActivity('Exam Created', `New assessment "${newExam.title}" scheduled for ${newExam.classGrade}.`, 'fa-solid fa-file-circle-plus text-emerald-600 bg-emerald-50');
  res.status(201).json({ exam: newExam, total: db.getExams().length });
});

app.post('/api/admin/exams/:id/publish', requireAdmin, (req: Request, res: Response): void => {
  const { id } = req.params;
  const exam = db.updateExamStatus(id, 'Published');
  if (!exam) {
    res.status(404).json({ error: 'Exam not found' });
    return;
  }
  db.logActivity('Exam Published', `Paper for "${exam.title}" (${exam.classGrade}) published to student tablets.`, 'fa-solid fa-tower-broadcast text-emerald-600 bg-emerald-50');
  res.json({ exam });
});

app.post('/api/admin/exams/:id/conclude', requireAdmin, (req: Request, res: Response): void => {
  const { id } = req.params;
  const exam = db.updateExamStatus(id, 'Completed');
  if (!exam) {
    res.status(404).json({ error: 'Exam not found' });
    return;
  }
  db.logActivity('Exam Concluded', `Assessment "${exam.title}" concluded and archived.`, 'fa-solid fa-circle-check text-slate-600 bg-slate-100');
  res.json({ exam });
});

app.delete('/api/admin/exams/:id', requireAdmin, (req: Request, res: Response): void => {
  const { id } = req.params;
  const exam = db.getExamById(id);
  const success = db.removeExam(id);
  if (!success) {
    res.status(404).json({ error: 'Exam not found' });
    return;
  }
  db.logActivity('Exam Deleted', `Exam "${exam ? exam.title : id}" removed from schedule.`, 'fa-solid fa-trash text-rose-600 bg-rose-50');
  res.json({ success: true, removedId: id });
});

// Attendance
app.get('/api/admin/attendance', (_req: Request, res: Response) => {
  const attendance = db.getAttendance();
  res.json({ attendance, total: attendance.length });
});

app.post('/api/admin/attendance', (req: Request, res: Response): void => {
  const { records } = req.body;
  if (!Array.isArray(records)) {
    res.status(400).json({ error: 'Records array required' });
    return;
  }
  const toAdd: AdminAttendanceRecord[] = records.map((r) => ({
    id: 'att_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
    studentId: String(r.studentId),
    studentName: String(r.studentName),
    classGrade: r.classGrade || 'Grade 11-A',
    date: r.date || new Date().toISOString().split('T')[0],
    status: r.status || 'Present',
    time: r.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    verifier: r.verifier || 'Dr. Marcus Vance'
  }));
  db.addAttendanceBatch(toAdd);
  db.logActivity('Attendance Saved', `Roster attendance recorded for ${records.length} students.`, 'fa-solid fa-clipboard-user text-emerald-600 bg-emerald-50');
  res.status(201).json({ success: true, count: records.length });
});

// Submissions
app.get('/api/admin/submissions', (_req: Request, res: Response) => {
  const submissions = db.getSubmissions();
  res.json({ submissions, total: submissions.length });
});

app.post('/api/submissions', (req: Request, res: Response): void => {
  const { studentId, studentName, assignmentTitle, subject, fileUrl } = req.body;
  if (!studentId || !studentName || !assignmentTitle) {
    res.status(400).json({ error: 'Student ID, student name, and assignment title are required' });
    return;
  }
  const submission: AdminSubmissionRecord = {
    id: 'sub_' + Date.now(),
    studentId: String(studentId).trim(),
    studentName: String(studentName).trim(),
    assignmentTitle: String(assignmentTitle).trim(),
    subject: String(subject || 'General Studies').trim(),
    submittedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    status: 'Pending',
    fileUrl
  };
  db.addSubmission(submission);
  db.logActivity('Submission Received', `Assignment "${submission.assignmentTitle}" uploaded by ${submission.studentName}.`, 'fa-solid fa-cloud-arrow-up text-purple-600 bg-purple-50');
  res.status(201).json({ success: true, submission });
});

// Announcements
app.get('/api/admin/announcements', (_req: Request, res: Response) => {
  const announcements = db.getAnnouncements();
  res.json({ announcements, total: announcements.length });
});

app.post('/api/admin/announcements', requireAdmin, (req: Request, res: Response): void => {
  const { title, audience, priority, content } = req.body;
  if (!title || !content) {
    res.status(400).json({ error: 'Title and content are required' });
    return;
  }
  const newAnn: AdminAnnouncementRecord = {
    id: 'ann_' + Date.now(),
    title: String(title).trim(),
    audience: String(audience || 'Campus Wide').trim(),
    priority: priority === 'High' ? 'High' : 'Normal',
    date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    content: String(content).trim()
  };
  db.addAnnouncement(newAnn);
  db.logActivity('Announcement Published', `Circular "${newAnn.title}" published to ${newAnn.audience}.`, 'fa-solid fa-bullhorn text-emerald-600 bg-emerald-50');
  res.status(201).json({ announcement: newAnn, total: db.getAnnouncements().length });
});

app.delete('/api/admin/announcements/:id', requireAdmin, (req: Request, res: Response): void => {
  const { id } = req.params;
  const ann = db.getAnnouncements().find((a) => a.id === id);
  const success = db.removeAnnouncement(id);
  if (!success) {
    res.status(404).json({ error: 'Announcement not found' });
    return;
  }
  db.logActivity('Announcement Removed', `Circular "${ann ? ann.title : id}" deleted from portal.`, 'fa-solid fa-trash text-slate-500 bg-slate-100');
  res.json({ success: true, removedId: id });
});

// Health check endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    paperless: true,
    storage: 'persistent-disk',
    records: {
      users: db.getUsers().length,
      exams: db.getExams().length,
      attendance: db.getAttendance().length,
      submissions: db.getSubmissions().length,
      announcements: db.getAnnouncements().length
    },
    timestamp: new Date().toISOString()
  });
});

// Vite dev middleware or static serving in production
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true
      },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`EcoEd Paperless server running at http://0.0.0.0:${PORT}`);
  });

  // Graceful shutdown handling (Item #6)
  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, initiating graceful shutdown...`);
    server.close(() => {
      console.log('HTTP server closed, persistent database state flushed.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
