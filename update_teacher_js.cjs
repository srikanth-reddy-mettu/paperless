const fs = require('fs');
const path = require('path');

const indexPath = path.resolve(__dirname, 'index.html');
let content = fs.readFileSync(indexPath, 'utf-8');

// The replacement JavaScript code for the Teacher / Faculty Portal logic
const teacherJS = `
        // --- FACULTY / TEACHER PRODUCT PORTAL STATE & DATA ---
        let facultySubmissionsList = [
            { id: 1, name: 'Emma Carter', code: '5001', course: 'Linear Algebra', assignment: 'Assignment 3 Linear Algebra', submitted: 'Apr 16, 09:42', status: 'Graded', score: 72, understanding: 20, problemSolving: 18, explanation: 16, presentation: 18, comments: 'Great work! Focus on explaining your steps in more detail.' },
            { id: 2, name: 'Liam Johnson', code: '5002', course: 'Thermodynamics', assignment: 'Homework 4 Thermodynamics', submitted: 'Apr 16, 11:08', status: 'Pending', score: 86, understanding: 22, problemSolving: 21, explanation: 21, presentation: 22, comments: 'Solid thermodynamic gas cycle derivation.' },
            { id: 3, name: 'Olivia Smith', code: '5003', course: 'Calculus', assignment: 'Lab Report Calculus', submitted: 'Apr 16, 12:20', status: 'Pending', score: 76, understanding: 19, problemSolving: 19, explanation: 18, presentation: 20, comments: 'Good graphical insight on convergence.' },
            { id: 4, name: 'Noah Williams', code: '5004', course: 'Physics', assignment: 'Research Paper Physics', submitted: 'Apr 15, 16:32', status: 'Graded', score: 95, understanding: 24, problemSolving: 24, explanation: 23, presentation: 24, comments: 'Exceptional paperless submission!' },
            { id: 5, name: 'Ava Brown', code: '5005', course: 'Computer Science', assignment: 'Quiz 2 Computer Science', submitted: 'Apr 15, 14:18', status: 'Late', score: 82, understanding: 21, problemSolving: 20, explanation: 20, presentation: 21, comments: 'Correct recursion solution submitted past deadline.' },
            { id: 6, name: 'Ethan Davis', code: '5006', course: 'Linear Algebra', assignment: 'Assignment 2 Linear Algebra', submitted: 'Apr 15, 13:05', status: 'Graded', score: 90, understanding: 23, problemSolving: 22, explanation: 22, presentation: 23, comments: 'Clean matrix determinant proof.' },
            { id: 7, name: 'Isabella Miller', code: '5007', course: 'Thermodynamics', assignment: 'Lab Report Thermodynamics', submitted: 'Apr 14, 18:12', status: 'Pending', score: 84, understanding: 21, problemSolving: 21, explanation: 21, presentation: 21, comments: 'Detailed entropy calculations verified.' },
            { id: 8, name: 'Mason Wilson', code: '5008', course: 'Calculus', assignment: 'Homework 3 Calculus', submitted: 'Apr 14, 16:47', status: 'Graded', score: 88, understanding: 22, problemSolving: 22, explanation: 22, presentation: 22, comments: 'Excellent integral vector calculus solution.' }
        ];

        let facultyAttendanceList = [
            { id: 1, name: 'Emma Carter', code: '5001', status: 'present', notes: '-' },
            { id: 2, name: 'Liam Johnson', code: '5002', status: 'present', notes: '-' },
            { id: 3, name: 'Olivia Smith', code: '5003', status: 'absent', notes: 'Sick' },
            { id: 4, name: 'Noah Williams', code: '5004', status: 'present', notes: '-' },
            { id: 5, name: 'Ava Brown', code: '5005', status: 'late', notes: '5 min' },
            { id: 6, name: 'Ethan Davis', code: '5006', status: 'present', notes: '-' },
            { id: 7, name: 'Isabella Miller', code: '5007', status: 'present', notes: '-' },
            { id: 8, name: 'Mason Wilson', code: '5008', status: 'present', notes: '-' }
        ];

        let facultyHandoutsList = [
            { id: 1, title: 'Chapter 5 Worksheet', subject: 'Mathematics', date: 'Apr 16, 10:54', status: 'Delivered' },
            { id: 2, title: 'Lab Instructions', subject: 'Physics', date: 'Apr 12, 09:30', status: 'Delivered' },
            { id: 3, title: 'Essay Guidelines', subject: 'English', date: 'Apr 11, 14:15', status: 'Delivered' },
            { id: 4, title: 'Project Brief', subject: 'Computer Science', date: 'Apr 10, 11:45', status: 'Delivered' }
        ];

        let currentGradingIndex = 0;

        // Teacher Section Switching across all 8 Views
        function showTeacherSection(sectionId) {
            closeAllMenus();
            const teacherSections = [
                'teacherDashboardSection',
                'teacherScheduleSection',
                'teacherSubmissionsSection',
                'teacherHandoutsSection',
                'teacherAttendanceSection',
                'teacherExamsSection',
                'teacherAISection',
                'teacherGradingSection'
            ];

            // Hide student sections
            const studentSections = [
                'dashboardSection',
                'classnotesSection',
                'roughnotesSection',
                'notebookDetailSection',
                'textbookSection',
                'scheduleSection'
            ];
            studentSections.forEach(id => {
                const el = document.getElementById(id);
                if (el) el.classList.add('hidden');
            });
            document.getElementById('roughNotesHeaderAction')?.classList.add('hidden');

            // Hide all teacher sections
            teacherSections.forEach(id => {
                const el = document.getElementById(id);
                if (el) el.classList.add('hidden');
            });

            // Reset teacher nav button styles
            const navIds = [
                'navTeacherDashboard',
                'navTeacherSchedule',
                'navTeacherSubmissions',
                'navTeacherHandouts',
                'navTeacherAttendance',
                'navTeacherExams',
                'navTeacherAI',
                'navTeacherGrading'
            ];
            navIds.forEach(id => {
                const el = document.getElementById(id);
                if (el) el.className = 'flex items-center gap-3 px-3 py-2.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/5 font-medium transition-colors';
            });

            // Show selected section
            const targetSection = document.getElementById(sectionId + 'Section');
            if (targetSection) targetSection.classList.remove('hidden');

            // Update Breadcrumb & Nav styles
            const breadcrumbPrefix = document.getElementById('breadcrumbPrefix');
            const breadcrumbTitle = document.getElementById('breadcrumbTitle');
            const activeNav = document.getElementById('nav' + sectionId.charAt(0).toUpperCase() + sectionId.slice(1));

            if (breadcrumbPrefix) breadcrumbPrefix.innerText = 'Faculty /';

            if (activeNav) {
                if (sectionId === 'teacherSubmissions') {
                    activeNav.className = 'flex items-center justify-between px-3 py-2.5 rounded-xl text-white bg-emerald-500/20 font-medium transition-colors border border-emerald-500/30';
                } else {
                    activeNav.className = 'flex items-center gap-3 px-3 py-2.5 rounded-xl text-white bg-emerald-500/20 font-medium transition-colors border border-emerald-500/30';
                }
            }

            if (sectionId === 'teacherDashboard') {
                if (breadcrumbTitle) breadcrumbTitle.innerText = 'Faculty Dashboard';
                renderTeacherDashboardContent();
            } else if (sectionId === 'teacherSchedule') {
                if (breadcrumbTitle) breadcrumbTitle.innerText = 'My Lectures & Slate';
            } else if (sectionId === 'teacherSubmissions') {
                if (breadcrumbTitle) breadcrumbTitle.innerText = 'Student Submissions';
                filterSubmissionsTable();
            } else if (sectionId === 'teacherHandouts') {
                if (breadcrumbTitle) breadcrumbTitle.innerText = 'Zero-Paper Handouts';
                renderHandoutsList();
            } else if (sectionId === 'teacherAttendance') {
                if (breadcrumbTitle) breadcrumbTitle.innerText = 'Digital Attendance';
                renderAttendanceTable();
            } else if (sectionId === 'teacherExams') {
                if (breadcrumbTitle) breadcrumbTitle.innerText = 'Paperless Exams';
            } else if (sectionId === 'teacherAI') {
                if (breadcrumbTitle) breadcrumbTitle.innerText = 'AI Lesson Copilot';
            } else if (sectionId === 'teacherGrading') {
                if (breadcrumbTitle) breadcrumbTitle.innerText = 'Grading & Analytics';
                loadGradingStudent(currentGradingIndex);
            }
        }

        // Render Dashboard Content
        function renderTeacherDashboardContent() {
            const pendingDisplay = document.getElementById('teacherPendingCountDisplay');
            if (pendingDisplay) pendingDisplay.innerText = "12";
            const badge = document.getElementById('teacherSubmissionsCountBadge');
            if (badge) badge.innerText = "3 New";
        }

        // Render Submissions Table matching image 3
        function filterSubmissionsTable() {
            const tbody = document.getElementById('submissionsTableBody');
            if (!tbody) return;

            const searchInput = document.getElementById('submissionsSearchInput');
            const searchVal = searchInput ? searchInput.value.toLowerCase().trim() : '';
            const classFilter = document.getElementById('subClassFilter') ? document.getElementById('subClassFilter').value : 'all';
            const statusFilter = document.getElementById('subStatusFilter') ? document.getElementById('subStatusFilter').value : 'all';

            const filtered = facultySubmissionsList.filter(item => {
                const matchesSearch = !searchVal || item.name.toLowerCase().includes(searchVal) || item.assignment.toLowerCase().includes(searchVal) || item.code.includes(searchVal);
                const matchesClass = classFilter === 'all' || item.assignment.includes(classFilter) || item.course.includes(classFilter);
                const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
                return matchesSearch && matchesClass && matchesStatus;
            });

            if (filtered.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6" class="p-8 text-center text-slate-400">No submissions found matching criteria.</td></tr>';
                return;
            }

            tbody.innerHTML = filtered.map((sub, idx) => {
                let badgeClass = "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30";
                if (sub.status === 'Pending') badgeClass = "bg-amber-500/20 text-amber-300 border border-amber-500/30";
                if (sub.status === 'Late') badgeClass = "bg-rose-500/20 text-rose-300 border border-rose-500/30";

                return \`
                    <tr class="hover:bg-white/5 transition-colors">
                        <td class="p-3.5 text-center"><input type="checkbox" class="rounded"></td>
                        <td class="p-3.5">
                            <div class="flex items-center gap-2.5">
                                <div class="w-7 h-7 rounded-full bg-cyan-500/20 text-cyan-300 font-bold flex items-center justify-center text-[10px] shrink-0 border border-cyan-500/30">
                                    \${sub.name.split(' ').map(n=>n[0]).join('')}
                                </div>
                                <div>
                                    <div class="font-bold text-white text-xs">\${sub.name}</div>
                                    <div class="text-[10px] text-slate-400 font-mono">\${sub.code}</div>
                                </div>
                            </div>
                        </td>
                        <td class="p-3.5 font-medium text-slate-300 text-xs">\${sub.assignment}</td>
                        <td class="p-3.5 text-slate-400 text-xs font-mono">\${sub.submitted}</td>
                        <td class="p-3.5">
                            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold \${badgeClass}">
                                \${sub.status}
                            </span>
                        </td>
                        <td class="p-3.5 text-center">
                            <button type="button" onclick="openFacultySubmissionGrading(\${sub.id})" class="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-white/10 transition-colors cursor-pointer" title="Preview and Grade">
                                <i class="fa-regular fa-file-lines text-sm"></i>
                            </button>
                        </td>
                    </tr>
                \`;
            }).join('');
        }

        function openFacultySubmissionGrading(subId) {
            const index = facultySubmissionsList.findIndex(s => s.id === subId);
            if (index !== -1) {
                currentGradingIndex = index;
                showTeacherSection('teacherGrading');
            }
        }

        // Render Handouts List matching image 4
        function renderHandoutsList() {
            const container = document.getElementById('recentHandoutsList');
            if (!container) return;

            container.innerHTML = facultyHandoutsList.map(h => \`
                <div class="p-3.5 rounded-2xl bg-black/30 border border-white/10 flex items-center justify-between hover:border-white/20 transition-all">
                    <div class="flex items-center gap-3">
                        <div class="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center text-sm border border-blue-500/30">
                            <i class="fa-solid fa-file-lines"></i>
                        </div>
                        <div>
                            <div class="font-bold text-white text-xs">\${h.title}</div>
                            <div class="text-[11px] text-slate-400">\${h.subject} · \${h.date}</div>
                        </div>
                    </div>
                    <span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        \${h.status}
                    </span>
                </div>
            \`).join('');
        }

        function focusHandoutTitle() {
            const input = document.getElementById('handoutTitleInput');
            if (input) {
                input.focus();
                input.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }

        function handleDistributeHandout(e) {
            e.preventDefault();
            const titleInput = document.getElementById('handoutTitleInput');
            const courseSelect = document.getElementById('handoutCourseSelect');
            const newTitle = titleInput ? titleInput.value.trim() : 'Digital Handout';
            const course = courseSelect && courseSelect.value ? courseSelect.value.split('-')[0].trim() : 'Mathematics';

            facultyHandoutsList.unshift({
                id: Date.now(),
                title: newTitle,
                subject: course,
                date: 'Just now',
                status: 'Delivered'
            });

            renderHandoutsList();
            showToast(\`"\${newTitle}" distributed digitally to all student tablets! Zero paper wasted.\`);
            if (titleInput) titleInput.value = '';
        }

        // Render Attendance Table matching image 5
        function renderAttendanceTable() {
            const tbody = document.getElementById('attendanceTableBody');
            if (!tbody) return;

            tbody.innerHTML = facultyAttendanceList.map(item => \`
                <tr class="hover:bg-white/5 transition-colors">
                    <td class="p-3.5 text-center font-mono text-slate-400">\${item.id}</td>
                    <td class="p-3.5">
                        <div class="flex items-center gap-2.5">
                            <div class="w-7 h-7 rounded-full bg-cyan-500/20 text-cyan-300 font-bold flex items-center justify-center text-[10px] shrink-0 border border-cyan-500/30">
                                \${item.name.split(' ').map(n=>n[0]).join('')}
                            </div>
                            <div>
                                <div class="font-bold text-white text-xs">\${item.name}</div>
                                <div class="text-[10px] text-slate-400 font-mono">\${item.code}</div>
                            </div>
                        </div>
                    </td>
                    <td class="p-3.5">
                        <div class="flex items-center gap-1.5">
                            <button type="button" onclick="setAttendanceStatus(\${item.id}, 'present')" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all \${item.status === 'present' ? 'bg-emerald-500/30 text-emerald-300 border border-emerald-500/50 shadow' : 'bg-white/5 text-slate-400 hover:text-white'}">
                                <i class="fa-solid fa-check text-[10px] mr-1"></i>Present
                            </button>
                            <button type="button" onclick="setAttendanceStatus(\${item.id}, 'absent')" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all \${item.status === 'absent' ? 'bg-rose-500/30 text-rose-300 border border-rose-500/50 shadow' : 'bg-white/5 text-slate-400 hover:text-white'}">
                                <i class="fa-solid fa-xmark text-[10px] mr-1"></i>Absent
                            </button>
                            <button type="button" onclick="setAttendanceStatus(\${item.id}, 'late')" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all \${item.status === 'late' ? 'bg-amber-500/30 text-amber-300 border border-amber-500/50 shadow' : 'bg-white/5 text-slate-400 hover:text-white'}">
                                <i class="fa-regular fa-clock text-[10px] mr-1"></i>Late
                            </button>
                        </div>
                    </td>
                    <td class="p-3.5 text-xs text-slate-300 font-medium">
                        \${item.notes}
                    </td>
                    <td class="p-3.5 text-center text-slate-400">
                        <button type="button" onclick="showToast('Attendance note for \${item.name}: \${item.notes}')" class="hover:text-white cursor-pointer"><i class="fa-solid fa-ellipsis-vertical"></i></button>
                    </td>
                </tr>
            \`).join('');

            updateAttendanceSummary();
        }

        function setAttendanceStatus(id, status) {
            const student = facultyAttendanceList.find(s => s.id === id);
            if (student) {
                student.status = status;
                if (status === 'present') student.notes = '-';
                if (status === 'absent') student.notes = 'Unexcused';
                if (status === 'late') student.notes = '5 min';
                renderAttendanceTable();
            }
        }

        function markAllAttendancePresent() {
            facultyAttendanceList.forEach(s => {
                s.status = 'present';
                s.notes = '-';
            });
            renderAttendanceTable();
            showToast('All 8 students marked Present!');
        }

        function updateAttendanceSummary() {
            const total = facultyAttendanceList.length;
            const present = facultyAttendanceList.filter(s => s.status === 'present').length;
            const absent = facultyAttendanceList.filter(s => s.status === 'absent').length;
            const late = facultyAttendanceList.filter(s => s.status === 'late').length;

            const pElem = document.getElementById('attendanceSummaryPresent');
            const aElem = document.getElementById('attendanceSummaryAbsent');
            const lElem = document.getElementById('attendanceSummaryLate');

            if (pElem) pElem.innerText = \`\${Math.round((present/total)*100)}% (\${present}/\${total})\`;
            if (aElem) aElem.innerText = \`\${Math.round((absent/total)*100)}% (\${absent}/\${total})\`;
            if (lElem) lElem.innerText = \`\${Math.round((late/total)*100)}% (\${late}/\${total})\`;
        }

        // Exam Creator
        function handleCreateExam(e) {
            e.preventDefault();
            showToast('New Paperless Exam successfully scheduled!');
        }

        // AI Lesson Copilot Generator matching image 7
        async function handleGenerateLessonPlan() {
            const btn = document.getElementById('generateLessonPlanBtn');
            const subject = document.getElementById('aiSubjectSelect')?.value || 'Mathematics';
            const grade = document.getElementById('aiGradeSelect')?.value || '9th Grade';
            const objectives = document.getElementById('aiObjectivesInput')?.value || 'Linear equations and vector spaces';

            if (btn) {
                btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Generating Lesson Plan...';
                btn.disabled = true;
            }

            try {
                // Call server endpoint
                const res = await fetch('/api/chat', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        messages: [
                            { role: 'user', content: \`Generate a structured 50-minute paperless lesson plan for \${grade} \${subject}. Learning Objective: \${objectives}. Include 4 timeline stages, a 5-question quiz, and worksheet outline.\` }
                        ]
                    })
                });

                if (res.ok) {
                    const data = await res.json();
                    showToast('Lesson plan generated with EcoClass AI!');
                }
            } catch (err) {
                console.warn('AI request fallback:', err);
            } finally {
                if (btn) {
                    btn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> <span>Generate Lesson Plan</span>';
                    btn.disabled = false;
                }
                showToast(\`Lesson plan generated for \${subject} (\${grade})!\`);
            }
        }

        function openTeacherAIChatPrompt() {
            const input = document.getElementById('aiObjectivesInput');
            if (input) {
                input.value = "Create an active recall interactive worksheet for Thermodynamics focusing on Carnot heat engines and entropy changes.";
                input.focus();
            }
        }

        function copyLessonPlanContent() {
            const container = document.getElementById('lessonPlanResultContainer');
            if (container) {
                navigator.clipboard?.writeText(container.innerText);
                showToast('Lesson plan copied to clipboard!');
            }
        }

        // Grading Workspace matching image 8
        function loadGradingStudent(index) {
            if (index < 0) index = 0;
            if (index >= facultySubmissionsList.length) index = facultySubmissionsList.length - 1;
            currentGradingIndex = index;

            const student = facultySubmissionsList[index];
            if (!student) return;

            const nameEl = document.getElementById('gradingStudentName');
            const metaEl = document.getElementById('gradingStudentMeta');
            const counterEl = document.getElementById('gradingIndexCounter');
            const commentsEl = document.getElementById('gradingCommentsInput');

            if (nameEl) nameEl.innerText = student.name;
            if (metaEl) metaEl.innerText = \`\${student.code} · \${student.assignment}\`;
            if (counterEl) counterEl.innerText = \`\${index + 1} of \${facultySubmissionsList.length}\`;
            if (commentsEl) commentsEl.value = student.comments || 'Great work! Focus on explaining your steps in more detail.';

            const uInput = document.getElementById('rubricUnderstanding');
            const pInput = document.getElementById('rubricProblemSolving');
            const eInput = document.getElementById('rubricExplanation');
            const prInput = document.getElementById('rubricPresentation');

            if (uInput) uInput.value = student.understanding;
            if (pInput) pInput.value = student.problemSolving;
            if (eInput) eInput.value = student.explanation;
            if (prInput) prInput.value = student.presentation;

            calculateRubricTotal();
        }

        function navigateGradingSubmission(step) {
            loadGradingStudent(currentGradingIndex + step);
        }

        function calculateRubricTotal() {
            const u = Number(document.getElementById('rubricUnderstanding')?.value || 0);
            const p = Number(document.getElementById('rubricProblemSolving')?.value || 0);
            const e = Number(document.getElementById('rubricExplanation')?.value || 0);
            const pr = Number(document.getElementById('rubricPresentation')?.value || 0);
            const total = u + p + e + pr;

            const display = document.getElementById('rubricTotalDisplay');
            const badge = document.getElementById('gradingTotalScoreBadge');

            if (display) display.innerText = \`\${total} / 100\`;
            if (badge) badge.innerText = \`\${total} / 100\`;
        }

        function publishStudentGrade() {
            const student = facultySubmissionsList[currentGradingIndex];
            if (student) {
                const u = Number(document.getElementById('rubricUnderstanding')?.value || 0);
                const p = Number(document.getElementById('rubricProblemSolving')?.value || 0);
                const e = Number(document.getElementById('rubricExplanation')?.value || 0);
                const pr = Number(document.getElementById('rubricPresentation')?.value || 0);
                student.score = u + p + e + pr;
                student.status = 'Graded';
                student.comments = document.getElementById('gradingCommentsInput')?.value || '';
            }
            showToast(\`Grade successfully published for \${student ? student.name : 'Student'}!\`);
        }

        function switchGradingSubTab(tab) {
            const btnG = document.getElementById('tabBtnGrading');
            const btnA = document.getElementById('tabBtnAnalytics');
            if (tab === 'grading') {
                if (btnG) btnG.className = 'px-3.5 py-1.5 rounded-lg bg-teal-500/20 text-teal-300 font-bold border border-teal-500/30';
                if (btnA) btnA.className = 'px-3.5 py-1.5 rounded-lg text-slate-400 hover:text-white transition-colors';
            } else {
                if (btnA) btnA.className = 'px-3.5 py-1.5 rounded-lg bg-teal-500/20 text-teal-300 font-bold border border-teal-500/30';
                if (btnG) btnG.className = 'px-3.5 py-1.5 rounded-lg text-slate-400 hover:text-white transition-colors';
                showToast('Viewing Comprehensive Class Cohort Analytics');
            }
        }
`;

// Insert the new logic right before </script>
const scriptEnd = content.lastIndexOf('</script>');
if (scriptEnd === -1) {
    console.error('Could not find </script>');
    process.exit(1);
}

content = content.slice(0, scriptEnd) + '\n' + teacherJS + '\n' + content.slice(scriptEnd);
fs.writeFileSync(indexPath, content, 'utf-8');
console.log('Successfully injected Teacher / Faculty portal JS functions!');
