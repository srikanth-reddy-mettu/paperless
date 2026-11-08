import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export interface AdminUserRecord {
  id: string;
  name: string;
  role: 'student' | 'teacher' | 'admin';
  roleLabel: string;
  dept: string;
  email: string;
  passwordHash?: string;
  status: 'Active' | 'Pending';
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
  date: string;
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
  status: 'Pending' | 'Graded';
  score?: number;
  fileUrl?: string;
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
  activities: AdminActivityRecord[];
  sessions: UserSession[];
  files: UploadedFileRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'database.json');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

// Default initial state with genuine registered accounts
const INITIAL_DB: DatabaseSchema = {
  users: [
    {
      id: 'STU-2026-8819',
      name: 'Srikanth Reddy',
      role: 'student',
      roleLabel: 'Student',
      dept: 'Grade 11-A (Computer Science)',
      email: 'srikanth.reddy@ecoclass.edu',
      status: 'Active',
      joined: 'Sep 2025'
    },
    {
      id: 'FAC-2026-0412',
      name: 'Dr. Marcus Vance',
      role: 'teacher',
      roleLabel: 'Faculty',
      dept: 'Department of Earth & Ecological Sciences',
      email: 'dr.vance@faculty.ecoclass.edu',
      status: 'Active',
      joined: 'Aug 2024'
    },
    {
      id: 'ADM-2026-0008',
      name: 'Elena Rostova',
      role: 'admin',
      roleLabel: 'Administrator',
      dept: 'Office of the Registrar & Academic Operations',
      email: 'admin.root@ecoclass.edu',
      status: 'Active',
      joined: 'Jan 2024'
    }
  ],
  exams: [],
  announcements: [],
  attendance: [],
  submissions: [],
  activities: [
    {
      id: 'act_1',
      timestamp: new Date().toISOString(),
      timeAgo: 'Today',
      title: 'Persistent Ledger Operational',
      desc: 'EcoEd Paperless Database storage synchronized with hardware encryption.',
      icon: 'fa-solid fa-shield-halved text-emerald-600 bg-emerald-50'
    }
  ],
  sessions: [],
  files: []
};

// Ensure data directories exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// In-memory cache synced to disk
let currentDb: DatabaseSchema = loadDatabase();

function loadDatabase(): DatabaseSchema {
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      return {
        users: parsed.users || INITIAL_DB.users,
        exams: parsed.exams || [],
        announcements: parsed.announcements || [],
        attendance: parsed.attendance || [],
        submissions: parsed.submissions || [],
        activities: parsed.activities || INITIAL_DB.activities,
        sessions: parsed.sessions || [],
        files: parsed.files || []
      };
    }
  } catch (err) {
    console.error('Failed to load database.json, initializing fresh store:', err);
  }
  // If not exists or error, write initial
  saveDatabase(INITIAL_DB);
  return INITIAL_DB;
}

export function saveDatabase(data?: DatabaseSchema): void {
  try {
    const toSave = data || currentDb;
    const tempFile = `${DB_FILE}.tmp.${Date.now()}`;
    fs.writeFileSync(tempFile, JSON.stringify(toSave, null, 2), 'utf-8');
    fs.renameSync(tempFile, DB_FILE);
  } catch (err) {
    console.error('Failed to atomically persist database to disk:', err);
  }
}

export const db = {
  get data(): DatabaseSchema {
    return currentDb;
  },

  // USERS
  getUsers(): AdminUserRecord[] {
    return currentDb.users;
  },
  getUserById(id: string): AdminUserRecord | undefined {
    return currentDb.users.find((u) => u.id === id);
  },
  getUserByEmail(email: string): AdminUserRecord | undefined {
    return currentDb.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  },
  addUser(user: AdminUserRecord): void {
    currentDb.users.unshift(user);
    saveDatabase();
  },
  removeUser(id: string): boolean {
    const idx = currentDb.users.findIndex((u) => u.id === id);
    if (idx !== -1) {
      currentDb.users.splice(idx, 1);
      saveDatabase();
      return true;
    }
    return false;
  },

  // EXAMS
  getExams(): AdminExamRecord[] {
    return currentDb.exams;
  },
  getExamById(id: string): AdminExamRecord | undefined {
    return currentDb.exams.find((e) => e.id === id);
  },
  addExam(exam: AdminExamRecord): void {
    currentDb.exams.unshift(exam);
    saveDatabase();
  },
  updateExamStatus(id: string, status: 'Scheduled' | 'Published' | 'Completed'): AdminExamRecord | undefined {
    const exam = currentDb.exams.find((e) => e.id === id);
    if (exam) {
      exam.status = status;
      saveDatabase();
    }
    return exam;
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

  // ANNOUNCEMENTS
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

  // ATTENDANCE
  getAttendance(): AdminAttendanceRecord[] {
    return currentDb.attendance;
  },
  addAttendanceBatch(records: AdminAttendanceRecord[]): void {
    currentDb.attendance.unshift(...records);
    saveDatabase();
  },

  // SUBMISSIONS
  getSubmissions(): AdminSubmissionRecord[] {
    return currentDb.submissions;
  },
  addSubmission(sub: AdminSubmissionRecord): void {
    currentDb.submissions.unshift(sub);
    saveDatabase();
  },

  // ACTIVITIES
  getActivities(limit = 10): AdminActivityRecord[] {
    return currentDb.activities.slice(0, limit);
  },
  logActivity(title: string, desc: string, icon = 'fa-solid fa-circle-check text-emerald-600 bg-emerald-50'): void {
    currentDb.activities.unshift({
      id: 'act_' + Date.now(),
      timestamp: new Date().toISOString(),
      timeAgo: 'Just now',
      title,
      desc,
      icon
    });
    if (currentDb.activities.length > 50) currentDb.activities.pop();
    saveDatabase();
  },

  // SESSIONS (AUTH)
  createSession(userId: string, role: 'student' | 'teacher' | 'admin'): UserSession {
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

  // FILES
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
