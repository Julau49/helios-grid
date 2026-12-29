import { useEffect, useState } from 'react';
import { SPEAKERS, type SpeakerId } from '../engine/radio_engine';
import { useGameStore } from '../store/useGameStore';
import { CloseIcon } from './Icons';

function RadarPortrait({ speaker, color }: { speaker: SpeakerId; color: string }) {
  return (
    <svg viewBox="0 0 40 40" className="w-10 h-10 shrink-0 bg-[#090C10] border border-[#EAE4D3]/15">
      {/* Lignes radar subtiles */}
      <circle cx="20" cy="20" r="16" fill="none" stroke={color} strokeOpacity="0.22" strokeWidth="0.8" />
      <line x1="0" y1="20" x2="40" y2="20" stroke={color} strokeOpacity="0.16" strokeWidth="0.7" />
      <line x1="20" y1="0" x2="20" y2="40" stroke={color} strokeOpacity="0.16" strokeWidth="0.7" />
      {/* Silhouette monochrome stylisée distincte */}
      {speaker === 'elena' && (
        <g stroke={color} strokeWidth="1.4" fill={color} fillOpacity="0.14">
          <circle cx="20" cy="15" r="5.5" />
          <path d="M10 34C11 26 15 23 20 23C25 23 29 26 30 34" />
          <path d="M13 14L27 14" strokeWidth="1.8" />
          <path d="M26 15L28 20L24 21" fill="none" />
        </g>
      )}
      {speaker === 'kaelen' && (
        <g stroke={color} strokeWidth="1.4" fill={color} fillOpacity="0.14">
          <polygon points="20,8 26,13 25,21 20,24 15,21 14,13" />
          <path d="M10 34L14 26L20 29L26 26L30 34" />
          <line x1="15" y1="15" x2="25" y2="15" strokeWidth="1.6" />
        </g>
      )}
      {speaker === 'marek' && (
        <g stroke={color} strokeWidth="1.4" fill={color} fillOpacity="0.14">
          <rect x="14.5" y="9.5" width="11" height="12" />
          <path d="M9 34L13 24L20 27L27 24L31 34" />
          <path d="M14.5 14H25.5" strokeWidth="2" />
        </g>
      )}
      {speaker === 'iris' && (
        <g stroke={color} strokeWidth="1.2" fill="none">
          <polygon points="20,6 32,20 20,34 8,20" fill={color} fillOpacity="0.12" />
          <path d="M6 20H13L16 14L20 26L24 12L27 20H34" strokeWidth="1.5" />
          <circle cx="20" cy="20" r="2.2" fill={color} />
        </g>
      )}
    </svg>
  );
}

/**
 * Module de Transmission Radio Orbital non bloquant :
 * portrait vectoriel radar + mini-oscillogramme animé 4 s + 1 à 2 lignes humaines incisives.
 */
export function RadioComms() {
  const radio = useGameStore((s) => s.activeRadio);
  const dismissRadio = useGameStore((s) => s.dismissRadio);
  const openJournal = useGameStore((s) => s.openJournal);
  const [oscActive, setOscActive] = useState(false);

  useEffect(() => {
    if (!radio) return;
    setOscActive(true);
    const oscTimer = window.setTimeout(() => setOscActive(false), 4000);
    const hideTimer = window.setTimeout(() => dismissRadio(radio.seq), 6800);
    return () => {
      window.clearTimeout(oscTimer);
      window.clearTimeout(hideTimer);
    };
  }, [radio, dismissRadio]);

  if (!radio) return null;

  const meta = SPEAKERS[radio.speaker];

  return (
    <div className="w-full max-w-md self-start pointer-events-auto ml-0 sm:ml-2">
      <div
        className="hud-bar-crisp px-2.5 py-2 flex items-start gap-2.5"
        style={{ borderColor: `${meta.color}70` }}
      >
        <RadarPortrait speaker={radio.speaker} color={meta.color} />

        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
              <span
                className="text-[10px] font-telemetry uppercase font-bold tracking-wider leading-tight"
                style={{ color: meta.color }}
              >
                {meta.name}
              </span>
              {/* Mini-oscillogramme audio animé pendant 4 s */}
              <div className="flex items-center gap-[2px] h-2.5 shrink-0" aria-hidden="true">
                {[0, 0.14, 0.28, 0.08, 0.22].map((d, i) => (
                  <span
                    key={i}
                    className={`w-[2px] h-full ${oscActive ? 'osc-bar' : 'opacity-30'}`}
                    style={{
                      backgroundColor: meta.color,
                      animationDelay: `${d}s`,
                    }}
                  />
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismissRadio(radio.seq)}
              className="text-[#8C96A4] hover:text-[#EAE4D3] p-0.5 shrink-0"
              aria-label="Fermer la transmission"
            >
              <CloseIcon className="w-3 h-3" />
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <p className="text-[11px] leading-snug text-[#EAE4D3]/92 flex-1">{radio.text}</p>
            <button
              type="button"
              onClick={() => openJournal('archives')}
              className="text-[8.5px] font-telemetry uppercase text-[#8C96A4] hover:text-[#F2A65A] shrink-0"
            >
              Archive
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
