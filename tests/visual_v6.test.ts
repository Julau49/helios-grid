import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getSunDirection } from '../src/engine/power_grid';
import { HeliosSimulation } from '../src/engine/simulation';
import type { BuildingInstance } from '../src/engine/types';

function read(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

function stripComments(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

function makeBuilding(
  tileId: number,
  typeId: string,
  level: 1 | 2 | 3 = 1,
  extras: Partial<BuildingInstance> = {}
): BuildingInstance {
  return {
    uid: `b_${tileId}_${typeId}`,
    typeId,
    tileId,
    level,
    integrity: 100,
    enabled: true,
    buildProgress: 1,
    lastEfficiency: 1,
    localHeat: 22,
    ...extras,
  };
}

describe('VISUAL_REBUILD_V6 — Verrous shaders, matériaux & géométries diorama', () => {
  it('PlanetMesh importe StylizedShader et retire PBR brut + magma sin*cos', () => {
    const code = stripComments(read('src/render/PlanetMesh.ts'));
    expect(code).toContain('StylizedShader');
    expect(code).toContain('aLocalPos');
    expect(code).toContain('uCloudMap');
    expect(code).not.toMatch(/sin\(tileUv\.x\s*\*.*cos\(/s);
    expect(code).not.toContain('uSurfaceMap');
    expect(code).not.toContain('uNormalMap');
    expect(code).not.toContain('uRoughMap');
  });

  it('BiomePropsMesh retire définitivement TorusGeometry / torusPart', () => {
    const code = stripComments(read('src/render/BiomePropsMesh.ts'));
    expect(code).not.toContain('TorusGeometry');
    expect(code).not.toContain('torusPart');
    expect(code).toContain('applyDioramaLight');
  });

  it('Tous les shaders V6 respectent iOS 60 FPS (highp, zéro dérivées, zéro toneMapped:false, metalness <= 0.35)', () => {
    const files = [
      'src/render/StylizedShader.ts',
      'src/render/PlanetMesh.ts',
      'src/render/AtmosphereMesh.ts',
      'src/render/BuildingFactory.ts',
      'src/render/BiomePropsMesh.ts',
      'src/render/PowerConduitSystem.ts',
      'src/render/DysonRingMesh.ts',
    ];
    for (const file of files) {
      const raw = read(file);
      const code = stripComments(raw);
      expect(raw, `${file} doit déclarer precision highp float`).toContain('precision highp float');
      expect(code, `${file} ne doit pas utiliser dFdx`).not.toContain('dFdx');
      expect(code, `${file} ne doit pas utiliser dFdy`).not.toContain('dFdy');
      expect(code, `${file} ne doit pas utiliser inversesqrt`).not.toContain('inversesqrt');
      expect(code, `${file} ne doit pas utiliser toneMapped: false`).not.toMatch(/toneMapped\s*:\s*false/);
      const metalMatches = Array.from(code.matchAll(/metalness\s*:\s*([0-9.]+)/g));
      for (const m of metalMatches) {
        expect(Number(m[1]), `${file} metalness trop élevé: ${m[1]}`).toBeLessThanOrEqual(0.35);
      }
    }
  });

  it('Les 22 modèles de bâtiments n’appellent plus hexFoundation(', () => {
    for (const file of [
      'src/render/buildings/EnergyModels.ts',
      'src/render/buildings/IndustryModels.ts',
      'src/render/buildings/SupportModels.ts',
    ]) {
      const code = stripComments(read(file));
      expect(code, `${file} ne doit plus appeler hexFoundation(`).not.toContain('hexFoundation(');
    }
  });

  it('AtmosphereMesh (halo limbe + nuages opaques) et PowerConduitSystem (NormalBlending + perles rondes)', () => {
    const atmo = stripComments(read('src/render/AtmosphereMesh.ts'));
    expect(atmo).toContain('uPlanetRatio');
    expect(atmo).toContain('edgeNv');
    expect(atmo).toContain('depthWrite: true');
    expect(atmo).toContain('SphereGeometry(0.32, 16, 12)');

    const cond = stripComments(read('src/render/PowerConduitSystem.ts'));
    expect(cond).toContain('NormalBlending');
    expect(cond).toContain('SphereGeometry');
    expect(cond).not.toContain('OctahedronGeometry');
  });

  it('Zéro °K et getPreviewDelta exprime /min (jamais /cycle * 60)', () => {
    const simCode = stripComments(read('src/engine/simulation.ts'));
    const sheetCode = stripComments(read('src/ui/TileInspectorSheet.tsx'));
    expect(simCode).not.toContain('°K');
    expect(sheetCode).not.toContain('°K');
    expect(simCode).not.toContain('/cycle');
    expect(simCode).toContain('/min');
  });
});

describe('V6-6a — getBuildingLiveStats & getPreviewDelta (/min)', () => {
  it('couvre Q.G., solar_panel jour/nuit, battery_ls, regolith_extractor, alloy_foundry, telemetry_lab, tokamak_fusion et cryo_tower', () => {
    const sim = new HeliosSimulation(undefined, 2049, 'standard', 'balanced', 0);
    const hqId = sim.getHQTileId();
    sim.state.credits = 50000;
    sim.state.resources.fe = 200;
    sim.state.resources.si = 200;
    sim.state.resources.h2o = 200;
    sim.state.resources.micro = 50;
    sim.state.resources.d2 = 50;
    sim.state.resources.he3 = 10;

    // 1. Q.G.
    const hqStats = sim.getBuildingLiveStats(hqId);
    expect(hqStats).not.toBeNull();
    expect(hqStats!.isHQ).toBe(true);
    expect(hqStats!.powerProdMW).toBe(15);
    expect(hqStats!.storage).not.toBeNull();
    expect(hqStats!.specialEffects.length).toBeGreaterThanOrEqual(2);

    // Choix de tuiles distinctes par biome
    const hqNbrs = sim.tiles[hqId].neighbors;
    const regTile = sim.tiles.find((t) => t.id !== hqId && t.biome === 'regolith')!;
    const cryoTile = sim.tiles.find((t) => t.id !== hqId && t.biome === 'cryo_pole')!;
    const geoTile = sim.tiles.find((t) => t.id !== hqId && t.id !== regTile.id && t.id !== cryoTile.id && t.biome === 'basalt_plateau')!;
    const freeIds = sim.tiles
      .filter((t) => t.id !== hqId && t.id !== regTile.id && t.id !== cryoTile.id && t.id !== geoTile.id)
      .slice(0, 6)
      .map((t) => t.id);

    const solarTileId = hqNbrs[0];
    const batTileId = freeIds[0];
    const foundryTileId = freeIds[1];
    const labTileId = freeIds[2];
    const tokTileId = freeIds[3];

    sim.state.buildings[solarTileId] = makeBuilding(solarTileId, 'solar_panel', 1);
    sim.state.buildings[batTileId] = makeBuilding(batTileId, 'battery_ls', 1, { storedMWh: 12 });
    sim.state.buildings[regTile.id] = makeBuilding(regTile.id, 'regolith_extractor', 1);
    sim.state.buildings[foundryTileId] = makeBuilding(foundryTileId, 'alloy_foundry', 1);
    sim.state.buildings[labTileId] = makeBuilding(labTileId, 'telemetry_lab', 1);
    sim.state.buildings[tokTileId] = makeBuilding(tokTileId, 'tokamak_fusion', 1);
    sim.state.buildings[cryoTile.id] = makeBuilding(cryoTile.id, 'cryo_tower', 1);

    // Aligner le soleil face au panneau solaire (jour)
    const sn = sim.tiles[solarTileId].normal;
    sim.state.sunAngle = Math.atan2(sn[2], sn[0]);
    sim.tick();
    const solarDay = sim.getBuildingLiveStats(solarTileId)!;
    expect(solarDay.powerProdNominalMW).toBeGreaterThan(0);
    expect(solarDay.powerProdMW).toBeGreaterThan(0);

    // Orienter le soleil à l'opposé (nuit)
    sim.state.sunAngle = Math.atan2(-sn[2], -sn[0]);
    const oppSun = getSunDirection(sim.state.sunAngle, sim.state.planetModifier);
    const dotNight = sn[0] * oppSun[0] + sn[1] * oppSun[1] + sn[2] * oppSun[2];
    expect(dotNight).toBeLessThan(0);
    sim.tick();
    const solarNight = sim.getBuildingLiveStats(solarTileId)!;
    expect(solarNight.powerProdMW).toBe(0);
    expect(solarNight.powerProdNominalMW).toBeGreaterThan(0);

    // 2. Batterie
    const batStats = sim.getBuildingLiveStats(batTileId)!;
    expect(batStats.storage).not.toBeNull();
    expect(batStats.storage!.capMWh).toBeGreaterThan(0);
    expect(batStats.nextLevelPreview).not.toBeNull();

    // 3. Extracteur Régolithe (bonus biome regolith)
    const regStats = sim.getBuildingLiveStats(regTile.id)!;
    expect(regStats.outputsPerMin.some((o) => o.resourceId === 'fe')).toBe(true);
    expect(regStats.multipliers.some((m) => m.label === 'Biome' && m.positive)).toBe(true);

    // 4. Fonderie Alliage TiC (intrants + extrants /min, alerte famine si stock 0)
    const foundryOk = sim.getBuildingLiveStats(foundryTileId)!;
    expect(foundryOk.outputsPerMin.some((o) => o.resourceId === 'tic')).toBe(true);
    expect(foundryOk.inputsPerMin.length).toBeGreaterThan(0);
    expect(foundryOk.inputsPerMin.every((i) => !i.starving)).toBe(true);
    sim.state.resources.fe = 0;
    const foundryStarving = sim.getBuildingLiveStats(foundryTileId)!;
    expect(foundryStarving.inputsPerMin.some((i) => i.resourceId === 'fe' && i.starving)).toBe(true);

    // 5. Labo Télémétrie (normal vs mode dégradé 25 % quand micro === 0)
    const labOk = sim.getBuildingLiveStats(labTileId)!;
    expect(labOk.sciencePerMin).not.toBeNull();
    expect(labOk.sciencePerMin!.degraded).toBe(false);
    sim.state.resources.micro = 0;
    const labDeg = sim.getBuildingLiveStats(labTileId)!;
    expect(labDeg.sciencePerMin!.degraded).toBe(true);

    // 6. Tokamak (carburant D₂ ou He³)
    const tokD2 = sim.getBuildingLiveStats(tokTileId)!;
    expect(tokD2.inputsPerMin[0]?.resourceId).toBe('d2');
    expect(tokD2.powerProdMW).toBeGreaterThan(0);
    sim.state.unlockedTechs.push('doc_cryo_he3_fusion');
    const tokHe3 = sim.getBuildingLiveStats(tokTileId)!;
    expect(tokHe3.inputsPerMin[0]?.resourceId).toBe('he3');

    // 7. Tour Cryo (bonus polaire sur cryo_pole)
    const cryoStats = sim.getBuildingLiveStats(cryoTile.id)!;
    expect(cryoStats.specialEffects.some((s) => s.includes('Refroidit') && s.includes('polaire'))).toBe(true);

    // 8. getPreviewDelta renvoie /min et reflète les techs actives
    const basePreview = sim.getPreviewDelta(regTile.id, 'regolith_extractor');
    expect(basePreview.prodText).toContain('/min');
    expect(basePreview.prodText).not.toContain('/cycle');
    const baseRate = parseFloat(basePreview.prodText.replace(/[^0-9.]/g, ''));
    sim.state.unlockedTechs.push('vibratory_drills');
    const boostedPreview = sim.getPreviewDelta(regTile.id, 'regolith_extractor');
    const boostedRate = parseFloat(boostedPreview.prodText.replace(/[^0-9.]/g, ''));
    expect(boostedRate).toBeGreaterThan(baseRate);
  });
});
