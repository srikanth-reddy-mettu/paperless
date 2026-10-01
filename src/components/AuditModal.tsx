import React from 'react';
import { X, ShieldCheck, TreePine, Leaf, Award, ExternalLink } from 'lucide-react';
import { CAMPUSES } from '../data/mockData';

interface AuditModalProps {
  onClose: () => void;
}

export const AuditModal: React.FC<AuditModalProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-7 shadow-2xl text-slate-100 max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
          <ShieldCheck className="w-4 h-4" />
          <span>Folius Institutional Transparency Report</span>
        </div>

        <h3 className="text-xl font-bold font-serif text-white mt-1">
          Zero-Paper Academic Audit & Environmental Ledger
        </h3>
        <p className="text-xs text-slate-400 mt-1">
          Third-party environmental verification ledger for collegiate members · Academic Cycle 2025–2026
        </p>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 bg-slate-950/80 border border-slate-800 rounded-xl">
            <div className="text-[11px] text-slate-400 uppercase tracking-wider">Total Conserved</div>
            <div className="text-xl font-bold text-emerald-400 font-mono tabular-nums mt-1">
              5,301,900
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Physical sheets of paper</div>
          </div>
          <div className="p-3.5 bg-slate-950/80 border border-slate-800 rounded-xl">
            <div className="text-[11px] text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <TreePine className="w-3.5 h-3.5 text-emerald-400" />
              <span>Forests Protected</span>
            </div>
            <div className="text-xl font-bold text-white font-mono tabular-nums mt-1">
              636.2 Trees
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Mature timber equivalent</div>
          </div>
          <div className="p-3.5 bg-slate-950/80 border border-slate-800 rounded-xl">
            <div className="text-[11px] text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-cyan-400" />
              <span>Standards Passed</span>
            </div>
            <div className="text-xl font-bold text-cyan-300 font-mono mt-1">
              ISO 14001
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Zero-Waste Campus Tier 1</div>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Institutional Member Standings
          </h4>
          <div className="space-y-2">
            {CAMPUSES.map((campus) => (
              <div
                key={campus.id}
                className="flex items-center justify-between p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">{campus.name}</p>
                  <p className="text-slate-400 text-[11px] mt-0.5">
                    {campus.location} · {campus.enrolledStudents.toLocaleString()} students
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-mono font-bold text-emerald-400 tabular-nums">
                    {(campus.totalPaperSavedSheets / 1000).toFixed(1)}k sheets saved
                  </span>
                  <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                    {(campus.totalPaperSavedSheets / 8333).toFixed(1)} trees spared
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-slate-800 flex items-center justify-between">
          <span className="text-[11px] text-slate-400 flex items-center gap-1">
            <Leaf className="w-3.5 h-3.5 text-emerald-400" />
            <span>Audited quarterly by the International Green Academy Alliance</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            Close Report
          </button>
        </div>
      </div>
    </div>
  );
};
