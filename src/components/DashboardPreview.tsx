import React, { useState } from 'react';
import { UserProfile, PendingDocument, PaperlessSubmission } from '../types';
import {
  Leaf,
  TreePine,
  LogOut,
  PenTool,
  Upload,
  CheckCircle2,
  FileCheck2,
  Clock,
  Sparkles,
  BookOpen,
  GraduationCap,
  Building2,
  Users,
} from 'lucide-react';

interface DashboardPreviewProps {
  user: UserProfile;
  pendingDocs: PendingDocument[];
  onOpenSignModal: (doc: PendingDocument) => void;
  onSignOut: () => void;
  onSimulateSubmission: () => void;
}

export const DashboardPreview: React.FC<DashboardPreviewProps> = ({
  user,
  pendingDocs,
  onOpenSignModal,
  onSignOut,
  onSimulateSubmission,
}) => {
  const [submissionSuccess, setSubmissionSuccess] = useState(false);

  const getRoleIcon = () => {
    switch (user.role) {
      case 'student':
        return GraduationCap;
      case 'educator':
        return BookOpen;
      case 'admin':
        return Building2;
      case 'parent':
        return Users;
      default:
        return GraduationCap;
    }
  };

  const RoleIcon = getRoleIcon();

  const handleQuickSubmit = () => {
    onSimulateSubmission();
    setSubmissionSuccess(true);
    setTimeout(() => setSubmissionSuccess(false), 3500);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fade-in">
      {/* Top Banner / User Welcome & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl backdrop-blur-md">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-950/80 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
            <RoleIcon className="w-7 h-7" />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400 font-mono">
                {user.identifier}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-xs text-slate-400 capitalize">{user.role} Workspace</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold font-serif text-white mt-0.5">
              Welcome back, {user.name}
            </h1>
            <p className="text-xs text-slate-300 mt-1">
              {user.title} · {user.campusName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 self-end sm:self-center">
          <button
            type="button"
            onClick={onSignOut}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 hover:text-white border border-slate-700 rounded-xl transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-rose-400" />
            <span>Sign Out & Return to Login</span>
          </button>
        </div>
      </div>

      {/* Personal Eco Footprint Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl bg-slate-900/70 border border-slate-800/80 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">
              Personal Sheets Saved
            </span>
            <Leaf className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-400 tabular-nums mt-2">
            {user.paperSavedPersonal.toLocaleString()} sheets
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Replaced with digital vector ink and cryptographic hashes
          </p>
        </div>

        <div className="p-5 rounded-xl bg-slate-900/70 border border-slate-800/80 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">
              Mature Trees Protected
            </span>
            <TreePine className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-white tabular-nums mt-2">
            {user.treesSavedPersonal.toFixed(2)} trees
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Calculated based on standard pulp yield per semester
          </p>
        </div>

        <div className="p-5 rounded-xl bg-slate-900/70 border border-slate-800/80 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">
              Zero-Waste Actions
            </span>
            <Sparkles className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-cyan-300 tabular-nums mt-2">
            100% Paperless
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Zero printers, zero toner cartridges, zero physical binders
          </p>
        </div>
      </div>

      {/* Main Workspace Body */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Pending Paperless Documents & Signatures */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
              Pending Paperless Signatures & Approvals
            </h3>
            <span className="text-xs text-slate-400 font-mono">
              {pendingDocs.filter((d) => d.status === 'pending').length} Action Required
            </span>
          </div>

          <div className="space-y-3">
            {pendingDocs.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl bg-slate-900/80 border border-slate-800 gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white text-sm">{doc.title}</span>
                  </div>
                  {/* Clean unboxed metadata with separators */}
                  <div className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
                    <span>{doc.documentType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-400 font-mono">+{doc.pagesEliminated} pages saved</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>Due {doc.deadline}</span>
                    </span>
                  </div>
                </div>

                <div>
                  {doc.status === 'signed' ? (
                    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-semibold px-3 py-1.5 rounded-lg bg-emerald-950/60 border border-emerald-500/30">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Cryptographically Signed</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenSignModal(doc)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-sm transition-all cursor-pointer"
                    >
                      <PenTool className="w-3.5 h-3.5" />
                      <span>Digital Sign (Paperless)</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Quick Submission Simulator */}
          <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-950/40 via-slate-900 to-slate-900 border border-emerald-500/30 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-emerald-400" />
                <span>Submit Next Digital Assignment (Zero-Print)</span>
              </h4>
              <span className="text-xs text-emerald-400 font-mono">+52 sheets</span>
            </div>

            <p className="text-xs text-slate-300">
              Submit your weekly assignment or grading packet directly as vector digital ink or encrypted PDF. No printing, no trip to the faculty pigeonhole.
            </p>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleQuickSubmit}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-sm flex items-center gap-2 transition-all cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Simulate Paperless Submission</span>
              </button>

              {submissionSuccess && (
                <span className="text-xs text-emerald-400 flex items-center gap-1.5 font-semibold animate-fade-in">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Submission hashed & uploaded! (+52 sheets conserved)</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Campus Identity Badge & Active System Status */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
            Digital Identity Pass
          </h3>

          <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-700/80 shadow-lg space-y-4 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                  Campus Eco-Pass v3
                </span>
                <p className="text-sm font-bold text-white">{user.name}</p>
              </div>
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <RoleIcon className="w-4 h-4" />
              </div>
            </div>

            <div className="space-y-1.5 text-xs text-slate-300 border-t border-b border-slate-800 py-3">
              <div className="flex justify-between">
                <span className="text-slate-500">ID Number:</span>
                <span className="font-mono text-white">{user.identifier}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Department:</span>
                <span className="text-slate-200 truncate max-w-[170px]">{user.department}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status:</span>
                <span className="text-emerald-400 font-semibold">Active & Certified</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Cardless & Keyless</span>
              <span className="font-mono text-emerald-400">NFC Active</span>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 text-xs space-y-2">
            <div className="flex items-center gap-2 text-slate-300 font-semibold">
              <FileCheck2 className="w-4 h-4 text-emerald-400" />
              <span>Paperless System Operational</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              All academic submissions during the Fall 2026 examination cycle are registered on the Folius Green Audit Chain.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
