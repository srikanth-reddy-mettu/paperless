import React, { useState } from 'react';
import { Leaf, TreePine, Droplets, Wind, Sliders, CheckCircle2 } from 'lucide-react';
import { PaperlessSubmission } from '../types';

interface EcoImpactPanelProps {
  submissions: PaperlessSubmission[];
}

export const EcoImpactPanel: React.FC<EcoImpactPanelProps> = ({ submissions }) => {
  const [cohortSize, setCohortSize] = useState<number>(450);

  // Standard academic paper consumption math: average student uses ~1,200 sheets of paper/year
  // 1 tree = ~8,333 sheets of standard copy paper; 1 sheet = ~10g CO2; ~10L water per sheet
  const estimatedSheets = cohortSize * 1200;
  const treesSpared = (estimatedSheets / 8333).toFixed(1);
  const carbonSparedKg = Math.round(estimatedSheets * 0.01);
  const waterSparedLiters = Math.round(estimatedSheets * 1.8);

  return (
    <div className="relative flex flex-col justify-between h-full rounded-2xl overflow-hidden border border-slate-800 bg-slate-900/60 backdrop-blur-xl p-6 sm:p-8">
      {/* Background Hero Image with measured scrim */}
      <div className="absolute inset-0 z-0">
        <img
          src="/src/assets/images/paperless_campus_hero_1790863107689.jpg"
          alt="Sustainable university campus with students using digital slates"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center filter brightness-[0.38] contrast-[1.08]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/80 to-slate-950/40" />
      </div>

      {/* Content Layer */}
      <div className="relative z-10 space-y-6">
        {/* Header Kicker */}
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
            <Leaf className="w-4 h-4" />
            <span className="tracking-wide uppercase">Zero-Waste Academic Infrastructure</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-serif text-white mt-2 leading-tight">
            Every syllabi, exam, and thesis. Cryptographically authenticated, 100% paperless.
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
            Eliminating 42+ million sheets across 18 partner universities through digital slate ink, instantaneous grading rubrics, and automated compliance.
          </p>
        </div>

        {/* Global Live Ticker */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-950/70 border border-slate-800/90 rounded-xl p-3.5 backdrop-blur-md">
          <div>
            <div className="text-[11px] text-slate-400 uppercase tracking-wider">Sheets Saved</div>
            <div className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
              1,845,200
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <TreePine className="w-3 h-3 text-emerald-400" />
              <span>Trees Saved</span>
            </div>
            <div className="text-lg font-bold text-emerald-400 font-mono tabular-nums mt-0.5">
              221.4
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Wind className="w-3 h-3 text-cyan-400" />
              <span>CO₂ Avoided</span>
            </div>
            <div className="text-lg font-bold text-cyan-300 font-mono tabular-nums mt-0.5">
              18.45 t
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Droplets className="w-3 h-3 text-blue-400" />
              <span>Water Spared</span>
            </div>
            <div className="text-lg font-bold text-blue-300 font-mono tabular-nums mt-0.5">
              3.32 M L
            </div>
          </div>
        </div>

        {/* Interactive Cohort Impact Simulator */}
        <div className="bg-slate-950/80 border border-slate-800/90 rounded-xl p-4 space-y-3 backdrop-blur-md">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-emerald-400" />
              <span>Interactive Department Savings Calculator</span>
            </span>
            <span className="font-mono text-emerald-400 font-bold tabular-nums">
              {cohortSize} students
            </span>
          </div>

          <input
            type="range"
            min={50}
            max={2500}
            step={25}
            value={cohortSize}
            onChange={(e) => setCohortSize(Number(e.target.value))}
            className="w-full accent-emerald-500 cursor-pointer"
          />

          <div className="flex items-center justify-between text-xs text-slate-300 pt-1 border-t border-slate-800/80">
            <div>
              <span className="text-slate-400">Annual Pages:</span>{' '}
              <span className="font-mono font-bold text-white tabular-nums">
                {estimatedSheets.toLocaleString()}
              </span>
            </div>
            <div className="hidden sm:block text-slate-500">·</div>
            <div>
              <span className="text-slate-400">Trees:</span>{' '}
              <span className="font-mono font-bold text-emerald-400 tabular-nums">
                {treesSpared}
              </span>
            </div>
            <div className="hidden sm:block text-slate-500">·</div>
            <div>
              <span className="text-slate-400">CO₂:</span>{' '}
              <span className="font-mono font-bold text-cyan-300 tabular-nums">
                {carbonSparedKg.toLocaleString()} kg
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Live Submissions Feed */}
      <div className="relative z-10 mt-6 pt-4 border-t border-slate-800/80">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
          <span className="font-semibold uppercase tracking-wider text-[11px] text-slate-300">
            Live Paperless Submissions Stream
          </span>
          <span className="flex items-center gap-1.5 text-emerald-400 text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
            <span>Encrypted Network</span>
          </span>
        </div>

        <div className="space-y-2">
          {submissions.slice(0, 3).map((sub) => (
            <div
              key={sub.id}
              className="flex items-center justify-between text-xs bg-slate-950/60 p-2 rounded-lg border border-slate-800/60"
            >
              <div className="truncate mr-3">
                <p className="font-medium text-slate-200 truncate">{sub.title}</p>
                {/* Clean unboxed metadata with separators (no pill badges) */}
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  <span>{sub.studentName}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{sub.course}</span>
                </p>
              </div>

              <div className="text-right shrink-0">
                <span className="text-emerald-400 font-mono font-semibold tabular-nums text-[11px]">
                  +{sub.sheetsSaved} sheets saved
                </span>
                <p className="text-[10px] text-slate-500 font-mono mt-0.5">{sub.timestamp}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
