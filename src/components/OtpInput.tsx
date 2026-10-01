import React, { useState, useRef, useEffect } from 'react';
import { Mail, RefreshCw, ArrowRight, ShieldCheck } from 'lucide-react';

interface OtpInputProps {
  email: string;
  onVerify: (code: string) => void;
  isLoading: boolean;
}

export const OtpInput: React.FC<OtpInputProps> = ({ email, onVerify, isLoading }) => {
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [countdown, setCountdown] = useState<number>(60);
  const [hintCode, setHintCode] = useState<string>('829415');
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  const handleChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const char = value.slice(-1);
    const newDigits = [...digits];
    newDigits[index] = char;
    setDigits(newDigits);

    // Auto-advance
    if (char && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    const fullCode = newDigits.join('');
    if (fullCode.length === 6) {
      onVerify(fullCode);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const paste = e.clipboardData.getData('text').trim();
    if (/^\d{6}$/.test(paste)) {
      const arr = paste.split('');
      setDigits(arr);
      onVerify(paste);
    }
  };

  const handleResend = () => {
    const newCode = Math.floor(100000 + Math.random() * 900000).toString();
    setHintCode(newCode);
    setCountdown(60);
    setDigits(['', '', '', '', '', '']);
    inputRefs.current[0]?.focus();
  };

  const handleUseDemoCode = () => {
    const arr = hintCode.split('');
    setDigits(arr);
    onVerify(hintCode);
  };

  return (
    <div className="space-y-4 pt-1">
      <div className="rounded-lg bg-emerald-950/40 border border-emerald-500/30 p-3 flex items-start gap-3">
        <Mail className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
        <div className="text-xs text-slate-300">
          <p className="font-semibold text-emerald-300">6-digit access code sent</p>
          <p className="text-slate-400 text-[11px] mt-0.5">
            We dispatched a zero-carbon security code to{' '}
            <span className="text-slate-200 font-mono">{email || 'your academic address'}</span>.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Enter verification code</span>
          <button
            type="button"
            onClick={handleUseDemoCode}
            className="text-emerald-400 hover:text-emerald-300 font-medium transition-colors cursor-pointer"
          >
            Auto-fill demo code ({hintCode})
          </button>
        </div>

        <div className="flex justify-between gap-2 on-paste-container" onPaste={handlePaste}>
          {digits.map((digit, idx) => (
            <input
              key={idx}
              ref={(el) => {
                inputRefs.current[idx] = el;
              }}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={(e) => handleChange(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              className="w-11 h-13 text-center text-xl font-bold font-mono bg-slate-900 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-colors"
            />
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
        <div className="flex items-center gap-1.5 font-mono">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>Expires in {countdown > 9 ? `00:${countdown}` : `00:0${countdown}`}</span>
        </div>

        {countdown === 0 ? (
          <button
            type="button"
            onClick={handleResend}
            className="flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Resend code</span>
          </button>
        ) : (
          <span className="text-slate-500">Resend in {countdown}s</span>
        )}
      </div>

      <button
        type="button"
        disabled={isLoading || digits.join('').length < 6}
        onClick={() => onVerify(digits.join(''))}
        className="w-full mt-2 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-lg shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        {isLoading ? (
          <>
            <RefreshCw className="w-4 h-4 animate-spin text-white" />
            <span>Validating Code...</span>
          </>
        ) : (
          <>
            <ShieldCheck className="w-4 h-4" />
            <span>Verify & Authenticate</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </>
        )}
      </button>
    </div>
  );
};
