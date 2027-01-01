import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export type CustomModelId =
  | 'asher'
  | 'ashlyn'
  | 'asherArmor'
  | 'ashlynArmor'
  | 'pepe'
  | 'commander'
  | 'heliosGuard'
  | 'foxtrot'
  | 'heliosScout'
  | 'heliosMothership';

export interface CustomModelSpec {
  id: CustomModelId;
  label: string;
  url: string;
  /** Target height in meters for grounded characters/creatures, or length for ships. */
  targetSize: number;
  mode: 'grounded' | 'centered_ship';
}

export const CUSTOM_MODEL_SPECS: Record<CustomModelId, CustomModelSpec> = {
  asher: {
    id: 'asher',
    label: 'Asher Sebastopol (Flight Suit)',
    url: 'assets/models/asher.glb',
    targetSize: 1.9,
    mode: 'grounded',
  },
  ashlyn: {
    id: 'ashlyn',
    label: 'Ashlyn Sebastopol (Flight Suit)',
    url: 'assets/models/ashlyn.glb',
    targetSize: 1.85,
    mode: 'grounded',
  },
  asherArmor: {
    id: 'asherArmor',
    label: 'Asher Sebastopol (Boarding Armor)',
    url: 'assets/models/asher_armor.glb',
    targetSize: 1.9,
    mode: 'grounded',
  },
  ashlynArmor: {
    id: 'ashlynArmor',
    label: 'Ashlyn Sebastopol (Boarding Armor)',
    url: 'assets/models/ashlyn_armor.glb',
    targetSize: 1.85,
    mode: 'grounded',
  },
  pepe: {
    id: 'pepe',
    label: 'Pepe (Baby Cheetah Cub)',
    url: 'assets/models/pepe.glb',
    targetSize: 0.58,
    mode: 'grounded',
  },
  commander: {
    id: 'commander',
    label: 'The Commander',
    url: 'assets/models/commander.glb',
    targetSize: 1.88,
    mode: 'grounded',
  },
  heliosGuard: {
    id: 'heliosGuard',
    label: 'Helios Robot Soldier',
    url: 'assets/models/helios_guard.glb',
    targetSize: 2.05,
    mode: 'grounded',
  },
  foxtrot: {
    id: 'foxtrot',
    label: 'Foxtrot 1',
    url: 'assets/models/foxtrot1.glb',
    targetSize: 5.2,
    mode: 'centered_ship',
  },
  heliosScout: {
    id: 'heliosScout',
    label: 'Helios Scout',
    url: 'assets/models/helios_scout.glb',
    targetSize: 4.6,
    mode: 'centered_ship',
  },
  heliosMothership: {
    id: 'heliosMothership',
    label: 'Helios Mothership',
    url: 'assets/models/helios_boss.glb',
    targetSize: 44.0,
    mode: 'centered_ship',
  },
};

export interface LoadedModelAsset {
  id: CustomModelId;
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
  isCustom: boolean;
  sourceUrl: string;
  size: THREE.Vector3;
}

export interface ModelLoadFailure {
  id: CustomModelId;
  label: string;
  url: string;
  reason: string;
}

export interface CustomModelsBundle {
  models: Record<CustomModelId, LoadedModelAsset>;
  failures: ModelLoadFailure[];
}

function prepareCustomMaterials(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.SkinnedMesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
      if (obj instanceof THREE.SkinnedMesh) {
        obj.frustumCulled = false;
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
          if (mat.map) {
            mat.map.colorSpace = THREE.SRGBColorSpace;
          }
          if (mat.emissiveMap) {
            mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
          }
          // Preserve dark realistic lighting response without washing out textures
          mat.envMapIntensity = Math.min(mat.envMapIntensity ?? 1.0, 1.05);
        }
      }
    }
  });
}

/**
 * Loads all local Blender GLB models under assets/models/ in parallel.
 * External third-party URLs are blocked by runtime CSP, so all shipped GLBs live locally.
 */
export async function loadAllCustomModels(
  gltfLoader: GLTFLoader,
  _timeoutMs = 12000
): Promise<CustomModelsBundle> {
  const ids = Object.keys(CUSTOM_MODEL_SPECS) as CustomModelId[];
  const failures: ModelLoadFailure[] = [];

  const entries = await Promise.all(
    ids.map(async (id): Promise<[CustomModelId, LoadedModelAsset]> => {
      const spec = CUSTOM_MODEL_SPECS[id];
      const gltf = await gltfLoader.loadAsync(spec.url);
      prepareCustomMaterials(gltf.scene);
      gltf.scene.updateMatrixWorld(true);
      const size = new THREE.Box3().setFromObject(gltf.scene).getSize(new THREE.Vector3());
      return [
        id,
        {
          id,
          scene: gltf.scene,
          animations: gltf.animations ?? [],
          isCustom: false,
          sourceUrl: spec.url,
          size,
        },
      ];
    })
  );

  const models = Object.fromEntries(entries) as Record<CustomModelId, LoadedModelAsset>;
  return { models, failures };
}

/**
 * Safely clones a LoadedModelAsset, using SkeletonUtils.clone for skinned/custom rigs
 * so each character or Helios robot guard has an independent skeleton & AnimationMixer.
 */
export function cloneModelAsset(asset: LoadedModelAsset): THREE.Object3D {
  let hasSkinned = asset.isCustom;
  if (!hasSkinned) {
    asset.scene.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) hasSkinned = true;
    });
  }
  const cloned = hasSkinned ? SkeletonUtils.clone(asset.scene) : asset.scene.clone(true);
  cloned.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) {
      o.frustumCulled = false;
    }
  });
  return cloned;
}

/**
 * Manages Three.js AnimationMixer clip playback with smooth 0.2s crossfading.
 */
export class CharacterAnimator {
  readonly mixer: THREE.AnimationMixer;
  private clips: THREE.AnimationClip[];
  private actions = new Map<string, THREE.AnimationAction>();
  private currentAction: THREE.AnimationAction | null = null;
  private currentClipKey: string | null = null;

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);
    this.clips = clips;
  }

  private normalizeName(name: string): string {
    return name.toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  private resolveClip(name: string): THREE.AnimationClip | null {
    // 1. Exact match
    for (const c of this.clips) {
      if (c.name === name) return c;
    }
    // 2. Case-insensitive match
    const lower = name.toLowerCase();
    for (const c of this.clips) {
      if (c.name.toLowerCase() === lower) return c;
    }
    // 3. Normalized alphanumeric match
    const norm = this.normalizeName(name);
    for (const c of this.clips) {
      if (this.normalizeName(c.name) === norm) return c;
    }
    // 4. Partial substring match
    for (const c of this.clips) {
      if (this.normalizeName(c.name).includes(norm)) return c;
    }
    return null;
  }

  hasClip(name: string): boolean {
    return this.resolveClip(name) !== null;
  }

  play(
    clipName: string,
    opts: {
      fadeDuration?: number;
      loopOnce?: boolean;
      timeScale?: number;
      forceRestart?: boolean;
    } = {}
  ): boolean {
    const clip = this.resolveClip(clipName);
    if (!clip) return false;

    const fadeDuration = opts.fadeDuration ?? 0.2;
    const loopOnce = opts.loopOnce ?? false;
    const timeScale = opts.timeScale ?? 1.0;

    let action = this.actions.get(clip.name);
    if (!action) {
      action = this.mixer.clipAction(clip);
      this.actions.set(clip.name, action);
    }

    if (this.currentClipKey === clip.name && !opts.forceRestart) {
      action.setEffectiveTimeScale(timeScale);
      return true;
    }

    action.setLoop(loopOnce ? THREE.LoopOnce : THREE.LoopRepeat, loopOnce ? 1 : Infinity);
    action.clampWhenFinished = loopOnce;
    action.enabled = true;
    action.setEffectiveTimeScale(timeScale);
    action.setEffectiveWeight(1);
    action.reset();
    action.play();

    if (this.currentAction && this.currentAction !== action) {
      this.currentAction.crossFadeTo(action, fadeDuration, true);
    }

    this.currentAction = action;
    this.currentClipKey = clip.name;
    return true;
  }

  getCurrentClipDuration(): number {
    if (!this.currentAction) return 0;
    return this.currentAction.getClip().duration;
  }

  update(dt: number): void {
    this.mixer.update(dt);
  }
}

interface LegBoneEntry {
  bone: THREE.Bone;
  baseRot: THREE.Euler;
  isFront: boolean;
  isLeft: boolean;
  isLower: boolean;
}

interface TailBoneEntry {
  bone: THREE.Bone;
  baseRot: THREE.Euler;
  depth: number;
}

interface HeadBoneEntry {
  bone: THREE.Bone;
  baseRot: THREE.Euler;
  isNeck: boolean;
}

interface EarBoneEntry {
  bone: THREE.Bone;
  baseRot: THREE.Euler;
  isLeft: boolean;
}

interface SpineBoneEntry {
  bone: THREE.Bone;
  baseRot: THREE.Euler;
  basePos: THREE.Vector3;
}

/**
 * Procedural skeletal animator for Pepe's custom four-legged rig (which has bones but no clips).
 * Drives a lively quadruped trot when following the pilot and a breathing + ear/tail idle when resting.
 */
export class PepeSkeletonAnimator {
  readonly hasSkeleton: boolean;
  private legs: LegBoneEntry[] = [];
  private tail: TailBoneEntry[] = [];
  private head: HeadBoneEntry[] = [];
  private ears: EarBoneEntry[] = [];
  private spine: SpineBoneEntry[] = [];

  constructor(root: THREE.Object3D) {
    const allBones: THREE.Bone[] = [];
    root.updateMatrixWorld(true);
    const rootBox = new THREE.Box3().setFromObject(root);
    const rootCenter = rootBox.getCenter(new THREE.Vector3());

    root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        allBones.push(obj as THREE.Bone);
      }
    });

    this.hasSkeleton = allBones.length > 0;
    if (!this.hasSkeleton) return;

    const worldPos = new THREE.Vector3();

    for (const bone of allBones) {
      const n = bone.name.toLowerCase();
      bone.getWorldPosition(worldPos);
      const relX = worldPos.x - rootCenter.x;
      const relZ = worldPos.z - rootCenter.z;

      if (n.includes('ear')) {
        const isLeft = n.includes('left') || n.includes('_l') || n.includes('.l') || n.endsWith('l') || relX < 0;
        this.ears.push({ bone, baseRot: bone.rotation.clone(), isLeft });
      } else if (n.includes('tail')) {
        // Depth along tail hierarchy
        let depth = 0;
        let p = bone.parent;
        while (p && p.name.toLowerCase().includes('tail')) {
          depth++;
          p = p.parent;
        }
        this.tail.push({ bone, baseRot: bone.rotation.clone(), depth });
      } else if (n.includes('head') || n.includes('neck') || n.includes('skull')) {
        this.head.push({ bone, baseRot: bone.rotation.clone(), isNeck: n.includes('neck') });
      } else if (
        n.includes('leg') ||
        n.includes('thigh') ||
        n.includes('shin') ||
        n.includes('calf') ||
        n.includes('knee') ||
        n.includes('ankle') ||
        n.includes('paw') ||
        n.includes('foot') ||
        n.includes('arm') ||
        n.includes('shoulder') ||
        n.includes('elbow') ||
        n.includes('fore') ||
        n.includes('hind') ||
        n.includes('rear') ||
        /(^|[_.\-\s])(fl|fr|bl|br)([_.\-\s]|$)/.test(n)
      ) {
        const isFront =
          n.includes('front') ||
          n.includes('fore') ||
          n.includes('arm') ||
          n.includes('shoulder') ||
          n.includes('elbow') ||
          /(^|[_.\-\s])(fl|fr)([_.\-\s]|$)/.test(n) ||
          (!(n.includes('back') || n.includes('hind') || n.includes('rear') || /(^|[_.\-\s])(bl|br)([_.\-\s]|$)/.test(n)) &&
            relZ < 0);
        const isLeft =
          n.includes('left') ||
          n.includes('_l') ||
          n.includes('.l') ||
          /(^|[_.\-\s])(fl|bl|l)([_.\-\s]|$)/.test(n) ||
          (!(n.includes('right') || n.includes('_r') || n.includes('.r') || /(^|[_.\-\s])(fr|br|r)([_.\-\s]|$)/.test(n)) &&
            relX < 0);
        const isLower =
          n.includes('shin') ||
          n.includes('calf') ||
          n.includes('knee') ||
          n.includes('ankle') ||
          n.includes('elbow') ||
          n.includes('forearm') ||
          n.includes('paw') ||
          n.includes('foot') ||
          n.includes('lower');
        this.legs.push({ bone, baseRot: bone.rotation.clone(), isFront, isLeft, isLower });
      } else if (
        n.includes('spine') ||
        n.includes('chest') ||
        n.includes('torso') ||
        n.includes('hips') ||
        n.includes('pelvis') ||
        n.includes('body')
      ) {
        this.spine.push({ bone, baseRot: bone.rotation.clone(), basePos: bone.position.clone() });
      }
    }

    // Spatial fallback if leg bones had generic names (e.g., Bone.001)
    if (this.legs.length === 0) {
      const midY = rootBox.min.y + (rootBox.max.y - rootBox.min.y) * 0.55;
      for (const bone of allBones) {
        bone.getWorldPosition(worldPos);
        if (worldPos.y < midY && Math.abs(worldPos.x - rootCenter.x) > 0.03) {
          const isLeft = worldPos.x < rootCenter.x;
          const isFront = worldPos.z < rootCenter.z;
          const isLower = worldPos.y < rootBox.min.y + (rootBox.max.y - rootBox.min.y) * 0.3;
          this.legs.push({ bone, baseRot: bone.rotation.clone(), isFront, isLeft, isLower });
        }
      }
    }

    this.tail.sort((a, b) => a.depth - b.depth);
  }

  update(
    time: number,
    dt: number,
    opts: {
      isMoving: boolean;
      walkPhase: number;
      isPowerActive?: boolean;
      excited?: boolean;
    }
  ): void {
    if (!this.hasSkeleton) return;
    const smooth = 1 - Math.exp(-12 * dt);
    const { isMoving, walkPhase, isPowerActive = false, excited = false } = opts;

    // 1. Quadruped diagonal trot on leg bones
    for (const leg of this.legs) {
      // Diagonal pairing: FL & BR move together, FR & BL offset by PI
      const diagOffset = leg.isFront === leg.isLeft ? 0 : Math.PI;
      const phase = walkPhase + diagOffset;
      let targetX = leg.baseRot.x;
      if (isMoving) {
        if (leg.isLower) {
          targetX = leg.baseRot.x + Math.max(0, Math.cos(phase)) * 0.52;
        } else {
          targetX = leg.baseRot.x + Math.sin(phase) * 0.58;
        }
      }
      leg.bone.rotation.x = THREE.MathUtils.lerp(leg.bone.rotation.x, targetX, smooth);
    }

    // 2. Spine breathing in idle & lively gallop pitch in trot
    const breath = Math.sin(time * 2.8);
    for (let i = 0; i < this.spine.length; i++) {
      const sp = this.spine[i];
      const targetPitch = isMoving
        ? sp.baseRot.x + Math.cos(walkPhase) * 0.08
        : sp.baseRot.x + breath * 0.028;
      sp.bone.rotation.x = THREE.MathUtils.lerp(sp.bone.rotation.x, targetPitch, smooth);
      const scaleBreath = isMoving ? 1.0 : 1.0 + breath * 0.018;
      sp.bone.scale.y = THREE.MathUtils.lerp(sp.bone.scale.y, scaleBreath, smooth);
    }

    // 3. Head & neck: breathing nod, curious look-around in idle, steady forward bob in trot
    for (const h of this.head) {
      const weight = h.isNeck ? 0.5 : 1.0;
      const targetX = isMoving
        ? h.baseRot.x - Math.cos(walkPhase) * 0.07 * weight
        : h.baseRot.x + breath * 0.04 * weight + Math.sin(time * 1.1) * 0.03 * weight;
      const targetY = isMoving
        ? h.baseRot.y
        : h.baseRot.y + Math.sin(time * 0.85) * 0.16 * weight;
      const targetZ = isMoving
        ? h.baseRot.z + Math.sin(walkPhase * 0.5) * 0.06 * weight
        : h.baseRot.z + Math.sin(time * 1.45) * (excited ? 0.22 : 0.10) * weight;

      h.bone.rotation.x = THREE.MathUtils.lerp(h.bone.rotation.x, targetX, smooth);
      h.bone.rotation.y = THREE.MathUtils.lerp(h.bone.rotation.y, targetY, smooth);
      h.bone.rotation.z = THREE.MathUtils.lerp(h.bone.rotation.z, targetZ, smooth);
    }

    // 4. Ears: twitching & perking in idle, subtle bounce in trot
    const twitchPulse = Math.pow(Math.max(0, Math.sin(time * 1.7)), 14);
    for (const ear of this.ears) {
      const sideSign = ear.isLeft ? 1 : -1;
      const idleTwitch = (Math.sin(time * 3.1 + (ear.isLeft ? 0 : 1.4)) * 0.07 + twitchPulse * 0.22) * sideSign;
      const targetZ = isMoving
        ? ear.baseRot.z + Math.sin(walkPhase) * 0.12 * sideSign
        : ear.baseRot.z + idleTwitch;
      const targetX = isMoving
        ? ear.baseRot.x - 0.08
        : ear.baseRot.x + breath * 0.04;
      ear.bone.rotation.z = THREE.MathUtils.lerp(ear.bone.rotation.z, targetZ, smooth);
      ear.bone.rotation.x = THREE.MathUtils.lerp(ear.bone.rotation.x, targetX, smooth);
    }

    // 5. Tail: cascading wag across tail chain
    const tailFreq = isPowerActive ? 14.0 : isMoving ? 9.5 : excited ? 7.5 : 3.8;
    const tailAmp = isPowerActive ? 0.38 : isMoving ? 0.28 : excited ? 0.32 : 0.20;
    for (const t of this.tail) {
      const wave = Math.sin(time * tailFreq - t.depth * 0.65);
      const amp = tailAmp * (1 + t.depth * 0.28);
      const targetY = t.baseRot.y + wave * amp;
      const targetX = t.baseRot.x + (isMoving ? 0.12 : 0.04) + Math.cos(time * tailFreq * 0.5 - t.depth * 0.4) * 0.05;
      t.bone.rotation.y = THREE.MathUtils.lerp(t.bone.rotation.y, targetY, smooth);
      t.bone.rotation.x = THREE.MathUtils.lerp(t.bone.rotation.x, targetX, smooth);
    }
  }
}

/**
 * Creates a glowing dual-layer thruster flame attachment for custom Foxtrot 1 models
 * that do not include built-in FlameExhaustOuter / FlameExhaustInner meshes.
 */
export function createFoxtrotExhaustAttachment(rearZ: number): {
  group: THREE.Group;
  flameOuter: THREE.Mesh;
  flameInner: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.name = 'CustomFoxtrotExhaust';
  group.position.set(0, -0.02, rearZ);

  const outerGeo = new THREE.ConeGeometry(0.3, 1.85, 14, 1, true);
  outerGeo.rotateX(Math.PI * 0.5);
  outerGeo.translate(0, 0, 0.92);
  const outerMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ff5e18').multiplyScalar(2.2),
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const flameOuter = new THREE.Mesh(outerGeo, outerMat);
  flameOuter.name = 'FlameExhaustOuter';

  const innerGeo = new THREE.ConeGeometry(0.16, 1.25, 12, 1, true);
  innerGeo.rotateX(Math.PI * 0.5);
  innerGeo.translate(0, 0, 0.62);
  const innerMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fff09a').multiplyScalar(2.8),
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const flameInner = new THREE.Mesh(innerGeo, innerMat);
  flameInner.name = 'FlameExhaustInner';

  // Foxtrot 1 has two rear engine pods: one flame on each (the second is a child so it animates with the first)
  flameOuter.position.set(-0.7, 0.24, 0.23);
  flameInner.position.set(-0.7, 0.24, 0.23);
  const flameOuter2 = new THREE.Mesh(outerGeo, outerMat);
  flameOuter2.position.set(1.4, 0, 0);
  flameOuter.add(flameOuter2);
  const flameInner2 = new THREE.Mesh(innerGeo, innerMat);
  flameInner2.position.set(1.4, 0, 0);
  flameInner.add(flameInner2);
  group.add(flameOuter, flameInner);
  return { group, flameOuter, flameInner };
}
