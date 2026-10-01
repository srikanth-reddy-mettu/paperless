import React, { useState } from 'react';
import { X, ShieldCheck, CheckCircle2, Search, FileText } from 'lucide-react';

interface CertificateVerifyModalProps {
  onClose: () => void;
}

export const CertificateVerifyModal: React.FC<CertificateVerifyModalProps> = ({ onClose }) => {
  const [certHash, setCertHash] = useState('sha256:7f8a92c301d24bb59a8c41b0');
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifiedRecord, setVerifiedRecord] = useState<{
    student: string;
    degree: string;
    institution: string;
    date: string;
    paperlessRef: string;
  } | null>(null);

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    setIsVerifying(true);
    setTimeout(() => {
      setIsVerifying(false);
      setVerifiedRecord({
        student: 'Aria Chen',
        degree: 'B.S. in Computer Science & Environmental Ecology (Honors)',
        institution: 'Westfield Institute of Technology',
        date: 'June 18, 2026',
        paperlessRef: 'FOL-TRANSCRIPT-2026-9921-VERIFIED',
      });
    }, 600);
  };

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
          <ShieldCheck className="w-4 h-4" />
          <span>Folius Cryptographic Verification</span>
        </div>

        <h3 className="text-lg font-bold font-serif text-white mt-1">
          Verify Paperless Transcript or Diploma
        </h3>
        <p className="text-xs text-slate-400 mt-1">
          Validate authenticity without requiring sealed physical paper envelopes or notarized paper prints.
        </p>

        <form onSubmit={handleVerify} className="mt-4 space-y-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">
              SHA-256 Document Fingerprint or Verification ID
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={certHash}
                onChange={(e) => setCertHash(e.target.value)}
                className="flex-1 bg-slate-950 border border-slate-700 rounded-lg py-2 px-3 text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={isVerifying}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Verify</span>
              </button>
            </div>
          </div>
        </form>

        {verifiedRecord && (
          <div className="mt-4 p-4 bg-emerald-950/40 border border-emerald-500/30 rounded-xl space-y-2 text-xs">
            <div className="flex items-center gap-2 text-emerald-400 font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              <span>Authentic Digital Credential Confirmed</span>
            </div>
            <div className="space-y-1 text-slate-300 pt-1">
              <div>
                <span className="text-slate-500">Student:</span>{' '}
                <span className="font-semibold text-white">{verifiedRecord.student}</span>
              </div>
              <div>
                <span className="text-slate-500">Credential:</span>{' '}
                <span className="text-white">{verifiedRecord.degree}</span>
              </div>
              <div>
                <span className="text-slate-500">Institution:</span>{' '}
                <span className="text-slate-200">{verifiedRecord.institution}</span>
              </div>
              <div>
                <span className="text-slate-500">Digital Stamp:</span>{' '}
                <span className="font-mono text-emerald-300 text-[11px]">{verifiedRecord.paperlessRef}</span>
              </div>
            </div>
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
