import * as THREE from 'three';

export type SpaceMaterialPreset = 'foxtrot' | 'helios' | 'asteroid' | 'crystal' | 'blue_crystal' | 'salvage';

let cachedAsteroidBump: THREE.CanvasTexture | null = null;
let cachedHullMicroBump: THREE.CanvasTexture | null = null;

/**
 * Procedural cratered rocky bump texture for realistic space asteroids.
 */
function getAsteroidBumpTexture(): THREE.CanvasTexture {
  if (cachedAsteroidBump) return cachedAsteroidBump;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  let seed = 7331;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Multi-scale rocky grit
  for (let i = 0; i < 1400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 5;
    const v = Math.floor(85 + rand() * 90);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Impact craters with bright rim & dark pit
  for (let i = 0; i < 32; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 20;
    const grad = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
    grad.addColorStop(0, 'rgba(35,35,35,0.85)');
    grad.addColorStop(0.68, 'rgba(55,55,55,0.55)');
    grad.addColorStop(0.86, 'rgba(220,220,220,0.65)');
    grad.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  cachedAsteroidBump = tex;
  return tex;
}

/**
 * Subtle brushed-metal / aerospace panel micro-bump texture for starships.
 */
function getHullMicroBumpTexture(): THREE.CanvasTexture {
  if (cachedHullMicroBump) return cachedHullMicroBump;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  let seed = 1049;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 600; i++) {
    const y = rand() * size;
    const v = Math.floor(114 + rand() * 28);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(0, y, size, 1.5);
  }

  // Subtle recessed panel lines
  ctx.strokeStyle = 'rgba(70,70,70,0.45)';
  ctx.lineWidth = 1.5;
  for (let g = 64; g < size; g += 64) {
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(size, g);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  cachedHullMicroBump = tex;
  return tex;
}

/**
 * Upgrades a loaded GLB hierarchy to realistic PBR metallic/specular/emissive
 * space materials with crisp reflections and zero cartoon outlines.
 */
export function applyRealisticSpaceStyle(
  root: THREE.Object3D,
  options: {
    preset?: SpaceMaterialPreset;
    castShadow?: boolean;
    receiveShadow?: boolean;
  } = {}
): void {
  const { preset = 'foxtrot', castShadow = false, receiveShadow = false } = options;
  const asteroidBump = preset === 'asteroid' ? getAsteroidBumpTexture() : null;
  const hullBump = preset === 'foxtrot' || preset === 'helios' ? getHullMicroBumpTexture() : null;

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = castShadow;
    obj.receiveShadow = receiveShadow;

    const srcMat = obj.material;
    if (!(srcMat instanceof THREE.MeshStandardMaterial)) return;

    const meshName = obj.name.toLowerCase();
    const matName = (srcMat.name || '').toLowerCase();
    const label = `${meshName} ${matName}`;

    if (srcMat.map) {
      srcMat.map.colorSpace = THREE.SRGBColorSpace;
    }

    // 1. Engine flames & thruster glow (HDR emissive bloom)
    if (label.includes('flame') || label.includes('thruster') || label.includes('exhaust')) {
      const isInner = label.includes('inner');
      srcMat.emissive.copy(srcMat.color.clone().lerp(new THREE.Color(isInner ? '#fff0a0' : '#ff6a1a'), 0.5));
      srcMat.emissiveIntensity = isInner ? 3.2 : 2.3;
      srcMat.roughness = 0.2;
      srcMat.metalness = 0.0;
      return;
    }

    // 2. Helios Eye / glowing sensor cores
    if (label.includes('helioseye') || label.includes('eye') || label.includes('core')) {
      srcMat.emissive.set('#ffba30');
      srcMat.emissiveIntensity = 2.6;
      srcMat.roughness = 0.15;
      srcMat.metalness = 0.2;
      return;
    }

    // 3. Preset-specific realistic PBR tuning
    if (preset === 'asteroid') {
      // Dark realistic rocky asteroid material with crater bump map
      srcMat.color.multiplyScalar(0.54);
      srcMat.roughness = 0.88;
      srcMat.metalness = 0.08;
      srcMat.bumpMap = asteroidBump;
      srcMat.bumpScale = 0.22;
      srcMat.envMapIntensity = 0.45;
      return;
    }

    if (preset === 'crystal' || preset === 'blue_crystal') {
      const isBlue = preset === 'blue_crystal';
      const baseCol = isBlue ? new THREE.Color('#38cfff') : srcMat.color.clone();
      const emissiveCol = isBlue ? new THREE.Color('#1aaeff') : baseCol.clone();
      const phys = new THREE.MeshPhysicalMaterial({
        name: srcMat.name,
        color: baseCol,
        map: isBlue ? null : srcMat.map,
        emissive: emissiveCol,
        emissiveIntensity: isBlue ? 2.35 : 1.75,
        roughness: 0.08,
        metalness: 0.18,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        envMapIntensity: 1.85,
        vertexColors: !isBlue && Boolean(obj.geometry.getAttribute('color')),
      });
      obj.material = phys;
      return;
    }

    if (preset === 'salvage') {
      srcMat.roughness = 0.3;
      srcMat.metalness = 0.76;
      srcMat.envMapIntensity = 1.4;
      srcMat.emissive.set('#445577');
      srcMat.emissiveIntensity = 0.22;
      return;
    }

    if (preset === 'foxtrot') {
      // Glossy bright-blue cockpit glass canopy
      if (label.includes('cockpit') || label.includes('canopy') || label.includes('glass')) {
        const phys = new THREE.MeshPhysicalMaterial({
          name: srcMat.name,
          color: srcMat.color.clone(),
          map: srcMat.map,
          emissive: new THREE.Color('#1368c4'),
          emissiveIntensity: 0.32,
          roughness: 0.07,
          metalness: 0.18,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          envMapIntensity: 1.9,
          vertexColors: Boolean(obj.geometry.getAttribute('color')),
        });
        obj.material = phys;
        return;
      }

      // Dark titanium engine bar / nozzles / gun barrels
      if (label.includes('engine') || label.includes('bar') || label.includes('nozzle') || label.includes('barrel')) {
        srcMat.roughness = 0.32;
        srcMat.metalness = 0.86;
        srcMat.envMapIntensity = 1.4;
        return;
      }

      // Red side cannon pods (metallic satin finish)
      if (label.includes('cannon') || label.includes('pod') || label.includes('red')) {
        srcMat.roughness = 0.26;
        srcMat.metalness = 0.56;
        srcMat.envMapIntensity = 1.35;
        return;
      }

      // Aerospace painted composite hull & wings
      srcMat.roughness = 0.28;
      srcMat.metalness = 0.32;
      srcMat.bumpMap = hullBump;
      srcMat.bumpScale = 0.015;
      srcMat.envMapIntensity = 1.3;
      return;
    }

    if (preset === 'helios') {
      // Detect glowing gold edge trims vs pearl-white armor on Helios Scout & Mothership
      const hsl = { h: 0, s: 0, l: 0 };
      srcMat.color.getHSL(hsl);
      const isGoldEdge = label.includes('goldedge') || label.includes('spire') || label.includes('glow');
      const isGold = isGoldEdge || label.includes('gold') || label.includes('fin') || label.includes('ring') || (hsl.s > 0.35 && hsl.h < 0.18);
      if (isGold) {
        srcMat.roughness = 0.22;
        srcMat.metalness = 0.86;
        srcMat.envMapIntensity = 1.65;
        if (isGoldEdge) {
          srcMat.emissive.set('#e8a828');
          srcMat.emissiveIntensity = 0.65;
        }
      } else if (label.includes('canopy')) {
        srcMat.roughness = 0.08;
        srcMat.metalness = 0.45;
        srcMat.envMapIntensity = 1.8;
      } else {
        // Pearl-white stylized ceramic-metal hull
        srcMat.roughness = 0.26;
        srcMat.metalness = 0.24;
        srcMat.bumpMap = hullBump;
        srcMat.bumpScale = 0.012;
        srcMat.envMapIntensity = 1.35;
      }
    }
  });
}

/**
 * Luminous sci-fi blue energy distortion-ripple shader material for Foxtrot 1's Shield Pulse.
 */
export function createShieldRippleMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uStrength: { value: 0 },
      uColorCore: { value: new THREE.Color('#6ae8ff') },
      uColorRim: { value: new THREE.Color('#1a78f0') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uStrength;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        float wave = sin(position.z * 5.0 - uTime * 12.0) * 0.048 * uStrength;
        vec3 displaced = position + normal * wave;
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStrength;
      uniform vec3 uColorCore;
      uniform vec3 uColorRim;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        float fresnel = pow(1.0 - max(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0), 2.4);
        float rippleBand = 0.5 + 0.5 * sin(vLocalPos.z * 5.8 - uTime * 14.0 + vLocalPos.x * 2.2);
        float hexShimmer = 0.82 + 0.18 * sin((vLocalPos.x + vLocalPos.y) * 16.0 + uTime * 8.0);
        vec3 col = mix(uColorRim, uColorCore, fresnel * 0.68 + rippleBand * 0.32);
        float alpha = (0.07 + fresnel * 0.56 + pow(rippleBand, 3.0) * 0.28) * hexShimmer * uStrength;
        gl_FragColor = vec4(col * 1.35, clamp(alpha, 0.0, 0.82));
      }
    `,
  });
}
