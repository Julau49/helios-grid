import { useState } from 'react';
import { Hand, Maximize2, Crosshair, Zap, Orbit } from 'lucide-react';
import { soundEngine } from '../audio/SoundEngine';
import { useGameStore } from '../store/useGameStore';

const WELCOME_KEY = 'helios_welcome_seen_v4';

function hasSeenWelcome(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage?.getItem(WELCOME_KEY) === '1';
  } catch {
    return false;
  }
}

export function WelcomeOverlay() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const focusAlertTile = useGameStore((s) => s.focusAlertTile);
  const [visible, setVisible] = useState(() => !hasSeenWelcome() && hud.cycle === 0 && hud.onboardingStep === 0);

  if (!visible) return null;

  const handleStart = () => {
    soundEngine.unlock();
    soundEngine.playSuccess();
    try {
      window.localStorage?.setItem(WELCOME_KEY, '1');
    } catch {
      // ignore
    }
    setVisible(false);
    focusAlertTile(sim.getFirstBuildingTileId());
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#05070C]/92 flex items-center justify-center p-4 safe-top safe-bottom">
      <div className="hud-bar-crisp rounded-3xl max-w-sm w-full p-5 space-y-4 border-cyan-400/45">
        <div className="text-center space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-[10px] font-mono uppercase tracking-widest text-cyan-300">
            <Orbit className="w-3 h-3" /> Briefing Orbital
          </div>
          <h1 className="text-xl font-black tracking-wider text-slate-100">HELIOS GRID</h1>
          <p className="text-xs text-slate-300 leading-relaxed">
            Bâtissez un réseau énergétique et industriel planétaire jusqu’à l’assemblage de l’<strong>Anneau de Dyson</strong>.
          </p>
        </div>

        <div className="space-y-2 text-xs bg-slate-950/70 rounded-2xl p-3 border border-slate-800">
          <div className="flex items-center gap-2.5 text-slate-200">
            <Hand className="w-4 h-4 text-cyan-300 shrink-0" />
            <span><strong>Glisser</strong> pour orbiter autour de la planète</span>
          </div>
          <div className="flex items-center gap-2.5 text-slate-200">
            <Maximize2 className="w-4 h-4 text-cyan-300 shrink-0" />
            <span><strong>Pincer / molette</strong> pour zoomer</span>
          </div>
          <div className="flex items-center gap-2.5 text-slate-200">
            <Crosshair className="w-4 h-4 text-amber-300 shrink-0" />
            <span><strong>Toucher une tuile</strong> pour construire ou inspecter</span>
          </div>
          <div className="flex items-center gap-2.5 text-slate-200">
            <Zap className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>Reliez vos bâtiments <strong>côte à côte</strong> (ou par Pylône HT)</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleStart}
          className="w-full py-3 rounded-2xl bg-cyan-400 text-slate-950 font-bold text-sm tracking-wide active:scale-[0.98] transition"
        >
          Déployer le Commandement
        </button>
      </div>
    </div>
  );
}
