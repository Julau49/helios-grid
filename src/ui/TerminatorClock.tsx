import { ECONOMY_CONFIG } from '../engine/data_registry';
import { useGameStore } from '../store/useGameStore';

/**
 * Horloge analogique épurée du terminateur solaire au-dessus du Noyau Q.G. :
 * arc doré (jour) / arc ardoise (nuit) + curseur + secondes restantes avant la bascule.
 */
export function TerminatorClock() {
  const sim = useGameStore((s) => s.sim);
  const hud = useGameStore((s) => s.hud);

  const hqTid = sim.getHQTileId();
  const hqTile = sim.tiles[hqTid];
  if (!hqTile || sim.state.planetModifier === 'tidally_locked') return null;

  const hqLon = Math.atan2(hqTile.normal[2], hqTile.normal[0]);
  // Phase solaire locale [0..2PI) : 0 = midi, PI/2 = coucher, PI = minuit, 3PI/2 = lever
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
      className="hud-bar-crisp px-2 py-1 flex items-center gap-1.5 text-[9.5px] font-telemetry shrink-0 pointer-events-auto"
      title={isDay ? 'Crépuscule dans ' + secRemaining + 's' : 'Aube dans ' + secRemaining + 's'}
      data-cycle={hud.cycle}
    >
      <svg viewBox="0 0 28 28" className="w-5 h-5 shrink-0">
        {/* Arc nuit */}
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(140,150,164,0.38)" strokeWidth="2.5" />
        {/* Arc jour supérieur */}
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="#F2A65A"
          strokeWidth="2.5"
        />
        <circle cx={dotX} cy={dotY} r="2.7" fill={isDay ? '#FFE4B5' : '#2CE6FF'} />
      </svg>
      <span className={isDay ? 'text-[#F2A65A] whitespace-nowrap' : 'text-[#9AD1E8] whitespace-nowrap'}>
        <span className="sm:hidden">{isDay ? 'J' : 'N'} {secRemaining}s</span>
        <span className="hidden sm:inline">{isDay ? 'JOUR' : 'NUIT'} {secRemaining}s</span>
      </span>
    </div>
  );
}
