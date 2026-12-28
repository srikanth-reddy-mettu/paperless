import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';
import XLSX from 'xlsx';

const xlsx = (XLSX as any).default || XLSX;

export interface AdminUserRecord {
  id: string;
  name: string;
  role: 'student' | 'teacher' | 'admin';
  roleLabel: string;
  dept: string;
  email: string;
  passwordHash?: string;
  allocatedPassword?: string;
  status: 'Active' | 'Pending' | 'Suspended';
  joined: string;
}

export interface AdminExamRecord {
  id: string;
  title: string;
  subject: string;
  classGrade: string;
  date: string;
  time: string;
  duration: number;
  status: 'Scheduled' | 'Published' | 'Completed';
  totalMarks: number;
  passingMarks: number;
  pdfUrl?: string;
  pdfName?: string;
  createdAt: string;
}

export interface AdminAnnouncementRecord {
  id: string;
  title: string;
  audience: string;
  priority: 'Normal' | 'High';
  date: string;
  content: string;
}

export interface AdminActivityRecord {
  id: string;
  timestamp: string;
  timeAgo: string;
  title: string;
  desc: string;
  icon: string;
}

export interface AdminAttendanceRecord {
  id: string;
  studentId: string;
  studentName: string;
  classGrade: string;
  date: string; // YYYY-MM-DD
  status: 'Present' | 'Late' | 'Absent';
  time: string;
  verifier: string;
}

export interface AdminSubmissionRecord {
  id: string;
  studentId: string;
  studentName: string;
  assignmentTitle: string;
  subject: string;
  submittedAt: string;
  status: 'Pending' | 'Graded' | 'Late';
  score?: number | null;
  feedback?: string;
  fileUrl?: string;
  /** Set when the submission is an exam answer sheet. */
  examId?: string;
  answerText?: string;
  /** ISO timestamp used for sorting and trends; submittedAt is display text. */
  createdAt?: string;
}

export interface AssignmentRecord {
  id: string;
  title: string;
  subject: string;
  classGrade: string;
  dueDate: string; // YYYY-MM-DD
  sheetsSaved: number;
  createdBy: string;
  createdAt: string;
}

export interface ForumReply {
  id: string;
  author: string;
  authorRole: string;
  content: string;
  createdAt: string;
}

export interface ForumThread extends ForumReply {
  title: string;
  subject: string;
  replies: ForumReply[];
}

/** A typed note from the Writing Pad, private to the person who wrote it. */
export interface NoteRecord {
  id: string;
  userId: string;
  title: string;
  subject: string;
  language: 'en' | 'te' | 'hi';
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface SchedulePeriod {
  id: number;
  type: string;
  start: string;
  end: string;
  duration: string;
  subject: string;
  icon: string;
  teacher: string;
  room: string;
  note: string;
}

export type WeeklySchedule = Record<string, SchedulePeriod[]>;

export interface HandoutRecord {
  id: string;
  title: string;
  subject: string;
  classGrade: string;
  fileUrl?: string;
  date: string;
  status: string;
}

export interface UserSession {
  token: string;
  userId: string;
  role: 'student' | 'teacher' | 'admin';
  createdAt: string;
  expiresAt: string;
}

export interface UploadedFileRecord {
  id: string;
  originalName: string;
  storedFilename: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  uploadedBy?: string;
}

export interface DatabaseSchema {
  users: AdminUserRecord[];
  exams: AdminExamRecord[];
  announcements: AdminAnnouncementRecord[];
  attendance: AdminAttendanceRecord[];
  submissions: AdminSubmissionRecord[];
  handouts: HandoutRecord[];
  activities: AdminActivityRecord[];
  sessions: UserSession[];
  files: UploadedFileRecord[];
  assignments: AssignmentRecord[];
  forum: ForumThread[];
  notes: NoteRecord[];
  /** null until an administrator customises the default timetable. */
  schedule: WeeklySchedule | null;
}

// ECOED_DATA_DIR lets tests and deployments keep records outside the source tree.
const DATA_DIR = path.resolve(process.env.ECOED_DATA_DIR || path.join(process.cwd(), 'data'));
const DB_FILE = path.resolve(DATA_DIR, 'database.json');
// Live login tokens. Kept apart from database.json, and git-ignored, so they are never committed.
const SESSIONS_FILE = path.resolve(DATA_DIR, 'sessions.json');
const USERS_EXCEL_FILE = path.resolve(DATA_DIR, 'users.xlsx');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

// Ensure directories exist
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// ============================================================================
// EXCEL SHEET USER MANAGEMENT STORAGE ENGINE (AUTHORITATIVE EXCEL SPREADSHEET)
// ============================================================================
export function loadUsersFromExcel(): AdminUserRecord[] {
  try {
    if (fs.existsSync(USERS_EXCEL_FILE)) {
      const workbook = xlsx.readFile(USERS_EXCEL_FILE);
      const sheetName = workbook.SheetNames[0];
      if (sheetName) {
        const worksheet = workbook.Sheets[sheetName];
        const rows: any[] = xlsx.utils.sheet_to_json(worksheet);
        if (Array.isArray(rows) && rows.length > 0) {
          const records: AdminUserRecord[] = [];
          const seen = new Set<string>();

          for (const row of rows) {
            const id = String(row.ID || row.id || row['User ID'] || '').trim();
            const name = String(row.Name || row.name || '').trim();
            const email = String(
              row.Gmail_or_Email || row.Gmail || row.gmail || row.email || row.Email || ''
            ).trim().toLowerCase();

            if (!id || !name || !email) continue;
            const dedupeKey = `${id.toUpperCase()}_${email}`;
            if (seen.has(dedupeKey)) continue;
            seen.add(dedupeKey);

            const rawRole = String(row.Role || row.role || 'student').trim().toLowerCase();
            const role: 'student' | 'teacher' | 'admin' =
              rawRole === 'admin'
                ? 'admin'
                : rawRole === 'teacher' || rawRole === 'faculty'
                ? 'teacher'
                : 'student';

            const roleLabels: Record<string, string> = {
              student: 'Student',
              teacher: 'Faculty',
              admin: 'Administrator'
            };
            const roleLabel = String(
              row.RoleLabel || row.roleLabel || roleLabels[role] || 'Student'
            ).trim();

            const dept = String(row.Department || row.dept || row.Class || 'General').trim();
            const allocatedPassword = String(
              row.Allocated_Password ||
              row.AllocatedPassword ||
              row.Password ||
              row.password ||
              row.allocatedPassword ||
              'Paperless2026!'
            ).trim();

            const status = (String(row.Status || row.status || 'Active').trim() as
              | 'Active'
              | 'Pending'
              | 'Suspended') || 'Active';
            const joined = String(row.Joined || row.joined || 'Sep 2025').trim();

            records.push({
              id,
              name,
              role,
              roleLabel,
              dept,
              email,
              allocatedPassword,
              status,
              joined
            });
          }

          if (records.length > 0) {
            return records;
          }
        }
      }
    }
  } catch (err) {
    console.error('[Excel Storage] Error loading users from users.xlsx:', err);
  }
  return [];
}

// Identifies the version of users.xlsx held in memory, so the workbook is only
// parsed again when somebody has actually edited it.
let excelStamp = '';

function readExcelStamp(): string {
  try {
    const { mtimeMs, size } = fs.statSync(USERS_EXCEL_FILE);
    return `${mtimeMs}:${size}`;
  } catch {
    return '';
  }
}

export function saveUsersToExcel(users: AdminUserRecord[]): void {
  try {
    const rows = users.map((u) => ({
      ID: u.id,
      Name: u.name,
      Role: u.role,
      RoleLabel: u.roleLabel,
      Department: u.dept,
      Gmail_or_Email: u.email,
      Allocated_Password: u.allocatedPassword || 'Paperless2026!',
      Status: u.status,
      Joined: u.joined
    }));

    const worksheet = xlsx.utils.json_to_sheet(rows);
    worksheet['!cols'] = [
      { wch: 16 }, // ID
      { wch: 22 }, // Name
      { wch: 12 }, // Role
      { wch: 16 }, // RoleLabel
      { wch: 32 }, // Department
      { wch: 32 }, // Gmail_or_Email
      { wch: 24 }, // Allocated_Password
      { wch: 12 }, // Status
      { wch: 14 }  // Joined
    ];

    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(workbook, worksheet, 'User Management');
    xlsx.writeFile(workbook, USERS_EXCEL_FILE);
    excelStamp = readExcelStamp();
  } catch (err) {
    console.error('[Excel Storage] Error saving users to users.xlsx:', err);
  }
}

// ============================================================================
// MYSQL DATABASE CONNECTION POOL WITH GRACEFUL FALLBACK (REQUIREMENT #3 & #13)
// ============================================================================
let mysqlPool: mysql.Pool | null = null;
let isMySqlConnected = false;

export async function initMySqlConnection(): Promise<boolean> {
  const host = process.env.DB_HOST;
  const user = process.env.DB_USERNAME;
  const database = process.env.DB_DATABASE;
  const password = process.env.DB_PASSWORD || '';
  const port = Number(process.env.DB_PORT) || 3306;

  if (!host || !user || !database) {
    console.log('[Database] MySQL environment variables not fully configured. Using verified high-integrity file ledger.');
    return false;
  }

  try {
    mysqlPool = mysql.createPool({
      host,
      port,
      user,
      password,
      database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      connectTimeout: 5000
    });

    const conn = await mysqlPool.getConnection();
    await conn.ping();
    conn.release();

    isMySqlConnected = true;
    console.log(`[Database] Successfully connected to MySQL database: ${database} on ${host}:${port}`);
    return true;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.warn(`[Database] MySQL connection failed (${errorMsg}). Gracefully falling back to persistent storage.`);
    isMySqlConnected = false;
    mysqlPool = null;
    return false;
  }
}

export function getDatabaseStatus() {
  return {
    isMySqlConnected,
    mode: isMySqlConnected ? 'MySQL reachable (records stored in JSON ledger)' : 'JSON ledger (atomic writes)',
    poolActive: !!mysqlPool
  };
}

// ============================================================================
// ATOMIC FILE STORAGE ENGINE WITH STRICT DUPLICATE PREVENTION (REQUIREMENT #4)
// ============================================================================
/** Reads saved sessions, or the ones older versions kept in database.json if there is no sessions file yet. */
function loadSessions(legacy: UserSession[]): UserSession[] {
  if (!fs.existsSync(SESSIONS_FILE)) return legacy;
  try {
    const parsed = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Failed to load sessions.json; users will need to sign in again:', err);
    return [];
  }
}

function loadDatabase(): DatabaseSchema {
  let initialUsers: AdminUserRecord[] = [];
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      initialUsers = parsed.users || [];
      const dbData = sanitizeAndDeduplicate({
        users: initialUsers,
        exams: parsed.exams || [],
        announcements: parsed.announcements || [],
        attendance: parsed.attendance || [],
        submissions: parsed.submissions || [],
        handouts: parsed.handouts || [],
        activities: parsed.activities || [],
        sessions: loadSessions(parsed.sessions || []),
        files: parsed.files || [],
        assignments: parsed.assignments || [],
        forum: parsed.forum || [],
        notes: parsed.notes || [],
        schedule: parsed.schedule || null
      });

      // Synchronize with authoritative Excel spreadsheet users.xlsx
      if (fs.existsSync(USERS_EXCEL_FILE)) {
        excelStamp = readExcelStamp();
        const excelUsers = loadUsersFromExcel();
        if (excelUsers.length > 0) {
          dbData.users = excelUsers;
        } else {
          saveUsersToExcel(dbData.users);
        }
      } else {
        // Bootstrap initial Excel sheet with default users and allocated passwords
        const defaultUsersWithPass = dbData.users.map((u) => ({
          ...u,
          allocatedPassword: u.allocatedPassword || 'Paperless2026!',
          passwordHash: u.passwordHash || bcrypt.hashSync('Paperless2026!', 10)
        }));
        
        // Also ensure user's Gmail is available
        const hasGmail = defaultUsersWithPass.some((u) => u.email === 'mettu9752@gmail.com');
        if (!hasGmail) {
          defaultUsersWithPass.push({
            id: 'STU-2026-9752',
            name: 'Srikanth Reddy (Gmail)',
            role: 'student',
            roleLabel: 'Student',
            dept: 'Grade 11-A (Computer Science)',
            email: 'mettu9752@gmail.com',
            allocatedPassword: 'Paperless2026!',
            passwordHash: bcrypt.hashSync('Paperless2026!', 10),
            status: 'Active',
            joined: 'Sep 2025'
          });
        }

        dbData.users = defaultUsersWithPass;
        saveUsersToExcel(dbData.users);
      }

      return dbData;
    }
  } catch (err) {
    console.error('Failed to load database.json:', err);
  }

  const fallbackData: DatabaseSchema = {
    users: [],
    exams: [],
    announcements: [],
    attendance: [],
    submissions: [],
    handouts: [],
    activities: [],
    sessions: loadSessions([]),
    files: [],
    assignments: [],
    forum: [],
    notes: [],
    schedule: null
  };

  if (fs.existsSync(USERS_EXCEL_FILE)) {
    fallbackData.users = loadUsersFromExcel();
  }
  return fallbackData;
}

// Deduplicate existing records on load
function sanitizeAndDeduplicate(data: DatabaseSchema): DatabaseSchema {
  // Deduplicate users by ID and email
  const seenUserIds = new Set<string>();
  const seenUserEmails = new Set<string>();
  const uniqueUsers: AdminUserRecord[] = [];

  for (const user of data.users) {
    const idKey = user.id.trim().toUpperCase();
    const emailKey = user.email.trim().toLowerCase();
    if (!seenUserIds.has(idKey) && !seenUserEmails.has(emailKey)) {
      seenUserIds.add(idKey);
      seenUserEmails.add(emailKey);
      if (!user.allocatedPassword) {
        user.allocatedPassword = 'Paperless2026!';
      }
      if (!user.passwordHash) {
        user.passwordHash = bcrypt.hashSync(user.allocatedPassword, 10);
      }
      uniqueUsers.push(user);
    }
  }

  // Deduplicate attendance: (studentId + date)
  const seenAttendance = new Set<string>();
  const uniqueAttendance: AdminAttendanceRecord[] = [];
  for (const att of data.attendance) {
    const key = `${att.studentId.trim().toUpperCase()}_${att.date}`;
    if (!seenAttendance.has(key)) {
      seenAttendance.add(key);
      uniqueAttendance.push(att);
    }
  }

  // Deduplicate submissions: (studentId + assignmentTitle)
  const seenSubmissions = new Set<string>();
  const uniqueSubmissions: AdminSubmissionRecord[] = [];
  for (const sub of data.submissions) {
    const key = `${sub.studentId.trim().toUpperCase()}_${sub.assignmentTitle.trim().toLowerCase()}`;
    if (!seenSubmissions.has(key)) {
      seenSubmissions.add(key);
      uniqueSubmissions.push(sub);
    }
  }

  return {
    ...data,
    users: uniqueUsers,
    attendance: uniqueAttendance,
    submissions: uniqueSubmissions
  };
}

let currentDb: DatabaseSchema = loadDatabase();

function writeJsonAtomically(file: string, value: unknown): void {
  const tempFile = `${file}.tmp.${Date.now()}`;
  fs.writeFileSync(tempFile, JSON.stringify(value, null, 2), 'utf-8');
  fs.renameSync(tempFile, file);
}

export function saveDatabase(): void {
  try {
    writeJsonAtomically(SESSIONS_FILE, currentDb.sessions);
    writeJsonAtomically(DB_FILE, { ...currentDb, sessions: [] });
  } catch (err) {
    console.error('Failed to atomically persist database to disk:', err);
  }
}

/** Persists an account change to both the ledger and the authoritative workbook. */
function saveUsers(): void {
  saveUsersToExcel(currentDb.users);
  saveDatabase();
}

function timeAgo(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(minutes) || minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
}

export const db = {
  get data(): DatabaseSchema {
    return currentDb;
  },

  getUsersExcelPath(): string {
    return USERS_EXCEL_FILE;
  },

  saveUsersExcel(): void {
    saveUsersToExcel(currentDb.users);
  },

  reloadUsersFromExcel(): AdminUserRecord[] {
    const excelUsers = loadUsersFromExcel();
    if (excelUsers.length > 0) {
      currentDb.users = excelUsers;
      saveDatabase();
    }
    return currentDb.users;
  },

  // ================= USERS & AUTH =================
  getUsers(): AdminUserRecord[] {
    // Sync with Excel only when it was modified externally
    const stamp = readExcelStamp();
    if (stamp && stamp !== excelStamp) {
      const excelUsers = loadUsersFromExcel();
      if (excelUsers.length > 0) {
        currentDb.users = excelUsers;
        excelStamp = stamp;
      }
    }
    return currentDb.users;
  },
  getUserById(id: string): AdminUserRecord | undefined {
    this.getUsers();
    return currentDb.users.find((u) => u.id.trim().toUpperCase() === id.trim().toUpperCase());
  },
  getUserByEmail(email: string): AdminUserRecord | undefined {
    this.getUsers();
    const clean = email.trim().toLowerCase();
    return currentDb.users.find((u) => u.email.trim().toLowerCase() === clean);
  },
  addUser(user: AdminUserRecord, rawPassword?: string): { success: boolean; error?: string } {
    this.getUsers();
    const idKey = user.id.trim().toUpperCase();
    const emailKey = user.email.trim().toLowerCase();

    // Prevent duplicate ID or email
    if (currentDb.users.some((u) => u.id.trim().toUpperCase() === idKey)) {
      return { success: false, error: `User ID "${user.id}" already exists in the institutional registry.` };
    }
    if (currentDb.users.some((u) => u.email.trim().toLowerCase() === emailKey)) {
      return { success: false, error: `Email/Gmail "${user.email}" is already registered in the Excel sheet.` };
    }

    const assignedPassword = (rawPassword && rawPassword.trim()) ? rawPassword.trim() : 'Paperless2026!';
    user.allocatedPassword = assignedPassword;
    user.passwordHash = bcrypt.hashSync(assignedPassword, 10);

    currentDb.users.unshift(user);
    saveUsers();
    return { success: true };
  },
  verifyPassword(user: AdminUserRecord, plainPassword: string): boolean {
    const inputPassword = String(plainPassword || '').trim();
    if (!inputPassword) return false;

    // Strict check: Must match the password allocated in Admin Access (stored in users.xlsx)
    if (user.allocatedPassword) {
      return user.allocatedPassword.trim() === inputPassword;
    }

    if (user.passwordHash) {
      return bcrypt.compareSync(inputPassword, user.passwordHash);
    }

    return false;
  },
  updateUserPassword(userId: string, newPlainPassword: string): boolean {
    const user = this.getUserById(userId) || this.getUserByEmail(userId);
    if (!user) return false;
    const cleanPass = String(newPlainPassword).trim();
    user.allocatedPassword = cleanPass;
    user.passwordHash = bcrypt.hashSync(cleanPass, 10);
    // A new password signs the user out everywhere.
    currentDb.sessions = currentDb.sessions.filter((s) => s.userId !== user.id);
    saveUsers();
    return true;
  },
  removeUser(id: string): boolean {
    const idx = currentDb.users.findIndex((u) => u.id.trim().toUpperCase() === id.trim().toUpperCase());
    if (idx !== -1) {
      const [removed] = currentDb.users.splice(idx, 1);
      currentDb.sessions = currentDb.sessions.filter((s) => s.userId !== removed.id);
      // Notes are private, so they must not pass to whoever is given this ID next.
      currentDb.notes = currentDb.notes.filter((n) => n.userId !== removed.id);
      saveUsers();
      return true;
    }
    return false;
  },

  // ================= EXAMS =================
  getExams(): AdminExamRecord[] {
    return currentDb.exams;
  },
  getExamById(id: string): AdminExamRecord | undefined {
    return currentDb.exams.find((e) => e.id === id);
  },
  addExam(exam: AdminExamRecord): { success: boolean; error?: string } {
    // Prevent duplicate exam on same subject and class on same date
    const isDuplicate = currentDb.exams.some(
      (e) => e.subject.toLowerCase() === exam.subject.toLowerCase() &&
             e.classGrade.toLowerCase() === exam.classGrade.toLowerCase() &&
             e.date === exam.date &&
             e.title.toLowerCase() === exam.title.toLowerCase()
    );
    if (isDuplicate) {
      return { success: false, error: 'An assessment for this subject and date has already been registered.' };
    }
    currentDb.exams.unshift(exam);
    saveDatabase();
    return { success: true };
  },
  updateExamStatus(id: string, status: 'Scheduled' | 'Published' | 'Completed'): AdminExamRecord | undefined {
    const exam = currentDb.exams.find((e) => e.id === id);
    if (exam) {
      exam.status = status;
      saveDatabase();
    }
    return exam;
  },
  updateExamPdf(id: string, pdfUrl?: string, pdfName?: string): AdminExamRecord | undefined {
    const exam = currentDb.exams.find((e) => e.id === id);
    if (exam) {
      exam.pdfUrl = pdfUrl;
      exam.pdfName = pdfName;
      saveDatabase();
    }
    return exam;
  },
  saveDatabase(): void {
    saveDatabase();
  },
  removeExam(id: string): boolean {
    const idx = currentDb.exams.findIndex((e) => e.id === id);
    if (idx !== -1) {
      currentDb.exams.splice(idx, 1);
      saveDatabase();
      return true;
    }
    return false;
  },

  // ================= ATTENDANCE (DUPLICATE PREVENTED) =================
  getAttendance(): AdminAttendanceRecord[] {
    return currentDb.attendance;
  },
  recordAttendance(record: AdminAttendanceRecord): void {
    const key = `${record.studentId.trim().toUpperCase()}_${record.date}`;
    const existingIndex = currentDb.attendance.findIndex(
      (a) => `${a.studentId.trim().toUpperCase()}_${a.date}` === key
    );

    if (existingIndex !== -1) {
      // Update in place rather than create duplicate
      currentDb.attendance[existingIndex] = {
        ...currentDb.attendance[existingIndex],
        status: record.status,
        time: record.time,
        verifier: record.verifier
      };
    } else {
      currentDb.attendance.unshift(record);
    }
    saveDatabase();
  },
  addAttendanceBatch(records: AdminAttendanceRecord[]): void {
    for (const r of records) {
      this.recordAttendance(r);
    }
  },

  // ================= SUBMISSIONS & ASSIGNMENTS =================
  getSubmissions(): AdminSubmissionRecord[] {
    return currentDb.submissions;
  },
  addSubmission(sub: AdminSubmissionRecord): { success: boolean; updated: boolean } {
    const key = `${sub.studentId.trim().toUpperCase()}_${sub.assignmentTitle.trim().toLowerCase()}`;
    const existingIndex = currentDb.submissions.findIndex(
      (s) => `${s.studentId.trim().toUpperCase()}_${s.assignmentTitle.trim().toLowerCase()}` === key
    );

    if (existingIndex !== -1) {
      // Update existing submission with new submission file/date
      currentDb.submissions[existingIndex] = {
        ...currentDb.submissions[existingIndex],
        submittedAt: sub.submittedAt,
        createdAt: sub.createdAt,
        fileUrl: sub.fileUrl || currentDb.submissions[existingIndex].fileUrl,
        answerText: sub.answerText || currentDb.submissions[existingIndex].answerText,
        status: 'Pending',
        score: null
      };
      saveDatabase();
      return { success: true, updated: true };
    }

    currentDb.submissions.unshift(sub);
    saveDatabase();
    return { success: true, updated: false };
  },
  gradeSubmission(id: string, score: number, feedback?: string): AdminSubmissionRecord | undefined {
    const sub = currentDb.submissions.find((s) => s.id === id);
    if (sub) {
      sub.score = score;
      sub.status = 'Graded';
      if (feedback) sub.feedback = feedback;
      saveDatabase();
    }
    return sub;
  },

  // ================= HOMEWORK, FORUM & TIMETABLE =================
  getAssignments(): AssignmentRecord[] {
    return currentDb.assignments;
  },
  addAssignment(assignment: AssignmentRecord): void {
    currentDb.assignments.unshift(assignment);
    saveDatabase();
  },
  getForum(): ForumThread[] {
    return currentDb.forum;
  },
  addThread(thread: ForumThread): void {
    currentDb.forum.unshift(thread);
    saveDatabase();
  },
  addReply(threadId: string, reply: ForumReply): ForumThread | undefined {
    const thread = currentDb.forum.find((t) => t.id === threadId);
    if (thread) {
      thread.replies.push(reply);
      saveDatabase();
    }
    return thread;
  },
  getNotes(userId: string): NoteRecord[] {
    return currentDb.notes.filter((n) => n.userId === userId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },
  /** Adds a note, or replaces the one with the same id. */
  saveNote(note: NoteRecord): void {
    currentDb.notes = [note, ...currentDb.notes.filter((n) => n.id !== note.id)];
    saveDatabase();
  },
  removeNote(userId: string, id: string): boolean {
    const kept = currentDb.notes.filter((n) => n.id !== id || n.userId !== userId);
    if (kept.length === currentDb.notes.length) return false;
    currentDb.notes = kept;
    saveDatabase();
    return true;
  },
  getSchedule(): WeeklySchedule | null {
    return currentDb.schedule;
  },
  setSchedule(schedule: WeeklySchedule | null): void {
    currentDb.schedule = schedule;
    saveDatabase();
  },

  // ================= ZERO-PAPER HANDOUTS =================
  getHandouts(): HandoutRecord[] {
    return currentDb.handouts;
  },
  addHandout(handout: HandoutRecord): void {
    currentDb.handouts.unshift(handout);
    saveDatabase();
  },

  // ================= ANNOUNCEMENTS =================
  getAnnouncements(): AdminAnnouncementRecord[] {
    return currentDb.announcements;
  },
  addAnnouncement(ann: AdminAnnouncementRecord): void {
    currentDb.announcements.unshift(ann);
    saveDatabase();
  },
  removeAnnouncement(id: string): boolean {
    const idx = currentDb.announcements.findIndex((a) => a.id === id);
    if (idx !== -1) {
      currentDb.announcements.splice(idx, 1);
      saveDatabase();
      return true;
    }
    return false;
  },

  // ================= ACTIVITY & AUDIT LOGS =================
  getActivities(limit = 10): AdminActivityRecord[] {
    return currentDb.activities.slice(0, limit).map((a) => ({ ...a, timeAgo: timeAgo(a.timestamp) }));
  },
  logActivity(title: string, desc: string, icon = 'fa-solid fa-circle-check text-emerald-600 bg-emerald-50'): void {
    currentDb.activities.unshift({
      id: 'act_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      timestamp: new Date().toISOString(),
      timeAgo: 'Just now',
      title,
      desc,
      icon
    });
    if (currentDb.activities.length > 100) currentDb.activities.pop();
    saveDatabase();
  },

  // ================= SESSIONS & ACCESS CONTROL =================
  createSession(userId: string, role: 'student' | 'teacher' | 'admin'): UserSession {
    // Drop expired sessions, and keep each account to its five most recent devices.
    const live = currentDb.sessions.filter((s) => new Date(s.expiresAt).getTime() > Date.now());
    const own = live.filter((s) => s.userId === userId).slice(-4);
    currentDb.sessions = live.filter((s) => s.userId !== userId || own.includes(s));

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const session: UserSession = {
      token,
      userId,
      role,
      createdAt: new Date().toISOString(),
      expiresAt
    };
    currentDb.sessions.push(session);
    saveDatabase();
    return session;
  },
  validateSession(token: string): UserSession | null {
    if (!token) return null;
    const session = currentDb.sessions.find((s) => s.token === token);
    if (!session) return null;
    if (new Date(session.expiresAt).getTime() < Date.now()) {
      this.revokeSession(token);
      return null;
    }
    return session;
  },
  revokeSession(token: string): void {
    currentDb.sessions = currentDb.sessions.filter((s) => s.token !== token);
    saveDatabase();
  },

  // ================= FILES =================
  getUploadsDir(): string {
    return UPLOADS_DIR;
  },
  addFile(file: UploadedFileRecord): void {
    currentDb.files.unshift(file);
    saveDatabase();
  },
  getFiles(): UploadedFileRecord[] {
    return currentDb.files;
  }
};
