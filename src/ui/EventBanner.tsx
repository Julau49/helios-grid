import { AlertTriangle, CheckCircle2, Info, Sparkles, ChevronRight } from 'lucide-react';
import { EVENTS } from '../engine/data_registry';
import { useGameStore } from '../store/useGameStore';

const ONBOARDING_STEPS = [
  { text: 'Construisez une Foreuse Silicium (+80 ₡)', action: 'tile' as const },
  { text: 'Construisez un Labo Télémétrie Ω (+15 Ω)', action: 'tile' as const },
  { text: 'Débloquez votre 1re technologie (+140 ₡)', action: 'tech' as const },
  { text: 'Signez et livrez un contrat (+25 Ω)', action: 'contracts' as const },
  { text: 'Posez un 7e bâtiment sur le maillage (+220 ₡)', action: 'tile' as const },
];

export function EventBanner() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const toast = useGameStore((s) => s.toast);
  const openModal = useGameStore((s) => s.openModal);
  const focusAlertTile = useGameStore((s) => s.focusAlertTile);

  const activeEv = hud.activeEvents[0];
  const evDef = activeEv ? EVENTS.find((e) => e.id === activeEv.id) : null;
  const showOnboarding = hud.era === 1 && hud.onboardingStep < 5;
  const step = ONBOARDING_STEPS[hud.onboardingStep];

  const handleGuideClick = () => {
    if (!step) return;
    if (step.action === 'tech') {
      openModal('tech');
    } else if (step.action === 'contracts') {
      openModal('contracts');
    } else {
      const tid = sim.getSuggestedTileForOnboarding();
      if (tid !== null) focusAlertTile(tid);
    }
  };

  return (
    <div className="fixed top-14 left-0 right-0 z-20 safe-top pointer-events-none flex flex-col items-center gap-1.5 px-3">
      {hud.blackoutSec > 0 && (
        <div className="hud-bar-crisp border-rose-500/70 bg-rose-950/90 text-rose-200 px-3 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 animate-pulse">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>BLACKOUT RÉSEAU — Reprise dans {hud.blackoutSec}s</span>
        </div>
      )}

      {evDef && (
        <div className="hud-bar-crisp border-amber-400/50 text-amber-100 px-3 py-1 rounded-full text-[11px] flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="truncate max-w-[260px]">
            <strong>{evDef.name}</strong> ({activeEv.remainingTicks}s)
          </span>
        </div>
      )}

      {!evDef && showOnboarding && step && (
        <button
          type="button"
          onClick={handleGuideClick}
          className="pointer-events-auto hud-bar-crisp border-cyan-400/45 text-cyan-100 px-3 py-1.5 rounded-full text-[10px] sm:text-[11px] flex items-center gap-1.5 active:scale-[0.98] transition"
        >
          <Info className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
          <span>
            <strong>Mission {hud.onboardingStep + 1}/5 :</strong> {step.text}
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
        </button>
      )}

      {toast && (
        <div
          className={`pointer-events-auto px-3.5 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 shadow-lg border transition ${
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
