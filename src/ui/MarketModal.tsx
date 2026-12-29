import { X, TrendingUp, TrendingDown } from 'lucide-react';
import { ALL_RESOURCES, ECONOMY_CONFIG, FACTIONS_CONFIG } from '../engine/data_registry';
import { getLaunchCost } from '../engine/market_engine';
import { computeModifiers } from '../engine/tech_engine';
import { useGameStore } from '../store/useGameStore';

export function MarketModal() {
  const hud = useGameStore((s) => s.hud);
  const sim = useGameStore((s) => s.sim);
  const openModal = useGameStore((s) => s.openModal);
  const sellResource = useGameStore((s) => s.sellResource);
  const buyResource = useGameStore((s) => s.buyResource);
  const setAutoSell = useGameStore((s) => s.setAutoSell);
  const takeLoan = useGameStore((s) => s.takeLoan);
  const repayLoan = useGameStore((s) => s.repayLoan);

  const mods = computeModifiers(sim.state);
  const canBuy = mods.unlockMarketBuy || mods.earlyMarketBuy;
  const launch50 = getLaunchCost(sim.state, 50, mods);

  return (
    <div className="fixed inset-0 z-40 bg-[#05070C]/96 flex flex-col safe-top safe-bottom">
      <div className="flex items-center justify-between px-4 py-3 border-b border-cyan-500/20">
        <div>
          <h2 className="text-sm font-bold tracking-wider uppercase text-amber-300">Marché Orbital</h2>
          <p className="text-[11px] font-mono text-slate-400">
            Taxe lancement : {launch50.waivedByElevator ? '0 ₡ (Ascenseur Orbital)' : `${launch50.credits} ₡`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal(null)}
          className="w-9 h-9 rounded-xl glass-tactical flex items-center justify-center text-slate-200"
          aria-label="Fermer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5">
        {ALL_RESOURCES.map((rid) => {
          const cfg = ECONOMY_CONFIG.resources[rid];
          const entry = hud.market[rid];
          const stock = Math.floor(hud.resources[rid]);
          const minP = Math.min(...entry.history, entry.price);
          const maxP = Math.max(...entry.history, entry.price) + 0.01;
          const up = entry.price >= entry.equilibrium;
          const autoThresh = hud.autoSellThresholds[rid] ?? 0;

          return (
            <div key={rid} className="glass-tactical rounded-2xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-xs" style={{ color: cfg.color }}>
                      {cfg.symbol}
                    </span>
                    <span className="text-xs font-medium text-slate-100">{cfg.name}</span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    Stock : {stock} / {hud.storageCap}
                  </div>
                </div>
                <div className="text-right font-mono">
                  <div className="text-xs font-bold text-amber-300 flex items-center justify-end gap-1">
                    {up ? <TrendingUp className="w-3 h-3 text-emerald-400" /> : <TrendingDown className="w-3 h-3 text-rose-400" />}
                    {entry.price.toFixed(1)} ₡
                  </div>
                  {mods.marketForecast && (
                    <div className="text-[9px] text-cyan-300">
                      Prév. {entry.forecast.map((v) => v.toFixed(1)).join(' → ')}
                    </div>
                  )}
                </div>
              </div>

              {/* Sparkline */}
              <svg viewBox="0 0 220 28" className="w-full h-7">
                <polyline
                  fill="none"
                  stroke={cfg.color}
                  strokeWidth="2"
                  points={entry.history
                    .map((v, i) => {
                      const x = (i / Math.max(1, entry.history.length - 1)) * 220;
                      const y = 24 - ((v - minP) / Math.max(0.1, maxP - minP)) * 20;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ')}
                />
              </svg>

              <div className="flex flex-wrap gap-1.5">
                {(() => {
                  const sell25Net = Math.floor(Math.min(25, stock) * entry.price * mods.tradeMarginMult - launch50.credits);
                  const sell100Net = Math.floor(Math.min(100, stock) * entry.price * mods.tradeMarginMult - launch50.credits);
                  const halfQty = Math.floor(stock * 0.5);
                  const sellHalfNet = Math.floor(halfQty * entry.price * mods.tradeMarginMult - launch50.credits);
                  return (
                    <>
                      <button
                        type="button"
                        disabled={stock < 1 || sell25Net <= 0 || hud.credits < launch50.credits}
                        onClick={() => sellResource(rid, 25)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-semibold disabled:opacity-35"
                      >
                        Vendre 25 {stock >= 1 && sell25Net > 0 ? `(+${sell25Net}₡)` : ''}
                      </button>
                      <button
                        type="button"
                        disabled={stock < 25 || sell100Net <= 0 || hud.credits < launch50.credits}
                        onClick={() => sellResource(rid, 100)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-semibold disabled:opacity-35"
                      >
                        Vendre 100 {stock >= 25 && sell100Net > 0 ? `(+${sell100Net}₡)` : ''}
                      </button>
                      <button
                        type="button"
                        disabled={halfQty < 1 || sellHalfNet <= 0 || hud.credits < launch50.credits}
                        onClick={() => sellResource(rid, halfQty)}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-semibold disabled:opacity-35"
                      >
                        50 % {halfQty >= 1 && sellHalfNet > 0 ? `(+${sellHalfNet}₡)` : ''}
                      </button>
                    </>
                  );
                })()}
                {canBuy && (
                  <button
                    type="button"
                    onClick={() => buyResource(rid, 25)}
                    className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[10px] font-semibold"
                  >
                    Acheter 25
                  </button>
                )}
                {mods.autoSellEnabled && (
                  <button
                    type="button"
                    onClick={() => setAutoSell(rid, autoThresh > 0 ? undefined : Math.round(hud.storageCap * 0.65))}
                    className={`px-2 py-1.5 rounded-lg text-[10px] border ${
                      autoThresh > 0
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-slate-900 border-slate-700 text-slate-400'
                    }`}
                  >
                    Auto {autoThresh > 0 ? `>${autoThresh}` : 'OFF'}
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {/* Obligations & Prêts */}
        <div className="glass-tactical rounded-2xl p-3 space-y-2">
          <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Prêts Stratégiques</h3>
          {hud.loans.map((l) => (
            <div key={l.id} className="flex items-center justify-between text-xs bg-slate-900/70 rounded-lg px-2.5 py-1.5">
              <span className="font-mono text-rose-300">
                Reste {Math.round(l.remainingCredits)} ₡ ({l.perCyclePayment}/cycle)
              </span>
              <button
                type="button"
                onClick={() => repayLoan(l.id)}
                className="px-2 py-1 rounded bg-cyan-500/20 text-cyan-200 text-[10px]"
              >
                Rembourser
              </button>
            </div>
          ))}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            {FACTIONS_CONFIG.loanOffers.map((offer) => (
              <button
                key={offer.id}
                type="button"
                onClick={() => takeLoan(offer.id)}
                className="rounded-xl p-2 bg-slate-900/70 border border-slate-700/60 text-left text-[10px]"
              >
                <div className="font-semibold text-slate-100">{offer.name}</div>
                <div className="font-mono text-amber-300">+{offer.amount.toLocaleString('fr-FR')} ₡</div>
                <div className="text-slate-400">
                  Ère {offer.minEra}+ · {(offer.interestRate * mods.loanInterestMult * 100).toFixed(0)} % int.
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
