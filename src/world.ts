import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export interface AsteroidInstance {
  mesh: THREE.Object3D;
  radius: number;
  rotSpeed: THREE.Vector3;
  driftPhase: number;
  basePos: THREE.Vector3;
}

export class SpaceWorld {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly composer: EffectComposer;
  readonly bloomPass: UnrealBloomPass;
  readonly asteroids: AsteroidInstance[] = [];
  readonly starField: THREE.Points;
  private debrisMesh: THREE.InstancedMesh;
  private debrisItems: Array<{
    basePos: THREE.Vector3;
    rot: THREE.Euler;
    rotSpeed: THREE.Vector3;
    scale: THREE.Vector3;
    driftPhase: number;
    driftSpeed: number;
  }> = [];
  private debrisDummy = new THREE.Object3D();

  // Constant-count lighting rig (avoid shader recompiles across scene switches!)
  readonly hemiLight: THREE.HemisphereLight;
  readonly keyLight: THREE.DirectionalLight;
  readonly rimLight: THREE.DirectionalLight;
  readonly fxLightA: THREE.PointLight;
  readonly fxLightB: THREE.PointLight;
  readonly fxLightC: THREE.PointLight;

  // Top-level scene containers (toggled cleanly by mode)
  readonly spaceEnvGroup = new THREE.Group();

  skyTexture: THREE.Texture | null = null;
  private spaceEnvTexture: THREE.Texture | null = null;
  private boardingEnvTexture: THREE.Texture | null = null;
  private activeAtmosphere: 'space' | 'mission_control' | 'boarding' = 'space';
  private darkBgColor = new THREE.Color('#041319');
  private fogRef: THREE.FogExp2;
  private resizeHandler: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#041319');
    this.fogRef = new THREE.FogExp2('#07222b', 0.0011);
    this.scene.fog = this.fogRef;

    this.camera = new THREE.PerspectiveCamera(
      58,
      window.innerWidth / Math.max(window.innerHeight, 1),
      0.18,
      620
    );
    this.camera.position.set(2.65, 2.15, 35.6);

    // Constant light rig at scene root so scene transitions never trigger GLSL recompiles
    this.hemiLight = new THREE.HemisphereLight(0x4eb8c8, 0x0a1c22, 0.95);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffe8bc, 2.65);
    this.keyLight.position.set(46, 48, 34);
    this.scene.add(this.keyLight);

    // Strong warm gold rim light contrasting the dark teal nebula
    this.rimLight = new THREE.DirectionalLight(0xffb83c, 2.65);
    this.rimLight.position.set(-34, 28, -56);
    this.scene.add(this.rimLight);

    // 3 pooled dynamic PointLights kept always visible; modulate intensity/color per scene
    this.fxLightA = new THREE.PointLight(0xff7722, 4.8, 22, 1.7);
    this.fxLightB = new THREE.PointLight(0x30d8ff, 0.0, 16, 1.8);
    this.fxLightC = new THREE.PointLight(0xffb444, 0.0, 22, 1.7);
    this.scene.add(this.fxLightA, this.fxLightB, this.fxLightC);

    // Post-processing composer (selective HDR bloom for lasers, thrusters, crystals, fireballs)
    this.composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        Math.max(1, Math.floor(window.innerWidth * 0.5)),
        Math.max(1, Math.floor(window.innerHeight * 0.5))
      ),
      0.34,
      0.44,
      0.86
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Crisp deep-space parallax starfield & drifting debris inside spaceEnvGroup
    this.starField = this.createCosmicDust();
    this.spaceEnvGroup.add(this.starField);
    this.debrisMesh = this.createDriftingDebris();
    this.spaceEnvGroup.add(this.debrisMesh);
    this.scene.add(this.spaceEnvGroup);

    // Bake warm interior corridor PMREM once so wet floors & metallic armor reflect overhead strip lights
    this.boardingEnvTexture = this.createBoardingInteriorEnv();

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.resizeHandler = () => this.resize();
    window.addEventListener('resize', this.resizeHandler);
  }

  private createBoardingInteriorEnv(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;

    // Bright pearl-white and warm gold Helios spaceship corridor reflections
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#4c463d');
    grad.addColorStop(0.26, '#8b8374');
    grad.addColorStop(0.5, '#b6ae9e');
    grad.addColorStop(0.72, '#625b50');
    grad.addColorStop(1.0, '#36322c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Glowing warm-gold ceiling light strips
    const stripCoords = [64, 192, 320, 448];
    for (let i = 0; i < stripCoords.length; i++) {
      const sx = stripCoords[i];
      const g = ctx.createRadialGradient(sx, 36, 4, sx, 36, 62);
      g.addColorStop(0, 'rgba(255, 240, 192, 1.0)');
      g.addColorStop(0.4, 'rgba(255, 206, 118, 0.72)');
      g.addColorStop(1, 'rgba(255, 180, 72, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - 64, 0, 128, 102);

      ctx.fillStyle = '#fff3cc';
      ctx.fillRect(sx - 30, 24, 60, 14);
    }

    // Subtle warm gold trim and lower floor-edge light reflections
    for (let x = 32; x < 512; x += 96) {
      const wg = ctx.createRadialGradient(x, 184, 2, x, 184, 34);
      wg.addColorStop(0, 'rgba(255, 214, 122, 0.72)');
      wg.addColorStop(1, 'rgba(255, 180, 70, 0.0)');
      ctx.fillStyle = wg;
      ctx.fillRect(x - 36, 150, 72, 68);
    }

    const eqTex = new THREE.CanvasTexture(c);
    eqTex.colorSpace = THREE.SRGBColorSpace;
    eqTex.mapping = THREE.EquirectangularReflectionMapping;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(eqTex);
    pmrem.dispose();
    eqTex.dispose();
    return envRT.texture;
  }

  /**
   * Switches lighting & atmosphere presets cleanly without changing light count or fog presence.
   */
  setAtmosphere(preset: 'space' | 'mission_control' | 'boarding'): void {
    this.activeAtmosphere = preset;
    if (preset === 'space') {
      this.scene.background = this.skyTexture ?? this.darkBgColor;
      if (this.spaceEnvTexture) this.scene.environment = this.spaceEnvTexture;
      this.fogRef.color.set('#07222b');
      this.fogRef.density = 0.0011;
      this.scene.environmentIntensity = 0.95;
      this.renderer.toneMappingExposure = 1.1;
      this.hemiLight.color.setHex(0x4eb8c8);
      this.hemiLight.groundColor.setHex(0x0a1c22);
      this.hemiLight.intensity = 0.95;
      this.keyLight.color.setHex(0xffe8bc);
      this.keyLight.intensity = 2.65;
      this.keyLight.position.set(46, 48, 34);
      // Warm gold rim light contrasting the dark teal nebula backdrop
      this.rimLight.color.setHex(0xffb83c);
      this.rimLight.intensity = 2.65;
      this.rimLight.position.set(-34, 28, -56);
      this.bloomPass.strength = 0.34;
      this.bloomPass.radius = 0.44;
      this.bloomPass.threshold = 0.86;
      this.camera.fov = window.innerWidth < window.innerHeight ? 68 : 58;
      this.camera.updateProjectionMatrix();
    } else if (preset === 'mission_control') {
      this.scene.background = this.darkBgColor;
      if (this.spaceEnvTexture) this.scene.environment = this.spaceEnvTexture;
      this.fogRef.color.set('#061018');
      this.fogRef.density = 0.022;
      this.scene.environmentIntensity = 0.45;
      this.renderer.toneMappingExposure = 1.04;
      this.hemiLight.color.setHex(0x4698be);
      this.hemiLight.groundColor.setHex(0x0c1420);
      this.hemiLight.intensity = 0.98;
      this.keyLight.color.setHex(0x88dcff);
      this.keyLight.intensity = 1.55;
      this.keyLight.position.set(6, 12, 8);
      this.rimLight.color.setHex(0xffb048);
      this.rimLight.intensity = 1.25;
      this.rimLight.position.set(-10, 6, -8);
      this.bloomPass.strength = 0.30;
      this.bloomPass.radius = 0.40;
      this.bloomPass.threshold = 0.88;
      this.camera.fov = window.innerWidth < window.innerHeight ? 68 : 58;
      this.camera.updateProjectionMatrix();
    } else {
      // Boarding: crisp pearl-white & warm gold Helios spaceship hallways (controlled bloom, high readability)
      this.scene.background = new THREE.Color('#070b14');
      if (this.boardingEnvTexture) this.scene.environment = this.boardingEnvTexture;
      this.fogRef.color.set('#221f1a');
      this.fogRef.density = 0.014;
      this.scene.environmentIntensity = 0.85;
      this.renderer.toneMappingExposure = 1.0;
      this.hemiLight.color.setHex(0xede6d8);
      this.hemiLight.groundColor.setHex(0x463e34);
      this.hemiLight.intensity = 1.15;
      this.keyLight.color.setHex(0xffecc8);
      this.keyLight.intensity = 1.32;
      this.keyLight.position.set(8, 24, 10);
      this.rimLight.color.setHex(0xffbe5c);
      this.rimLight.intensity = 0.85;
      this.rimLight.position.set(-12, 10, -14);
      this.bloomPass.strength = 0.16;
      this.bloomPass.radius = 0.34;
      this.bloomPass.threshold = 0.96;
      this.camera.fov = window.innerWidth < window.innerHeight ? 72 : 64;
      this.camera.updateProjectionMatrix();
    }
  }

  async loadSkybox(url: string): Promise<void> {
    const loader = new THREE.TextureLoader();
    const tex = await loader.loadAsync(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.mapping = THREE.EquirectangularReflectionMapping;
    this.skyTexture = tex;
    this.scene.background = tex;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(tex);
    this.spaceEnvTexture = envRT.texture;
    this.scene.environment = this.spaceEnvTexture;
    this.scene.environmentIntensity = 0.95;
    pmrem.dispose();
  }

  private createDriftingDebris(): THREE.InstancedMesh {
    const count = 96;
    const geo = new THREE.DodecahedronGeometry(0.45, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.52,
      metalness: 0.42,
      envMapIntensity: 1.2,
    });
    const inst = new THREE.InstancedMesh(geo, mat, count);

    let seed = 8821;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const palette = [
      new THREE.Color('#3b4852'),
      new THREE.Color('#5a534a'),
      new THREE.Color('#786a56'),
      new THREE.Color('#2c3a42'),
      new THREE.Color('#a48b5c'),
    ];

    for (let i = 0; i < count; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = 16 + rand() * 115;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist - 42;
      const y = (rand() - 0.5) * 48;

      const isPlate = rand() > 0.45;
      const sx = isPlate ? 0.8 + rand() * 1.6 : 0.4 + rand() * 0.9;
      const sy = isPlate ? 0.14 + rand() * 0.25 : 0.35 + rand() * 0.8;
      const sz = isPlate ? 0.6 + rand() * 1.3 : 0.4 + rand() * 0.9;

      const item = {
        basePos: new THREE.Vector3(x, y, z),
        rot: new THREE.Euler(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2),
        rotSpeed: new THREE.Vector3(
          (rand() - 0.5) * 0.9,
          (rand() - 0.5) * 0.9,
          (rand() - 0.5) * 0.9
        ),
        scale: new THREE.Vector3(sx, sy, sz),
        driftPhase: rand() * Math.PI * 2,
        driftSpeed: 0.3 + rand() * 0.6,
      };
      this.debrisItems.push(item);

      this.debrisDummy.position.copy(item.basePos);
      this.debrisDummy.rotation.copy(item.rot);
      this.debrisDummy.scale.copy(item.scale);
      this.debrisDummy.updateMatrix();
      inst.setMatrixAt(i, this.debrisDummy.matrix);
      inst.setColorAt(i, palette[Math.floor(rand() * palette.length)]);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    return inst;
  }

  populateAsteroids(templates: THREE.Object3D[]): void {
    if (templates.length === 0) return;

    let seed = 4219;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const count = 38;
    for (let i = 0; i < count; i++) {
      const tpl = templates[i % templates.length];
      const clone = tpl.clone(true);

      const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.35;
      const dist = i < 16 ? 32 + rand() * 58 : 76 + rand() * 78;
      let x = Math.cos(angle) * dist;
      let z = Math.sin(angle) * dist - 42;
      let y = (rand() - 0.5) * 44;

      if (Math.hypot(x, y, z) < 24 || (Math.abs(x) < 14 && z > -34 && z < 26)) {
        x += x >= 0 ? 26 : -26;
      }

      const scale = 1.6 + rand() * 3.4;
      clone.scale.setScalar(scale);
      clone.position.set(x, y, z);
      clone.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
      this.spaceEnvGroup.add(clone);

      this.asteroids.push({
        mesh: clone,
        radius: scale * 0.95,
        rotSpeed: new THREE.Vector3(
          (rand() - 0.5) * 0.32,
          (rand() - 0.5) * 0.38,
          (rand() - 0.5) * 0.28
        ),
        driftPhase: rand() * Math.PI * 2,
        basePos: new THREE.Vector3(x, y, z),
      });
    }
  }

  updateEnvironment(time: number, dt: number): void {
    if (!this.spaceEnvGroup.visible) return;
    for (const ast of this.asteroids) {
      ast.mesh.rotation.x += ast.rotSpeed.x * dt;
      ast.mesh.rotation.y += ast.rotSpeed.y * dt;
      ast.mesh.rotation.z += ast.rotSpeed.z * dt;
      ast.mesh.position.y = ast.basePos.y + Math.sin(time * 0.45 + ast.driftPhase) * 1.4;
    }
    for (let i = 0; i < this.debrisItems.length; i++) {
      const d = this.debrisItems[i];
      d.rot.x += d.rotSpeed.x * dt;
      d.rot.y += d.rotSpeed.y * dt;
      d.rot.z += d.rotSpeed.z * dt;
      const px = d.basePos.x + Math.cos(time * d.driftSpeed + d.driftPhase) * 1.8;
      const py = d.basePos.y + Math.sin(time * d.driftSpeed * 0.8 + d.driftPhase) * 1.3;
      const pz = d.basePos.z + Math.sin(time * d.driftSpeed * 0.5 + d.driftPhase) * 1.5;
      this.debrisDummy.position.set(px, py, pz);
      this.debrisDummy.rotation.copy(d.rot);
      this.debrisDummy.scale.copy(d.scale);
      this.debrisDummy.updateMatrix();
      this.debrisMesh.setMatrixAt(i, this.debrisDummy.matrix);
    }
    this.debrisMesh.instanceMatrix.needsUpdate = true;
    this.starField.rotation.y = time * 0.0035;
  }

  /**
   * Returns outward push normal if `pos` collides with any drifting space debris chunk.
   */
  checkDebrisCollision(pos: THREE.Vector3, time: number, outNormal: THREE.Vector3): boolean {
    for (let i = 0; i < this.debrisItems.length; i++) {
      const d = this.debrisItems[i];
      const px = d.basePos.x + Math.cos(time * d.driftSpeed + d.driftPhase) * 1.8;
      const py = d.basePos.y + Math.sin(time * d.driftSpeed * 0.8 + d.driftPhase) * 1.3;
      const pz = d.basePos.z + Math.sin(time * d.driftSpeed * 0.5 + d.driftPhase) * 1.5;
      const dx = pos.x - px;
      const dy = pos.y - py;
      const dz = pos.z - pz;
      const r = Math.max(d.scale.x, d.scale.z) * 0.55 + 1.55;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq < r * r && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        outNormal.set(dx / dist, dy / dist, dz / dist);
        return true;
      }
    }
    return false;
  }

  render(): void {
    this.composer.render();
  }

  resize(): void {
    const w = Math.max(window.innerWidth, 1);
    const h = Math.max(window.innerHeight, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    if (this.activeAtmosphere === 'boarding') {
      this.camera.fov = w < h ? 72 : 64;
    } else {
      this.camera.fov = w < h ? 68 : 58;
    }
    this.camera.updateProjectionMatrix();
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
  }

  dispose(): void {
    window.removeEventListener('resize', this.resizeHandler);
    this.renderer.dispose();
  }

  private createCosmicDust(): THREE.Points {
    const count = 950;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#cfe6ff'),
      new THREE.Color('#fff2d6'),
      new THREE.Color('#9ad8ff'),
      new THREE.Color('#d8c4ff'),
    ];
    let seed = 991;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rand() - 0.5) * 320;
      positions[i * 3 + 1] = (rand() - 0.5) * 200;
      positions[i * 3 + 2] = (rand() - 0.5) * 320 - 30;
      const c = palette[Math.floor(rand() * palette.length)];
      const brightness = 0.55 + rand() * 0.45;
      colors[i * 3] = c.r * brightness;
      colors[i * 3 + 1] = c.g * brightness;
      colors[i * 3 + 2] = c.b * brightness;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starCanvas = document.createElement('canvas');
    starCanvas.width = 32;
    starCanvas.height = 32;
    const ctx = starCanvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(16, 16, 0.5, 16, 16, 14);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.6, 'rgba(200,225,255,0.2)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 32);
    const starTex = new THREE.CanvasTexture(starCanvas);

    const mat = new THREE.PointsMaterial({
      size: 0.48,
      map: starTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return new THREE.Points(geo, mat);
  }
}
