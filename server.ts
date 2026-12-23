import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import http from 'node:http';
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
  type UploadedFileRecord,
  type AssignmentRecord,
  type NoteRecord, type ForumThread,
  type SchedulePeriod
} from './src/db.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--production');

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const SESSION_COOKIE = 'ecoed_session';
const SHEETS_PER_SUBMISSION = 25;
// Only formats that cannot execute script when a browser opens them.
const UPLOAD_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf', '.txt': 'text/plain', '.md': 'text/plain',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
};

// Base64 inflates a 15MB document to about 20MB, so uploads get their own body limit.
app.use('/api/upload', express.json({ limit: '21mb' }));
app.use(express.json({ limit: '1mb' }));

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

function readToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  // Links, downloads and the PDF viewer cannot send headers. The cookie is
  // honoured for reads only, so it can never be used to forge a change.
  if (req.method !== 'GET') return null;
  const pair = (req.headers.cookie || '').split('; ').find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  return pair ? pair.slice(SESSION_COOKIE.length + 1) : null;
}

function authenticateUser(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const token = readToken(req);
  const session = token ? db.validateSession(token) : null;
  if (session) {
    const user = db.getUserById(session.userId);
    if (user && user.status !== 'Suspended') {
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
// SHARED RECORD HELPERS
// -------------------------------------------------------------------------
const average = (values: number[]): number =>
  Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 10) / 10;

function letterGrade(score: number): string {
  if (score >= 90) return 'A+';
  if (score >= 80) return 'A';
  if (score >= 70) return 'B';
  if (score >= 60) return 'C';
  return score >= 40 ? 'D' : 'F';
}

function shortSubject(subject: string): string {
  const aliases: Record<string, string> = {
    mathematics: 'Maths', 'computer science': 'Computer', 'social studies': 'Social'
  };
  return aliases[subject.trim().toLowerCase()] || subject.trim();
}

function submissionTime(sub: AdminSubmissionRecord): number {
  return Date.parse(sub.createdAt || sub.submittedAt) || 0;
}

/** Departments read "Grade 11-A (Computer Science)". Free-text departments see every class. */
function isForClass(dept: string, classGrade: string): boolean {
  if (!/^grade\s*\d/i.test(dept) || !/^grade\s*\d/i.test(classGrade)) return true;
  const own = dept.split('(')[0].trim().toLowerCase();
  const target = classGrade.split('(')[0].trim().toLowerCase();
  // "Grade 11" reaches every section of the grade; "Grade 11-A" reaches only that one.
  return own === target || own.startsWith(`${target}-`);
}

/** Drops links to documents that are not on disk, so the UI never offers a dead download. */
function withLiveFile<T extends { fileUrl?: string }>(record: T): T {
  if (!record.fileUrl) return record;
  const stored = path.resolve(db.getUploadsDir(), path.basename(record.fileUrl));
  return fs.existsSync(stored) ? record : { ...record, fileUrl: undefined };
}

/** Only links to our own upload store are accepted from clients. */
function cleanFileUrl(url: unknown): string | undefined {
  return typeof url === 'string' && /^\/api\/files\/[\w.-]+$/.test(url) ? url : undefined;
}

const today = (): string => new Date().toLocaleDateString('en-CA');
const newId = (prefix: string): string => `${prefix}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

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
    res.status(401).json({ error: 'Incorrect ID, email or password.' });
    return;
  }

  // Strict verification of password allocated in admin access
  const isValidPassword = db.verifyPassword(user, String(password));
  if (!isValidPassword) {
    res.status(401).json({ error: 'Incorrect ID, email or password.' });
    return;
  }
  if (user.status === 'Suspended') {
    res.status(403).json({ error: 'This account is suspended. Please contact your administrator.' });
    return;
  }

  const session = db.createSession(user.id, user.role);
  db.logActivity('User Session Started', `${user.name} (${user.id}) signed in.`, 'fa-solid fa-key text-emerald-600 bg-emerald-50');

  res.cookie(SESSION_COOKIE, session.token, {
    httpOnly: true, sameSite: 'strict', secure: req.secure, expires: new Date(session.expiresAt)
  });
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
  const token = readToken(req);
  if (token) db.revokeSession(token);
  res.clearCookie(SESSION_COOKIE);
  res.json({ success: true });
});

// Passwords are allocated by administrators, so a reset is a request in their activity feed.
app.post('/api/auth/forgot-password', (req: Request, res: Response): void => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: 'Please enter your registered email or ID.' });
    return;
  }
  if (!checkRateLimit(`reset_ip_${req.ip}`, 10, 60 * 60 * 1000)) {
    res.status(429).json({ error: 'Too many reset requests. Please try again later.' });
    return;
  }
  const user = db.getUserByEmail(email) || db.getUserById(email);
  if (user && checkRateLimit(`reset_${user.id}`, 1, 60 * 60 * 1000)) {
    db.logActivity('Password Reset Requested', `${user.name} (${user.id}) needs a new allocated password.`, 'fa-solid fa-key text-amber-600 bg-amber-50');
  }
  // Same answer either way, so this cannot be used to discover accounts.
  res.json({ success: true });
});

// -------------------------------------------------------------------------
// SERVER-SIDE AI ASSISTANT ROUTE (RATE-LIMITED & SECURED)
// -------------------------------------------------------------------------
app.post('/api/chat', requireAuth, async (req: Request, res: Response): Promise<void> => {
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
          messages: [{ role: 'system', content: systemInstruction }, ...userMessages],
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
      cannedReply = `I can't answer that one yet: no AI provider is connected to this portal. An administrator can add GEMINI_API_KEY or GROQ_API_KEY to the .env file and restart the server.

Until then I can still give you:
• A daily study schedule
• A 50-minute lesson plan outline
• Exam revision tips`;
    }

    res.json({ reply: cannedReply, offline: true });
  } catch (error: unknown) {
    console.error('Error in /api/chat:', error);
    res.status(500).json({ error: 'Failed to process AI chat request' });
  }
});

// -------------------------------------------------------------------------
// DIGITAL DOCUMENT UPLOAD & ATTACHMENT SERVICES (REQUIREMENT #10)
// -------------------------------------------------------------------------
app.post('/api/upload', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  try {
    const { filename, fileData } = req.body;
    if (!filename || !fileData) {
      res.status(400).json({ error: 'Filename and fileData (base64) are required' });
      return;
    }

    // Sanitize filename and create unique stored name
    const ext = path.extname(String(filename)).toLowerCase();
    if (!UPLOAD_TYPES[ext]) {
      res.status(415).json({ error: 'That file type is not supported. Use PDF, Word, PowerPoint, Excel, text or an image.' });
      return;
    }
    const safeName = path.basename(String(filename), path.extname(String(filename))).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
    const storedName = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${safeName}${ext}`;
    const targetPath = path.resolve(db.getUploadsDir(), storedName);

    // Decode base64
    const buffer = Buffer.from(String(fileData).replace(/^data:[^,]*,/, ''), 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(413).json({ error: 'Documents must be between 1 byte and 15MB.' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);

    const fileRecord: UploadedFileRecord = {
      id: newId('file'),
      originalName: String(filename),
      storedFilename: storedName,
      mimeType: UPLOAD_TYPES[ext],
      size: buffer.length,
      uploadedAt: new Date().toISOString(),
      uploadedBy: req.user!.id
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

app.get('/api/files/:filename', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  const safeFilename = path.basename(req.params.filename);
  const filePath = path.resolve(db.getUploadsDir(), safeFilename);

  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }

  if (req.user!.role === 'student') {
    const url = `/api/files/${safeFilename}`;
    const papers = db.getExams().filter((e) => e.pdfUrl === url);
    const owners = db.getSubmissions().filter((s) => s.fileUrl === url);
    if (papers.length > 0 && papers.every((e) => e.status === 'Scheduled')) {
      res.status(403).json({ error: 'This question paper has not been released yet.' });
      return;
    }
    if (owners.length > 0 && owners.every((s) => s.studentId !== req.user!.id)) {
      res.status(403).json({ error: 'This document belongs to another student.' });
      return;
    }
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(filePath);
});

// -------------------------------------------------------------------------
// INSTITUTIONAL REST APIS (STUDENT, TEACHER & ADMIN)
// -------------------------------------------------------------------------

// Dashboard Summary Stats
app.get('/api/admin/dashboard', requireTeacherOrAdmin, (_req: Request, res: Response) => {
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

  const todayStr = today();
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

// Student Analytics Dashboard API: every figure is derived from the signed-in student's records
// Audit log shown under Security & Settings
app.get('/api/admin/activities', requireAdmin, (_req: Request, res: Response) => {
  res.json({ activities: db.getActivities(100) });
});

app.get('/api/student/dashboard', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  // Staff previewing the student workspace may name a student; students only ever see themselves.
  const requested = req.user!.role === 'student' ? req.user!.id : String(req.query.studentId || '');
  const student = requested
    ? db.getUserById(requested)
    : db.getUsers().find((u) => u.role === 'student');
  if (!student) {
    res.status(404).json({ error: 'Student record not found' });
    return;
  }

  const submissions = db.getSubmissions().filter((s) => s.studentId === student.id);
  const graded = submissions
    .filter((s) => s.status === 'Graded' && typeof s.score === 'number')
    .sort((x, y) => submissionTime(x) - submissionTime(y));

  const bySubject = new Map<string, number[]>();
  const byMonth = new Map<string, number[]>();
  for (const sub of graded) {
    const subject = shortSubject(sub.subject);
    bySubject.set(subject, [...(bySubject.get(subject) || []), sub.score!]);
    const month = new Date(submissionTime(sub)).toISOString().slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) || []), sub.score!]);
  }

  const subjectMarks = [...bySubject].map(([subject, scores]) => {
    const change = scores.length > 1 ? scores[scores.length - 1] - scores[scores.length - 2] : null;
    const score = average(scores);
    return { subject, score, max: 100, grade: letterGrade(score), change };
  });

  const monthlyTrends = [...byMonth].slice(-6).map(([month, scores]) => ({
    month: new Date(`${month}-15`).toLocaleDateString('en-US', { month: 'short' }),
    score: average(scores)
  }));

  const attendance = db.getAttendance().filter((r) => r.studentId === student.id);
  const lateDays = attendance.filter((r) => r.status === 'Late').length;
  const absentDays = attendance.filter((r) => r.status === 'Absent').length;
  const attendedDays = attendance.length - absentDays;

  const submittedTitles = new Set(submissions.map((s) => s.assignmentTitle.trim().toLowerCase()));
  const pending = db
    .getAssignments()
    .filter((h) => isForClass(student.dept, h.classGrade) && !submittedTitles.has(h.title.trim().toLowerCase()))
    .sort((x, y) => x.dueDate.localeCompare(y.dueDate))
    .map((h) => ({ ...h, status: 'Pending' }));
  const returned = [...graded].reverse().slice(0, 3).map((g) => ({
    id: g.id, title: g.assignmentTitle, subject: g.subject, status: 'Graded', score: g.score,
    feedback: g.feedback, dueDate: g.submittedAt, sheetsSaved: SHEETS_PER_SUBMISSION
  }));

  res.json({
    student: { id: student.id, name: student.name, dept: student.dept, email: student.email },
    overallAverage: graded.length ? average(graded.map((g) => g.score!)) : null,
    overallGrade: graded.length ? letterGrade(average(graded.map((g) => g.score!))) : null,
    attendanceRate: attendance.length ? Math.round((attendedDays / attendance.length) * 100) : null,
    attendedDays, lateDays, absentDays,
    totalDays: attendance.length,
    subjectMarks,
    monthlyTrends,
    homeworkQueue: [...pending, ...returned],
    awaitingGrade: submissions.filter((s) => s.status === 'Pending').length,
    announcements: announcementsFor('student').slice(0, 3),
    paperSavedSheets: submissions.length * SHEETS_PER_SUBMISSION
  });
});

// Users Management (Stored in authoritative Excel sheet data/users.xlsx)
app.get('/api/admin/users', requireAdmin, (_req: Request, res: Response) => {
  const users = db.getUsers();
  res.json({ users, total: users.length, excelPath: 'data/users.xlsx' });
});

// Names only, for taking attendance. Credentials stay behind the admin route above.
app.get('/api/roster', requireTeacherOrAdmin, (_req: Request, res: Response) => {
  const students = db.getUsers().filter((u) => u.role === 'student');
  res.json({ students: students.map(({ id, name, dept }) => ({ id, name, dept })) });
});

// Download authoritative User Management Excel sheet
app.get('/api/admin/users/excel/download', requireAdmin, (_req: Request, res: Response): void => {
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
  if (!Object.hasOwn(roleLabels, role)) {
    res.status(400).json({ error: 'Role must be student, teacher or admin' });
    return;
  }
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
    joined: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
  };

  const result = db.addUser(newUser, allocatedPass);
  if (!result.success) {
    res.status(409).json({ error: result.error });
    return;
  }

  db.logActivity('User Registered', `New ${newUser.roleLabel} ${newUser.name} (${newUser.id}) saved to Excel sheet with allocated password.`);
  res.status(201).json({ user: newUser, total: db.getUsers().length });
});

app.delete('/api/admin/users/:id', requireAdmin, (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  if (id.toUpperCase() === req.user!.id.toUpperCase()) {
    res.status(400).json({ error: 'You cannot revoke your own account while signed in.' });
    return;
  }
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
app.get('/api/admin/exams', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  if (user.role !== 'student') {
    const exams = db.getExams();
    res.json({ exams, total: exams.length });
    return;
  }
  const mine = db.getSubmissions().filter((s) => s.studentId === user.id && s.examId);
  const exams = db
    .getExams()
    .filter((e) => isForClass(user.dept, e.classGrade))
    .map((e) => {
      const attempt = mine.find((s) => s.examId === e.id);
      // The question paper stays sealed until the exam is published.
      const paper = e.status === 'Scheduled' ? { pdfUrl: undefined, pdfName: undefined } : {};
      return { ...e, ...paper, attempt: attempt && { status: attempt.status, score: attempt.score } };
    });
  res.json({ exams, total: exams.length });
});

// A student hands in an answer sheet: one attempt, only while the exam is open.
app.post('/api/exams/:id/submit', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const exam = db.getExamById(req.params.id);
  if (user.role !== 'student') {
    res.status(403).json({ error: 'Only students can submit an answer sheet.' });
    return;
  }
  if (!exam || !isForClass(user.dept, exam.classGrade)) {
    res.status(404).json({ error: 'Exam not found' });
    return;
  }
  if (exam.status !== 'Published') {
    res.status(409).json({ error: 'This exam is not open for submissions.' });
    return;
  }
  if (db.getSubmissions().some((s) => s.examId === exam.id && s.studentId === user.id)) {
    res.status(409).json({ error: 'You have already submitted this exam.' });
    return;
  }
  const answerText = String(req.body.answerText || '').trim().slice(0, 50000);
  const fileUrl = cleanFileUrl(req.body.fileUrl);
  if (!answerText && !fileUrl) {
    res.status(400).json({ error: 'Write an answer or attach a file before submitting.' });
    return;
  }
  const submission = createSubmission(user, `Exam: ${exam.title}`, exam.subject, { fileUrl, answerText, examId: exam.id });
  db.addSubmission(submission);
  db.logActivity('Exam Submitted', `${user.name} submitted "${exam.title}".`, 'fa-solid fa-pen-nib text-emerald-600 bg-emerald-50');
  res.status(201).json({ success: true, submission });
});

app.post('/api/admin/exams', requireTeacherOrAdmin, (req: Request, res: Response): void => {
  const { title, subject, classGrade, date, time, duration, totalMarks, passingMarks, pdfUrl, pdfName } = req.body;
  if (!title || !subject || !classGrade || !date) {
    res.status(400).json({ error: 'Title, subject, class, and date are required' });
    return;
  }
  const newExam: AdminExamRecord = {
    id: newId('ex'),
    title: String(title).trim(),
    subject: String(subject).trim(),
    classGrade: String(classGrade).trim(),
    date: String(date),
    time: String(time || '10:00 AM'),
    duration: Number(duration) || 60,
    status: 'Scheduled',
    totalMarks: Number(totalMarks) || 100,
    passingMarks: Number(passingMarks) || 40,
    pdfUrl: cleanFileUrl(pdfUrl),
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
  const exam = db.updateExamPdf(id, cleanFileUrl(pdfUrl), pdfName ? String(pdfName) : undefined);
  if (!exam) {
    res.status(404).json({ error: 'Exam not found' });
    return;
  }
  db.logActivity(exam.pdfUrl ? 'Question Paper Attached' : 'Question Paper Removed', `Question paper updated for assessment "${exam.title}".`, 'fa-solid fa-file-pdf text-rose-600 bg-rose-50');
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
app.get('/api/admin/attendance', requireTeacherOrAdmin, (_req: Request, res: Response) => {
  const attendance = db.getAttendance();
  res.json({ attendance, total: attendance.length });
});

app.post('/api/admin/attendance', requireTeacherOrAdmin, (req: AuthenticatedRequest, res: Response): void => {
  const { records } = req.body;
  const statuses = ['Present', 'Late', 'Absent'];
  if (!Array.isArray(records) || records.length === 0) {
    res.status(400).json({ error: 'Records array required' });
    return;
  }
  if (!records.every((r) => r?.studentId && r?.studentName && statuses.includes(r.status))) {
    res.status(400).json({ error: 'Each record needs a student and a status of Present, Late or Absent' });
    return;
  }
  const toAdd: AdminAttendanceRecord[] = records.map((r) => ({
    id: newId('att'),
    studentId: String(r.studentId).trim(),
    studentName: String(r.studentName).trim(),
    classGrade: r.classGrade || 'Grade 11-A',
    date: /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : today(),
    status: r.status,
    time: r.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    verifier: req.user!.name
  }));
  db.addAttendanceBatch(toAdd);
  db.logActivity('Attendance Saved', `${req.user!.name} recorded attendance for ${records.length} student${records.length === 1 ? '' : 's'}.`, 'fa-solid fa-clipboard-user text-emerald-600 bg-emerald-50');
  res.status(201).json({ success: true, count: records.length });
});

// Submissions & Grading
function createSubmission(
  student: NonNullable<AuthenticatedRequest['user']>,
  title: string,
  subject: string,
  extra: Pick<AdminSubmissionRecord, 'fileUrl' | 'answerText' | 'examId'>
): AdminSubmissionRecord {
  const now = new Date();
  return {
    id: newId('sub'),
    studentId: student.id,
    studentName: student.name,
    assignmentTitle: title,
    subject,
    submittedAt: now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    createdAt: now.toISOString(),
    status: 'Pending',
    ...extra
  };
}

app.get('/api/admin/submissions', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const submissions = db
    .getSubmissions()
    .filter((s) => user.role !== 'student' || s.studentId === user.id)
    .map(withLiveFile);
  res.json({ submissions, total: submissions.length });
});

app.post('/api/submissions', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  const { assignmentTitle, subject, fileUrl } = req.body;
  if (req.user!.role !== 'student') {
    res.status(403).json({ error: 'Only students can submit coursework.' });
    return;
  }
  const title = String(assignmentTitle || '').trim();
  if (!title) {
    res.status(400).json({ error: 'Assignment title is required' });
    return;
  }
  if (/^exam:/i.test(title)) {
    res.status(400).json({ error: 'Exam answers are submitted from the Exam Section.' });
    return;
  }
  const submission = createSubmission(req.user!, title, String(subject || 'General Studies').trim(), {
    fileUrl: cleanFileUrl(fileUrl)
  });
  const result = db.addSubmission(submission);
  db.logActivity('Submission Received', `Assignment "${submission.assignmentTitle}" uploaded by ${submission.studentName}.`, 'fa-solid fa-cloud-arrow-up text-purple-600 bg-purple-50');
  res.status(201).json({ success: true, submission, updated: result.updated });
});

app.patch('/api/submissions/:id/grade', requireTeacherOrAdmin, (req: Request, res: Response): void => {
  const { id } = req.params;
  const { score, feedback } = req.body;
  const points = Number(score);
  if (score === undefined || score === null || !(points >= 0 && points <= 100)) {
    res.status(400).json({ error: 'Score must be between 0 and 100' });
    return;
  }
  const graded = db.gradeSubmission(id, points, feedback ? String(feedback) : undefined);
  if (!graded) {
    res.status(404).json({ error: 'Submission not found' });
    return;
  }
  db.logActivity('Submission Graded', `Grade of ${score}/100 published for ${graded.studentName} on "${graded.assignmentTitle}".`, 'fa-solid fa-star text-amber-600 bg-amber-50');
  res.json({ success: true, submission: graded });
});

// Zero-Paper Handouts
app.get('/api/admin/handouts', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const handouts = db
    .getHandouts()
    .filter((h) => user.role !== 'student' || isForClass(user.dept, h.classGrade))
    .map(withLiveFile);
  res.json({ handouts, total: handouts.length });
});

app.post('/api/admin/handouts', requireTeacherOrAdmin, (req: Request, res: Response): void => {
  const { title, subject, classGrade, fileUrl } = req.body;
  if (!title) {
    res.status(400).json({ error: 'Handout title is required' });
    return;
  }
  const newHandout: HandoutRecord = {
    id: newId('hnd'),
    title: String(title).trim(),
    subject: String(subject || 'General Studies').trim(),
    classGrade: String(classGrade || 'Grade 11-A').trim(),
    fileUrl: cleanFileUrl(fileUrl),
    date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    status: 'Delivered'
  };
  db.addHandout(newHandout);
  db.logActivity('Handout Distributed', `Paperless study document "${newHandout.title}" published to ${newHandout.classGrade}.`, 'fa-solid fa-file-lines text-blue-600 bg-blue-50');
  res.status(201).json({ success: true, handout: newHandout });
});

// Homework set by faculty
app.get('/api/assignments', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const assignments = db
    .getAssignments()
    .filter((a) => user.role !== 'student' || isForClass(user.dept, a.classGrade));
  res.json({ assignments, total: assignments.length });
});

app.post('/api/assignments', requireTeacherOrAdmin, (req: AuthenticatedRequest, res: Response): void => {
  const { title, subject, classGrade, dueDate, sheetsSaved } = req.body;
  if (!String(title || '').trim() || !/^\d{4}-\d{2}-\d{2}$/.test(String(dueDate))) {
    res.status(400).json({ error: 'A title and a due date are required' });
    return;
  }
  const assignment: AssignmentRecord = {
    id: newId('hw'),
    title: String(title).trim(),
    subject: String(subject || 'General Studies').trim(),
    classGrade: String(classGrade || 'Grade 11-A').trim(),
    dueDate: String(dueDate),
    sheetsSaved: Number(sheetsSaved) || SHEETS_PER_SUBMISSION,
    createdBy: req.user!.name,
    createdAt: new Date().toISOString()
  };
  db.addAssignment(assignment);
  db.logActivity('Homework Set', `"${assignment.title}" set for ${assignment.classGrade}, due ${assignment.dueDate}.`, 'fa-solid fa-list-check text-blue-600 bg-blue-50');
  res.status(201).json({ success: true, assignment });
});

// Discussion forum
app.get('/api/forum', requireAuth, (_req: Request, res: Response) => {
  res.json({ threads: db.getForum() });
});

app.post('/api/forum', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  const title = String(req.body.title || '').trim().slice(0, 200);
  const content = String(req.body.content || '').trim().slice(0, 5000);
  if (!title || !content) {
    res.status(400).json({ error: 'A title and a message are required' });
    return;
  }
  const thread: ForumThread = {
    id: newId('thr'), title, content,
    subject: String(req.body.subject || 'General Studies').trim().slice(0, 60),
    author: req.user!.name, authorRole: req.user!.roleLabel,
    createdAt: new Date().toISOString(), replies: []
  };
  db.addThread(thread);
  res.status(201).json({ thread });
});

app.post('/api/forum/:id/replies', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  const content = String(req.body.content || '').trim().slice(0, 5000);
  if (!content) {
    res.status(400).json({ error: 'Write a reply first' });
    return;
  }
  const thread = db.addReply(req.params.id, {
    id: newId('rep'), content, author: req.user!.name, authorRole: req.user!.roleLabel,
    createdAt: new Date().toISOString()
  });
  if (!thread) {
    res.status(404).json({ error: 'Discussion not found' });
    return;
  }
  res.status(201).json({ thread });
});

// Writing Pad: typed notes, private to the person signed in
const MAX_NOTE_LENGTH = 50_000;
const MAX_NOTES = 500;

/** Reads the editable part of a note from a request, or returns why it cannot be saved. */
function readNote(body: Record<string, unknown>): Pick<NoteRecord, 'title' | 'subject' | 'language' | 'body'> | string {
  const text = String(body.body ?? '');
  if (text.length > MAX_NOTE_LENGTH) return `A note can hold ${MAX_NOTE_LENGTH.toLocaleString('en-US')} characters. Continue in a new note.`;
  return {
    title: String(body.title ?? '').trim().slice(0, 200),
    subject: String(body.subject || 'General').trim().slice(0, 60),
    language: body.language === 'te' || body.language === 'hi' ? body.language : 'en',
    body: text
  };
}

app.get('/api/notes', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ notes: db.getNotes(req.user!.id) });
});

app.post('/api/notes', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  const fields = readNote(req.body);
  if (typeof fields === 'string') {
    res.status(400).json({ error: fields });
    return;
  }
  if (db.getNotes(req.user!.id).length >= MAX_NOTES) {
    res.status(409).json({ error: `You have ${MAX_NOTES} notes. Delete one you no longer need first.` });
    return;
  }
  const now = new Date().toISOString();
  const note: NoteRecord = { id: newId('note'), userId: req.user!.id, ...fields, createdAt: now, updatedAt: now };
  db.saveNote(note);
  res.status(201).json({ note });
});

app.put('/api/notes/:id', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  const existing = db.getNotes(req.user!.id).find((n) => n.id === req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Note not found' });
    return;
  }
  // The same note may be open on two devices: never overwrite text the sender has not seen.
  if (req.body.baseUpdatedAt !== existing.updatedAt) {
    res.status(409).json({ error: 'This note was changed on another device.' });
    return;
  }
  const fields = readNote(req.body);
  if (typeof fields === 'string') {
    res.status(400).json({ error: fields });
    return;
  }
  const note: NoteRecord = { ...existing, ...fields, updatedAt: new Date().toISOString() };
  db.saveNote(note);
  res.json({ note });
});

app.delete('/api/notes/:id', requireAuth, (req: AuthenticatedRequest, res: Response): void => {
  if (!db.removeNote(req.user!.id, req.params.id)) {
    res.status(404).json({ error: 'Note not found' });
    return;
  }
  res.json({ success: true });
});

// Class timetable: everyone reads it, administrators change it
app.get('/api/schedule', requireAuth, (_req: Request, res: Response) => {
  res.json({ schedule: db.getSchedule() });
});

app.put('/api/schedule', requireAdmin, (req: Request, res: Response): void => {
  const { schedule } = req.body;
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const valid = schedule === null || (typeof schedule === 'object' && days.every(
    (d) => Array.isArray(schedule[d]) && schedule[d].every((p: SchedulePeriod) => p && typeof p.subject === 'string' && typeof p.start === 'string')
  ));
  if (!valid) {
    res.status(400).json({ error: 'The timetable must list periods for Monday to Saturday' });
    return;
  }
  db.setSchedule(schedule);
  db.logActivity(schedule ? 'Timetable Updated' : 'Timetable Reset', schedule ? 'Class timetable changes published.' : 'Class timetable restored to the default.', 'fa-solid fa-calendar text-blue-600 bg-blue-50');
  res.json({ success: true });
});

// Announcements
/** Notices this person should see. Administrators see every audience. */
function announcementsFor(role: string) {
  const hidden = { student: 'Faculty Only', teacher: 'Students Only' }[role];
  return db.getAnnouncements().filter((a) => a.audience !== hidden);
}

app.get('/api/admin/announcements', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const announcements = announcementsFor(req.user!.role);
  res.json({ announcements, total: announcements.length });
});

app.post('/api/admin/announcements', requireAdmin, (req: Request, res: Response): void => {
  const { title, audience, priority, content } = req.body;
  if (!title || !content) {
    res.status(400).json({ error: 'Title and content are required' });
    return;
  }
  const newAnn: AdminAnnouncementRecord = {
    id: newId('ann'),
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

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Unknown API endpoint' });
});

// Malformed or oversized bodies should reach the client as JSON, not an HTML stack trace.
app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status === 413 ? 'Documents must be 15MB or smaller.' : status < 500 ? 'The request could not be read.' : 'Something went wrong on the server.' });
});

// Vite dev middleware or static serving in production
async function startServer() {
  const server = http.createServer(app);

  // Initialize MySQL pool or fallback gracefully
  await initMySqlConnection();

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        // Hot reload shares this server's port, so two copies of the app can run side by side.
        ...(process.env.DISABLE_HMR === 'true' ? {} : { hmr: { server } })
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

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`EcoEd Paperless server running at http://localhost:${PORT}`);
  });

  // Graceful shutdown handling
  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, initiating graceful shutdown...`);
    server.close(() => {
      console.log('HTTP server closed, persistent database state flushed.');
      process.exit(0);
    });
    // Browsers hold keep-alive connections open, which would otherwise block the exit.
    server.closeAllConnections();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
