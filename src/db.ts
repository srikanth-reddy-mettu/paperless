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
  /** Set when the submission answers homework from the assignments list. */
  assignmentId?: string;
  /** Handed in after the due date, or after the exam's time ran out. */
  late?: boolean;
  answerText?: string;
  /** ISO timestamp used for sorting and trends; submittedAt is display text. */
  createdAt?: string;
}

/** When a student opened an exam. The time limit is measured from here, not from the browser. */
export interface ExamAttempt {
  examId: string;
  studentId: string;
  startedAt: string;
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
  /** Notes typed straight into the portal, with or without a document. */
  body?: string;
  sharedBy?: string;
  createdAt?: string;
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
  attempts: ExamAttempt[];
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
// Refreshed at start-up and hourly, so there is a good copy to go back to if database.json is damaged.
const BACKUP_FILE = path.resolve(DATA_DIR, 'database.backup.json');
const USERS_EXCEL_FILE = path.resolve(DATA_DIR, 'users.xlsx');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

// Ensure directories exist
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

/** A change that could not be written to disk. It has been undone in memory, so the person can try again. */
export class SaveError extends Error {
  status = 503;
}

/** Writes beside the target and swaps it in. Virus scanners can hold a file briefly, so the swap is retried. */
function writeAtomically(file: string, content: string | Buffer): void {
  const tempFile = `${file}.tmp.${process.pid}`;
  try {
    fs.writeFileSync(tempFile, content);
    for (let attempt = 1; ; attempt++) {
      try {
        fs.renameSync(tempFile, file);
        return;
      } catch (err) {
        if (attempt === 5) throw err;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30 * attempt);
      }
    }
  } catch (err) {
    fs.rmSync(tempFile, { force: true });
    throw err;
  }
}

const hashPassword = (password: string): string => bcrypt.hashSync(password, 10);

// ============================================================================
// EXCEL SHEET USER MANAGEMENT STORAGE ENGINE (AUTHORITATIVE EXCEL SPREADSHEET)
// ============================================================================
// IDs whose password was typed into the workbook as plain text and has just been hashed.
let typedPasswords: string[] = [];

export function loadUsersFromExcel(): AdminUserRecord[] {
  typedPasswords = [];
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
            // An administrator may type a password into the sheet. It is hashed here and then blanked in the file.
            const typed = String(
              row.Allocated_Password || row.AllocatedPassword || row.Password || row.password || row.allocatedPassword || ''
            ).trim();
            const passwordHash = typed ? hashPassword(typed) : String(row.Password_Hash || '').trim() || undefined;
            if (typed) typedPasswords.push(id);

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
              passwordHash,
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
      Allocated_Password: '',
      Password_Hash: u.passwordHash || '',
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
      { wch: 24 }, // Allocated_Password: type a new password here to change it
      { wch: 64 }, // Password_Hash
      { wch: 12 }, // Status
      { wch: 14 }  // Joined
    ];

    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(workbook, worksheet, 'User Management');
    writeAtomically(USERS_EXCEL_FILE, xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' }));
    excelStamp = readExcelStamp();
  } catch (err) {
    console.error('[Excel Storage] Error saving users to users.xlsx:', err);
    throw new SaveError('The account list could not be saved. If data/users.xlsx is open in Excel, close it and try again.');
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

/** Stops the server instead of starting empty, which would overwrite the real records at the next save. */
function refuseToStart(problem: string): never {
  console.error(`
[Database] ${problem}
The server has not started, so nothing has been overwritten.
${fs.existsSync(BACKUP_FILE)
    ? `To go back to the last good copy, rename\n  ${BACKUP_FILE}\nto\n  ${DB_FILE}\nand start again. Keep the damaged file until you have checked the records.`
    : `Repair or restore ${DB_FILE}, then start again.`}
`);
  process.exit(1);
}

function loadDatabase(): DatabaseSchema {
  let parsed: Partial<DatabaseSchema> = {};
  if (fs.existsSync(DB_FILE)) {
    try {
      parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('unexpected contents');
    } catch (err) {
      refuseToStart(`database.json could not be read: ${err instanceof Error ? err.message : err}`);
    }
  } else if (fs.existsSync(BACKUP_FILE)) {
    refuseToStart('database.json is missing, although a backup of it exists.');
  }

  const data = sanitizeAndDeduplicate({
    users: parsed.users || [],
    exams: parsed.exams || [],
    announcements: parsed.announcements || [],
    attendance: parsed.attendance || [],
    submissions: parsed.submissions || [],
    handouts: parsed.handouts || [],
    activities: parsed.activities || [],
    sessions: loadSessions(parsed.sessions || []),
    files: parsed.files || [],
    assignments: parsed.assignments || [],
    attempts: parsed.attempts || [],
    forum: parsed.forum || [],
    notes: parsed.notes || [],
    schedule: parsed.schedule || null
  });

  // The workbook is the authority on accounts. An unreadable one is left alone, never replaced.
  if (fs.existsSync(USERS_EXCEL_FILE)) {
    const stamp = readExcelStamp();
    const excelUsers = loadUsersFromExcel();
    if (excelUsers.length > 0) {
      data.users = excelUsers;
      excelStamp = stamp;
    }
  }
  return data;
}

/** "Mathematics" and "Maths" are one subject, whichever form it was typed into. */
export function shortSubject(subject: string): string {
  const aliases: Record<string, string> = {
    mathematics: 'Maths', 'computer science': 'Computer', 'social studies': 'Social'
  };
  return aliases[subject.trim().toLowerCase()] || subject.trim();
}

/** Whether a piece of work has this title in this subject. Titles alone repeat: every subject has a "Chapter 1". */
export function isTitled(sub: AdminSubmissionRecord, title: string, subject: string): boolean {
  return sub.assignmentTitle.trim().toLowerCase() === title.trim().toLowerCase()
    && shortSubject(sub.subject).toLowerCase() === shortSubject(subject).toLowerCase();
}

/** Whether two submissions are one student's answer to the same task. */
function isSameWork(a: AdminSubmissionRecord, b: AdminSubmissionRecord): boolean {
  if (a.studentId.trim().toUpperCase() !== b.studentId.trim().toUpperCase()) return false;
  if (a.examId || b.examId) return a.examId === b.examId;
  if (a.assignmentId && b.assignmentId) return a.assignmentId === b.assignmentId;
  return isTitled(a, b.assignmentTitle, b.subject);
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
      // Older versions kept the password itself. Only its hash is kept now.
      const { allocatedPassword, ...account } = user as AdminUserRecord & { allocatedPassword?: string };
      if (allocatedPassword) account.passwordHash = hashPassword(allocatedPassword);
      uniqueUsers.push(account);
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

  const uniqueSubmissions: AdminSubmissionRecord[] = [];
  for (const sub of data.submissions) {
    if (!uniqueSubmissions.some((other) => isSameWork(other, sub))) uniqueSubmissions.push(sub);
  }

  return {
    ...data,
    users: uniqueUsers,
    attendance: uniqueAttendance,
    submissions: uniqueSubmissions
  };
}

let currentDb: DatabaseSchema = loadDatabase();
// The last state known to be on disk. A failed save goes back to it.
let savedState = JSON.stringify({ ...currentDb, sessions: [] }, null, 2);
// Goes up with every change, so the server can tell cheaply whether anybody has something new to see.
let revision = 1;
let lastBackup = 0;

function undoUnsaved(): void {
  currentDb = { ...JSON.parse(savedState), sessions: currentDb.sessions };
  excelStamp = '';
}

export function saveDatabase(): void {
  const text = JSON.stringify({ ...currentDb, sessions: [] }, null, 2);
  try {
    writeAtomically(DB_FILE, text);
  } catch (err) {
    console.error('Failed to save database.json:', err);
    undoUnsaved();
    throw new SaveError('Your change could not be saved, because the server could not write to its disk. Please try again.');
  }
  savedState = text;
  revision++;
  if (Date.now() - lastBackup > 60 * 60 * 1000) {
    lastBackup = Date.now();
    try {
      writeAtomically(BACKUP_FILE, text);
    } catch (err) {
      console.error('Failed to refresh the backup copy:', err);
    }
  }
}

/** Losing this file only means signing in again, so a failure is logged and nothing is undone. */
function saveSessions(): void {
  try {
    writeAtomically(SESSIONS_FILE, JSON.stringify(currentDb.sessions, null, 2));
  } catch (err) {
    console.error('Failed to save sessions.json:', err);
  }
}

/** Persists an account change to both the ledger and the authoritative workbook. */
function saveUsers(): void {
  try {
    saveUsersToExcel(currentDb.users);
  } catch (err) {
    undoUnsaved();
    throw err;
  }
  saveDatabase();
}

let lastBlanking = 0;

/** Replaces passwords typed into the workbook with their hashes. Retried while Excel has the file open. */
function blankTypedPasswords(): void {
  if (typedPasswords.length === 0 || Date.now() - lastBlanking < 15000) return;
  lastBlanking = Date.now();
  try {
    saveUsersToExcel(currentDb.users);
    typedPasswords = [];
  } catch {
    console.warn('[Excel Storage] users.xlsx still contains readable passwords. Close it in Excel so they can be hashed.');
  }
}

// Bring the files up to date with what was loaded: hashed passwords, sessions in their own file, a fresh backup.
blankTypedPasswords();
if (!fs.existsSync(USERS_EXCEL_FILE) && currentDb.users.length > 0) saveUsersToExcel(currentDb.users);
saveSessions();
saveDatabase();

function timeAgo(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(minutes) || minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
}

const UNKNOWN_ACCOUNT_HASH = hashPassword(crypto.randomBytes(16).toString('hex'));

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

  getRevision(): number {
    this.getUsers();
    return revision;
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
        revision++;
        // A new password signs the person out everywhere, just as it does in the admin console.
        if (typedPasswords.length > 0) {
          currentDb.sessions = currentDb.sessions.filter((s) => !typedPasswords.includes(s.userId));
          saveSessions();
          lastBlanking = 0;
        }
      }
    }
    blankTypedPasswords();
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
  addUser(user: AdminUserRecord, password: string): { success: boolean; error?: string } {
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

    // Marks and attendance are kept under the ID after an account is removed. A new person must not inherit them.
    const earlier = [...currentDb.submissions, ...currentDb.attendance].find((r) => r.studentId.trim().toUpperCase() === idKey);
    if (earlier && earlier.studentName.trim().toLowerCase() !== user.name.trim().toLowerCase()) {
      return { success: false, error: `ID "${user.id}" still has school records for ${earlier.studentName}. Choose a different ID.` };
    }

    user.passwordHash = hashPassword(password);

    currentDb.users.unshift(user);
    saveUsers();
    return { success: true };
  },
  /** Unknown accounts are checked too, so the time taken does not reveal which IDs exist. */
  async verifyPassword(user: AdminUserRecord | undefined, password: string): Promise<boolean> {
    const matches = await bcrypt.compare(password.trim(), user?.passwordHash || UNKNOWN_ACCOUNT_HASH);
    return matches && !!user?.passwordHash;
  },
  updateUserPassword(userId: string, newPassword: string): boolean {
    const user = this.getUserById(userId) || this.getUserByEmail(userId);
    if (!user) return false;
    user.passwordHash = hashPassword(newPassword);
    saveUsers();
    // A new password signs the user out everywhere.
    currentDb.sessions = currentDb.sessions.filter((s) => s.userId !== user.id);
    saveSessions();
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
      saveSessions();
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
  getAttempt(examId: string, studentId: string): ExamAttempt | undefined {
    return currentDb.attempts.find((a) => a.examId === examId && a.studentId === studentId);
  },
  /** Starts the clock the first time, and returns the same start time after that. */
  startAttempt(examId: string, studentId: string): ExamAttempt {
    const existing = this.getAttempt(examId, studentId);
    if (existing) return existing;
    const attempt: ExamAttempt = { examId, studentId, startedAt: new Date().toISOString() };
    currentDb.attempts.push(attempt);
    saveDatabase();
    return attempt;
  },
  removeExam(id: string): boolean {
    const idx = currentDb.exams.findIndex((e) => e.id === id);
    if (idx !== -1) {
      currentDb.exams.splice(idx, 1);
      currentDb.attempts = currentDb.attempts.filter((a) => a.examId !== id);
      saveDatabase();
      return true;
    }
    return false;
  },

  // ================= ATTENDANCE (DUPLICATE PREVENTED) =================
  getAttendance(): AdminAttendanceRecord[] {
    return currentDb.attendance;
  },
  /** One record per student per day: marking somebody again replaces the earlier mark. */
  addAttendanceBatch(records: AdminAttendanceRecord[]): void {
    const keyOf = (r: AdminAttendanceRecord) => `${r.studentId.trim().toUpperCase()}_${r.date}`;
    const positions = new Map(currentDb.attendance.map((r, i) => [keyOf(r), i]));
    const added = new Map<string, AdminAttendanceRecord>();
    for (const record of records) {
      const at = positions.get(keyOf(record));
      if (at === undefined) {
        added.set(keyOf(record), record);
      } else {
        const { status, time, verifier } = record;
        currentDb.attendance[at] = { ...currentDb.attendance[at], status, time, verifier };
      }
    }
    currentDb.attendance.unshift(...added.values());
    saveDatabase();
  },

  // ================= SUBMISSIONS & ASSIGNMENTS =================
  getSubmissions(): AdminSubmissionRecord[] {
    return currentDb.submissions;
  },
  /** Handing in again replaces ungraded work. Graded work and exams are final. */
  addSubmission(sub: AdminSubmissionRecord): { success: boolean; updated: boolean } {
    const at = currentDb.submissions.findIndex((s) => isSameWork(s, sub));
    const earlier = currentDb.submissions[at];
    if (earlier && (earlier.examId || earlier.status === 'Graded')) return { success: false, updated: false };
    if (earlier) {
      currentDb.submissions[at] = {
        ...earlier, ...sub, id: earlier.id,
        fileUrl: sub.fileUrl || earlier.fileUrl,
        answerText: sub.answerText || earlier.answerText
      };
    } else {
      currentDb.submissions.unshift(sub);
    }
    saveDatabase();
    return { success: true, updated: !!earlier };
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
  removeHandout(id: string): HandoutRecord | undefined {
    const removed = currentDb.handouts.find((h) => h.id === id);
    if (removed) {
      currentDb.handouts = currentDb.handouts.filter((h) => h !== removed);
      saveDatabase();
    }
    return removed;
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
    try {
      saveDatabase();
    } catch {
      // The change being logged is already saved, so a missing log line must not report it as failed.
    }
  },

  // ================= SESSIONS & ACCESS CONTROL =================
  /** Seven days on a remembered device, otherwise one school day. */
  createSession(userId: string, role: 'student' | 'teacher' | 'admin', remember: boolean): UserSession {
    // Drop expired sessions, and keep each account to its five most recent devices.
    const live = currentDb.sessions.filter((s) => new Date(s.expiresAt).getTime() > Date.now());
    const own = live.filter((s) => s.userId === userId).slice(-4);
    currentDb.sessions = live.filter((s) => s.userId !== userId || own.includes(s));

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + (remember ? 7 * 24 : 12) * 60 * 60 * 1000).toISOString();
    const session: UserSession = {
      token,
      userId,
      role,
      createdAt: new Date().toISOString(),
      expiresAt
    };
    currentDb.sessions.push(session);
    saveSessions();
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
    saveSessions();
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
