import * as THREE from 'three';

/**
 * Génère une Environment Map HDR procédurale (PMREMGenerator) sans aucune texture externe.
 * Donne des reflets réalistes (soleil doré, rim cyan orbital, nébuleuse sombre) à tous les métaux PBR.
 */
export function buildProceduralEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture | null {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x060a12);

    // Dôme spatial gradient
    const domeGeo = new THREE.SphereGeometry(20, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `
        precision highp float;
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec3 vDir;
        void main() {
          float horizon = exp(-pow(vDir.y * 3.0, 2.0));
          vec3 space = vec3(0.03, 0.05, 0.10);
          vec3 cyanRim = vec3(0.18, 0.65, 0.95) * horizon * 0.95;
          vec3 groundBounce = vec3(0.16, 0.11, 0.08) * smoothstep(0.0, -0.8, vDir.y);
          vec3 topTint = vec3(0.08, 0.18, 0.34) * smoothstep(0.0, 0.9, vDir.y);
          gl_FragColor = vec4(space + cyanRim + groundBounce + topTint, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    // Panneau lumineux solaire chaud (key reflection calibrée cinéma, pas brûlée)
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(2.4, 16, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 1.2) })
    );
    sunDisc.position.set(12, 5, 8);
    envScene.add(sunDisc);

    // Contre-jour cyan orbital (rim reflection douce)
    const rimPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.22, 0.85, 1.25), side: THREE.DoubleSide })
    );
    rimPanel.position.set(-10, 4, -8);
    rimPanel.lookAt(0, 0, 0);
    envScene.add(rimPanel);

    // Lueur chaude basse (atmosphère crépusculaire réfléchie)
    const amberPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 4),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.72, 0.28, 0.09), side: THREE.DoubleSide })
    );
    amberPanel.position.set(6, -3, -11);
    amberPanel.lookAt(0, 0, 0);
    envScene.add(amberPanel);

    const rt = pmrem.fromScene(envScene, 0.035);
    domeGeo.dispose();
    domeMat.dispose();
    sunDisc.geometry.dispose();
    (sunDisc.material as THREE.Material).dispose();
    rimPanel.geometry.dispose();
    (rimPanel.material as THREE.Material).dispose();
    amberPanel.geometry.dispose();
    (amberPanel.material as THREE.Material).dispose();
    pmrem.dispose();

    return rt.texture;
  } catch {
    return null;
  }
}
