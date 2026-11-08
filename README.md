# EcoEd (EcoClass) — Paperless Education System & Academic Portal

[![Paperless Campus](https://img.shields.io/badge/Campus-100%25%20Paperless-06b6d4?style=for-the-badge&logo=leaf)](https://github.com/srikanth-reddy-mettu/paperless)
[![Runtime](https://img.shields.io/badge/Runtime-Node.js%2022%20%7C%20Express-059669?style=for-the-badge&logo=node.js)](https://nodejs.org/)
[![Database](https://img.shields.io/badge/Storage-Persistent%20JSON%20Engine-10b981?style=for-the-badge&logo=databricks)](/)
[![Frontend](https://img.shields.io/badge/Frontend-Vite%208%20%7C%20Tailwind%20CSS-6366f1?style=for-the-badge&logo=vite)](https://vitejs.dev/)
[![Security](https://img.shields.io/badge/Auth-Session%20Tokens%20%26%20RBAC-f59e0b?style=for-the-badge&logo=auth0)](/)

> **EcoEd** (also branded as **EcoClass**) is a zero-waste, production-ready educational management platform engineered to eliminate paper usage across schools and universities. It replaces physical textbooks, printed worksheets, attendance logs, rough books, and paper exam papers with an intuitive, real-time digital workstation backed by an atomic file-persisted datastore and role-based access control.

---

## 🌟 Key Architecture & Capabilities

### 🎓 1. Student Portal
- **Interactive Classnotes**: Instant digital access across 9 core subjects (Telugu, Hindi, English, Mathematics, Chemistry, Physics, Biology, Social Studies, Computer Science).
- **Digital Rough Notebooks**: Unlimited scratchpads with local auto-save, live editing, and zero paper waste.
- **Digital Textbook Reader**: Chapter outlines, structured curricula, and instant subject switcher.
- **Daily Class Timetable**: 9:00 AM – 5:00 PM schedule with active period indicators and Monday–Saturday navigation.
- **AI Academic Tutor & Copilot**: Homework assistance, derivation steps, and curriculum Q&A with server-side Gemini integration and academic heuristics fallback.

---

### 👨‍🏫 2. Faculty & Teacher Portal
- **Submissions Hub**: Real-time evaluation table with search, course filtering, and status markers.
- **Zero-Paper Handouts & Digital Uploads**: Upload documents (PDF, DOCX up to 15MB) to `/api/upload` and distribute worksheets digitally to student devices.
- **Digital Attendance Roster**: Instant morning roll calls (`Present`, `Absent`, `Late`) and live attendance percentages.
- **Paperless Exam Scheduler**: Publish timed examinations directly to student accounts.
- **4-Criteria Rubric Grading Console**: 100-point rubric covering Understanding, Problem Solving, Logic, and Presentation.

---

### 🏛️ 3. Institutional Admin Portal (Production-Grade)
- **Authoritative Dashboard**: 6 real-time database metric cards (**Total Students**, **Total Teachers**, **Active Classes**, **Upcoming Exams**, **Pending Submissions**, **Today's Attendance**).
- **User Management**: Registered user directory with search, role filters, new credential onboarding, and deletion confirmation dialogs.
- **Examination Lifecycle Management**: Clear workflows across **Scheduled**, **Published**, **Completed**, and **Results Registry**.
- **Academic Management**: Live faculty course allocations derived directly from database records.
- **Attendance & Assignments Audit**: Cohort-level daily verification logs.
- **Website & Announcements**: Campus-wide and cohort-targeted circular dispatch.
- **Eco Impact Analytics**: Dynamic mathematical forestry model calculating paper sheets saved, trees preserved, water conserved, and carbon avoided.
- **Security & Settings**: Live server health inspection, persistent ledger status, and cryptographic audit log.

---

## 🗄️ Persistence & Storage Architecture

EcoEd features a persistent file-backed database engine (`/src/db.ts`):
- **Location**: `/data/database.json`
- **Crash Resilience**: Atomic writes via temporary staging file (`.tmp`) and atomic file replacement (`fs.renameSync`) with immediate disk sync (`fs.fsyncSync`).
- **Data Collections**:
  - `users`: Institutional credentials, roles, departments, statuses.
  - `exams`: Scheduled, published, and archived assessments.
  - `announcements`: Campus circulars with audience and priority markers.
  - `attendance`: Date-stamped cohort attendance records.
  - `submissions`: Homework assignments and evaluated rubrics.
  - `activities`: Audit log entries.
  - `sessions`: Tokenized authentication sessions with TTL and revocation.
  - `files`: Uploaded digital worksheets and course handouts stored in `/data/uploads/`.

---

## 🛡️ Authentication & Authorization (RBAC)

- **Session Tokens**: Crytographically generated 256-bit hexadecimal bearer tokens issued upon authentication.
- **Endpoints**:
  - `POST /api/auth/login`: Issues session token and institutional user profile.
  - `GET /api/auth/me`: Validates active session and returns user identity.
  - `POST /api/auth/logout`: Revokes session token immediately.
- **Middleware**:
  - `authenticateUser`: Inspects `Authorization: Bearer <token>` header.
  - `requireAuth`: Guards authenticated endpoints.
  - `requireAdmin`: Enforces Institutional Administrator privileges on user management, exam publishing, and circular creation.
- **Rate Limiting**: Sliding window rate limiter guarding `/api/auth/login` and `/api/chat` against abuse.

---

## 🚀 Getting Started

### Prerequisites
- **Node.js**: Version 20.x or 22.x LTS
- **npm**: Version 10.x or higher

### 1. Installation
```bash
git clone https://github.com/srikanth-reddy-mettu/paperless.git
cd paperless
npm install
```

### 2. Environment Configuration
Copy the template environment file:
```bash
cp .env.example .env
```

Available variables in `.env`:
```env
PORT=3000
NODE_ENV=development
GEMINI_API_KEY=your_gemini_api_key_here
GROQ_API_KEY=your_groq_api_key_here
SESSION_SECRET=your_secure_session_secret
```

### 3. Development
```bash
npm run dev
```
Starts the full-stack Express server at `http://localhost:3000` with hot Vite dev middleware.

### 4. Production Build & Deployment
```bash
# Compile client assets with Tailwind CSS v4 bundle
npm run build

# Start production server
npm run start
```
The server binds to `0.0.0.0:3000`, serves pre-compiled static assets from `dist/`, and handles OS signals (`SIGTERM`, `SIGINT`) with graceful shutdown and atomic database flushing.

---

## 🔑 Registered Credentials

| Role | Institutional Email / ID | Password | Access Highlights |
|---|---|---|---|
| **Student** | `student.reddy@ecoclass.edu` (`STU-2026-8819`) | Any 6+ characters | Digital Notebooks, Timetable, Textbooks, AI Tutor |
| **Faculty** | `marcus.vance@ecoclass.edu` (`FAC-2026-0412`) | Any 6+ characters | Submissions Hub, Handouts, Roll Call, Rubric Grading |
| **Administrator** | `admin.root@ecoclass.edu` (`ADM-2026-0008`) | Any 6+ characters | Institutional Dashboard, User Roster, Exam Publishing, Security |

---

## 📜 License
Distributed under the Apache-2.0 License.
