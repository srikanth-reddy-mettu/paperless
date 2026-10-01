import React, { useState } from 'react';
import { CAMPUSES } from '../data/mockData';
import {
  Eye,
  EyeOff,
  Building2,
  Lock,
  Mail,
  ArrowRight,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';

interface LoginFormProps {
  identifier: string;
  onChangeIdentifier: (val: string) => void;
  campusId: string;
  onChangeCampus: (campusId: string) => void;
  onSubmit: (password: string) => void;
  onForgotPassword: () => void;
  isLoading: boolean;
  roleHint: string;
}

export const LoginForm: React.FC<LoginFormProps> = ({
  identifier,
  onChangeIdentifier,
  campusId,
  onChangeCampus,
  onSubmit,
  onForgotPassword,
  isLoading,
  roleHint,
}) => {
  const [password, setPassword] = useState('Paperless2026!');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) {
      setErrorMsg('Please enter your institutional email or ID.');
      return;
    }
    if (!password) {
      setErrorMsg('Please enter your security password.');
      return;
    }
    setErrorMsg(null);
    onSubmit(password);
  };

  const handleThirdPartySSO = (provider: string) => {
    onSubmit('SSO_PROVIDER_' + provider);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 pt-1">
      {errorMsg && (
        <div className="p-3 bg-red-950/60 border border-red-500/40 rounded-lg flex items-center gap-2 text-xs text-red-200">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Campus Selector */}
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
          <Building2 className="w-3.5 h-3.5 text-emerald-400" />
          <span>Academic Institution</span>
        </label>
        <div className="relative">
          <select
            value={campusId}
            onChange={(e) => onChangeCampus(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg py-2.5 px-3 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 appearance-none cursor-pointer"
          >
            {CAMPUSES.map((campus) => (
              <option key={campus.id} value={campus.id}>
                {campus.name} ({campus.code})
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 text-xs">
            ▼
          </div>
        </div>
      </div>

      {/* Identifier / Institutional Email / Student ID */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <label className="font-semibold text-slate-300 flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-emerald-400" />
            <span>Institutional ID / Email</span>
          </label>
          <span className="text-[11px] text-slate-400">{roleHint}</span>
        </div>
        <div className="relative">
          <input
            type="text"
            required
            value={identifier}
            onChange={(e) => onChangeIdentifier(e.target.value)}
            placeholder="e.g. aria.chen@student.westfield.edu or STU-2026-8819"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg py-2.5 px-3 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
          />
        </div>
      </div>

      {/* Password */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <label className="font-semibold text-slate-300 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-emerald-400" />
            <span>Digital Passkey</span>
          </label>
          <button
            type="button"
            onClick={onForgotPassword}
            className="text-emerald-400 hover:text-emerald-300 text-[11px] font-medium transition-colors cursor-pointer"
          >
            Forgot passkey?
          </button>
        </div>
        <div className="relative">
          <input
            type={showPassword ? 'text' : 'password'}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••••••"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg py-2.5 pl-3 pr-10 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            {showPassword ? (
              <EyeOff className="w-4 h-4" />
            ) : (
              <Eye className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Remember me */}
      <div className="flex items-center justify-between pt-1">
        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="w-4 h-4 rounded bg-slate-900 border-slate-700 text-emerald-500 focus:ring-emerald-500"
          />
          <span>Trust this academic workstation (30 days)</span>
        </label>
      </div>

      {/* Submit Button */}
      <button
        type="submit"
        disabled={isLoading}
        className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-lg shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
      >
        {isLoading ? (
          <>
            <RefreshCw className="w-4 h-4 animate-spin text-white" />
            <span>Verifying Institutional Credentials...</span>
          </>
        ) : (
          <>
            <span>Authenticate to Paperless Workspace</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </>
        )}
      </button>

      {/* Institutional Federated SSO */}
      <div className="pt-2">
        <div className="relative flex items-center justify-center mb-3">
          <div className="border-t border-slate-800 w-full" />
          <span className="bg-slate-950 px-2 text-[11px] text-slate-400 uppercase tracking-wider absolute">
            Federated Edu-SSO
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleThirdPartySSO('Google Workspace')}
            className="flex items-center justify-center gap-2 py-2 px-3 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg text-xs font-medium text-slate-200 transition-colors cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>Google Campus</span>
          </button>

          <button
            type="button"
            onClick={() => handleThirdPartySSO('EduID / InCommon')}
            className="flex items-center justify-center gap-2 py-2 px-3 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg text-xs font-medium text-slate-200 transition-colors cursor-pointer"
          >
            <div className="w-3.5 h-3.5 rounded bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-[9px]">
              ID
            </div>
            <span>EduID / InCommon</span>
          </button>
        </div>
      </div>
    </form>
  );
};
