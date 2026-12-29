import { ALL_RESOURCES, ECONOMY_CONFIG, FACTIONS_CONFIG } from '../engine/data_registry';
import { getLaunchCost } from '../engine/market_engine';
import { computeModifiers } from '../engine/tech_engine';
import { useGameStore } from '../store/useGameStore';
import { CloseIcon, TrendDownIcon, TrendUpIcon } from './Icons';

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
    <div className="fixed inset-0 z-40 bg-[#090C10] flex flex-col safe-top safe-bottom">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#F2A65A]/22 bg-[#10161E] shrink-0">
        <div>
          <div className="text-[9px] font-telemetry uppercase tracking-[0.2em] text-[#F2A65A]">
            Bourse Orbitale // Cotations Live
          </div>
          <h2 className="text-sm font-bold tracking-wider uppercase text-[#EAE4D3]">Marché & Fret</h2>
          <p className="text-[10px] font-telemetry text-[#8C96A4]">
            Taxe orbite : {launch50.waivedByElevator ? '0 ₡ (Ascenseur)' : `${launch50.credits} ₡`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal(null)}
          className="w-9 h-9 aero-btn bg-[#090C10] border border-[#F2A65A]/35 flex items-center justify-center text-[#EAE4D3]"
          aria-label="Fermer"
        >
          <CloseIcon className="w-4 h-4" />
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
            <div key={rid} className="aero-card p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-telemetry font-bold text-xs tracking-wider" style={{ color: cfg.color }}>
                      {cfg.symbol}
                    </span>
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#EAE4D3]">{cfg.name}</span>
                  </div>
                  <div className="text-[10px] font-telemetry text-[#8C96A4]">
                    SOUTE {stock} / {hud.storageCap}
                  </div>
                </div>
                <div className="text-right font-telemetry">
                  <div className="text-xs font-bold text-[#F2A65A] flex items-center justify-end gap-1">
                    {up ? (
                      <TrendUpIcon className="w-3 h-3 text-[#34D399]" />
                    ) : (
                      <TrendDownIcon className="w-3 h-3 text-[#FF3B30]" />
                    )}
                    {entry.price.toFixed(1)} ₡
                  </div>
                  {mods.marketForecast && (
                    <div className="text-[9px] text-[#2CE6FF]">
                      PRÉV {entry.forecast.map((v) => v.toFixed(1)).join(' › ')}
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-[#090C10] border border-[#EAE4D3]/10 px-1.5 py-1">
                <svg viewBox="0 0 220 28" className="w-full h-7">
                  <line x1="0" y1="14" x2="220" y2="14" stroke="rgba(234,228,211,0.12)" strokeDasharray="3 4" />
                  <polyline
                    fill="none"
                    stroke={cfg.color}
                    strokeWidth="1.8"
                    points={entry.history
                      .map((v, i) => {
                        const x = (i / Math.max(1, entry.history.length - 1)) * 220;
                        const y = 24 - ((v - minP) / Math.max(0.1, maxP - minP)) * 20;
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ')}
                  />
                </svg>
              </div>

              <div className="flex flex-wrap gap-1.5 font-telemetry">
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
                        className="px-2.5 py-1.5 aero-btn bg-[#F2A65A]/16 border border-[#F2A65A]/45 text-[#F2A65A] text-[10px] font-bold disabled:opacity-30"
                      >
                        -25 {stock >= 1 && sell25Net > 0 ? `(+${sell25Net}₡)` : ''}
                      </button>
                      <button
                        type="button"
                        disabled={stock < 25 || sell100Net <= 0 || hud.credits < launch50.credits}
                        onClick={() => sellResource(rid, 100)}
                        className="px-2.5 py-1.5 aero-btn bg-[#F2A65A]/16 border border-[#F2A65A]/45 text-[#F2A65A] text-[10px] font-bold disabled:opacity-30"
                      >
                        -100 {stock >= 25 && sell100Net > 0 ? `(+${sell100Net}₡)` : ''}
                      </button>
                      <button
                        type="button"
                        disabled={halfQty < 1 || sellHalfNet <= 0 || hud.credits < launch50.credits}
                        onClick={() => sellResource(rid, halfQty)}
                        className="px-2.5 py-1.5 aero-btn bg-[#34D399]/16 border border-[#34D399]/45 text-[#34D399] text-[10px] font-bold disabled:opacity-30"
                      >
                        50% {halfQty >= 1 && sellHalfNet > 0 ? `(+${sellHalfNet}₡)` : ''}
                      </button>
                    </>
                  );
                })()}
                {canBuy && (
                  <button
                    type="button"
                    onClick={() => buyResource(rid, 25)}
                    className="px-2.5 py-1.5 aero-btn bg-[#2CE6FF]/15 border border-[#2CE6FF]/45 text-[#2CE6FF] text-[10px] font-bold"
                  >
                    +25 ACH.
                  </button>
                )}
                {mods.autoSellEnabled && (
                  <button
                    type="button"
                    onClick={() => setAutoSell(rid, autoThresh > 0 ? undefined : Math.round(hud.storageCap * 0.65))}
                    className={`px-2 py-1.5 aero-btn text-[10px] border ${
                      autoThresh > 0
                        ? 'bg-[#34D399]/20 border-[#34D399]/55 text-[#34D399]'
                        : 'bg-[#090C10] border-[#EAE4D3]/15 text-[#8C96A4]'
                    }`}
                  >
                    AUTO {autoThresh > 0 ? `>${autoThresh}` : 'OFF'}
                  </button>
                )}
              </div>
            </div>
          );
        })}

        <div className="aero-card aero-card-amber p-3 space-y-2">
          <h3 className="text-[10.5px] font-telemetry font-bold text-[#F2A65A] uppercase tracking-[0.18em]">
            Obligations & Lignes de Crédit
          </h3>
          {hud.loans.map((l) => (
            <div key={l.id} className="flex items-center justify-between text-xs bg-[#090C10] border border-[#FF3B30]/35 px-2.5 py-1.5">
              <span className="font-telemetry text-[#FF3B30]">
                SOLDE {Math.round(l.remainingCredits)} ₡ ({l.perCyclePayment}/c)
              </span>
              <button
                type="button"
                onClick={() => repayLoan(l.id)}
                className="px-2 py-1 aero-btn bg-[#EAE4D3]/12 text-[#EAE4D3] font-telemetry text-[10px]"
              >
                SOLDER
              </button>
            </div>
          ))}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            {FACTIONS_CONFIG.loanOffers.map((offer) => (
              <button
                key={offer.id}
                type="button"
                onClick={() => takeLoan(offer.id)}
                className="aero-btn p-2 bg-[#090C10] border border-[#EAE4D3]/15 text-left text-[10px] hover:border-[#F2A65A]/50 transition"
              >
                <div className="font-semibold text-[#EAE4D3] uppercase">{offer.name}</div>
                <div className="font-telemetry text-[#F2A65A]">+{offer.amount.toLocaleString('fr-FR')} ₡</div>
                <div className="font-telemetry text-[#8C96A4]">
                  ÈRE {offer.minEra}+ · {(offer.interestRate * mods.loanInterestMult * 100).toFixed(0)}%
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
