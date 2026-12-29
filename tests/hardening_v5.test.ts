import { describe, expect, it } from 'vitest';
import { stepMasteryAndAchievements } from '../src/engine/achievement_engine';
import {
  acceptContract,
  canDeliverContract,
  CONTRACT_BOARD_SLOTS,
  deliverContract,
  generateContractBoard,
  getContractLaunchCost,
  getMaxTierForFaction,
  getReputationCap,
  MAX_STREAK_BONUS_T1,
  stepContractsAndLoans,
} from '../src/engine/contract_engine';
import { ECONOMY_CONFIG, FACTIONS_CONFIG } from '../src/engine/data_registry';
import { solvePowerGrid } from '../src/engine/power_grid';
import { SeededRNG } from '../src/engine/prng';
import { HeliosSimulation } from '../src/engine/simulation';
import { computeModifiers } from '../src/engine/tech_engine';
import { useGameStore, type ModalId } from '../src/store/useGameStore';

describe('Hardening v5.0 — Sauvegarde Prestige 1 & anti-régression', () => {
  it('BUG-33 : tidally_locked place le Q.G. face soleil (> 40 MW garantis sur 20 seeds)', () => {
    for (let seed = 100; seed < 120; seed++) {
      const sim = new HeliosSimulation(undefined, seed, 'standard', 'tidally_locked', 1);
      const sunDot = sim.getHQSunDot();
      expect(sunDot, `seed ${seed} QG nuit éternelle`).toBeGreaterThanOrEqual(0.40);
      const snap = solvePowerGrid(
        sim.state,
        sim.tiles,
        computeModifiers(sim.state),
        { brownoutTimerSec: 0, blackoutRemainingSec: 0 },
        1,
        0,
        0,
        false
      );
      expect(snap.totalProductionMW, `seed ${seed} solar 0 MW`).toBeGreaterThan(40);
    }
  });

  it('BUG-34 : Prestige reporte masteryCompleted et bloque le snowball mc_relic_6 à tick: 1', () => {
    const sim = new HeliosSimulation(undefined, 3434);
    sim.state.relicsUnlocked = ['rel_ferrite_core', 'rel_zero_capacitor', 'rel_iris_matrix', 'rel_meridian_seal', 'rel_eclipse_prism', 'rel_cryo_vane'];
    const m1 = stepMasteryAndAchievements(sim.state, sim.lastPower);
    expect(m1.newMastery.length).toBeGreaterThan(0);
    const creditsAfterRun1 = sim.state.credits;
    expect(creditsAfterRun1).toBeGreaterThan(ECONOMY_CONFIG.startingState.credits);

    // Choisir explicitement une fin et lancer Prestige 1
    expect(sim.startPrestige('volcanic', 7777, 'vault')).toBe(true);
    expect(sim.state.masteryCompleted!.length).toBeGreaterThan(0);

    const creditsAtStart = sim.state.credits;
    const sciAtStart = sim.state.science;
    const tick1 = sim.tick();
    expect(tick1.newMastery ?? []).toEqual([]);
    // Aucun jackpot +4500 ₡ / +280 Ω à tick 1 !
    expect(sim.state.credits - creditsAtStart).toBeLessThan(10);
    expect(sim.state.science - sciAtStart).toBeLessThan(10);
  });

  it('BUG-35 : applyOfflineCatchUp purge les contrats expirés et interdit les doublons (faction, title)', () => {
    const sim = new HeliosSimulation(undefined, 3535);
    const oldExpiredIds = sim.state.availableContracts.map((c) => {
      c.expiresAtTick = sim.state.tick + 10; // va expirer pendant l'absence
      return c.id;
    });
    sim.applyOfflineCatchUp(7200);
    expect(sim.state.availableContracts.length).toBeGreaterThanOrEqual(4);
    for (const c of sim.state.availableContracts) {
      expect(oldExpiredIds.includes(c.id)).toBe(false);
      expect(c.expiresAtTick).toBeGreaterThan(sim.state.tick);
    }

    // Anti-doublon (faction, title) sur generateContractBoard
    sim.state.availableContracts = [];
    const fresh = generateContractBoard(sim.state, new SeededRNG(42), computeModifiers(sim.state), 6);
    const keys = fresh.map((c) => `${c.faction}::${c.title}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('BUG-36 : startPrestige refuse sans fin choisie et enregistre toujours la fin dans endingsSeen', () => {
    const sim = new HeliosSimulation(undefined, 3636);
    sim.state.dysonStage = 5;
    sim.state.campaign!.chosenEnding = undefined;
    expect(sim.startPrestige('balanced', 8888)).toBe(false);
    expect(sim.state.prestigeLevel).toBe(0);

    expect(sim.startPrestige('cryo_desert', 8888, 'equation')).toBe(true);
    expect(sim.state.prestigeLevel).toBe(1);
    expect(sim.state.endingsSeen).toContain('equation');
    expect(sim.state.previousColonies![0].endingId).toBe('equation');
  });

  it('BAL-01 & BAL-02 : verrou strict 1 Ère = 1 Acte et événements climax déclenchés à l’entrée', () => {
    const sim = new HeliosSimulation(undefined, 4040);
    // Injecter 2000 MW virtuels, 20 techs, cycle 50, doctrine — toujours à Acte I (m_1_10 non faite)
    sim.state.cycle = 50;
    sim.state.doctrine = 'heavy_industry';
    sim.state.unlockedTechs = [
      'helio_trackers', 'high_density_cells', 'hv_cabling', 'smart_load_shed', 'deep_geothermal',
      'storm_capacitors', 'tokamak_confinement', 'vibratory_drills', 'plasma_arc_furnaces', 'photovoltaic_lithography',
      'cryo_distillation', 'slag_recycling', 'deep_extraction', 'quantum_synthesis', 'passive_heatsinks',
      'cryo_active_cooling', 'regolith_armor', 'pressurized_silos', 'maintenance_drones_mk1', 'algo_brokerage',
    ];
    // Forcer plusieurs ticks avec grosse production simulée
    sim.state.buildings = {};
    const hq = sim.state.hqTileId!;
    const nbrs = sim.tiles[hq].neighbors;
    nbrs.slice(0, 6).forEach((nid, i) => {
      sim.state.buildings[nid] = {
        uid: `big_${i}`, typeId: 'tokamak_fusion', tileId: nid, level: 3, integrity: 100,
        enabled: true, buildProgress: 1, lastEfficiency: 1, localHeat: 10,
      };
    });
    sim.state.resources.d2 = 5000;
    sim.state.campaign!.activeMissionId = 'm_1_01'; // Pas fini m_1_10 !
    for (let i = 0; i < 5; i++) sim.tick();
    expect(sim.state.era).toBe(1);

    // Même en plaçant m_2_09 alors que era === 2, l'événement climax se déclenche exactement à l'entrée
    sim.state.era = 2;
    sim.state.campaign!.completedMissionIds.push('m_1_10');
    sim.state.campaign!.activeMissionId = 'm_2_09';
    sim.state.activeEvents = [];
    const out2 = sim.tick();
    expect(out2.campaignOut?.climaxEventTriggered).toBe('solar_storm_class_x');
    expect(sim.state.activeEvents.some((e) => e.id === 'solar_storm_class_x')).toBe(true);
    // Et ne doit jamais se redéclencher si l'événement finit pendant la mission
    sim.state.activeEvents = [];
    const out2b = sim.tick();
    expect(out2b.campaignOut?.climaxEventTriggered).toBeUndefined();

    // Idem pour m_3_09 (essaim météoritique)
    sim.state.era = 3;
    sim.state.campaign!.activeMissionId = 'm_3_09';
    sim.state.activeEvents = [];
    const out3 = sim.tick();
    expect(out3.campaignOut?.climaxEventTriggered).toBe('meteor_shower');
    expect(sim.state.activeEvents.some((e) => e.id === 'meteor_shower')).toBe(true);
  });

  it('BAL-04 : progression réaliste de 25 min (1500 ticks) reste en début de partie (jamais Dyson)', () => {
    const sim = new HeliosSimulation(undefined, 2525);
    for (let t = 0; t < 1500; t++) {
      sim.tick();
      if (t % 120 === 0 && sim.state.credits > 150) {
        const free = sim.tiles.find((tl) => !sim.state.buildings[tl.id] && tl.id !== sim.state.hqTileId);
        if (free) sim.buildOnTile(free.id, 'solar_panel', true);
      }
    }
    expect(sim.state.era).toBeLessThanOrEqual(2);
    expect(sim.state.dysonStage).toBe(0);
  });

  it('ANTI-SOFTLOCK m_1_08 : firstNightSurvived passe à true après une nuit sans blackout (et sur tidally_locked)', () => {
    const sim = new HeliosSimulation(undefined, 1818);
    expect(sim.state.firstNightSurvived).toBe(false);
    // Simuler 1 cycle complet + marge (avec batteries d'appoint suffisantes pour éviter blackout)
    const hq = sim.state.hqTileId!;
    const nbr = sim.tiles[hq].neighbors.find((nid) => !sim.state.buildings[nid]);
    if (nbr !== undefined) {
      sim.buildOnTile(nbr, 'battery_ls', true);
    }
    for (let t = 0; t < ECONOMY_CONFIG.ticksPerCycle + 20; t++) {
      sim.tick();
    }
    expect(sim.state.hasSeenFirstNight).toBe(true);
    expect(sim.state.firstNightSurvived).toBe(true);

    // Vérifier aussi tidally_locked (pas de crépuscule naturel)
    const tl = new HeliosSimulation(undefined, 1819, 'standard', 'tidally_locked', 1);
    for (let t = 0; t < ECONOMY_CONFIG.ticksPerCycle + 2; t++) {
      tl.tick();
    }
    expect(tl.state.firstNightSurvived).toBe(true);
  });
});

describe('Hardening v5.1 — Contrats anti-farm (H2.6) & modales fermables (H5.1-bis)', () => {
  it('BUG-39 : cooldowns 4 slots sans remplissage instantané, quota 2/faction/360 ticks et purge expirés', () => {
    const sim = new HeliosSimulation(undefined, 3939);
    const s = sim.state;
    const mods = computeModifiers(s);
    const rng = new SeededRNG(39);
    s.credits = 5000;
    s.resources = { fe: 850, si: 850, h2o: 850, tic: 850, micro: 850, d2: 850, qcore: 850, he3: 850 };

    // Livrer les 4 offres initiales (en testant qu'aucune nouvelle offre n'apparaît immédiatement)
    const initialIds = s.availableContracts.map((c) => c.id);
    expect(initialIds.length).toBe(CONTRACT_BOARD_SLOTS);
    let deliveredCount = 0;
    for (const id of initialIds) {
      if (acceptContract(s, id)) {
        if (deliverContract(s, id, sim.lastPower, mods)) {
          deliveredCount++;
        }
      }
    }
    expect(deliveredCount).toBeGreaterThanOrEqual(3);
    expect((s.contractSlotCooldowns ?? []).length).toBe(deliveredCount);
    const availBefore = s.availableContracts.length;
    stepContractsAndLoans(s, rng, mods, true);
    expect(s.availableContracts.length).toBe(availBefore);

    // Quota glissant strict : max 2 livraisons Helios dans une fenêtre de 360 ticks
    const simQ = new HeliosSimulation(undefined, 3940);
    const sq = simQ.state;
    sq.credits = 5000;
    sq.resources = { fe: 850, si: 850, h2o: 850, tic: 850, micro: 850, d2: 850, qcore: 850, he3: 850 };
    sq.activeContracts = [1, 2, 3].map((k) => ({
      id: `q_${k}`, faction: 'helios', tier: 1, title: `Test ${k}`,
      requirements: { fe: 10 }, delivered: {}, rewardCredits: 200, rewardScience: 10,
      rewardReputation: 3, penaltyCredits: 50, expiresAtTick: 5000, acceptedAtTick: 0,
    }));
    expect(deliverContract(sq, 'q_1', simQ.lastPower)).toBe(true);
    expect(deliverContract(sq, 'q_2', simQ.lastPower)).toBe(true);
    const thirdCheck = canDeliverContract(sq, sq.activeContracts[0], simQ.lastPower);
    expect(thirdCheck.ok).toBe(false);
    expect(deliverContract(sq, 'q_3', simQ.lastPower)).toBe(false);

    // Purge des offres expirées dans availableContracts -> slot mis en cooldown
    const simE = new HeliosSimulation(undefined, 3941);
    const se = simE.state;
    se.availableContracts[0].expiresAtTick = se.tick;
    se.contractSlotCooldowns = [];
    stepContractsAndLoans(se, new SeededRNG(7), computeModifiers(se), false);
    expect((se.contractSlotCooldowns ?? []).length).toBeGreaterThanOrEqual(1);
    expect(se.availableContracts.every((c) => c.expiresAtTick > se.tick)).toBe(true);
  });

  it('BUG-40 : prêt online à 0 ₡ ne réduit pas remainingCredits et acceptContract refuse une offre expirée', () => {
    const sim = new HeliosSimulation(undefined, 4041);
    const s = sim.state;
    s.credits = 0;
    s.loans = [{ id: 'loan_test', remainingCredits: 500, perCyclePayment: 120, interestRate: 0.14 }];
    stepContractsAndLoans(s, new SeededRNG(1), computeModifiers(s), true);
    expect(s.loans[0].remainingCredits).toBe(500);

    const expOffer = s.availableContracts[0];
    expOffer.expiresAtTick = s.tick;
    expect(acceptContract(s, expOffer.id)).toBe(false);
    expect(s.activeContracts.length).toBe(0);
  });

  it('BUG-41 : contractUidSeq persisté, minSurplusMW sans power refusé et eraCap strict à Ère 1', () => {
    const sim = new HeliosSimulation(undefined, 4141);
    const s = sim.state;
    const mods = computeModifiers(s);
    const seqBefore = s.contractUidSeq ?? 0;
    const extra = generateContractBoard(s, new SeededRNG(12), mods, 1);
    expect(extra.length).toBe(1);
    expect((s.contractUidSeq ?? 0)).toBe(seqBefore + 1);
    const id1 = extra[0].id;
    s.availableContracts = [];
    const extra2 = generateContractBoard(s, new SeededRNG(13), mods, 1);
    expect(extra2[0].id).not.toBe(id1);

    const mwCtr = {
      id: 'mw_1', faction: 'vespera' as const, tier: 2 as const, title: 'MW test',
      requirements: { fe: 5 }, delivered: {}, minSurplusMW: 40,
      rewardCredits: 1000, rewardScience: 10, rewardReputation: 4, penaltyCredits: 200,
      expiresAtTick: 9999, acceptedAtTick: 0,
    };
    s.resources.fe = 100;
    s.credits = 1000;
    expect(canDeliverContract(s, mwCtr, undefined, mods).ok).toBe(false);

    // Libellé français complet sur stock insuffisant
    const resCheck = canDeliverContract(s, { ...mwCtr, minSurplusMW: undefined, requirements: { fe: 9999 } }, sim.lastPower, mods);
    expect(resCheck.ok).toBe(false);
    expect(resCheck.reason).toContain(ECONOMY_CONFIG.resources.fe.name);

    // eraCap = 1 même avec 8 techs à l'Ère 1
    s.era = 1;
    s.unlockedTechs = ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8'];
    expect(getMaxTierForFaction('helios', s, mods)).toBe(1);
    expect(getMaxTierForFaction('vespera', s, mods)).toBe(1);
  });

  it('BUG-42 : ouverture/fermeture mutuellement exclusives de toutes les modales et closeAllModals()', () => {
    const store = useGameStore;
    const modals: Exclude<ModalId, null>[] = [
      'help', 'log', 'journal', 'tech', 'market', 'contracts', 'doctrine', 'dyson', 'settings',
    ];
    for (const m of modals) {
      store.setState({ missionDetailOpen: true, activeAnomalyId: 'anom_h01' });
      store.getState().openModal(m);
      expect(store.getState().activeModal).toBe(m);
      expect(store.getState().missionDetailOpen).toBe(false);
      expect(store.getState().activeAnomalyId).toBeNull();
    }
    store.getState().closeAllModals();
    expect(store.getState().activeModal).toBeNull();
    expect(store.getState().missionDetailOpen).toBe(false);
    expect(store.getState().activeAnomalyId).toBeNull();
  });

  it('BAL-05 : caps de réputation par Ère (30/50/75/100, Aegis 70), récompenses T1 recalibrées et ×0.5 en Ère 2+', () => {
    // Vérifier les bornes T1 dans factions_contracts.json
    for (const f of Object.values(FACTIONS_CONFIG.factions)) {
      for (const tpl of f.templates.filter((t) => t.tier === 1)) {
        expect(tpl.rewardCredits).toBeGreaterThanOrEqual(180);
        expect(tpl.rewardCredits).toBeLessThanOrEqual(340);
        expect(tpl.rewardScience).toBeGreaterThanOrEqual(8);
        expect(tpl.rewardScience).toBeLessThanOrEqual(22);
        expect(tpl.rewardReputation).toBeGreaterThanOrEqual(2);
        expect(tpl.rewardReputation).toBeLessThanOrEqual(4);
      }
    }

    const sim = new HeliosSimulation(undefined, 5050);
    const s = sim.state;
    s.era = 1;
    expect(getReputationCap(s, 'helios')).toBe(30);
    s.era = 2;
    expect(getReputationCap(s, 'helios')).toBe(50);
    s.era = 3;
    expect(getReputationCap(s, 'helios')).toBe(75);
    s.era = 4;
    expect(getReputationCap(s, 'helios')).toBe(100);
    s.doctrine = 'heavy_industry';
    expect(getReputationCap(s, 'aegis')).toBe(70);

    // Rendement décroissant T1 (×0.5) en Ère 2+ et plafond strict
    s.era = 2;
    s.credits = 1000;
    s.resources.fe = 200;
    s.resources.d2 = 50;
    s.factionReputation.helios = 20;
    s.activeContracts = [{
      id: 't1_era2', faction: 'helios', tier: 1, title: 'T1 Rep Test',
      requirements: { fe: 20 }, delivered: {}, rewardCredits: 210, rewardScience: 10,
      rewardReputation: 4, penaltyCredits: 50, expiresAtTick: 9999, acceptedAtTick: 0,
    }];
    expect(deliverContract(s, 't1_era2', sim.lastPower)).toBe(true);
    expect(s.factionReputation.helios).toBe(22); // 20 + round(4 * 0.5)
  });

  it('BAL-06 : taxe de lancement déduite, gratuite avec Ascenseur Orbital et streak T1 plafonné à +20 %', () => {
    const sim = new HeliosSimulation(undefined, 6060);
    const s = sim.state;
    const mods = computeModifiers(s);
    const ctr = {
      id: 'launch_ctr', faction: 'helios' as const, tier: 1 as const, title: 'Taxe Test',
      requirements: { fe: 50 }, delivered: {}, rewardCredits: 210, rewardScience: 10,
      rewardReputation: 3, penaltyCredits: 50, expiresAtTick: 9999, acceptedAtTick: 0,
    };
    const launch = getContractLaunchCost(s, ctr, mods, sim.lastPower);
    expect(launch.credits).toBeGreaterThan(0);
    expect(launch.d2).toBeGreaterThan(0);

    // Refus si crédits ou D₂ insuffisants pour la taxe
    s.resources.fe = 100;
    s.resources.d2 = launch.d2;
    s.credits = launch.credits - 1;
    expect(canDeliverContract(s, ctr, sim.lastPower, mods).ok).toBe(false);
    s.credits = 1000;
    s.resources.d2 = 0;
    expect(canDeliverContract(s, ctr, sim.lastPower, mods).ok).toBe(false);

    // Déduction effective
    s.resources.d2 = launch.d2 + 1;
    s.activeContracts = [ctr];
    const creditsBefore = s.credits;
    expect(deliverContract(s, 'launch_ctr', sim.lastPower, mods)).toBe(true);
    expect(s.credits).toBe(creditsBefore - launch.credits + ctr.rewardCredits);
    expect(s.resources.d2).toBeCloseTo(1, 3);

    // Gratuit avec Ascenseur Orbital actif
    const hq = s.hqTileId!;
    const nbr = sim.tiles[hq].neighbors[0];
    s.buildings[nbr] = {
      uid: 'elev_test', typeId: 'space_elevator', tileId: nbr, level: 1, integrity: 100,
      enabled: true, buildProgress: 1, lastEfficiency: 1, localHeat: 5,
    };
    const freeLaunch = getContractLaunchCost(s, ctr, mods, sim.lastPower);
    expect(freeLaunch.waivedByElevator).toBe(true);
    expect(freeLaunch.credits).toBe(0);
    expect(freeLaunch.d2).toBe(0);

    // Plafond streak T1 = +20 %
    s.era = 1;
    s.contractStreak = 20;
    s.factionReputation = { helios: 0, aegis: 0, vespera: 0 };
    s.availableContracts = [];
    s.activeContracts = [];
    const board = generateContractBoard(s, new SeededRNG(42), mods, 1);
    const tpl = FACTIONS_CONFIG.factions[board[0].faction].templates.find((t) => t.title === board[0].title)!;
    const expectedMaxT1 = Math.round(tpl.rewardCredits * (1 + MAX_STREAK_BONUS_T1));
    expect(board[0].rewardCredits).toBe(expectedMaxT1);
  });
});
