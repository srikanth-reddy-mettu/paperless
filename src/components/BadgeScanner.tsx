import React, { useState } from 'react';
import { UserProfile } from '../types';
import { QrCode, Cpu, CheckCircle2, RefreshCw, Sparkles, ShieldCheck } from 'lucide-react';

interface BadgeScannerProps {
  profile: UserProfile;
  onScanSuccess: () => void;
}

export const BadgeScanner: React.FC<BadgeScannerProps> = ({ profile, onScanSuccess }) => {
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState(false);

  const handleSimulateTap = () => {
    setScanning(true);
    setTimeout(() => {
      setScanning(false);
      setScanned(true);
      setTimeout(() => {
        onScanSuccess();
      }, 700);
    }, 1200);
  };

  return (
    <div className="space-y-4 pt-1">
      {/* Interactive RFID Campus Card */}
      <div className="relative overflow-hidden rounded-xl border border-slate-700 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-5 shadow-lg">
        {/* Glow accent */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-emerald-400 text-xs font-mono">
              <Cpu className="w-3.5 h-3.5" />
              <span>Folius NFC-Pass ID</span>
            </div>
            <h4 className="text-sm font-bold text-white mt-1">{profile.campusName}</h4>
          </div>

          <div className="w-10 h-10 rounded-lg bg-emerald-950/60 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <QrCode className="w-6 h-6" />
          </div>
        </div>

        <div className="mt-6 flex items-end justify-between">
          <div>
            <p className="text-[11px] text-slate-400 uppercase tracking-wider">Authorized Holder</p>
            <p className="text-sm font-semibold text-white mt-0.5">{profile.name}</p>
            <p className="text-xs text-slate-400 font-mono mt-0.5">{profile.identifier}</p>
          </div>

          <div className="text-right">
            <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-emerald-300 bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-500/30">
              {profile.role}
            </span>
          </div>
        </div>

        {/* Scan beam animation overlay */}
        {scanning && (
          <div className="absolute inset-0 bg-emerald-500/10 backdrop-blur-[1px] flex items-center justify-center">
            <div className="absolute top-0 left-0 right-0 h-1 bg-emerald-400 shadow-[0_0_15px_#10b981] animate-bounce" />
            <div className="flex items-center gap-2 text-xs font-semibold text-white bg-slate-900/90 px-3 py-1.5 rounded-full border border-emerald-500/40">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-400" />
              <span>Reading RFID Antenna...</span>
            </div>
          </div>
        )}

        {scanned && (
          <div className="absolute inset-0 bg-emerald-950/90 flex items-center justify-center">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <span>Cryptographic Identity Verified</span>
            </div>
          </div>
        )}
      </div>

      <div className="p-3 bg-slate-900/80 rounded-lg border border-slate-800 text-xs text-slate-400 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>Touch your physical university badge or tap simulation below.</span>
      </div>

      <button
        type="button"
        disabled={scanning || scanned}
        onClick={handleSimulateTap}
        className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
      >
        {scanning ? (
          <>
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span>Scanning RFID Chip...</span>
          </>
        ) : scanned ? (
          <>
            <CheckCircle2 className="w-4 h-4 text-emerald-300" />
            <span>Logged In!</span>
          </>
        ) : (
          <>
            <Sparkles className="w-4 h-4 text-emerald-200" />
            <span>Simulate Smart Badge Tap</span>
          </>
        )}
      </button>
    </div>
  );
};
