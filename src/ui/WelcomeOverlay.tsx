import { useState } from 'react';
import { soundEngine } from '../audio/SoundEngine';
import { getPlanetIdentity } from '../engine/toponymy';
import { useGameStore } from '../store/useGameStore';
import { BoltIcon, CrosshairIcon, OrbitIcon } from './Icons';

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

  const id = getPlanetIdentity(sim.state.seed);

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
    <div className="fixed inset-0 z-50 bg-[#090C10]/88 flex items-center justify-center p-4 safe-top safe-bottom">
      <div className="hud-bar-crisp aero-reticle max-w-sm w-full p-5 space-y-4">
        <div className="text-center space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[9.5px] font-telemetry uppercase tracking-[0.22em] text-[#F2A65A]">
            <OrbitIcon className="w-3.5 h-3.5" />
            {id.fullDesignation}
          </div>
          <h1 className="text-2xl font-black tracking-[0.18em] text-[#EAE4D3]">HELIOS GRID</h1>
          <p className="text-xs text-[#EAE4D3]/75 leading-relaxed">
            Établissez le réseau énergétique orbital et élevez l’Anneau de Dyson.
          </p>
        </div>

        <div className="space-y-2 text-[11px] font-telemetry aero-card p-3">
          <div className="flex items-center gap-2.5 text-[#EAE4D3]">
            <CrosshairIcon className="w-4 h-4 text-[#F2A65A] shrink-0" />
            <span>Glisser / Pincer pour orbiter et viser</span>
          </div>
          <div className="flex items-center gap-2.5 text-[#EAE4D3]">
            <BoltIcon className="w-4 h-4 text-[#2CE6FF] shrink-0" />
            <span>Reliez vos structures côte à côte</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleStart}
          className="w-full py-3 aero-btn bg-[#F2A65A] text-[#090C10] font-telemetry uppercase tracking-[0.2em] font-bold text-xs active:scale-[0.98] transition"
        >
          Établir l’Orbite
        </button>
      </div>
    </div>
  );
}
