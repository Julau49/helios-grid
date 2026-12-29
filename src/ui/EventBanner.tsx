import { AlertTriangle, CheckCircle2, Info, Sparkles } from 'lucide-react';
import { EVENTS } from '../engine/data_registry';
import { useGameStore } from '../store/useGameStore';

const ONBOARDING_STEPS = [
  'Touchez une tuile et construisez une Foreuse Silicium',
  'Construisez un Laboratoire de Télémétrie (Ω)',
  'Débloquez votre 1re technologie dans l’onglet Tech',
  'Acceptez et livrez un contrat dans Contrats',
  'Déployez un 7e bâtiment pour consolider le maillage',
];

export function EventBanner() {
  const hud = useGameStore((s) => s.hud);
  const toast = useGameStore((s) => s.toast);

  const activeEv = hud.activeEvents[0];
  const evDef = activeEv ? EVENTS.find((e) => e.id === activeEv.id) : null;
  const showOnboarding = hud.era === 1 && hud.onboardingStep < 5;

  return (
    <div className="fixed top-14 left-0 right-0 z-20 safe-top pointer-events-none flex flex-col items-center gap-1.5 px-3">
      {hud.blackoutSec > 0 && (
        <div className="glass-tactical border-rose-500/60 bg-rose-950/70 text-rose-200 px-3 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 animate-pulse">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>BLACKOUT RÉSEAU — Reprise dans {hud.blackoutSec}s</span>
        </div>
      )}

      {evDef && (
        <div className="glass-tactical border-amber-400/40 text-amber-100 px-3 py-1 rounded-full text-[11px] flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="truncate max-w-[260px]">
            <strong>{evDef.name}</strong> ({activeEv.remainingTicks}s)
          </span>
        </div>
      )}

      {!evDef && showOnboarding && (
        <div className="glass-tactical border-cyan-400/30 text-cyan-100 px-3 py-1 rounded-full text-[10px] sm:text-[11px] flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
          <span>
            Mission {hud.onboardingStep + 1}/5 : {ONBOARDING_STEPS[hud.onboardingStep]}
          </span>
        </div>
      )}

      {toast && (
        <div
          className={`pointer-events-auto px-3.5 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 shadow-lg border backdrop-blur-md transition ${
            toast.kind === 'error'
              ? 'bg-rose-950/90 border-rose-500/50 text-rose-100'
              : toast.kind === 'success'
                ? 'bg-emerald-950/90 border-emerald-400/50 text-emerald-100'
                : 'bg-slate-900/90 border-cyan-400/40 text-cyan-100'
          }`}
        >
          {toast.kind === 'success' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
          ) : toast.kind === 'error' ? (
            <AlertTriangle className="w-3.5 h-3.5 text-rose-300" />
          ) : (
            <Info className="w-3.5 h-3.5 text-cyan-300" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
