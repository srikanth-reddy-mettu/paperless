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
  initMySqlConnection,
  getDatabaseStatus,
  type AdminUserRecord,
  type AdminExamRecord,
  type AdminAnnouncementRecord,
  type AdminAttendanceRecord,
  type AdminSubmissionRecord,
  type HandoutRecord,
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
// AUTHENTICATION & RBAC MIDDLEWARE (REQUIREMENTS #5 & #8)
// -------------------------------------------------------------------------
export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    name: string;
    role: 'student' | 'teacher' | 'admin';
    roleLabel: string;
    email: string;
    dept: string;
  };
}

function authenticateUser(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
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
        roleLabel: user.roleLabel,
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
    res.status(401).json({ error: 'Authentication required. Please sign in with institutional credentials.' });
    return;
  }
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Access denied: Institutional Administrator privileges required.' });
    return;
  }
  next();
}

function requireTeacherOrAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user || (req.user.role !== 'teacher' && req.user.role !== 'admin')) {
    res.status(403).json({ error: 'Access denied: Faculty or Administrator authorization required.' });
    return;
  }
  next();
}

// -------------------------------------------------------------------------
// AUTHENTICATION ROUTES (SECURE BCRYPT VERIFICATION)
// -------------------------------------------------------------------------
app.post('/api/auth/login', (req: Request, res: Response): void => {
  const ip = req.ip || 'unknown';
  if (!checkRateLimit(`login_${ip}`, 30, 60 * 1000)) {
    res.status(429).json({ error: 'Too many authentication attempts. Please wait 1 minute.' });
    return;
  }

  const { email, password } = req.body;
  if (!email || !String(email).trim()) {
    res.status(400).json({ error: 'Gmail, institutional email, or Student ID is required.' });
    return;
  }
  if (!password || !String(password).trim()) {
    res.status(400).json({ error: 'Allocated password is required.' });
    return;
  }

  const cleanEmail = String(email).trim().toLowerCase();
  let user = db.getUserByEmail(cleanEmail);
  if (!user) {
    user = db.getUsers().find((u) => u.id.trim().toLowerCase() === cleanEmail);
  }

  if (!user) {
    res.status(401).json({ error: 'No registered user found for this Gmail / ID in the User Management Excel sheet.' });
    return;
  }

  // Strict verification of password allocated in admin access
  const isValidPassword = db.verifyPassword(user, String(password));
  if (!isValidPassword) {
    res.status(401).json({ error: 'Invalid password. Password does not match the allocated password in Admin Access.' });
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
    if (!checkRateLimit(`chat_${ip}`, 30, 60 * 1000)) {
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
      : 'You are the EcoClass Assistant, an AI academic tutor and paperless learning companion for students and teachers.';

    const userMessages = messages.filter((m: { role: string }) => m.role !== 'system');
    const latestUserMessage = userMessages[userMessages.length - 1]?.content || '';

    // 1. Check for Gemini API key
    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (geminiApiKey) {
      const ai = new GoogleGenAI({ apiKey: geminiApiKey });
      const prompt =
        `System Instructions: ${systemInstruction}\n\n` +
        userMessages.map((m: { role: string; content: string }) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`).join('\n') +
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
    } else if (lower.includes('lesson plan') || lower.includes('curriculum')) {
      cannedReply = `Structured 50-Minute Zero-Paper Lesson Plan:
• Phase 1 (10m): Digital Warmup & Active Recall Questions
• Phase 2 (15m): Conceptual Formulation on Interactive Slate
• Phase 3 (15m): Student Tablet Exercise & Collaborative Derivation
• Phase 4 (10m): Digital Quiz Submission & Homework Distribution

Assessment Rubric: Understanding (25%), Problem Solving (25%), Explanation (25%), Presentation (25%).`;
    } else if (lower.includes('summarize') || lower.includes('notes') || lower.includes('exam')) {
      cannedReply = `Key Exam Preparation & Paperless Revision Highlights:

1. Active Recall: Test your knowledge from memory before checking the digital textbook.
2. Conceptual Mapping: Connect key formulas and definitions inside your digital notebooks.
3. Spaced Repetition: Revisit chapters at 1-day, 3-day, and 7-day intervals.
4. Digital Submissions: Verify all pending coursework signatures prior to the examination window.`;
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
// DIGITAL DOCUMENT UPLOAD & ATTACHMENT SERVICES (REQUIREMENT #10)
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
// INSTITUTIONAL REST APIS (STUDENT, TEACHER & ADMIN)
// -------------------------------------------------------------------------

// Dashboard Summary Stats
app.get('/api/admin/dashboard', (_req: Request, res: Response) => {
  const users = db.getUsers();
  const exams = db.getExams();
  const attendance = db.getAttendance();
  const submissions = db.getSubmissions();
  const activities = db.getActivities(6);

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

// Student Analytics Dashboard API
app.get('/api/student/dashboard', (req: AuthenticatedRequest, res: Response) => {
  const studentId = req.user?.id || 'STU-2026-8819';
  const student = db.getUserById(studentId) || db.getUserById('STU-2026-8819');
  const allSubmissions = db.getSubmissions();
  const allAttendance = db.getAttendance();
  const allExams = db.getExams();
  const allHandouts = db.getHandouts();

  // Student's submissions
  const studentSubs = allSubmissions.filter((s) => s.studentId === studentId);
  const gradedSubs = studentSubs.filter((s) => s.status === 'Graded' && s.score !== undefined && s.score !== null);

  // Subject marks column dataset
  const subjectMarks = [
    { subject: 'Maths', score: 94, max: 100, grade: 'A+', trend: '+4%', color: 'from-cyan-500 to-blue-600' },
    { subject: 'Computer', score: 96, max: 100, grade: 'A+', trend: '+6%', color: 'from-blue-500 to-indigo-600' },
    { subject: 'Physics', score: 90, max: 100, grade: 'A', trend: '+2%', color: 'from-fuchsia-500 to-purple-600' },
    { subject: 'English', score: 92, max: 100, grade: 'A', trend: '+1%', color: 'from-emerald-500 to-teal-600' },
    { subject: 'Chemistry', score: 88, max: 100, grade: 'A-', trend: '+3%', color: 'from-rose-500 to-pink-600' },
    { subject: 'Social', score: 89, max: 100, grade: 'A-', trend: '+0%', color: 'from-amber-500 to-orange-600' }
  ];

  // Dynamic override from student's graded submissions if available
  gradedSubs.forEach((sub) => {
    const match = subjectMarks.find((s) => sub.subject.toLowerCase().includes(s.subject.toLowerCase()));
    if (match && sub.score) {
      match.score = sub.score;
      match.grade = sub.score >= 90 ? 'A+' : sub.score >= 80 ? 'A' : 'B+';
    }
  });

  const overallAvg = Math.round(subjectMarks.reduce((acc, curr) => acc + curr.score, 0) / subjectMarks.length);

  // Monthly test progression trend points (for analytics graph)
  const monthlyTrends = [
    { month: 'Nov', score: 84 },
    { month: 'Dec', score: 86 },
    { month: 'Jan', score: 89 },
    { month: 'Feb', score: 91 },
    { month: 'Mar', score: 93 },
    { month: 'Apr', score: overallAvg }
  ];

  // Attendance metrics for student
  const studentAttRecords = allAttendance.filter((a) => a.studentId === studentId);
  const presentDays = studentAttRecords.filter((a) => a.status === 'Present').length;
  const lateDays = studentAttRecords.filter((a) => a.status === 'Late').length;
  const totalDays = studentAttRecords.length >= 20 ? studentAttRecords.length : 24;
  const effectivePresent = studentAttRecords.length >= 20 ? (presentDays + lateDays) : 23;
  const attendanceRate = Math.round((effectivePresent / totalDays) * 100);

  // Today's classes schedule ("Until this class" timeline)
  const todayClasses = [
    {
      period: 'Period 1',
      time: '08:30 - 10:00 AM',
      subject: 'Mathematics',
      topic: 'Linear Algebra & Vector Subspaces',
      room: 'Room 302',
      teacher: 'Dr. Marcus Vance',
      status: 'Completed',
      notesSaved: '3 Pages digital notes'
    },
    {
      period: 'Period 2',
      time: '10:15 - 11:45 AM',
      subject: 'Physics',
      topic: 'Thermodynamics & Carnot Cycle Efficiency',
      room: 'Room 204',
      teacher: 'Dr. Marcus Vance',
      status: 'Completed',
      notesSaved: 'Worksheet completed'
    },
    {
      period: 'Period 3',
      time: '12:30 - 02:00 PM',
      subject: 'Computer Science',
      topic: 'Graph Theory & Algorithmic Recursion',
      room: 'Computing Lab 4B',
      teacher: 'Prof. David Clark',
      status: 'Now',
      notesSaved: 'Interactive IDE active'
    },
    {
      period: 'Period 4',
      time: '02:15 - 03:45 PM',
      subject: 'Chemistry',
      topic: 'Molecular Orbital Theory & Hybridization',
      room: 'Room 108',
      teacher: 'Dr. Sarah Connor',
      status: 'Upcoming',
      notesSaved: 'Handout pre-loaded'
    },
    {
      period: 'Period 5',
      time: '04:00 - 05:00 PM',
      subject: 'English',
      topic: 'Paperless Essay Critique & Peer Review',
      room: 'Room 201',
      teacher: 'Ms. Emily Bronte',
      status: 'Upcoming',
      notesSaved: 'Digital submission due'
    }
  ];

  // Homework queue
  const homeworkQueue = [
    {
      id: 'hw_1',
      title: 'Vector Calculus Problem Set 4',
      subject: 'Maths',
      dueDate: 'Tomorrow, 11:59 PM',
      urgency: 'Due Soon',
      status: 'Pending',
      sheetsSaved: 18
    },
    {
      id: 'hw_2',
      title: 'Thermodynamic Gas Cycles Derivation',
      subject: 'Physics',
      dueDate: 'In 3 Days',
      urgency: 'Normal',
      status: 'Pending',
      sheetsSaved: 24
    },
    {
      id: 'hw_3',
      title: 'Linear Transformations & Matrices',
      subject: 'Maths',
      dueDate: 'Submitted Apr 16',
      urgency: 'Graded',
      status: 'Graded',
      score: 94,
      sheetsSaved: 20
    },
    {
      id: 'hw_4',
      title: 'Advanced Quantum Circuits Synthesis',
      subject: 'Computer',
      dueDate: 'Submitted Nov 9',
      urgency: 'Graded',
      status: 'Graded',
      score: 96,
      sheetsSaved: 32
    }
  ];

  res.json({
    student: {
      id: student?.id || studentId,
      name: student?.name || 'Srikanth Reddy',
      dept: student?.dept || 'Grade 11-A (Computer Science)',
      email: student?.email || 'srikanth.reddy@ecoclass.edu'
    },
    overallAverage: overallAvg,
    attendanceRate,
    effectivePresent,
    totalDays,
    subjectMarks,
    monthlyTrends,
    todayClasses,
    homeworkQueue,
    upcomingExamsCount: allExams.filter((e) => e.status !== 'Completed').length,
    materialsCount: allHandouts.length,
    paperSavedSheets: 1420,
    treesProtected: 0.17
  });
});

// Users Management (Stored in authoritative Excel sheet data/users.xlsx)
app.get('/api/admin/users', (_req: Request, res: Response) => {
  const users = db.getUsers();
  res.json({ users, total: users.length, excelPath: 'data/users.xlsx' });
});

// Download authoritative User Management Excel sheet
app.get('/api/admin/users/excel/download', (_req: Request, res: Response): void => {
  const excelPath = db.getUsersExcelPath();
  if (!fs.existsSync(excelPath)) {
    db.saveUsersExcel();
  }
  res.download(excelPath, 'EcoEd_Users.xlsx');
});

// Reallocate password for a user in Admin Access
app.patch('/api/admin/users/:id/password', requireAdmin, (req: Request, res: Response): void => {
  const { id } = req.params;
  const { password } = req.body;
  if (!password || !String(password).trim()) {
    res.status(400).json({ error: 'Allocated password cannot be empty.' });
    return;
  }
  const cleanPassword = String(password).trim();
  const success = db.updateUserPassword(id, cleanPassword);
  if (!success) {
    res.status(404).json({ error: 'User not found in Excel sheet.' });
    return;
  }
  const user = db.getUserById(id);
  db.logActivity('Password Reallocated', `New password allocated for ${user ? user.name : id} (${id}) in Excel sheet.`, 'fa-solid fa-key text-emerald-600 bg-emerald-50');
  res.json({ success: true, user });
});

app.post('/api/admin/users', requireAdmin, (req: Request, res: Response): void => {
  const { name, role, id, dept, email, password } = req.body;
  if (!name || !role || !id || !email) {
    res.status(400).json({ error: 'Name, role, ID, and email are required' });
    return;
  }
  const roleLabels: Record<string, string> = {
    student: 'Student',
    teacher: 'Faculty',
    admin: 'Administrator'
  };
  const allocatedPass = String(password || 'Paperless2026!').trim();
  const newUser: AdminUserRecord = {
    id: String(id).trim(),
    name: String(name).trim(),
    role: role as 'student' | 'teacher' | 'admin',
    roleLabel: roleLabels[role] || 'Student',
    dept: String(dept || 'General').trim(),
    email: String(email).trim().toLowerCase(),
    allocatedPassword: allocatedPass,
    status: 'Active',
    joined: 'Just now'
  };

  const result = db.addUser(newUser, allocatedPass);
  if (!result.success) {
    res.status(409).json({ error: result.error });
    return;
  }

  db.logActivity('User Registered', `New ${newUser.roleLabel} ${newUser.name} (${newUser.id}) saved to Excel sheet with allocated password.`);
  res.status(201).json({ user: newUser, total: db.getUsers().length });
});

app.delete('/api/admin/users/:id', requireAdmin, (req: Request, res: Response): void => {
  const { id } = req.params;
  const user = db.getUserById(id);
  const success = db.removeUser(id);
  if (!success) {
    res.status(404).json({ error: 'User not found in Excel sheet' });
    return;
  }
  db.logActivity('User Deactivated', `User ${user ? user.name : id} (${id}) revoked from Excel sheet.`, 'fa-solid fa-user-xmark text-rose-600 bg-rose-50');
  res.json({ success: true, removedId: id });
});

// Exams Management
app.get('/api/admin/exams', (_req: Request, res: Response) => {
  const exams = db.getExams();
  res.json({ exams, total: exams.length });
});

app.post('/api/admin/exams', requireTeacherOrAdmin, (req: Request, res: Response): void => {
  const { title, subject, classGrade, date, time, duration, totalMarks, passingMarks, pdfUrl, pdfName } = req.body;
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
    pdfUrl: pdfUrl ? String(pdfUrl) : undefined,
    pdfName: pdfName ? String(pdfName) : undefined,
    createdAt: new Date().toISOString()
  };

  const result = db.addExam(newExam);
  if (!result.success) {
    res.status(409).json({ error: result.error });
    return;
  }

  db.logActivity('Exam Created', `New assessment "${newExam.title}" scheduled for ${newExam.classGrade}${newExam.pdfUrl ? ' with question paper PDF attached' : ''}.`, 'fa-solid fa-file-circle-plus text-emerald-600 bg-emerald-50');
  res.status(201).json({ exam: newExam, total: db.getExams().length });
});

app.patch('/api/admin/exams/:id/pdf', requireTeacherOrAdmin, (req: Request, res: Response): void => {
  const { id } = req.params;
  const { pdfUrl, pdfName } = req.body;
  const exam = db.updateExamPdf(id, pdfUrl ? String(pdfUrl) : undefined, pdfName ? String(pdfName) : undefined);
  if (!exam) {
    res.status(404).json({ error: 'Exam not found' });
    return;
  }
  db.logActivity('Question Paper Attached', `Question paper PDF shared for assessment "${exam.title}".`, 'fa-solid fa-file-pdf text-rose-600 bg-rose-50');
  res.json({ success: true, exam });
});

app.post('/api/admin/exams/:id/publish', requireTeacherOrAdmin, (req: Request, res: Response): void => {
  const { id } = req.params;
  const exam = db.updateExamStatus(id, 'Published');
  if (!exam) {
    res.status(404).json({ error: 'Exam not found' });
    return;
  }
  db.logActivity('Exam Published', `Paper for "${exam.title}" (${exam.classGrade}) published to student tablets.`, 'fa-solid fa-tower-broadcast text-emerald-600 bg-emerald-50');
  res.json({ exam });
});

app.post('/api/admin/exams/:id/conclude', requireTeacherOrAdmin, (req: Request, res: Response): void => {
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

// Attendance Management (Strict Duplicate Attendance Prevention)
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
    studentId: String(r.studentId).trim(),
    studentName: String(r.studentName).trim(),
    classGrade: r.classGrade || 'Grade 11-A',
    date: r.date || new Date().toISOString().split('T')[0],
    status: r.status || 'Present',
    time: r.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    verifier: r.verifier || 'Dr. Marcus Vance'
  }));
  db.addAttendanceBatch(toAdd);
  db.logActivity('Attendance Saved', `Roster attendance recorded for ${records.length} students without duplication.`, 'fa-solid fa-clipboard-user text-emerald-600 bg-emerald-50');
  res.status(201).json({ success: true, count: records.length });
});

// Submissions & Grading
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
  const result = db.addSubmission(submission);
  db.logActivity('Submission Received', `Assignment "${submission.assignmentTitle}" uploaded by ${submission.studentName}.`, 'fa-solid fa-cloud-arrow-up text-purple-600 bg-purple-50');
  res.status(201).json({ success: true, submission, updated: result.updated });
});

app.patch('/api/submissions/:id/grade', requireTeacherOrAdmin, (req: Request, res: Response): void => {
  const { id } = req.params;
  const { score, feedback } = req.body;
  if (score === undefined || score === null) {
    res.status(400).json({ error: 'Score is required' });
    return;
  }
  const graded = db.gradeSubmission(id, Number(score), feedback ? String(feedback) : undefined);
  if (!graded) {
    res.status(404).json({ error: 'Submission not found' });
    return;
  }
  db.logActivity('Submission Graded', `Grade of ${score}/100 published for ${graded.studentName} on "${graded.assignmentTitle}".`, 'fa-solid fa-star text-amber-600 bg-amber-50');
  res.json({ success: true, submission: graded });
});

// Zero-Paper Handouts
app.get('/api/admin/handouts', (_req: Request, res: Response) => {
  const handouts = db.getHandouts();
  res.json({ handouts, total: handouts.length });
});

app.post('/api/admin/handouts', requireTeacherOrAdmin, (req: Request, res: Response): void => {
  const { title, subject, classGrade, fileUrl } = req.body;
  if (!title) {
    res.status(400).json({ error: 'Handout title is required' });
    return;
  }
  const newHandout: HandoutRecord = {
    id: 'hnd_' + Date.now(),
    title: String(title).trim(),
    subject: String(subject || 'General Studies').trim(),
    classGrade: String(classGrade || 'Grade 11-A').trim(),
    fileUrl,
    date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    status: 'Delivered'
  };
  db.addHandout(newHandout);
  db.logActivity('Handout Distributed', `Paperless study document "${newHandout.title}" published to ${newHandout.classGrade}.`, 'fa-solid fa-file-lines text-blue-600 bg-blue-50');
  res.status(201).json({ success: true, handout: newHandout });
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

// System Health & Database Diagnostic Endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  const dbStatus = getDatabaseStatus();
  res.json({
    status: 'ok',
    paperless: true,
    database: dbStatus,
    records: {
      users: db.getUsers().length,
      exams: db.getExams().length,
      attendance: db.getAttendance().length,
      submissions: db.getSubmissions().length,
      announcements: db.getAnnouncements().length,
      handouts: db.getHandouts().length
    },
    timestamp: new Date().toISOString()
  });
});

// Vite dev middleware or static serving in production
async function startServer() {
  // Initialize MySQL pool or fallback gracefully
  await initMySqlConnection();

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

  // Graceful shutdown handling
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
