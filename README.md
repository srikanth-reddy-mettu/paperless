# EcoEd (EcoClass) — Paperless Education System & Academic Portal

[![Paperless Campus](https://img.shields.io/badge/Campus-100%25%20Paperless-06b6d4?style=for-the-badge&logo=leaf)](https://github.com/srikanth-reddy-mettu/paperless)
[![Runtime](https://img.shields.io/badge/Runtime-Node.js%2022%20%7C%20Express-059669?style=for-the-badge&logo=node.js)](https://nodejs.org/)
[![Database](https://img.shields.io/badge/Storage-Persistent%20JSON%20Engine-10b981?style=for-the-badge&logo=databricks)](/)
[![Frontend](https://img.shields.io/badge/Frontend-Vite%208%20%7C%20Tailwind%20CSS-6366f1?style=for-the-badge&logo=vite)](https://vitejs.dev/)
[![Security](https://img.shields.io/badge/Auth-Session%20Tokens%20%26%20RBAC-f59e0b?style=for-the-badge&logo=auth0)](/)

> **EcoEd** (also branded as **EcoClass**) is an educational management platform built to eliminate paper usage across schools and universities. It replaces physical textbooks, printed worksheets, attendance logs, rough books, and paper exam papers with an intuitive, digital workstation backed by a file-based datastore and role-based access control.

---

## 🌟 Key Architecture & Capabilities

### 🎓 1. Student Portal
- **Interactive Classnotes**: Instant digital access across 9 core subjects (Telugu, Hindi, English, Mathematics, Chemistry, Physics, Biology, Social Studies, Computer Science).
- **Digital Rough Notebooks**: Pen, fountain pen, highlighter and eraser on ruled, grid, dotted or blank pages. Notebooks are saved in the browser (IndexedDB), per account, so they do not follow a student to another device.
- **Writing Pad**: Typed notes for every subject. Telugu and Hindi are typed by sound (`amma` becomes అమ్మ, `namaste` becomes नमस्ते) or with on-screen letters, and Maths and Science notes have symbol keys. Notes save to the student's account as they type and can be printed or saved as PDF. The conversion runs in the browser (`src/ui/indic.ts`), so nothing is sent to a typing service.
- **Exams**: Timed exam room with the question paper beside the answers, one attempt, and drafts kept if the page is closed. The server keeps the start time and marks answers that arrive late.
- **Live updates**: Open pages check for changes every five seconds (`/api/sync`) and redraw only what changed, so new notes, homework, exams, marks and notices appear without a reload.
- **Assignments, Forum and Resources**: Hand in work with an attachment, see marks and comments, start discussions, and open handouts from teachers.
- **Digital Textbook Reader**: Chapter outlines, structured curricula, and instant subject switcher.
- **Daily Class Timetable**: 9:00 AM – 5:00 PM schedule with Monday–Saturday navigation. Administrators can edit it.
- **AI Academic Tutor & Copilot**: Homework assistance, derivation steps, and curriculum Q&A through Gemini or Groq. Without an API key it gives a small set of standard answers.

---

### 👨‍🏫 2. Faculty & Teacher Portal
- **Submissions Hub**: Table of handed-in work with search, course filtering, and status markers.
- **Notes & Handouts**: Share typed notes or documents (up to 15MB) with a class or with all classes. Students find them under Resources and in the Classnotes of the same subject. Administrators have the same tool in their console.
- **Digital Attendance Roster**: Instant morning roll calls (`Present`, `Absent`, `Late`) and live attendance percentages.
- **Paperless Exam Scheduler**: Publish timed examinations directly to student accounts.
- **Homework, Live Slate and AI Lesson Copilot**: Set homework for a class, draw on a slate and share it as a handout, and draft lesson plans.
- **4-Criteria Rubric Grading Console**: 100-point rubric covering Understanding, Problem Solving, Explanation, and Presentation.

---

### 🏛️ 3. Institutional Admin Portal
- **Authoritative Dashboard**: 6 metric cards from the school records (**Total Students**, **Total Teachers**, **Active Classes**, **Upcoming Exams**, **Pending Submissions**, **Today's Attendance**).
- **User Management**: Registered user directory with search, role filters, new credential onboarding, and deletion confirmation dialogs.
- **Examination Lifecycle Management**: Clear workflows across **Scheduled**, **Open**, **Closed**, and **Results**.
- **Academic Management**: Exams, work and average marks for each subject.
- **Attendance & Assignments Audit**: Cohort-level daily verification logs.
- **Website & Announcements**: Campus-wide and cohort-targeted circular dispatch.
- **Eco Impact Analytics**: Estimate of the paper, trees, water and carbon saved, worked out from the sheets each submission replaced.
- **Security & Settings**: Server health, storage status, and a log of recent activity.

---

### ✨ Motion
Animation uses the [Motion](https://motion.dev) library and lives in `src/ui/motion.ts`. It reacts when a section, dialog or menu is shown or hidden, so page code only toggles the `hidden` class. With "reduce motion" turned on in the operating system, movement is replaced by a short fade.

---

## 🗄️ Persistence & Storage Architecture

EcoEd features a persistent file-backed database engine (`src/db.ts`):
- **Location**: `data/database.json` for records and `data/users.xlsx` for accounts. Set `ECOED_DATA_DIR` to keep them somewhere else.
- **Crash Resilience**: Each save is written to a temporary file and then swapped in. A change that cannot be written is undone and reported to the person who made it. `data/database.backup.json` is refreshed hourly, and the server refuses to start on a damaged `database.json` instead of replacing it.
- **MySQL**: If the `DB_*` variables are set the server connects and reports the status, but records are not stored there.
- **Data Collections**:
  - `users`: Institutional credentials, roles, departments, statuses.
  - `exams`: Scheduled, published, and archived assessments.
  - `announcements`: Campus circulars with audience and priority markers.
  - `attendance`: Date-stamped cohort attendance records.
  - `submissions`: Handed-in homework, exam answers and marks.
  - `assignments`, `handouts`, `forum`, `notes`, `schedule`: Homework set by teachers, shared documents, discussions, Writing Pad notes (private to their writer), and the edited timetable.
  - `activities`: Recent activity entries.
  - `attempts`: When each student started each exam.
  - `sessions`: Tokenized authentication sessions with TTL and revocation, stored in `data/sessions.json`, which git ignores.
  - `files`: Uploaded digital worksheets and course handouts stored in `data/uploads/`.

> **Before using real accounts:** passwords are stored as bcrypt hashes, but the demo accounts share the password printed below, and older commits contain it in plain text. Give every account a new password, and take the `data/` folder out of version control. To set a password from Excel, type it in the `Allocated_Password` column of `data/users.xlsx`; the server replaces it with a hash.

---

## 🛡️ Authentication & Authorization (RBAC)

- **Session Tokens**: Cryptographically generated 256-bit tokens, valid for 7 days on a remembered device and 12 hours otherwise, for up to five devices per account.
- **Endpoints**:
  - `POST /api/auth/login`: Issues session token and institutional user profile.
  - `GET /api/auth/me`: Validates active session and returns user identity.
  - `POST /api/auth/logout`: Revokes session token immediately.
- **Middleware**:
  - `authenticateUser`: Reads the `Authorization: Bearer <token>` header. A same-site, HTTP-only cookie is accepted only for opening documents and the Excel download.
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

Every variable is optional:

| Variable | Purpose |
|---|---|
| `PORT` | Port to listen on. Default `3000`. |
| `NODE_ENV` | `production` serves the built files from `dist/`. |
| `GEMINI_API_KEY`, `GROQ_API_KEY` | Turn on the AI tutor and lesson copilot. Gemini is tried first. |
| `ECOED_DATA_DIR` | Folder for records, accounts and uploads. Default `data`. |
| `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE` | MySQL connection check. Records are not stored there. |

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
The server binds to `0.0.0.0:3000`, serves the built files from `dist/`, and shuts down cleanly on `SIGTERM` and `SIGINT`.

---

## 🔑 Demo Accounts

Every demo account uses the password `Paperless2026!`. Sign in with the email or the ID.

| Role | Email | ID |
|---|---|---|
| **Student** | `srikanth.reddy@ecoclass.edu` | `STU-2026-8819` |
| **Faculty** | `dr.vance@faculty.ecoclass.edu` | `FAC-2026-0412` |
| **Administrator** | `admin.root@ecoclass.edu` | `ADM-2026-0008` |

---

## 📜 License
Distributed under the Apache-2.0 License.
