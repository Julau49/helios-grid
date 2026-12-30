import { ECONOMY_CONFIG } from '../engine/data_registry';
import { useGameStore } from '../store/useGameStore';

/**
 * Horloge analogique douce du terminateur solaire au-dessus du Noyau Q.G. (v7.0) :
 * pilule arrondie « Jour 54s » / « Nuit 42s » harmonisée avec la palette Atlas Poétique.
 */
export function TerminatorClock() {
  const sim = useGameStore((s) => s.sim);
  const hud = useGameStore((s) => s.hud);

  const hqTid = sim.getHQTileId();
  const hqTile = sim.tiles[hqTid];
  if (!hqTile || sim.state.planetModifier === 'tidally_locked') return null;

  const hqLon = Math.atan2(hqTile.normal[2], hqTile.normal[0]);
  const phase = ((sim.state.sunAngle - hqLon) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  const isDay = phase < Math.PI * 0.5 || phase > Math.PI * 1.5;
  const nextBoundary = isDay
    ? phase < Math.PI * 0.5
      ? Math.PI * 0.5 - phase
      : Math.PI * 2.5 - phase
    : Math.PI * 1.5 - phase;
  const secRemaining = Math.max(0, Math.round((nextBoundary / (Math.PI * 2)) * ECONOMY_CONFIG.ticksPerCycle));

  const cx = 14;
  const cy = 14;
  const r = 10;
  const dotX = cx + Math.sin(phase) * r;
  const dotY = cy - Math.cos(phase) * r;

  return (
    <div
      className="hud-bar-crisp !rounded-full px-2.5 py-1 flex items-center gap-1.5 text-[10px] shrink-0 pointer-events-auto"
      title={isDay ? `Crépuscule dans ${secRemaining}s` : `Aube dans ${secRemaining}s`}
      data-cycle={hud.cycle}
    >
      <svg viewBox="0 0 28 28" className="w-5 h-5 shrink-0">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(169,189,221,0.34)" strokeWidth="2.5" />
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="var(--hg-amber)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx={dotX} cy={dotY} r="2.7" fill={isDay ? '#ffe8b8' : 'var(--hg-plasma)'} />
      </svg>
      <span className={isDay ? 'text-[var(--hg-amber)] whitespace-nowrap' : 'text-[var(--hg-plasma)] whitespace-nowrap'}>
        <span className="font-display font-medium">{isDay ? 'Jour' : 'Nuit'}</span>{' '}
        <span className="font-telemetry">{secRemaining}s</span>
      </span>
    </div>
  );
}
