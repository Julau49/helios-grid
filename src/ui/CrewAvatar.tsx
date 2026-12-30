import type { SpeakerId } from '../engine/radio_engine';

/**
 * Portraits SVG illustrés chaleureux pour les 4 voix de l'équipage (v7.0) :
 * Elena (visière ambre souple), Kaelen (lunettes & col sauge),
 * Marek (casque cuivre robuste), I.R.I.S. (œil géométrique aqua-lavande).
 */
export function CrewAvatar({
  speaker,
  size = 32,
  className = '',
}: {
  speaker: SpeakerId;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      className={`shrink-0 rounded-full ${className}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`hg-av-${speaker}`} cx="35%" cy="28%" r="75%">
          {speaker === 'elena' && (
            <>
              <stop offset="0%" stopColor="#3b3656" />
              <stop offset="100%" stopColor="#1b2646" />
            </>
          )}
          {speaker === 'kaelen' && (
            <>
              <stop offset="0%" stopColor="#26474d" />
              <stop offset="100%" stopColor="#14293d" />
            </>
          )}
          {speaker === 'marek' && (
            <>
              <stop offset="0%" stopColor="#46322f" />
              <stop offset="100%" stopColor="#21223b" />
            </>
          )}
          {speaker === 'iris' && (
            <>
              <stop offset="0%" stopColor="#234866" />
              <stop offset="100%" stopColor="#152344" />
            </>
          )}
        </radialGradient>
      </defs>

      <circle
        cx="20"
        cy="20"
        r="19"
        fill={`url(#hg-av-${speaker})`}
        stroke={
          speaker === 'elena'
            ? '#f5c36e'
            : speaker === 'kaelen'
              ? '#7fdcb5'
              : speaker === 'marek'
                ? '#e6a870'
                : '#72e3ff'
        }
        strokeWidth="1.4"
        strokeOpacity="0.72"
      />

      {speaker === 'elena' && (
        <g>
          {/* Épaules & col ambre */}
          <path d="M9 37 C10 28 14 25.5 20 25.5 C26 25.5 30 28 31 37" fill="#32466e" />
          <path d="M14 26.5 Q20 30 26 26.5 L25 29 Q20 32.5 15 29 Z" fill="#f5c36e" />
          {/* Cheveux souples */}
          <path d="M12.5 17 C12.5 10.5 15.8 8.5 20 8.5 C24.2 8.5 27.5 10.5 27.5 17 L28.5 22 L25 22 L15 22 L11.5 22 Z" fill="#4f3742" />
          {/* Visage */}
          <ellipse cx="20" cy="18.2" rx="6.2" ry="6.8" fill="#f0d3b6" />
          {/* Visière ambre relevée */}
          <path d="M13.2 14.4 Q20 11.4 26.8 14.4 L26.2 16.4 Q20 14.0 13.8 16.4 Z" fill="#f5c36e" fillOpacity="0.90" />
          {/* Sourire discret */}
          <path d="M17.8 21.8 Q20 23.0 22.2 21.8" fill="none" stroke="#996b52" strokeWidth="1.1" strokeLinecap="round" />
        </g>
      )}

      {speaker === 'kaelen' && (
        <g>
          {/* Col roulé sauge */}
          <path d="M9 37 C10 28 14 25.5 20 25.5 C26 25.5 30 28 31 37" fill="#3a6b62" />
          <rect x="16" y="23.5" width="8" height="4.2" rx="2" fill="#7fdcb5" fillOpacity="0.72" />
          {/* Cheveux */}
          <path d="M13.5 16.5 C13.5 10.8 16.5 8.8 20.5 9 C24.4 9.2 26.8 11.5 26.5 16.5" fill="#2c354c" />
          {/* Visage */}
          <ellipse cx="20" cy="18" rx="6" ry="6.6" fill="#eed6c2" />
          {/* Lunettes rondes */}
          <circle cx="17.2" cy="17.6" r="2.35" fill="#a8f0e4" fillOpacity="0.22" stroke="#2f4d56" strokeWidth="1.1" />
          <circle cx="22.8" cy="17.6" r="2.35" fill="#a8f0e4" fillOpacity="0.22" stroke="#2f4d56" strokeWidth="1.1" />
          <line x1="19.55" y1="17.6" x2="20.45" y2="17.6" stroke="#2f4d56" strokeWidth="1.0" />
          <path d="M18.2 21.7 Q20 22.1 21.8 21.7" fill="none" stroke="#8f6a56" strokeWidth="1.0" strokeLinecap="round" />
        </g>
      )}

      {speaker === 'marek' && (
        <g>
          {/* Manteau cuivre robuste */}
          <path d="M8 37 C9 27.5 13.5 25 20 25 C26.5 25 31 27.5 32 37" fill="#8f5742" />
          <path d="M12.5 26 L20 31.5 L27.5 26" fill="none" stroke="#f0c07c" strokeWidth="1.6" strokeLinejoin="round" />
          {/* Visage */}
          <ellipse cx="20" cy="18" rx="6.6" ry="6.8" fill="#dfb696" />
          {/* Casque/bandeau cuivre + micro */}
          <path d="M12.6 17.5 C12.6 10.5 16 8.5 20 8.5 C24 8.5 27.4 10.5 27.4 17.5" fill="none" stroke="#e6a870" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="11.5" y="15.5" width="2.6" height="5" rx="1.2" fill="#e6a870" />
          <path d="M13 20 Q16 22.8 18.8 22.4" fill="none" stroke="#e6a870" strokeWidth="1.1" strokeLinecap="round" />
          {/* Barbe courte */}
          <path d="M14.2 19.6 C14.6 24.4 25.4 24.4 25.8 19.6 C23.8 21.4 16.2 21.4 14.2 19.6 Z" fill="#4f372f" fillOpacity="0.80" />
        </g>
      )}

      {speaker === 'iris' && (
        <g>
          {/* Halo orbital lavande/aqua */}
          <circle cx="20" cy="20" r="13.2" fill="none" stroke="#a69eff" strokeWidth="0.9" strokeOpacity="0.55" strokeDasharray="3 2.5" />
          <ellipse cx="20" cy="20" rx="12" ry="7.4" fill="#6ee6ff" fillOpacity="0.14" stroke="#72e3ff" strokeWidth="1.3" />
          {/* Iris géométrique */}
          <polygon points="20,12.5 26,20 20,27.5 14,20" fill="#a69eff" fillOpacity="0.34" stroke="#d8f7ff" strokeWidth="1.2" />
          <circle cx="20" cy="20" r="3.0" fill="#faf4e8" />
          <circle cx="20" cy="20" r="1.4" fill="#329bd0" />
          <circle cx="11" cy="20" r="1.2" fill="#72e3ff" />
          <circle cx="29" cy="20" r="1.2" fill="#f5c36e" />
        </g>
      )}
    </svg>
  );
}
