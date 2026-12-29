import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx|css)$/.test(e.name)) out.push(p);
  }
  return out;
}

describe('iOS Safari / Metal shader & PWA safety', () => {
  it('interdit dFdx/dFdy/inversesqrt (source de rectangles noirs sur GPU Apple TBDR)', () => {
    const renderFiles = walk('src/render');
    for (const f of renderFiles) {
      const code = fs.readFileSync(f, 'utf8');
      expect(code, `${f} ne doit pas contenir dFdx`).not.toMatch(/\bdFdx\s*\(/);
      expect(code, `${f} ne doit pas contenir dFdy`).not.toMatch(/\bdFdy\s*\(/);
      expect(code, `${f} ne doit pas contenir inversesqrt`).not.toMatch(/\binversesqrt\s*\(/);
    }
  });

  it('impose precision highp float; sur tous les ShaderMaterial', () => {
    const files = [
      'src/render/ProceduralEnvMap.ts',
      'src/render/SceneManager.ts',
      'src/render/PlanetMesh.ts',
      'src/render/AtmosphereMesh.ts',
      'src/render/PowerConduitSystem.ts',
      'src/render/DysonRingMesh.ts',
      'src/render/EquatorialRingVFX.ts',
      'src/render/EclipseVFX.ts',
    ];
    for (const f of files) {
      const code = fs.readFileSync(f, 'utf8');
      const count = (code.match(/precision highp float;/g) || []).length;
      expect(count, `${f} manque precision highp float;`).toBeGreaterThanOrEqual(2);
    }
  });

  it('interdit toute allocation new THREE.* dans update() et tout backdrop-blur parasite', () => {
    for (const f of walk('src/render')) {
      const code = fs.readFileSync(f, 'utf8');
      const m = code.match(/public update\([\s\S]*?\n  \}/);
      if (m) {
        expect(m[0], `${f} alloue dans update()`).not.toMatch(/new THREE\./);
      }
    }
    for (const f of walk('src')) {
      const code = fs.readFileSync(f, 'utf8');
      expect(code, `${f} contient backdrop-blur`).not.toMatch(/backdrop-blur|backdrop-filter/);
    }
  });

  it('garantit status-bar-style black et désactivation HalfFloat bloom sur iOS', () => {
    const html = fs.readFileSync('index.html', 'utf8');
    expect(html).toContain('content="black"');
    const sm = fs.readFileSync('src/render/SceneManager.ts', 'utf8');
    expect(sm).toContain('if (this.isIOS)');
    expect(sm).toContain("this.bloomMode = 'direct'");
  });

  it('empêche tout chevauchement fixe TileInspectorSheet/BottomDock et impose capture tactile dans TechTreeModal', () => {
    const sheet = fs.readFileSync('src/ui/TileInspectorSheet.tsx', 'utf8');
    expect(sheet).not.toMatch(/fixed bottom-16/);
    expect(sheet).not.toMatch(/\bz-25\b/);
    const dock = fs.readFileSync('src/ui/BottomDock.tsx', 'utf8');
    expect(dock).not.toMatch(/\bfixed bottom-0\b/);
    const tech = fs.readFileSync('src/ui/TechTreeModal.tsx', 'utf8');
    expect(tech).toContain('setPointerCapture');
    expect(tech).not.toContain("closest('button')) return");
    const topBar = fs.readFileSync('src/ui/TopTelemetryBar.tsx', 'utf8');
    expect(topBar).toContain('grid-cols-4');
    const banner = fs.readFileSync('src/ui/EventBanner.tsx', 'utf8');
    expect(banner).not.toContain('truncate">{step.text}');
    for (const f of walk('src/ui')) {
      const code = fs.readFileSync(f, 'utf8');
      expect(code, `${f} contient la classe truncate (texte coupé)`).not.toMatch(/\btruncate\b/);
    }
  });
});
