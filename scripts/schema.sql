-- ============================================================================
-- PAPERLESS EDUCATION MANAGEMENT SYSTEM (EcoEd / EcoClass)
-- Production MySQL Database Schema & Migrations
-- With Primary Keys, Foreign Keys, Indexes, and Strict Duplicate Prevention
-- ============================================================================

CREATE DATABASE IF NOT EXISTS paperless_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE paperless_db;

-- 1. USERS TABLE (Strict UNIQUE constraints on email and institutional ID)
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    role ENUM('student', 'teacher', 'admin') NOT NULL,
    role_label VARCHAR(64) NOT NULL,
    department VARCHAR(128) NOT NULL DEFAULT 'General',
    email VARCHAR(191) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    status ENUM('Active', 'Pending', 'Suspended') NOT NULL DEFAULT 'Active',
    joined VARCHAR(64) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_user_role (role),
    INDEX idx_user_dept (department)
) ENGINE=InnoDB;

-- 2. COURSES / SUBJECTS TABLE
CREATE TABLE IF NOT EXISTS courses (
    id VARCHAR(64) PRIMARY KEY,
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(128) NOT NULL,
    department VARCHAR(128) NOT NULL,
    teacher_id VARCHAR(64) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_course_dept (department)
) ENGINE=InnoDB;

-- 3. ENROLLMENTS (Duplicate enrollment prevention: UNIQUE student_id + course_id)
CREATE TABLE IF NOT EXISTS enrollments (
    id VARCHAR(64) PRIMARY KEY,
    student_id VARCHAR(64) NOT NULL,
    course_id VARCHAR(64) NOT NULL,
    enrolled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_student_course (student_id, course_id),
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 4. DIGITAL ASSIGNMENTS TABLE
CREATE TABLE IF NOT EXISTS assignments (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    subject VARCHAR(128) NOT NULL,
    class_grade VARCHAR(64) NOT NULL,
    description TEXT,
    due_date VARCHAR(64) NOT NULL,
    total_points INT NOT NULL DEFAULT 100,
    file_url VARCHAR(512) NULL,
    created_by VARCHAR(64) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_assignment_subject (subject),
    INDEX idx_assignment_class (class_grade)
) ENGINE=InnoDB;

-- 5. DIGITAL SUBMISSIONS (Duplicate submission prevention: UNIQUE assignment_id + student_id)
CREATE TABLE IF NOT EXISTS submissions (
    id VARCHAR(64) PRIMARY KEY,
    assignment_id VARCHAR(64) NOT NULL,
    student_id VARCHAR(64) NOT NULL,
    student_name VARCHAR(128) NOT NULL,
    assignment_title VARCHAR(255) NOT NULL,
    subject VARCHAR(128) NOT NULL,
    submitted_at VARCHAR(64) NOT NULL,
    status ENUM('Pending', 'Graded', 'Late') NOT NULL DEFAULT 'Pending',
    score INT NULL,
    feedback TEXT NULL,
    file_url VARCHAR(512) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_submission_student_assignment (assignment_id, student_id),
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_submission_status (status)
) ENGINE=InnoDB;

-- 6. PAPERLESS EXAMINATIONS TABLE
CREATE TABLE IF NOT EXISTS exams (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    subject VARCHAR(128) NOT NULL,
    class_grade VARCHAR(64) NOT NULL,
    date VARCHAR(32) NOT NULL,
    time VARCHAR(32) NOT NULL,
    duration INT NOT NULL DEFAULT 60,
    status ENUM('Scheduled', 'Published', 'Completed') NOT NULL DEFAULT 'Scheduled',
    total_marks INT NOT NULL DEFAULT 100,
    passing_marks INT NOT NULL DEFAULT 40,
    created_by VARCHAR(64) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_exam_date (date),
    INDEX idx_exam_status (status)
) ENGINE=InnoDB;

-- 7. DIGITAL ATTENDANCE (Strict duplicate prevention: UNIQUE student_id + date)
CREATE TABLE IF NOT EXISTS attendance (
    id VARCHAR(64) PRIMARY KEY,
    student_id VARCHAR(64) NOT NULL,
    student_name VARCHAR(128) NOT NULL,
    class_grade VARCHAR(64) NOT NULL,
    date DATE NOT NULL,
    status ENUM('Present', 'Late', 'Absent') NOT NULL DEFAULT 'Present',
    time VARCHAR(32) NOT NULL,
    verifier VARCHAR(128) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_attendance_student_date (student_id, date),
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_attendance_date (date),
    INDEX idx_attendance_class (class_grade)
) ENGINE=InnoDB;

-- 8. DIGITAL STUDY MATERIALS & ZERO-PAPER HANDOUTS
CREATE TABLE IF NOT EXISTS handouts (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    subject VARCHAR(128) NOT NULL,
    class_grade VARCHAR(64) NOT NULL,
    file_url VARCHAR(512) NULL,
    date VARCHAR(64) NOT NULL,
    status VARCHAR(64) NOT NULL DEFAULT 'Delivered',
    uploaded_by VARCHAR(64) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_handout_subject (subject)
) ENGINE=InnoDB;

-- 9. ANNOUNCEMENTS & CIRCULARS TABLE
CREATE TABLE IF NOT EXISTS announcements (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    audience VARCHAR(128) NOT NULL DEFAULT 'Campus Wide',
    priority ENUM('Normal', 'High') NOT NULL DEFAULT 'Normal',
    date VARCHAR(64) NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_ann_priority (priority)
) ENGINE=InnoDB;

-- 10. ACTIVE SESSIONS TABLE (Token validation)
CREATE TABLE IF NOT EXISTS sessions (
    token VARCHAR(128) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    role ENUM('student', 'teacher', 'admin') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_session_expires (expires_at)
) ENGINE=InnoDB;

-- 11. AUDIT LOGS FOR ADMINISTRATIVE AND SECURITY OPERATIONS
CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NULL,
    title VARCHAR(128) NOT NULL,
    description TEXT NOT NULL,
    icon VARCHAR(128) NOT NULL,
    ip_address VARCHAR(45) NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_audit_time (timestamp)
) ENGINE=InnoDB;

-- 12. DIGITAL UPLOADED FILES LEDGER
CREATE TABLE IF NOT EXISTS uploaded_files (
    id VARCHAR(64) PRIMARY KEY,
    original_name VARCHAR(255) NOT NULL,
    stored_filename VARCHAR(255) NOT NULL UNIQUE,
    mime_type VARCHAR(128) NOT NULL,
    size INT NOT NULL,
    uploaded_by VARCHAR(64) NULL,
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
