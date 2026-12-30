import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { generatePlanet } from '../src/engine/planet_generator';
import {
  buildGoldbergPrismGeometry,
  PLANET_FRAGMENT_SHADER,
  PLANET_VERTEX_SHADER,
} from '../src/render/PlanetMesh';

function read(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
}

function stripComments(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx|css)$/.test(e.name)) out.push(p);
  }
  return out;
}

describe('SOUL_REBUILD_V7 — Audit GLSL ES 1.00, micro-vie & Atlas Poétique', () => {
  it('Compile-safety GLSL ES 1.00 sur tous les fichiers de rendu V7', () => {
    const files = [
      'src/render/StylizedShader.ts',
      'src/render/PlanetMesh.ts',
      'src/render/AtmosphereMesh.ts',
      'src/render/BiomePropsMesh.ts',
      'src/render/LivingWorldSystem.ts',
      'src/render/BuildingFactory.ts',
      'src/render/PowerConduitSystem.ts',
      'src/render/DysonRingMesh.ts',
    ];
    for (const file of files) {
      const raw = read(file);
      const code = stripComments(raw);
      if (file === 'src/render/StylizedShader.ts') {
        expect(code, 'StylizedShader ne doit pas dupliquer precision highp float;').not.toContain('precision highp float;');
      } else {
        expect(raw, `${file} doit déclarer precision highp float;`).toContain('precision highp float;');
      }
      expect(code, `${file} ne doit pas contenir dFdx(`).not.toMatch(/\bdFdx\s*\(/);
      expect(code, `${file} ne doit pas contenir dFdy(`).not.toMatch(/\bdFdy\s*\(/);
      expect(code, `${file} ne doit pas contenir inversesqrt(`).not.toMatch(/\binversesqrt\s*\(/);
      expect(code, `${file} ne doit pas contenir uint`).not.toMatch(/\buint\b/);
      expect(code, `${file} ne doit pas contenir switch(`).not.toMatch(/\bswitch\s*\(/);
      expect(code, `${file} ne doit pas contenir texture(`).not.toMatch(/\btexture\s*\(/);
      expect(code, `${file} ne doit pas contenir round(`).not.toMatch(/(?<!Math\.)\bround\s*\(/);
      expect(code, `${file} ne doit pas contenir le mot réservé patch`).not.toMatch(/\bpatch\b/);
      expect(code, `${file} ne doit pas introduire HalfFloatType`).not.toContain('HalfFloatType');
    }
  });

  it('PlanetMesh V7 assemblé : 1 precision highp, 0 doublon, attributs/varyings voisins exacts', () => {
    const vs = stripComments(PLANET_VERTEX_SHADER);
    const fsCode = stripComments(PLANET_FRAGMENT_SHADER);
    expect(vs.match(/precision\s+highp\s+float\s*;/g)?.length).toBe(1);
    expect(fsCode.match(/precision\s+highp\s+float\s*;/g)?.length).toBe(1);

    for (const [label, src] of [['VS', vs], ['FS', fsCode]] as const) {
      const fnNames = Array.from(
        src.matchAll(/\b(?:void|float|int|vec2|vec3|vec4|mat3|mat4)\s+([a-zA-Z_]\w*)\s*\([^;]*\)\s*\{/g)
      ).map((m) => m[1]);
      const seen = new Set<string>();
      for (const fn of fnNames) {
        expect(seen.has(fn), `${label}: fonction dupliquée ${fn}`).toBe(false);
        seen.add(fn);
      }
    }

    const parseVaryings = (src: string) =>
      new Map(Array.from(src.matchAll(/varying\s+(float|vec2|vec3|vec4)\s+(\w+)\s*;/g)).map((m) => [m[2], m[1]]));
    const vsVar = parseVaryings(vs);
    const fsVar = parseVaryings(fsCode);
    for (const [name, type] of fsVar.entries()) {
      expect(vsVar.get(name), `varying ${name} manquant dans VS`).toBe(type);
    }

    const tiles = generatePlanet(2049, 'standard', 'balanced');
    const geo = buildGoldbergPrismGeometry(tiles, 5.0);
    const pos = geo.getAttribute('position');
    for (const attr of ['aNeighborBiomeColor', 'aNeighborIsWater', 'aNeighborIsGeo', 'aLocalPos']) {
      const a = geo.getAttribute(attr);
      expect(a, `attribut ${attr} absent`).toBeDefined();
      expect(a.count, `count mismatch sur ${attr}`).toBe(pos.count);
      for (let i = 0; i < a.array.length; i++) {
        if (!Number.isFinite(a.array[i])) expect.fail(`NaN/Inf dans ${attr}[${i}]`);
      }
    }
    expect(geo.boundingSphere).not.toBeNull();
    expect(geo.boundingSphere!.radius).toBeGreaterThan(4.8);
    expect(geo.boundingSphere!.radius).toBeLessThan(6.0);
    geo.dispose();
  });

  it('Zéro new THREE. dans update() de LivingWorldSystem & BiomePropsMesh, zéro backdrop-filter', () => {
    for (const file of ['src/render/LivingWorldSystem.ts', 'src/render/BiomePropsMesh.ts']) {
      const code = read(file);
      const match = code.match(/public update\([\s\S]*?\n  \}/);
      expect(match, `${file} doit exposer public update()`).not.toBeNull();
      expect(match![0], `${file} alloue dans update()`).not.toMatch(/new THREE\./);
      expect(match![0], `${file} clone dans update()`).not.toMatch(/\.clone\(/);
    }

    for (const file of walk('src')) {
      const code = read(file);
      expect(code, `${file} contient backdrop-filter/blur`).not.toMatch(/backdrop-blur|backdrop-filter/);
    }
  });

  it('Présence de CrewAvatar.tsx, LivingWorldSystem.ts, .diorama-vignette et helpers V7', () => {
    expect(fs.existsSync(path.join(process.cwd(), 'src/ui/CrewAvatar.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(process.cwd(), 'src/render/LivingWorldSystem.ts'))).toBe(true);
    expect(read('src/index.css')).toContain('.diorama-vignette');
    expect(read('src/index.css')).toContain('--hg-font-display');
    expect(read('src/render/StylizedShader.ts')).toContain('applyMoodGrade');
    expect(read('src/render/StylizedShader.ts')).toContain('paintedGrain');
    expect(read('src/render/PowerConduitSystem.ts')).toContain('pathMesh');
    // Verrou anti-uniform absent (catch V7-3b cloudPuffMat)
    const atmo = read('src/render/AtmosphereMesh.ts');
    const puffBlock = atmo.match(/this\.cloudPuffMat\s*=\s*new THREE\.ShaderMaterial\(\{[\s\S]*?uniforms:\s*\{([\s\S]*?)\n      \},/);
    expect(puffBlock, 'cloudPuffMat uniforms introuvable').not.toBeNull();
    expect(puffBlock![1]).toContain('uGlobalHeat');
    expect(puffBlock![1]).toContain('uStormFactor');
  });
});
