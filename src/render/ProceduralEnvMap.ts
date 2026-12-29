import * as THREE from 'three';

/**
 * Environment Map procédurale « Diorama Peint & Doux » (v6.0) :
 * ciel indigo velouté, disque solaire crème chaud, rebond azur & terre cuite douce.
 * Sans aucune texture externe.
 */
export function buildProceduralEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture | null {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x162952);

    const domeGeo = new THREE.SphereGeometry(20, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: /* glsl */ `
        precision highp float;
        varying vec3 vDir;
        void main() {
          float len = length(position);
          vDir = len > 0.0001 ? position / len : vec3(0.0, 1.0, 0.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vDir;
        void main() {
          float hDist = vDir.y * 2.8;
          float horizon = exp(-(hDist * hDist));
          vec3 skyTop = vec3(0.24, 0.36, 0.64);       // Indigo doux
          vec3 skyAzur = vec3(0.46, 0.78, 0.96);      // Horizon azur pastel
          vec3 warmBounce = vec3(0.68, 0.46, 0.38);   // Terre cuite / abricot doux
          vec3 col = mix(vec3(0.14, 0.22, 0.42), skyTop, smoothstep(-0.1, 0.85, vDir.y));
          col = mix(col, skyAzur, horizon * 0.62);
          col = mix(col, warmBounce, smoothstep(0.0, -0.75, vDir.y) * 0.55);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    // Disque solaire crème doux
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 16, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 1.32, 1.12) })
    );
    sunDisc.position.set(12, 5, 8);
    envScene.add(sunDisc);

    // Contre-jour ciel pastel
    const rimPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 7),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.56, 0.86, 1.05), side: THREE.DoubleSide })
    );
    rimPanel.position.set(-10, 4, -8);
    rimPanel.lookAt(0, 0, 0);
    envScene.add(rimPanel);

    // Lueur chaude basse terre-cuite / pêche
    const peachPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.86, 0.56, 0.42), side: THREE.DoubleSide })
    );
    peachPanel.position.set(6, -3, -11);
    peachPanel.lookAt(0, 0, 0);
    envScene.add(peachPanel);

    const rt = pmrem.fromScene(envScene, 0.035);
    domeGeo.dispose();
    domeMat.dispose();
    sunDisc.geometry.dispose();
    (sunDisc.material as THREE.Material).dispose();
    rimPanel.geometry.dispose();
    (rimPanel.material as THREE.Material).dispose();
    peachPanel.geometry.dispose();
    (peachPanel.material as THREE.Material).dispose();
    pmrem.dispose();

    return rt.texture;
  } catch {
    return null;
  }
}
