import React from 'react';
import { X, HelpCircle, Mail, MessageSquare, BookOpen, ShieldCheck } from 'lucide-react';

interface HelpModalProps {
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl text-slate-100">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
          <HelpCircle className="w-4 h-4" />
          <span>Folius Helpdesk & Knowledgebase</span>
        </div>

        <h3 className="text-xl font-bold font-serif text-white mt-1">
          Campus Paperless Support
        </h3>
        <p className="text-xs text-slate-400 mt-1">
          Assistance for students, faculty, and administrators with digital slate hardware and paperless workflows.
        </p>

        <div className="mt-4 space-y-3">
          <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl text-xs space-y-1">
            <h4 className="font-semibold text-white">How do I submit handwritten problem sets?</h4>
            <p className="text-slate-400 text-[11px] leading-relaxed">
              Use any active digital stylus on the Folius Canvas app, or export your vector PDF directly. No printing or physical scanning required.
            </p>
          </div>

          <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl text-xs space-y-1">
            <h4 className="font-semibold text-white">Lost or deactivated student NFC smart badge?</h4>
            <p className="text-slate-400 text-[11px] leading-relaxed">
              You can instantly use the Magic OTP tab or your institutional Single Sign-On while the campus registrar issues a replacement digital credential.
            </p>
          </div>

          <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl text-xs space-y-1">
            <h4 className="font-semibold text-white">Need emergency staff assistance?</h4>
            <div className="flex items-center gap-4 text-emerald-400 text-[11px] pt-1">
              <span className="flex items-center gap-1">
                <Mail className="w-3.5 h-3.5" />
                <span>support@folius.academic.edu</span>
              </span>
              <span className="text-slate-600">·</span>
              <span>Campus Ext: 4402</span>
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            Close Helpdesk
          </button>
        </div>
      </div>
    </div>
  );
};
