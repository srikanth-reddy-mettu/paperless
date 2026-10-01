export type UserRole = 'student' | 'educator' | 'admin' | 'parent';

export type AuthMethod = 'credentials' | 'otp' | 'badge';

export interface CampusInfo {
  id: string;
  name: string;
  code: string;
  location: string;
  enrolledStudents: number;
  totalPaperSavedSheets: number;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  identifier: string; // e.g. STU-2026-8819
  role: UserRole;
  title: string;
  department: string;
  campusId: string;
  campusName: string;
  avatarUrl?: string;
  paperSavedPersonal: number; // sheets
  treesSavedPersonal: number;
  unsubmittedAssignments?: number;
  pendingDigitalSignatures?: number;
}

export interface PaperlessSubmission {
  id: string;
  title: string;
  course: string;
  studentName: string;
  timestamp: string;
  sheetsSaved: number;
  hash: string;
  status: 'verified' | 'grading' | 'approved';
}

export interface PendingDocument {
  id: string;
  title: string;
  documentType: string;
  deadline: string;
  pagesEliminated: number;
  requiresSignature: boolean;
  status: 'pending' | 'signed';
}
