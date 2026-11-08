# EcoEd (EcoClass) — Paperless Education System & Academic Portal

[![Paperless Campus](https://img.shields.io/badge/Campus-100%25%20Paperless-06b6d4?style=for-the-badge&logo=leaf)](https://github.com/srikanth-reddy-mettu/paperless)
[![Runtime](https://img.shields.io/badge/Runtime-Node.js%2022%20%7C%20Express-059669?style=for-the-badge&logo=node.js)](https://nodejs.org/)
[![Frontend](https://img.shields.io/badge/Frontend-Vite%208%20%7C%20Tailwind%20CSS-6366f1?style=for-the-badge&logo=vite)](https://vitejs.dev/)
[![AI Powered](https://img.shields.io/badge/AI%20Copilot-Google%20Gemini-f43f5e?style=for-the-badge&logo=google)](https://ai.google.dev/)

> **EcoEd** (also branded as **EcoClass**) is a comprehensive, zero-waste educational platform engineered to eliminate paper usage across schools and universities. It replaces physical textbooks, printed worksheets, paper attendance registers, spiral rough books, and physical exam papers with an intuitive, real-time digital workstation.

---

## 🌟 Key Features

### 🎓 1. Student Portal
- **Interactive Classnotes**: Instant digital access across 9 core subjects:
  - Telugu, Hindi, English, Mathematics, Chemistry, Physics, Biology, Social Studies, and Computer Science.
- **Digital Rough Notebooks**:
  - One-click creation of unlimited zero-waste scratchpads.
  - Automatic local state autosave so thoughts and formulas are never lost.
  - Dedicated notebook detail view with live editing, sharing, and cleanup.
- **Digital Textbook Reader**:
  - Structured chapter distributions and curriculum outlines.
  - Quick-switch subject navigation (Tel, Hindi, Eng, Mat, Bio, Phy, Chem, Social).
- **Daily Class Timetable**:
  - Complete 9:00 AM – 5:00 PM schedule.
  - Built-in slots for morning and afternoon breaks plus a 45-minute lunch break.
  - Real-time active period highlights and day-of-week switcher (Monday – Saturday).
- **AI Academic Tutor & Copilot**:
  - Server-backed chat interface for homework explanations, formula derivations, and personalized revision schedules.
  - Fallback academic knowledge base ensuring high-quality guidance even without external API keys.

---

### 👨‍🏫 2. Faculty & Teacher Portal
- **Faculty Dashboard**: Live counter of pending student submissions, active courses, daily lecture timeline, and paper savings.
- **My Lectures & Digital Slate**: Interactive digital board and zero-paper lecture distribution.
- **Student Submissions Hub**:
  - Real-time submissions table with search and filtering by course and status (`Graded`, `Pending`, `Late`).
  - Direct transition into the rubric grading console.
- **Zero-Paper Handouts**:
  - Broadcast digital worksheets, lab manuals, and project briefs directly to student devices in seconds.
- **Digital Attendance Roster**:
  - Single-click attendance marking (`Present`, `Absent`, `Late`).
  - Automatic attendance percentage calculations and aggregate summary cards.
  - "Mark All Present" batch action for fast morning roll calls.
- **Paperless Exam Scheduler**:
  - Schedule timed assessments, define paperless submission windows, and configure digital signatures.
- **AI Lesson Copilot**:
  - Generate structured 50-minute lesson plans with 4-phase timelines, 5-question quizzes, and digital worksheets.
  - One-click clipboard export for faculty archives.
- **4-Criteria Rubric Grading Workspace**:
  - Objective scoring rubric:
    - **Understanding** (25 pts)
    - **Problem Solving** (25 pts)
    - **Explanation & Logic** (25 pts)
    - **Presentation & Clarity** (25 pts)
  - Live 100-point total calculation, faculty written remarks, and cohort performance analytics.

---

### 🛡️ 3. Security, Auditing & Eco Metrics
- **Digital Passkey & Role Switching**: Seamless authentication supporting Student, Educator/Teacher, and Admin personas.
- **Environmental Impact Tracking**:
  - Real-time metrics counting total paper sheets eliminated, trees preserved, water conserved, and CO₂ emissions averted.
- **Digital Signature Compliance**: Cryptographic submission verification replacing handwritten signatures on physical paper.

---

## 🏗️ Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | HTML5, CSS3, Tailwind CSS, Canvas API, FontAwesome 6, Lucide React, Motion |
| **Components** | React 19, TypeScript 7, Modular modals (`AuditModal`, `BadgeScanner`, `SignaturePadModal`, `EcoImpactPanel`, `LoginForm`) |
| **Backend** | Node.js 22, Express 4, `tsx` for high-speed TypeScript execution |
| **Bundler & Tooling** | Vite 8, `@vitejs/plugin-react`, `@tailwindcss/vite` |
| **AI Integration** | Google Gemini API (`@google/genai`), Groq API, and heuristic academic engine |

---

## 📁 Repository Structure

```
├── .env.example               # Template for environment variables (GEMINI_API_KEY, GROQ_API_KEY)
├── index.html                 # Main entry point with full paperless student & faculty portal UI
├── package.json               # Dependencies, scripts, and project metadata
├── server.ts                  # Express full-stack server with Vite middleware & /api endpoints
├── tsconfig.json              # TypeScript compilation configuration
├── vite.config.ts             # Vite configuration with React and Tailwind plugins
│
├── public/                    # Static assets (images, icons)
│   └── assets/
│
├── src/
│   ├── App.tsx                # Main React application component
│   ├── main.tsx               # React DOM entry point
│   ├── index.css              # Global Tailwind CSS imports and theme configuration
│   ├── types.ts               # TypeScript data models (UserProfile, CampusInfo, Submission)
│   │
│   ├── assets/images/         # Atmospheric background and hero image assets
│   │
│   ├── components/            # Reusable React UI components
│   │   ├── AuditModal.tsx             # Paperless compliance and audit trail viewer
│   │   ├── BadgeScanner.tsx           # NFC / student ID badge scanning simulator
│   │   ├── CertificateVerifyModal.tsx # Digital certificate authenticity verification
│   │   ├── DashboardPreview.tsx       # Live eco-dashboard summary component
│   │   ├── EcoImpactPanel.tsx         # Real-time environmental metrics calculator
│   │   ├── ForgotPasswordModal.tsx    # Digital passkey reset workflow
│   │   ├── HelpModal.tsx              # Paperless system assistance and FAQ
│   │   ├── LoginForm.tsx              # Multi-institution login and SSO selector
│   │   ├── OtpInput.tsx               # Two-factor verification digit input
│   │   └── SignaturePadModal.tsx      # Canvas-based digital signature capture
│   │
│   └── data/
│       └── mockData.ts        # Seed data for campuses, profiles, submissions, and pending docs
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js**: Version 20.x or 22.x LTS
- **npm**: Version 10.x or higher

### 1. Installation
Clone the repository and install all required dependencies:
```bash
git clone https://github.com/srikanth-reddy-mettu/paperless.git
cd paperless
npm install
```

### 2. Environment Configuration (Optional)
Copy the example environment file and add your AI API keys if available:
```bash
cp .env.example .env
```

Edit `.env`:
```env
# Google Gemini API key (recommended)
GEMINI_API_KEY=your_gemini_api_key_here

# Groq API key (optional alternative)
GROQ_API_KEY=your_groq_api_key_here

# Server port (defaults to 3000)
PORT=3000
```
> *Note: If no API keys are provided, the platform automatically utilizes its built-in academic fallback engine to serve curriculum questions and schedule assistance.*

### 3. Run Development Server
```bash
npm run dev
```
The application will start at **`http://localhost:3000`** with Vite dev middleware and API proxies active.

### 4. Build for Production
To create a production-optimized build:
```bash
npm run build
```

To start the production server:
```bash
npm run start
```

### 5. Type Checking & Code Quality
Run TypeScript type-checking across the codebase:
```bash
npm run lint
```

---

## 🔑 Demo Access & Roles

You can test the application immediately using the built-in demo credentials on the login screen or by clicking **"Quick Demo Fill"**:

| Role | Sample Email / ID | Password | Access Highlights |
|---|---|---|---|
| **Student** | `student@ecoclass.edu` (or `STU-2026-8819`) | Any 6+ characters | Classnotes, Rough Notes, Textbooks, Daily Schedule, AI Tutor |
| **Teacher / Faculty** | `faculty@ecoclass.edu` (or `FAC-2026-0412`) | Any 6+ characters | Submissions Hub, Handout Dispatch, Attendance, AI Copilot, Rubric Grading |
| **Admin** | `admin@ecoclass.edu` (or `ADM-2026-0008`) | Any 6+ characters | Campus Sustainability Registry, Audit Logs, Certificate Issuance |

---

## 🌐 API Endpoints

### `GET /api/health`
Returns the operational health and server timestamp.
- **Response**:
  ```json
  {
    "status": "ok",
    "paperless": true,
    "timestamp": "2026-11-08T06:00:00.000Z"
  }
  ```

### `POST /api/chat`
Academic tutor and lesson planning assistant endpoint.
- **Request Body**:
  ```json
  {
    "messages": [
      { "role": "user", "content": "Explain Newton's third law of motion with everyday examples." }
    ]
  }
  ```
- **Response**:
  ```json
  {
    "reply": "Newton's Third Law states that whenever one object exerts a force on another..."
  }
  ```

---

## 🍃 Sustainability Impact Model

EcoEd calculates environmental savings according to standard institutional forestry metrics:
- **1 Tree** $\approx$ 8,333 standard sheets of A4 paper.
- **1 Sheet of Paper** $\approx$ 2.6 gallons (10 liters) of water consumed during industrial pulping.
- **1 Sheet of Paper** $\approx$ 0.011 lbs (5 grams) of carbon dioxide ($CO_2$) emissions.

By shifting all worksheets, tests, handouts, and notes into digital records, typical campus deployments save **over 1.8 million sheets of paper annually**.

---

## 📜 License

Distributed under the Apache-2.0 License. See `LICENSE` for details.
