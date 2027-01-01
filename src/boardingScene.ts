import * as THREE from 'three';
import { createShieldRippleMaterial } from './celStyle';
import type { GameAudio } from './audio';
import type { SpaceWorld } from './world';
import type { BoardingPartId, BoardingPartsState, PepeElement, PilotId, RadioMessage } from './types';
import {
  CharacterAnimator,
  PepeSkeletonAnimator,
  cloneModelAsset,
  type LoadedModelAsset,
} from './customModels';

// Training 2: Captured Helios Ship — Connected Hexagonal Hallways, Junction Room,
// 3 Cargo Bays behind sliding Blast Doors ('D'), and Power Core Room ('P') at the north end.
// 'S' = South Docking Airlock, 'E','C','G' = 3 Ship Parts, 'R' = Helios Robot Soldiers
const TRAINING2_MAP: string[] = [
  '###############',
  '#####..P..#####',
  '#####..R..#####',
  '#######D#######',
  '#..G..D.D..R..#',
  '#...R.#.#.###.#',
  '#######.#.#.C.#',
  '#E..D...R.D.R.#',
  '#.R.###.###.###',
  '#######R#######',
  '#######.#######',
  '#######.#######',
  '#######.#######',
  '######.S.######',
  '###############',
];

// Mission 1: Helios Ship One — Connected Hexagonal Hallways, Junction Rooms,
// Cargo Bays behind sliding Blast Doors ('D') hiding 5 Ship Parts ('E','C','G','T','K'),
// and the Power Core Chamber ('P') guarded by Core Guards ('Q') at the far end.
const MISSION1_MAP: string[] = [
  '###############',
  '####.Q.P.Q.####',
  '####...Q...####',
  '#######D#######',
  '#T....D.D....K#',
  '#..R..#.#..R..#',
  '#######R#######',
  '#E..D.....D..C#',
  '#.R.###.###.R.#',
  '###D###R###.###',
  '#..GR.#.#.....#',
  '#######.#######',
  '#######.#######',
  '#####..S..#####',
  '###############',
];

const TILE = 4.4;
const WALL_H = 3.85;

export type BoardingScenario = 'training2' | 'mission1';

export interface BoardingModels {
  asher: LoadedModelAsset;
  ashlyn: LoadedModelAsset;
  pepe: LoadedModelAsset;
  heliosGuard: LoadedModelAsset;
  foxtrot: LoadedModelAsset;
  partEngine: THREE.Object3D;
  partCannon: THREE.Object3D;
  partShield: THREE.Object3D;
  partThruster: THREE.Object3D;
  partCoreCell: THREE.Object3D;
  powerCore: THREE.Object3D;
  keronoid: THREE.Object3D;
  wallTex: THREE.Texture;
  floorTex: THREE.Texture;
}

interface BlastDoor {
  gx: number;
  gz: number;
  pos: THREE.Vector3;
  rot90: boolean;
  leftLeaf: THREE.Object3D;
  rightLeaf: THREE.Object3D;
  statusMat: THREE.MeshBasicMaterial;
  openAmount: number;
}

interface RobotGuard {
  group: THREE.Group;
  leftLeg: THREE.Object3D | null;
  leftShin: THREE.Object3D | null;
  rightLeg: THREE.Object3D | null;
  rightShin: THREE.Object3D | null;
  leftArm: THREE.Object3D | null;
  rightArm: THREE.Object3D | null;
  eyeMesh: THREE.Object3D | null;
  animator: CharacterAnimator | null;
  pos: THREE.Vector3;
  homePos: THREE.Vector3;
  patrolTarget: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  fireCooldown: number;
  telegraphTimer: number;
  hitFlash: number;
  staggerTimer: number;
  slowTimer: number;
  walkPhase: number;
  isCoreGuard: boolean;
  alive: boolean;
  dying: boolean;
  dyingTimer: number;
  sparkAccum: number;
  removed: boolean;
}

interface DebrisChunk {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  active: boolean;
}

interface BoardingProjectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  owner: 'player' | 'enemy';
  life: number;
  damage: number;
  active: boolean;
}

interface BoardingPartPickup {
  id: BoardingPartId;
  label: string;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  collected: boolean;
}

interface BoardingKeronoid {
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  phase: number;
  active: boolean;
}

interface BoardingParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  active: boolean;
}

interface FlickerLightStrip {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  phase: number;
  flickers: boolean;
}

export interface BoardingCallbacks {
  onRadioTip: (msg: RadioMessage) => void;
  onToast: (text: string, duration?: number) => void;
  onKeronoidCollected: (amount: number) => void;
  onScoreDelta: (delta: number) => void;
  onDamagePlayer: (amount: number) => void;
  onCrashPlayer: () => void;
  onHealPlayer: (amount: number) => void;
  onVictory: () => void;
  onPowerCoreActivated?: () => void;
  onEscapeStarted: () => void;
  onEscapeSuccess: () => void;
  onEscapeTimeout: () => void;
}

export class BoardingScene {
  readonly group = new THREE.Group();
  private levelGroup = new THREE.Group();

  // Active scenario, mission scaling & map dimensions
  scenario: BoardingScenario = 'training2';
  private missionNumber = 0;
  private activeMap: string[] = TRAINING2_MAP;
  private mapW = TRAINING2_MAP[0].length;
  private mapH = TRAINING2_MAP.length;
  private halfW = (TRAINING2_MAP[0].length * TILE) / 2;
  private halfH = (TRAINING2_MAP.length * TILE) / 2;

  // Player state
  readonly playerPos = new THREE.Vector3(0, 0, 0);
  readonly playerVel = new THREE.Vector3(0, 0, 0);
  playerYaw = 0; // 0 = facing -Z (North)
  shieldActiveTimer = 0;
  shieldCooldownTimer = 0;
  fireCooldown = 0;
  cameraShake = 0;
  private wallCrashCooldown = 0;

  // Over-the-shoulder camera state
  private camYaw = 0;
  private camPitch = 0;
  private camRoll = 0;
  private camAimBlend = 0;
  private camRunBobPhase = 0;
  private recoilPitch = 0;
  private isAimingInput = false;
  private lastPlayerYaw = 0;
  private muzzleFlashTimer = 0;
  private muzzleFlashMesh: THREE.Mesh | null = null;
  private muzzleFlashPos = new THREE.Vector3();

  private pilotGroup = new THREE.Group();
  private pilotTorsoUpper: THREE.Object3D | null = null;
  private pilotHead: THREE.Object3D | null = null;
  private pilotLeftLeg: THREE.Object3D | null = null;
  private pilotLeftShin: THREE.Object3D | null = null;
  private pilotRightLeg: THREE.Object3D | null = null;
  private pilotRightShin: THREE.Object3D | null = null;
  private pilotLeftArm: THREE.Object3D | null = null;
  private pilotLeftForearm: THREE.Object3D | null = null;
  private pilotRightArm: THREE.Object3D | null = null;
  private pilotRightForearm: THREE.Object3D | null = null;
  private pilotShieldShell: THREE.Mesh | null = null;
  private pilotAnimator: CharacterAnimator | null = null;
  private shieldMat: THREE.ShaderMaterial;
  private walkPhase = 0;
  private aimRecoil = 0;
  private aimPoseTimer = 0;

  // Pepe companion & elemental powers
  private pepeGroup = new THREE.Group();
  private pepePos = new THREE.Vector3();
  private pepeYaw = 0;
  private pepeBody: THREE.Object3D | null = null;
  private pepeHead: THREE.Object3D | null = null;
  private pepeLegs: THREE.Object3D[] = [];
  private pepeTail: THREE.Object3D | null = null;
  private pepeSkeletonAnimator: PepeSkeletonAnimator | null = null;
  private pepeFireAura: THREE.Mesh | null = null;
  private pepeOrbitalRing: THREE.Mesh | null = null;
  private pepeForeheadMat: THREE.MeshStandardMaterial | null = null;
  private pepeElement: PepeElement = 'fire';
  private pepeFireTimer = 0;
  private pepeAttackCooldown = 1.5;
  private pepeTargetGuard: RobotGuard | null = null;
  private pepeWalkPhase = 0;
  private pepeFireTipShown = false;
  private airDeflectTimer = 0;
  private rockWallGroup: THREE.Group | null = null;
  private rockWallPos = new THREE.Vector3();
  private rockWallTimer = 0;
  private lightningArcs: Array<{ line: THREE.Line; life: number }> = [];
  private lightningArcMat = new THREE.LineBasicMaterial({
    color: new THREE.Color('#c888ff').multiplyScalar(2.4),
    transparent: true,
    opacity: 0.95,
    toneMapped: false,
  });
  private guardTipShown = false;

  // Mission 1 Power Core & Escape state
  private powerCoreGroup: THREE.Group | null = null;
  private powerCoreShieldMesh: THREE.Mesh | null = null;
  private powerCorePos = new THREE.Vector3();
  powerCoreActive = false;
  powerCoreHp = 160;
  readonly powerCoreMaxHp = 160;
  escapeActive = false;
  escapeTimeLeft = 60.0;
  private startAirlockPos = new THREE.Vector3();
  private escapeStartPos = new THREE.Vector3();
  private escapeArrows: THREE.Mesh[] = [];
  private escapeAlarmAccum = 0;
  private escapeBlastAccum = 0;
  private parkedFoxtrot: THREE.Object3D | null = null;

  // Entities & pools
  private guards: RobotGuard[] = [];
  private parts: BoardingPartPickup[] = [];
  private blastDoors: BlastDoor[] = [];
  private keronoids: BoardingKeronoid[] = [];
  private projectiles: BoardingProjectile[] = [];
  private particles: BoardingParticle[] = [];
  private debris: DebrisChunk[] = [];
  private lightStrips: FlickerLightStrip[] = [];
  private hazePlanes: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; phase: number }> = [];
  private steamVents: THREE.Vector3[] = [];
  private sparkNodes: THREE.Vector3[] = [];
  private ambientFxAccum = 0;
  private ambientSparkAccum = 0;

  // Procedural interior textures (created once)
  private hazardStripeTex: THREE.Texture | null = null;
  private wetFloorRoughTex: THREE.Texture | null = null;
  private floorReflectTex: THREE.Texture | null = null;
  private corridorHazeTex: THREE.Texture | null = null;
  private starWindowTex: THREE.Texture | null = null;

  // Templates
  private models: BoardingModels | null = null;
  private selectedPilot: PilotId = 'asher';

  // Shared geometries & materials
  private playerBoltGeo = new THREE.CapsuleGeometry(0.05, 0.85, 4, 8);
  private playerBoltMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#66e4ff').multiplyScalar(2.6),
    toneMapped: false,
  });
  private enemyBoltGeo = new THREE.CapsuleGeometry(0.062, 0.92, 4, 8);
  private enemyBoltMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ff2214').multiplyScalar(3.0),
    toneMapped: false,
  });
  private particleGeo = new THREE.SphereGeometry(0.14, 8, 6);
  private debrisGeo = new THREE.BoxGeometry(0.24, 0.14, 0.32);
  private debrisGoldMat = new THREE.MeshStandardMaterial({
    color: '#d8a428',
    metalness: 0.88,
    roughness: 0.24,
  });
  private debrisWhiteMat = new THREE.MeshStandardMaterial({
    color: '#e6e2d8',
    metalness: 0.38,
    roughness: 0.30,
  });
  private particleMats: Record<string, THREE.MeshBasicMaterial> = {
    fire: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff6a18').multiplyScalar(2.5),
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    }),
    ember: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff9828').multiplyScalar(2.7),
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
    }),
    spark: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffca48').multiplyScalar(2.6),
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
    }),
    steam: new THREE.MeshBasicMaterial({
      color: '#cfc4b2',
      transparent: true,
      opacity: 0.04,
      depthWrite: false,
    }),
    cyan: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#46dcff').multiplyScalar(2.2),
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
    }),
    gold: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffca38').multiplyScalar(2.3),
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
    }),
    red: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff2818').multiplyScalar(2.8),
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
    }),
    water: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38d8ff').multiplyScalar(2.3),
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    }),
    air: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#d2f4ff').multiplyScalar(2.2),
      transparent: true,
      opacity: 0.88,
      toneMapped: false,
    }),
    earth: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#70e052').multiplyScalar(2.2),
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    }),
  };

  private tmpVec = new THREE.Vector3();
  private tmpVec2 = new THREE.Vector3();
  private tmpCamPos = new THREE.Vector3();
  private tmpCamLook = new THREE.Vector3();

  constructor(
    private audio: GameAudio,
    private callbacks: BoardingCallbacks
  ) {
    this.group.name = 'BoardingScene';
    this.group.visible = false;
    this.shieldMat = createShieldRippleMaterial();
    this.playerBoltGeo.rotateX(Math.PI / 2);
    this.enemyBoltGeo.rotateX(Math.PI / 2);
  }

  build(models: BoardingModels): void {
    this.models = models;
    this.hazardStripeTex = this.createHazardStripeTexture();
    this.wetFloorRoughTex = this.createWetFloorRoughnessTexture();
    this.floorReflectTex = this.createFloorReflectStripTexture();
    this.corridorHazeTex = this.createCorridorHazeTexture();
    this.starWindowTex = this.createStarWindowTexture();

    this.group.add(this.levelGroup);
    this.initPools();
    this.group.add(this.pilotGroup);
    this.group.add(this.pepeGroup);

    // Glowing starburst muzzle flash mesh (briefly flashes on blaster fire)
    const flashGeo = new THREE.OctahedronGeometry(0.16, 1);
    const flashMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffbe55').multiplyScalar(3.0),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.muzzleFlashMesh = new THREE.Mesh(flashGeo, flashMat);
    this.muzzleFlashMesh.visible = false;
    this.group.add(this.muzzleFlashMesh);

    // Personal energy shield shell on pilot
    const shGeo = new THREE.SphereGeometry(1.12, 20, 14);
    shGeo.scale(0.85, 1.05, 0.85);
    this.pilotShieldShell = new THREE.Mesh(shGeo, this.shieldMat);
    this.pilotShieldShell.position.set(0, 1.0, 0);
    this.pilotShieldShell.visible = true;
    this.pilotGroup.add(this.pilotShieldShell);

    // Pre-build Training 2 interior so shader warmup compiles its materials cleanly
    this.rebuildShipInterior('training2');
  }

  private createStarWindowTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;

    // Deep space indigo-black backdrop with soft nebula wash
    const bg = ctx.createLinearGradient(0, 0, 512, 256);
    bg.addColorStop(0, '#040914');
    bg.addColorStop(0.5, '#091528');
    bg.addColorStop(1, '#040812');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    const neb = ctx.createRadialGradient(340, 110, 12, 340, 110, 190);
    neb.addColorStop(0, 'rgba(56, 130, 195, 0.28)');
    neb.addColorStop(0.6, 'rgba(34, 72, 128, 0.12)');
    neb.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, 512, 256);

    // Crisp starfield
    let seed = 4209;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 190; i++) {
      const x = rand() * 512;
      const y = rand() * 256;
      const r = 0.6 + Math.pow(rand(), 2.8) * 2.2;
      const alpha = 0.45 + rand() * 0.55;
      const warm = rand() > 0.72;
      ctx.fillStyle = warm
        ? `rgba(255, 236, 190, ${alpha.toFixed(2)})`
        : `rgba(215, 238, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle glass reflection diagonal sheen
    const sheen = ctx.createLinearGradient(0, 0, 260, 256);
    sheen.addColorStop(0, 'rgba(180, 220, 255, 0.12)');
    sheen.addColorStop(0.32, 'rgba(180, 220, 255, 0.03)');
    sheen.addColorStop(0.38, 'rgba(255, 255, 255, 0.08)');
    sheen.addColorStop(0.45, 'rgba(180, 220, 255, 0.0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 512, 256);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createHazardStripeTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#181614';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#e5ad22';
    for (let x = -64; x < 320; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x + 24, 64);
      ctx.lineTo(x + 56, 0);
      ctx.lineTo(x + 32, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(10, 9, 8, 0.65)';
    ctx.fillRect(0, 0, 256, 6);
    ctx.fillRect(0, 58, 256, 6);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  private createWetFloorRoughnessTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#686868';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(130, 130, 130, 0.65)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 254, 254);
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  private createFloorReflectStripTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255, 232, 175, 0.72)');
    g.addColorStop(0.4, 'rgba(255, 200, 108, 0.32)');
    g.addColorStop(0.8, 'rgba(210, 148, 68, 0.08)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createCorridorHazeTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    g.addColorStop(0, 'rgba(235, 215, 182, 0.24)');
    g.addColorStop(0.5, 'rgba(192, 175, 148, 0.10)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createPilotBlasterMesh(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'PilotBlasterAttachment';
    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#343b46',
      metalness: 0.78,
      roughness: 0.26,
    });
    const slideMat = new THREE.MeshStandardMaterial({
      color: '#aeb8c6',
      metalness: 0.88,
      roughness: 0.20,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#5ce4ff').multiplyScalar(2.4),
      toneMapped: false,
    });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.105, 0.30), bodyMat);
    frame.position.set(0, 0.03, -0.11);
    const topSlide = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.048, 0.26), slideMat);
    topSlide.position.set(0, 0.078, -0.12);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.18, 8), slideMat);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.058, -0.27);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.12, 0.076), bodyMat);
    grip.position.set(0, -0.05, 0.01);
    grip.rotation.x = 0.26;
    const coil = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.022, 0.17), glowMat);
    coil.position.set(0, 0.052, -0.14);
    g.add(frame, topSlide, barrel, grip, coil);
    return g;
  }

  private setMap(scenario: BoardingScenario): void {
    this.scenario = scenario;
    this.activeMap = scenario === 'mission1' ? MISSION1_MAP : TRAINING2_MAP;
    this.mapW = this.activeMap[0].length;
    this.mapH = this.activeMap.length;
    this.halfW = (this.mapW * TILE) / 2;
    this.halfH = (this.mapH * TILE) / 2;
  }

  private tileToWorld(gx: number, gz: number): THREE.Vector3 {
    return new THREE.Vector3(
      (gx + 0.5) * TILE - this.halfW,
      0,
      (gz + 0.5) * TILE - this.halfH
    );
  }

  private isWallAt(wx: number, wz: number, pad = 0.48, checkClosedDoors = false): boolean {
    const checks = [
      [wx - pad, wz - pad],
      [wx + pad, wz - pad],
      [wx - pad, wz + pad],
      [wx + pad, wz + pad],
    ];
    for (const [cx, cz] of checks) {
      const gx = Math.floor((cx + this.halfW) / TILE);
      const gz = Math.floor((cz + this.halfH) / TILE);
      if (gx < 0 || gx >= this.mapW || gz < 0 || gz >= this.mapH) return true;
      const ch = this.activeMap[gz][gx];
      if (ch === '#') return true;
      if (checkClosedDoors && ch === 'D') {
        const door = this.blastDoors.find((d) => d.gx === gx && d.gz === gz);
        if (door && door.openAmount < 0.65) return true;
      }
    }
    return false;
  }

  private rebuildShipInterior(scenario: BoardingScenario): void {
    if (!this.models) return;
    this.setMap(scenario);

    while (this.levelGroup.children.length > 0) {
      this.levelGroup.remove(this.levelGroup.children[0]);
    }
    this.lightStrips.length = 0;
    this.hazePlanes.length = 0;
    this.steamVents.length = 0;
    this.sparkNodes.length = 0;
    this.blastDoors.length = 0;
    this.escapeArrows.length = 0;
    this.powerCoreGroup = null;
    this.powerCoreShieldMesh = null;
    this.parkedFoxtrot = null;

    const wallTex = this.models.wallTex.clone();
    wallTex.needsUpdate = true;
    wallTex.wrapS = THREE.RepeatWrapping;
    wallTex.wrapT = THREE.RepeatWrapping;
    wallTex.repeat.set(1, 1);

    const floorTex = this.models.floorTex.clone();
    floorTex.needsUpdate = true;
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(this.mapW, this.mapH);

    const wetRough = this.wetFloorRoughTex ? this.wetFloorRoughTex.clone() : null;
    if (wetRough) {
      wetRough.needsUpdate = true;
      wetRough.repeat.set(this.mapW * 1.4, this.mapH * 1.4);
    }

    // Pearl-white & warm ivory armored Helios wall panels
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      color: '#f2ece0',
      roughness: 0.38,
      metalness: 0.28,
      envMapIntensity: 0.95,
    });
    const chamferPanelMat = new THREE.MeshStandardMaterial({
      color: '#cbc3b4',
      roughness: 0.44,
      metalness: 0.38,
      envMapIntensity: 0.82,
    });
    // Satin metallic pearl-gray floor plating with crisp reflections
    const floorMat = new THREE.MeshPhysicalMaterial({
      map: floorTex,
      color: '#c2bdb3',
      roughness: 0.32,
      roughnessMap: wetRough ?? undefined,
      metalness: 0.42,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.05,
    });
    const ceilMat = new THREE.MeshStandardMaterial({
      color: '#5a564f',
      roughness: 0.52,
      metalness: 0.48,
    });
    const ribMat = new THREE.MeshStandardMaterial({
      color: '#6e6960',
      roughness: 0.38,
      metalness: 0.68,
    });
    const pipeMat = new THREE.MeshStandardMaterial({
      color: '#484642',
      roughness: 0.34,
      metalness: 0.82,
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: '#d49a28',
      roughness: 0.26,
      metalness: 0.86,
    });
    const goldLightMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffd978').multiplyScalar(1.22),
      toneMapped: false,
    });
    const floorEdgeLightMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffce62').multiplyScalar(1.16),
      toneMapped: false,
    });
    const starGlassMat = new THREE.MeshBasicMaterial({
      map: this.starWindowTex ?? undefined,
      color: '#ffffff',
    });
    const windowFrameMat = new THREE.MeshStandardMaterial({
      color: '#343840',
      roughness: 0.34,
      metalness: 0.78,
    });
    const doorLeafMat = new THREE.MeshStandardMaterial({
      color: '#e8e2d5',
      roughness: 0.34,
      metalness: 0.44,
    });
    const crateMat = new THREE.MeshStandardMaterial({
      color: '#dcd4c4',
      roughness: 0.42,
      metalness: 0.36,
    });
    const reflectWarmMat = new THREE.MeshBasicMaterial({
      map: this.floorReflectTex ?? undefined,
      color: new THREE.Color('#ffda8c'),
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const deckW = this.mapW * TILE;
    const deckH = this.mapH * TILE;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(deckW, deckH), floorMat);
    floor.rotation.x = -Math.PI / 2;
    this.levelGroup.add(floor);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(deckW, deckH), ceilMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = WALL_H;
    this.levelGroup.add(ceiling);

    const wallPositions: THREE.Vector3[] = [];
    const upperChamferMatrices: THREE.Matrix4[] = [];
    const lowerChamferMatrices: THREE.Matrix4[] = [];
    const floorLightMatrices: THREE.Matrix4[] = [];
    const ceilLightMatrices: THREE.Matrix4[] = [];
    const pipeMatrices: THREE.Matrix4[] = [];

    const dummy = new THREE.Object3D();
    const reflectGeo = new THREE.PlaneGeometry(2.1, 2.8);

    const isWallTile = (gx: number, gz: number): boolean => {
      if (gx < 0 || gx >= this.mapW || gz < 0 || gz >= this.mapH) return true;
      return this.activeMap[gz][gx] === '#';
    };

    // Helper to push hexagonal bevels, glowing gold light strips, and conduit pipes along a wall edge
    const addWallFaceDetails = (
      wx: number,
      wz: number,
      nx: number, // inward normal toward corridor center
      nz: number,
      yaw: number,
      placeWindow: boolean
    ) => {
      const edgeDist = TILE * 0.5;

      // Upper 45-degree hexagonal chamfer panel
      dummy.position.set(wx - nx * (edgeDist - 0.34), WALL_H - 0.34, wz - nz * (edgeDist - 0.34));
      dummy.rotation.set(0, yaw, 0);
      dummy.rotateX(-Math.PI * 0.25);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      upperChamferMatrices.push(dummy.matrix.clone());

      // Lower 45-degree hexagonal skirting chamfer
      dummy.position.set(wx - nx * (edgeDist - 0.24), 0.24, wz - nz * (edgeDist - 0.24));
      dummy.rotation.set(0, yaw, 0);
      dummy.rotateX(Math.PI * 0.25);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lowerChamferMatrices.push(dummy.matrix.clone());

      // Glowing gold light strip along floor edge
      dummy.position.set(wx - nx * (edgeDist - 0.54), 0.022, wz - nz * (edgeDist - 0.54));
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      floorLightMatrices.push(dummy.matrix.clone());

      // Glowing gold light strip along ceiling edge
      dummy.position.set(wx - nx * (edgeDist - 0.72), WALL_H - 0.045, wz - nz * (edgeDist - 0.72));
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ceilLightMatrices.push(dummy.matrix.clone());

      // Conduit pipes along lower wall & upper ceiling channel
      dummy.position.set(wx - nx * (edgeDist - 0.14), 0.58, wz - nz * (edgeDist - 0.14));
      dummy.rotation.set(0, yaw, Math.PI * 0.5);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pipeMatrices.push(dummy.matrix.clone());

      dummy.position.set(wx - nx * (edgeDist - 0.16), WALL_H - 0.14, wz - nz * (edgeDist - 0.16));
      dummy.rotation.set(0, yaw, Math.PI * 0.5);
      dummy.scale.set(0.8, 1, 0.8);
      dummy.updateMatrix();
      pipeMatrices.push(dummy.matrix.clone());

      // Optional recessed panoramic side window looking out at stars
      if (placeWindow) {
        const winGrp = new THREE.Group();
        const outerFrame = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.72, 0.16), goldTrimMat);
        const innerFrame = new THREE.Mesh(new THREE.BoxGeometry(2.52, 1.50, 0.20), windowFrameMat);
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.36, 1.34), starGlassMat);
        glass.position.set(0, 0, 0.115);
        winGrp.add(outerFrame, innerFrame, glass);
        winGrp.position.set(wx - nx * (edgeDist - 0.04), 1.88, wz - nz * (edgeDist - 0.04));
        winGrp.rotation.y = yaw;
        this.levelGroup.add(winGrp);
      }
    };

    // Shared geometries for ribbed hexagonal bulkheads
    const bhPostGeo = new THREE.BoxGeometry(0.28, WALL_H - 0.9, 0.34);
    const bhGoldPostGeo = new THREE.BoxGeometry(0.09, WALL_H - 0.95, 0.38);
    const bhHaunchGeo = new THREE.BoxGeometry(1.12, 0.28, 0.36);
    const bhGoldHaunchGeo = new THREE.BoxGeometry(1.06, 0.08, 0.40);
    const bhTopGeo = new THREE.BoxGeometry(TILE - 1.15, 0.28, 0.36);
    const bhGoldTopGeo = new THREE.BoxGeometry(TILE - 1.25, 0.08, 0.40);
    const bhBottomHaunchGeo = new THREE.BoxGeometry(0.72, 0.22, 0.36);

    const buildHexBulkheadFrame = (wp: THREE.Vector3, rot90: boolean): THREE.Group => {
      const arch = new THREE.Group();
      const halfSpan = TILE * 0.5 - 0.14;

      const leftP = new THREE.Mesh(bhPostGeo, ribMat);
      leftP.position.set(-halfSpan, WALL_H * 0.5 + 0.04, 0);
      const rightP = new THREE.Mesh(bhPostGeo, ribMat);
      rightP.position.set(halfSpan, WALL_H * 0.5 + 0.04, 0);

      const leftGold = new THREE.Mesh(bhGoldPostGeo, goldTrimMat);
      leftGold.position.set(-halfSpan + 0.14, WALL_H * 0.5 + 0.04, 0);
      const rightGold = new THREE.Mesh(bhGoldPostGeo, goldTrimMat);
      rightGold.position.set(halfSpan - 0.14, WALL_H * 0.5 + 0.04, 0);

      // Upper hexagonal angled corners
      const leftUH = new THREE.Mesh(bhHaunchGeo, ribMat);
      leftUH.position.set(-TILE * 0.36, WALL_H - 0.52, 0);
      leftUH.rotation.z = Math.PI * 0.25;
      const rightUH = new THREE.Mesh(bhHaunchGeo, ribMat);
      rightUH.position.set(TILE * 0.36, WALL_H - 0.52, 0);
      rightUH.rotation.z = -Math.PI * 0.25;

      const leftUGold = new THREE.Mesh(bhGoldHaunchGeo, goldTrimMat);
      leftUGold.position.set(-TILE * 0.33, WALL_H - 0.61, 0);
      leftUGold.rotation.z = Math.PI * 0.25;
      const rightUGold = new THREE.Mesh(bhGoldHaunchGeo, goldTrimMat);
      rightUGold.position.set(TILE * 0.33, WALL_H - 0.61, 0);
      rightUGold.rotation.z = -Math.PI * 0.25;

      // Lower hexagonal angled corners
      const leftLH = new THREE.Mesh(bhBottomHaunchGeo, goldTrimMat);
      leftLH.position.set(-TILE * 0.41, 0.32, 0);
      leftLH.rotation.z = -Math.PI * 0.25;
      const rightLH = new THREE.Mesh(bhBottomHaunchGeo, goldTrimMat);
      rightLH.position.set(TILE * 0.41, 0.32, 0);
      rightLH.rotation.z = Math.PI * 0.25;

      // Top beam + gold inner trim
      const beam = new THREE.Mesh(bhTopGeo, ribMat);
      beam.position.set(0, WALL_H - 0.14, 0);
      const topGold = new THREE.Mesh(bhGoldTopGeo, goldTrimMat);
      topGold.position.set(0, WALL_H - 0.29, 0);

      arch.add(
        leftP,
        rightP,
        leftGold,
        rightGold,
        leftUH,
        rightUH,
        leftUGold,
        rightUGold,
        leftLH,
        rightLH,
        beam,
        topGold
      );
      arch.position.copy(wp);
      if (rot90) arch.rotation.y = Math.PI * 0.5;
      return arch;
    };

    const buildBlastDoor = (gx: number, gz: number, wp: THREE.Vector3, rot90: boolean) => {
      const doorGrp = new THREE.Group();
      const frame = buildHexBulkheadFrame(new THREE.Vector3(0, 0, 0), false);
      doorGrp.add(frame);

      const leafW = (TILE - 0.56) * 0.5;
      const leafH = WALL_H - 0.32;
      const leafGeo = new THREE.BoxGeometry(leafW, leafH, 0.22);
      const stripeGeo = new THREE.BoxGeometry(0.10, leafH - 0.4, 0.26);

      const leftLeaf = new THREE.Group();
      const leftPanel = new THREE.Mesh(leafGeo, doorLeafMat);
      leftPanel.position.set(-leafW * 0.5, leafH * 0.5, 0);
      const leftTrim = new THREE.Mesh(stripeGeo, goldTrimMat);
      leftTrim.position.set(-0.08, leafH * 0.5, 0);
      leftLeaf.add(leftPanel, leftTrim);

      const rightLeaf = new THREE.Group();
      const rightPanel = new THREE.Mesh(leafGeo, doorLeafMat);
      rightPanel.position.set(leafW * 0.5, leafH * 0.5, 0);
      const rightTrim = new THREE.Mesh(stripeGeo, goldTrimMat);
      rightTrim.position.set(0.08, leafH * 0.5, 0);
      rightLeaf.add(rightPanel, rightTrim);

      // Glowing status indicator bar above the blast door
      const statusMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffaa28').multiplyScalar(2.1),
        toneMapped: false,
      });
      const statusBar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.09, 0.42), statusMat);
      statusBar.position.set(0, WALL_H - 0.40, 0);

      doorGrp.add(leftLeaf, rightLeaf, statusBar);
      doorGrp.position.copy(wp);
      if (rot90) doorGrp.rotation.y = Math.PI * 0.5;
      this.levelGroup.add(doorGrp);

      this.blastDoors.push({
        gx,
        gz,
        pos: wp.clone(),
        rot90,
        leftLeaf,
        rightLeaf,
        statusMat,
        openAmount: 0,
      });
    };

    const buildCargoCrates = (wp: THREE.Vector3) => {
      const crateGrp = new THREE.Group();
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.85, 0.92), crateMat);
      c1.position.set(-1.35, 0.425, -1.25);
      const c1Trim = new THREE.Mesh(new THREE.BoxGeometry(1.09, 0.10, 0.96), goldTrimMat);
      c1Trim.position.set(-1.35, 0.72, -1.25);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.68, 0.82), crateMat);
      c2.position.set(1.38, 0.34, -1.32);
      c2.rotation.y = 0.22;
      const c2Trim = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.86), goldTrimMat);
      c2Trim.position.set(1.38, 0.58, -1.32);
      c2Trim.rotation.y = 0.22;
      crateGrp.add(c1, c1Trim, c2, c2Trim);
      crateGrp.position.copy(wp);
      this.levelGroup.add(crateGrp);
    };

    const buildAirlockHatch = (wp: THREE.Vector3) => {
      const hatch = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.16, 10, 8), goldTrimMat);
      ring.rotation.z = Math.PI / 8;
      ring.position.set(0, 1.72, 0);
      const seal = new THREE.Mesh(new THREE.CylinderGeometry(1.26, 1.26, 0.14, 8), ribMat);
      seal.rotation.x = Math.PI * 0.5;
      seal.rotation.y = Math.PI / 8;
      seal.position.set(0, 1.72, -0.04);
      const centerLock = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 16), goldTrimMat);
      centerLock.position.set(0, 1.72, 0.06);
      const statusGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.09, 0.08),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color('#46e4ff').multiplyScalar(2.2),
          toneMapped: false,
        })
      );
      statusGlow.position.set(0, 3.24, 0.06);
      hatch.add(ring, seal, centerLock, statusGlow);
      // Place on south wall behind the player spawn
      hatch.position.set(wp.x, 0, wp.z + TILE * 0.5 - 0.12);
      hatch.rotation.y = Math.PI;
      this.levelGroup.add(hatch);
    };

    for (let gz = 0; gz < this.mapH; gz++) {
      for (let gx = 0; gx < this.mapW; gx++) {
        const ch = this.activeMap[gz][gx];
        const wp = this.tileToWorld(gx, gz);
        if (ch === '#') {
          wallPositions.push(wp);
        } else {
          const wallL = isWallTile(gx - 1, gz);
          const wallR = isWallTile(gx + 1, gz);
          const wallN = isWallTile(gx, gz - 1);
          const wallS = isWallTile(gx, gz + 1);

          const isMainHallway = gx === 7 && gz >= 8 && gz <= 12;

          // Add hexagonal wall chamfers, floor & ceiling light strips, conduit pipes, and starry side windows
          if (wallL) {
            const win = (isMainHallway && gz === 11) || (gx === 1 && gz % 3 === 1);
            addWallFaceDetails(wp.x, wp.z, 1, 0, Math.PI * 0.5, win);
          }
          if (wallR) {
            const win = (isMainHallway && (gz === 12 || gz === 10)) || (gx === this.mapW - 2 && gz % 3 === 1);
            addWallFaceDetails(wp.x, wp.z, -1, 0, -Math.PI * 0.5, win);
          }
          if (wallN) {
            const win = gz === 1 && gx === 7;
            addWallFaceDetails(wp.x, wp.z, 0, 1, 0, win);
          }
          if (wallS) {
            addWallFaceDetails(wp.x, wp.z, 0, -1, Math.PI, false);
          }

          // Overhead ceiling light strips + soft floor reflection
          if ((gx + gz) % 2 === 0 || isMainHallway) {
            const flickers = !isMainHallway && (gx * 7 + gz * 13) % 7 === 0;
            const lMat = new THREE.MeshBasicMaterial({
              color: new THREE.Color('#ffe088').multiplyScalar(1.28),
              toneMapped: false,
            });
            const alongZ = wallL || wallR;
            const strip = new THREE.Mesh(
              new THREE.BoxGeometry(alongZ ? 0.24 : 1.95, 0.06, alongZ ? 1.95 : 0.24),
              lMat
            );
            strip.position.set(wp.x, WALL_H - 0.05, wp.z);
            this.levelGroup.add(strip);
            this.lightStrips.push({ mesh: strip, mat: lMat, phase: gx * 1.7 + gz * 2.3, flickers });

            const refl = new THREE.Mesh(reflectGeo, reflectWarmMat);
            refl.rotation.x = -Math.PI / 2;
            if (!alongZ) refl.rotation.z = Math.PI * 0.5;
            refl.position.set(wp.x, 0.014, wp.z);
            this.levelGroup.add(refl);
          }

          // Sliding Blast Doors at 'D' tiles
          if (ch === 'D') {
            const rot90 = wallN && wallS;
            buildBlastDoor(gx, gz, wp, rot90);
          } else if (wallL && wallR && !wallN && !wallS) {
            // Ribbed hexagonal bulkhead frame every tile along N-S corridors
            this.levelGroup.add(buildHexBulkheadFrame(wp, false));
          } else if (wallN && wallS && !wallL && !wallR) {
            // Ribbed hexagonal bulkhead frame every tile along E-W corridors
            this.levelGroup.add(buildHexBulkheadFrame(wp, true));
          }

          // Cargo crates in Cargo Bays containing ship parts
          if (ch === 'E' || ch === 'C' || ch === 'G' || ch === 'T' || ch === 'K') {
            buildCargoCrates(wp);
          }

          if (ch === 'S') {
            this.startAirlockPos.copy(wp);
            buildAirlockHatch(wp);
          } else if (ch === 'P') {
            this.powerCorePos.copy(wp);
          }
        }
      }
    }

    // Instanced solid hull walls
    const wallGeo = new THREE.BoxGeometry(TILE, WALL_H, TILE);
    const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, wallPositions.length);
    for (let i = 0; i < wallPositions.length; i++) {
      dummy.position.set(wallPositions[i].x, WALL_H * 0.5, wallPositions[i].z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wallInst.setMatrixAt(i, dummy.matrix);
    }
    wallInst.instanceMatrix.needsUpdate = true;
    this.levelGroup.add(wallInst);

    // Instanced hexagonal upper & lower chamfer panels
    if (upperChamferMatrices.length > 0) {
      const uGeo = new THREE.BoxGeometry(TILE, 0.96, 0.14);
      const uInst = new THREE.InstancedMesh(uGeo, chamferPanelMat, upperChamferMatrices.length);
      for (let i = 0; i < upperChamferMatrices.length; i++) uInst.setMatrixAt(i, upperChamferMatrices[i]);
      uInst.instanceMatrix.needsUpdate = true;
      this.levelGroup.add(uInst);
    }
    if (lowerChamferMatrices.length > 0) {
      const lGeo = new THREE.BoxGeometry(TILE, 0.68, 0.14);
      const lInst = new THREE.InstancedMesh(lGeo, chamferPanelMat, lowerChamferMatrices.length);
      for (let i = 0; i < lowerChamferMatrices.length; i++) lInst.setMatrixAt(i, lowerChamferMatrices[i]);
      lInst.instanceMatrix.needsUpdate = true;
      this.levelGroup.add(lInst);
    }

    // Instanced glowing gold floor-edge & ceiling-edge light strips
    if (floorLightMatrices.length > 0) {
      const flGeo = new THREE.BoxGeometry(TILE - 0.16, 0.04, 0.16);
      const flInst = new THREE.InstancedMesh(flGeo, floorEdgeLightMat, floorLightMatrices.length);
      for (let i = 0; i < floorLightMatrices.length; i++) flInst.setMatrixAt(i, floorLightMatrices[i]);
      flInst.instanceMatrix.needsUpdate = true;
      this.levelGroup.add(flInst);
    }
    if (ceilLightMatrices.length > 0) {
      const clGeo = new THREE.BoxGeometry(TILE - 0.24, 0.06, 0.22);
      const clInst = new THREE.InstancedMesh(clGeo, goldLightMat, ceilLightMatrices.length);
      for (let i = 0; i < ceilLightMatrices.length; i++) clInst.setMatrixAt(i, ceilLightMatrices[i]);
      clInst.instanceMatrix.needsUpdate = true;
      this.levelGroup.add(clInst);
    }

    // Instanced metallic conduit pipes
    if (pipeMatrices.length > 0) {
      const pGeo = new THREE.CylinderGeometry(0.055, 0.055, TILE, 8);
      const pInst = new THREE.InstancedMesh(pGeo, pipeMat, pipeMatrices.length);
      for (let i = 0; i < pipeMatrices.length; i++) pInst.setMatrixAt(i, pipeMatrices[i]);
      pInst.instanceMatrix.needsUpdate = true;
      this.levelGroup.add(pInst);
    }

    // Power Core Reactor in the Power Core Room at the north end (visible in both Training 2 & Mission 1!)
    if (this.powerCorePos.lengthSq() > 0) {
      const coreGrp = new THREE.Group();
      const coreMesh = this.models.powerCore.clone(true);
      coreMesh.position.set(0, 0, 0);
      coreGrp.add(coreMesh);

      if (scenario === 'mission1') {
        const shieldGeo = new THREE.SphereGeometry(2.05, 22, 16);
        const coreShieldMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color('#ffca38').multiplyScalar(1.8),
          wireframe: true,
          transparent: true,
          opacity: 0.45,
          toneMapped: false,
        });
        this.powerCoreShieldMesh = new THREE.Mesh(shieldGeo, coreShieldMat);
        this.powerCoreShieldMesh.position.set(0, 1.8, 0);
        coreGrp.add(this.powerCoreShieldMesh);
      }

      coreGrp.position.copy(this.powerCorePos);
      this.powerCoreGroup = coreGrp;
      this.levelGroup.add(coreGrp);
    }

    // Mission 1: Parked Foxtrot 1 + Glowing Escape Floor Arrows
    if (scenario === 'mission1') {
      const fox = cloneModelAsset(this.models.foxtrot);
      fox.scale.setScalar(0.55);
      fox.position.set(this.startAirlockPos.x, 0.85, this.startAirlockPos.z + 1.55);
      fox.rotation.set(0, Math.PI, 0);
      this.parkedFoxtrot = fox;
      this.levelGroup.add(fox);

      const arrowShape = new THREE.Shape();
      arrowShape.moveTo(0, 0.72);
      arrowShape.lineTo(0.62, -0.35);
      arrowShape.lineTo(0.24, -0.35);
      arrowShape.lineTo(0.24, -0.72);
      arrowShape.lineTo(-0.24, -0.72);
      arrowShape.lineTo(-0.24, -0.35);
      arrowShape.lineTo(-0.62, -0.35);
      arrowShape.closePath();
      const arrowGeo = new THREE.ShapeGeometry(arrowShape);
      arrowGeo.rotateX(-Math.PI * 0.5);
      arrowGeo.rotateY(Math.PI);

      // Straight glowing escape path down the main hexagonal corridor back to Foxtrot 1
      const arrowTiles: Array<[number, number, number]> = [
        [7, 4, 0],
        [7, 6, 0],
        [7, 8, 0],
        [7, 10, 0],
        [7, 11, 0],
        [7, 12, 0],
        [7, 13, 0],
      ];
      for (const [gx, gz, yaw] of arrowTiles) {
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color('#28f0ff').multiplyScalar(2.2),
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          toneMapped: false,
        });
        const arr = new THREE.Mesh(arrowGeo, mat);
        const wp = this.tileToWorld(gx, gz);
        arr.position.set(wp.x, 0.05, wp.z);
        arr.rotation.y = yaw;
        arr.visible = false;
        this.levelGroup.add(arr);
        this.escapeArrows.push(arr);
      }
      this.escapeStartPos.copy(this.tileToWorld(7, 4));
    }
  }

  private initPools(): void {
    for (let i = 0; i < 48; i++) {
      const mesh = new THREE.Mesh(this.playerBoltGeo, this.playerBoltMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.projectiles.push({
        mesh,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        owner: 'player',
        life: 0,
        damage: 25,
        active: false,
      });
    }
    for (let i = 0; i < 160; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, this.particleMats.fire);
      mesh.visible = false;
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        startScale: 1,
        endScale: 0.1,
        active: false,
      });
    }
    // Pooled physical gold-and-white armor debris chunks when Helios robot guards break apart!
    for (let i = 0; i < 36; i++) {
      const mesh = new THREE.Mesh(this.debrisGeo, i % 2 === 0 ? this.debrisGoldMat : this.debrisWhiteMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.debris.push({
        mesh,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        active: false,
      });
    }
  }

  start(
    world: SpaceWorld,
    pilot: PilotId,
    scenario: BoardingScenario = 'training2',
    missionNumber = scenario === 'mission1' ? 1 : 0
  ): void {
    if (!this.models) return;
    this.selectedPilot = pilot;
    this.missionNumber = missionNumber;
    if (this.scenario !== scenario || this.levelGroup.children.length === 0) {
      this.rebuildShipInterior(scenario);
    }

    this.group.visible = true;
    world.setAtmosphere('boarding');

    // Clear previous pilot mesh (keep shieldShell)
    for (let i = this.pilotGroup.children.length - 1; i >= 0; i--) {
      if (this.pilotGroup.children[i] !== this.pilotShieldShell) {
        this.pilotGroup.remove(this.pilotGroup.children[i]);
      }
    }
    const pilotAsset = pilot === 'asher' ? this.models.asher : this.models.ashlyn;
    const pilotModel = cloneModelAsset(pilotAsset);
    this.pilotTorsoUpper = null;
    this.pilotHead = null;
    this.pilotLeftLeg = null;
    this.pilotLeftShin = null;
    this.pilotRightLeg = null;
    this.pilotRightShin = null;
    this.pilotLeftArm = null;
    this.pilotLeftForearm = null;
    this.pilotRightArm = null;
    this.pilotRightForearm = null;
    this.pilotAnimator =
      pilotAsset.animations.length > 0 ? new CharacterAnimator(pilotModel, pilotAsset.animations) : null;
    if (this.pilotAnimator) {
      this.pilotAnimator.play('Idle', { fadeDuration: 0 });
    } else {
      pilotModel.traverse((o) => {
        if (o.name === 'TorsoUpper') this.pilotTorsoUpper = o;
        else if (o.name === 'Head') this.pilotHead = o;
        else if (o.name === 'LeftLeg') this.pilotLeftLeg = o;
        else if (o.name === 'LeftShin') this.pilotLeftShin = o;
        else if (o.name === 'RightLeg') this.pilotRightLeg = o;
        else if (o.name === 'RightShin') this.pilotRightShin = o;
        else if (o.name === 'LeftArm') this.pilotLeftArm = o;
        else if (o.name === 'LeftForearm') this.pilotLeftForearm = o;
        else if (o.name === 'RightArm') this.pilotRightArm = o;
        else if (o.name === 'RightForearm') this.pilotRightForearm = o;
      });
    }
    this.attachBlasterToRoboticArm(pilotModel, pilot);
    this.pilotGroup.add(pilotModel);

    // Setup Pepe companion
    while (this.pepeGroup.children.length > 0) this.pepeGroup.remove(this.pepeGroup.children[0]);
    const pepeModel = cloneModelAsset(this.models.pepe);
    this.pepeBody = null;
    this.pepeHead = null;
    this.pepeLegs = [];
    this.pepeTail = null;
    this.pepeForeheadMat = null;
    const pepeSkel = this.models.pepe.isCustom ? new PepeSkeletonAnimator(pepeModel) : null;
    this.pepeSkeletonAnimator = pepeSkel && pepeSkel.hasSkeleton ? pepeSkel : null;
    pepeModel.traverse((o) => {
      if (o.name === 'Body') this.pepeBody = o;
      else if (o.name === 'Head') this.pepeHead = o;
      else if (o.name.startsWith('Leg')) this.pepeLegs.push(o);
      else if (o.name === 'Tail') this.pepeTail = o;
      else if (o.name === 'PepeForeheadMark' && (o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        const cloned = (m.material as THREE.MeshStandardMaterial).clone();
        m.material = cloned;
        this.pepeForeheadMat = cloned;
      }
    });
    this.pepeGroup.add(pepeModel);

    // Continuous fiery glow aura around Pepe (brightens further during elemental attacks)
    const auraGeo = new THREE.SphereGeometry(0.46, 14, 10);
    auraGeo.scale(0.82, 0.72, 1.24);
    const auraMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff7218').multiplyScalar(2.4),
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.pepeFireAura = new THREE.Mesh(auraGeo, auraMat);
    this.pepeFireAura.position.set(0, 0.32, 0);
    this.pepeFireAura.visible = true;
    this.pepeGroup.add(this.pepeFireAura);

    // Subtle permanent elemental halo ring around Pepe showing his active element
    const ringGeo = new THREE.TorusGeometry(0.44, 0.026, 8, 28);
    ringGeo.rotateX(Math.PI * 0.5);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff8424').multiplyScalar(2.1),
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.pepeOrbitalRing = new THREE.Mesh(ringGeo, ringMat);
    this.pepeOrbitalRing.position.set(0, 0.12, 0);
    this.pepeGroup.add(this.pepeOrbitalRing);

    // Clear any leftover lightning arcs
    for (const arc of this.lightningArcs) {
      this.group.remove(arc.line);
      arc.line.geometry.dispose();
    }
    this.lightningArcs = [];

    this.applyPepeElementVisuals();

    // Reset player spawn at 'S' tile
    this.playerPos.copy(this.startAirlockPos);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = 0;
    this.camYaw = 0;
    this.lastPlayerYaw = 0;
    this.camPitch = 0;
    this.camRoll = 0;
    this.camAimBlend = 0;
    this.recoilPitch = 0;
    this.isAimingInput = false;
    this.muzzleFlashTimer = 0;
    if (this.muzzleFlashMesh) this.muzzleFlashMesh.visible = false;
    this.shieldActiveTimer = 0;
    this.shieldCooldownTimer = 0;
    this.fireCooldown = 0;
    this.cameraShake = 0;
    this.aimPoseTimer = 0;
    this.shieldMat.uniforms.uStrength.value = 0;
    this.pilotGroup.position.copy(this.playerPos);
    this.pilotGroup.rotation.set(0, 0, 0);

    // Reset Blast Doors to sealed
    for (const d of this.blastDoors) {
      d.openAmount = 0;
      d.leftLeaf.position.x = 0;
      d.rightLeaf.position.x = 0;
      d.statusMat.color.setHex(0xffaa28).multiplyScalar(2.1);
    }

    // Reset Power Core & Escape state
    this.powerCoreActive = false;
    this.powerCoreHp = this.powerCoreMaxHp;
    this.escapeActive = false;
    this.escapeTimeLeft = 60.0;
    this.escapeAlarmAccum = 0;
    this.escapeBlastAccum = 0;
    if (this.powerCoreGroup) this.powerCoreGroup.visible = true;
    if (this.powerCoreShieldMesh) this.powerCoreShieldMesh.visible = scenario === 'mission1';
    for (const a of this.escapeArrows) a.visible = false;

    // Place Pepe clearly in view beside/slightly forward-right of the pilot on the corridor floor
    const pepeStart = this.computePepeFollowTarget();
    this.pepePos.copy(pepeStart);
    this.pepeYaw = this.playerYaw;
    this.pepeFireTimer = 0;
    this.pepeAttackCooldown = 1.4;
    this.pepeTargetGuard = null;
    this.pepeFireTipShown = false;
    this.guardTipShown = false;
    this.pepeGroup.position.copy(this.pepePos);
    this.pepeGroup.rotation.y = this.pepeYaw;

    // Clear active projectiles, debris & keronoids
    for (const p of this.projectiles) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const d of this.debris) {
      d.active = false;
      d.mesh.visible = false;
    }
    for (const k of this.keronoids) this.group.remove(k.mesh);
    this.keronoids.length = 0;

    // Spawn Helios Robot Guards & Ship Parts
    this.spawnGuardsAndParts();

    // Bright clean corridor lighting (A = warm overhead fill, B = Pepe elemental floor glow, C = distant corridor warm pool)
    world.fxLightA.color.setHex(0xffe6b2);
    world.fxLightA.intensity = 4.2;
    world.fxLightB.color.setHex(0xff7218);
    world.fxLightB.intensity = 3.2;
    world.fxLightB.position.set(this.pepePos.x, 0.45, this.pepePos.z);
    world.fxLightC.color.setHex(0xffd480);
    world.fxLightC.intensity = 4.6;

    // Snap over-the-shoulder camera (~1.2m behind, shoulder height, level with horizon, offset right)
    this.snapOverShoulderCamera(world);

    if (scenario === 'mission1') {
      this.sendRadioTip(
        "You're aboard Helios Ship One! Grab all 5 glowing ship parts, then destroy her central Power Core!"
      );
    } else {
      this.sendRadioTip(
        "Comms check! You're aboard the Helios ship. Find the Engine, Cannon, and Shield Generator—watch for patrolling robot guards!"
      );
    }
  }

  private attachBlasterToRoboticArm(pilotModel: THREE.Object3D, _pilot: PilotId): void {
    // Check if the model already includes a weapon mesh
    let hasWeapon = false;
    pilotModel.traverse((o) => {
      const n = o.name.toLowerCase();
      if (n.includes('blaster') || n.includes('pistol') || n.includes('gun') || n.includes('weapon')) {
        hasWeapon = true;
      }
    });
    if (hasWeapon) return;

    // Both Asher and Ashlyn hold the blaster in their robotic right arm (matching ref 01 & 16)
    const targetForearm = this.pilotRightForearm;
    if (targetForearm) {
      const blaster = this.createPilotBlasterMesh();
      blaster.position.set(0, -0.26, -0.04);
      blaster.rotation.set(Math.PI * 0.48, 0, 0);
      targetForearm.add(blaster);
      return;
    }

    // Skinned rig fallback: search right hand/wrist/forearm bone
    let handBone: THREE.Object3D | null = null;
    const sideTokens = ['righthand', 'hand_r', 'hand.r', 'r_hand', 'right_hand', 'mixamorigrighthand', 'rightwrist'];
    const fallbackTokens = ['rightforearm', 'forearm_r', 'forearm.r', 'lowerarm_r'];

    pilotModel.traverse((o) => {
      if (handBone) return;
      const n = o.name.toLowerCase().replace(/[^a-z0-9_.]/g, '');
      if (sideTokens.some((tok) => n.includes(tok))) {
        handBone = o;
      }
    });
    if (!handBone) {
      pilotModel.traverse((o) => {
        if (handBone) return;
        const n = o.name.toLowerCase().replace(/[^a-z0-9_.]/g, '');
        if (fallbackTokens.some((tok) => n.includes(tok))) {
          handBone = o;
        }
      });
    }
    if (handBone) {
      const blaster = this.createPilotBlasterMesh();
      pilotModel.updateMatrixWorld(true);
      const _ws = new THREE.Vector3();
      (handBone as THREE.Object3D).getWorldScale(_ws);
      const _k = 1 / Math.max(1e-4, _ws.x);
      blaster.scale.setScalar(_k);
      blaster.position.set(0, 0.06 * _k, 0.04 * _k);
      (handBone as THREE.Object3D).add(blaster);
    }
  }

  private computePepeFollowTarget(): THREE.Vector3 {
    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);
    const rightX = Math.cos(this.playerYaw);
    const rightZ = -Math.sin(this.playerYaw);

    // Keep Pepe running right beside/slightly forward-right of the pilot in open hallway space
    const candidates: Array<[number, number]> = [
      [rightX * 0.68 + fwdX * 1.32, rightZ * 0.68 + fwdZ * 1.32],
      [rightX * 0.45 + fwdX * 1.58, rightZ * 0.45 + fwdZ * 1.58],
      [rightX * 0.92 + fwdX * 0.68, rightZ * 0.92 + fwdZ * 0.68],
      [fwdX * 1.45, fwdZ * 1.45],
      [-rightX * 0.68 + fwdX * 1.35, -rightZ * 0.68 + fwdZ * 1.35],
    ];
    for (const [ox, oz] of candidates) {
      const tx = this.playerPos.x + ox;
      const tz = this.playerPos.z + oz;
      if (!this.isWallAt(tx, tz, 0.34)) {
        return new THREE.Vector3(tx, 0, tz);
      }
    }
    return new THREE.Vector3(this.playerPos.x + fwdX * 0.85, 0, this.playerPos.z + fwdZ * 0.85);
  }

  private snapOverShoulderCamera(world: SpaceWorld): void {
    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);
    const backDist = 1.85;
    const rightOff = 0.95;
    const shoulderY = 1.78;
    world.camera.position.set(
      this.playerPos.x - fwdX * backDist + rightX * rightOff,
      shoulderY,
      this.playerPos.z - fwdZ * backDist + rightZ * rightOff
    );
    world.camera.lookAt(
      this.playerPos.x + fwdX * 14 + rightX * 0.8,
      1.76,
      this.playerPos.z + fwdZ * 14 + rightZ * 0.8
    );
  }

  addLookDelta(dx: number, dy: number): void {
    this.playerYaw -= dx * 0.0042;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch - dy * 0.0020, -0.18, 0.22);
  }

  setAiming(aiming: boolean): void {
    this.isAimingInput = aiming;
  }

  retryEscape(world: SpaceWorld): void {
    this.escapeActive = true;
    this.escapeTimeLeft = 60.0;
    this.escapeAlarmAccum = 0;
    this.escapeBlastAccum = 0;
    this.playerPos.copy(this.escapeStartPos);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = Math.PI; // Facing South toward Foxtrot 1!
    this.camYaw = this.playerYaw;
    this.lastPlayerYaw = this.playerYaw;
    this.pilotGroup.position.copy(this.playerPos);
    this.pilotGroup.rotation.set(0, this.playerYaw, 0);
    this.pepePos.copy(this.computePepeFollowTarget());
    this.pepeYaw = this.playerYaw;
    this.pepeGroup.position.copy(this.pepePos);
    this.pepeGroup.rotation.y = this.pepeYaw;
    for (const a of this.escapeArrows) a.visible = true;
    this.snapOverShoulderCamera(world);
    this.callbacks.onToast('ESCAPE RETRY! Sprint back to Foxtrot 1!', 2.4);
  }

  triggerEscapeNow(): void {
    if (this.scenario !== 'mission1') return;
    // Mark all parts collected, clear core guards, overload core, and start escape from chamber!
    for (const pt of this.parts) {
      pt.collected = true;
      pt.mesh.visible = false;
    }
    for (const g of this.guards) {
      if (g.isCoreGuard && g.alive) {
        g.alive = false;
        this.group.remove(g.group);
      }
    }
    this.powerCoreActive = true;
    this.powerCoreHp = 0;
    if (this.powerCoreGroup) this.powerCoreGroup.visible = false;
    this.playerPos.copy(this.escapeStartPos);
    this.playerYaw = Math.PI;
    this.camYaw = this.playerYaw;
    this.lastPlayerYaw = this.playerYaw;
    this.pilotGroup.position.copy(this.playerPos);
    this.pilotGroup.rotation.set(0, this.playerYaw, 0);
    this.pepePos.copy(this.computePepeFollowTarget());
    this.pepeYaw = this.playerYaw;
    this.pepeGroup.position.copy(this.pepePos);
    this.pepeGroup.rotation.y = this.pepeYaw;
    this.beginEscapeSequence();
  }

  exit(): void {
    this.group.visible = false;
  }

  private spawnGuardsAndParts(): void {
    if (!this.models) return;
    for (const g of this.guards) this.group.remove(g.group);
    this.guards.length = 0;
    for (const pt of this.parts) this.group.remove(pt.mesh);
    this.parts.length = 0;

    const beaconRingGeo = new THREE.TorusGeometry(0.75, 0.05, 8, 24);
    const beaconMats: Record<BoardingPartId, THREE.MeshBasicMaterial> = {
      engine: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff8822').multiplyScalar(2.0), toneMapped: false }),
      cannon: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3e4e').multiplyScalar(2.0), toneMapped: false }),
      shield: new THREE.MeshBasicMaterial({ color: new THREE.Color('#38c8ff').multiplyScalar(2.0), toneMapped: false }),
      thruster: new THREE.MeshBasicMaterial({ color: new THREE.Color('#38ff8c').multiplyScalar(2.0), toneMapped: false }),
      corecell: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd038').multiplyScalar(2.0), toneMapped: false }),
    };

    for (let gz = 0; gz < this.mapH; gz++) {
      for (let gx = 0; gx < this.mapW; gx++) {
        const ch = this.activeMap[gz][gx];
        const wp = this.tileToWorld(gx, gz);

        if (ch === 'R' || ch === 'Q') {
          const grp = new THREE.Group();
          const model = cloneModelAsset(this.models.heliosGuard);
          // Each guard gets its own materials so one guard's death fade doesn't turn them all invisible
          model.traverse((o: any) => {
            if (o.isMesh || o.isSkinnedMesh) {
              o.material = Array.isArray(o.material) ? o.material.map((m: any) => m.clone()) : o.material.clone();
            }
          });
          let leftLeg: THREE.Object3D | null = null;
          let leftShin: THREE.Object3D | null = null;
          let rightLeg: THREE.Object3D | null = null;
          let rightShin: THREE.Object3D | null = null;
          let leftArm: THREE.Object3D | null = null;
          let rightArm: THREE.Object3D | null = null;
          let eyeMesh: THREE.Object3D | null = null;
          const animator =
            this.models.heliosGuard.animations.length > 0
              ? new CharacterAnimator(model, this.models.heliosGuard.animations)
              : null;
          if (animator) {
            animator.play('Idle', { fadeDuration: 0 });
          }
          model.traverse((o) => {
            if (o.name === 'LeftLeg') leftLeg = o;
            else if (o.name === 'LeftShin') leftShin = o;
            else if (o.name === 'RightLeg') rightLeg = o;
            else if (o.name === 'RightShin') rightShin = o;
            else if (o.name === 'LeftArm') leftArm = o;
            else if (o.name === 'RightArm') rightArm = o;
            else if (o.name === 'HeliosEye') eyeMesh = o;
          });
          grp.add(model);
          grp.position.copy(wp);
          this.group.add(grp);

          const isCore = ch === 'Q';
          const extraMissions = Math.max(0, this.missionNumber - 1);
          const hpMult = Math.pow(1.1, extraMissions);
          const guardHp = Math.round((isCore ? 80 : 65) * hpMult);
          this.guards.push({
            group: grp,
            leftLeg,
            leftShin,
            rightLeg,
            rightShin,
            leftArm,
            rightArm,
            eyeMesh,
            animator,
            pos: wp.clone(),
            homePos: wp.clone(),
            patrolTarget: wp.clone(),
            yaw: 0,
            hp: guardHp,
            maxHp: guardHp,
            fireCooldown: 1.5 + Math.random() * 1.3,
            telegraphTimer: 0,
            hitFlash: 0,
            staggerTimer: 0,
            slowTimer: 0,
            walkPhase: Math.random() * Math.PI * 2,
            isCoreGuard: isCore,
            alive: true,
            dying: false,
            dyingTimer: 0,
            sparkAccum: 0,
            removed: false,
          });
        } else if (ch === 'E' || ch === 'C' || ch === 'G' || ch === 'T' || ch === 'K') {
          const mapInfo: Record<string, { id: BoardingPartId; label: string; tpl: THREE.Object3D }> = {
            E: { id: 'engine', label: 'Engine', tpl: this.models.partEngine },
            C: { id: 'cannon', label: 'Cannon', tpl: this.models.partCannon },
            G: { id: 'shield', label: 'Shield Generator', tpl: this.models.partShield },
            T: { id: 'thruster', label: 'Thruster Array', tpl: this.models.partThruster },
            K: { id: 'corecell', label: 'Reactor Cell', tpl: this.models.partCoreCell },
          };
          const info = mapInfo[ch];
          const holder = new THREE.Group();
          const partMesh = info.tpl.clone(true);
          partMesh.position.set(0, 1.05, 0);
          partMesh.scale.setScalar(1.35);

          const ring = new THREE.Mesh(beaconRingGeo, beaconMats[info.id]);
          ring.rotation.x = Math.PI * 0.5;
          ring.position.set(0, 0.08, 0);

          const beamGeo = new THREE.CylinderGeometry(0.18, 0.55, 2.8, 12, 1, true);
          const beamMat = new THREE.MeshBasicMaterial({
            color: beaconMats[info.id].color,
            transparent: true,
            opacity: 0.16,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: false,
          });
          const beam = new THREE.Mesh(beamGeo, beamMat);
          beam.position.set(0, 1.4, 0);

          holder.add(partMesh, ring, beam);
          holder.position.copy(wp);
          this.group.add(holder);

          this.parts.push({ id: info.id, label: info.label, mesh: holder, pos: wp.clone(), collected: false });
        }
      }
    }
  }

  isPowerCoreShielded(): boolean {
    if (this.scenario !== 'mission1') return false;
    for (const g of this.guards) {
      if (g.alive && g.isCoreGuard) return true;
    }
    return false;
  }

  getPartsState(): BoardingPartsState {
    const state: BoardingPartsState = {
      engine: false,
      cannon: false,
      shield: false,
      thruster: false,
      corecell: false,
    };
    for (const p of this.parts) {
      state[p.id] = p.collected;
    }
    return state;
  }

  getPartsFoundCount(): number {
    let n = 0;
    for (const p of this.parts) if (p.collected) n++;
    return n;
  }

  getPartsTotalCount(): number {
    return this.parts.length;
  }

  getAliveGuardsCount(): number {
    let n = 0;
    for (const g of this.guards) if (g.alive) n++;
    return n;
  }

  getTotalGuardsCount(): number {
    return this.guards.length;
  }

  getObjectiveWorldPos(): THREE.Vector3 | null {
    if (this.escapeActive) return this.startAirlockPos;
    if (this.powerCoreActive) return this.powerCorePos;
    let best: THREE.Vector3 | null = null;
    let bestDist = Infinity;
    for (const p of this.parts) {
      if (p.collected) continue;
      const d = p.pos.distanceTo(this.playerPos);
      if (d < bestDist) {
        bestDist = d;
        best = p.pos;
      }
    }
    return best;
  }

  warpToNextPart(): void {
    const next = this.parts.find((p) => !p.collected);
    if (next) {
      this.playerPos.set(next.pos.x, 0, next.pos.z + 1.4);
    } else if (this.powerCoreActive) {
      this.playerPos.set(this.powerCorePos.x, 0, this.powerCorePos.z + 3.0);
    } else if (this.escapeActive) {
      this.playerPos.set(this.startAirlockPos.x, 0, this.startAirlockPos.z - 1.2);
    }
    this.pilotGroup.position.copy(this.playerPos);
    this.pepePos.copy(this.computePepeFollowTarget());
    this.pepeGroup.position.copy(this.pepePos);
  }

  tryActivateShield(): void {
    if (this.shieldCooldownTimer > 0) return;
    this.shieldActiveTimer = 1.8;
    this.shieldCooldownTimer = 4.2;
    this.audio.playShield();
    this.callbacks.onToast('Personal Shield Active!', 1.2);
  }

  tryShoot(): void {
    if (this.fireCooldown > 0) return;
    this.fireCooldown = 0.22;
    this.aimRecoil = 1.0;
    this.aimPoseTimer = 0.85;
    this.cameraShake = Math.max(this.cameraShake, 0.14);
    this.recoilPitch = Math.min(this.recoilPitch + 0.018, 0.055);
    this.audio.playLaser();

    // Both Asher and Ashlyn fire from their robotic right arm
    const fwd = this.tmpVec.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
    const rightX = Math.cos(this.playerYaw);
    const rightZ = -Math.sin(this.playerYaw);
    const muzzle = new THREE.Vector3(
      this.playerPos.x + rightX * 0.28 + fwd.x * 0.82,
      1.36,
      this.playerPos.z + rightZ * 0.28 + fwd.z * 0.82
    );

    let targetDir = fwd.clone();
    let bestGuard: RobotGuard | null = null;
    let bestScore = Infinity;
    const minCos = Math.cos(THREE.MathUtils.degToRad(26));
    for (const g of this.guards) {
      if (!g.alive) continue;
      this.tmpVec2.set(g.pos.x - muzzle.x, 0, g.pos.z - muzzle.z);
      const dist = this.tmpVec2.length();
      if (dist < 0.8 || dist > 26) continue;
      const cosA = this.tmpVec2.dot(fwd) / dist;
      if (cosA < minCos) continue;
      if (!this.hasLineOfSight(muzzle.x, muzzle.z, g.pos.x, g.pos.z)) continue;
      const score = (1 - cosA) * 50 + dist * 0.25;
      if (score < bestScore) {
        bestScore = score;
        bestGuard = g;
      }
    }
    if (bestGuard) {
      targetDir.set(bestGuard.pos.x - muzzle.x, 1.32 - muzzle.y, bestGuard.pos.z - muzzle.z).normalize();
    } else if (this.powerCoreActive && !this.escapeActive) {
      // Gentle aim-assist toward Power Core if facing it
      this.tmpVec2.set(this.powerCorePos.x - muzzle.x, 0, this.powerCorePos.z - muzzle.z);
      const dist = this.tmpVec2.length();
      if (dist > 1.2 && dist < 24 && this.tmpVec2.dot(fwd) / dist > minCos) {
        targetDir.set(this.powerCorePos.x - muzzle.x, 1.65 - muzzle.y, this.powerCorePos.z - muzzle.z).normalize();
      }
    }

    this.spawnProjectile('player', muzzle, targetDir.clone().multiplyScalar(32), 26);

    // Bright starburst muzzle flash + sparks
    this.muzzleFlashPos.copy(muzzle);
    this.muzzleFlashTimer = 0.065;
    if (this.muzzleFlashMesh) {
      this.muzzleFlashMesh.position.copy(muzzle);
      this.muzzleFlashMesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.muzzleFlashMesh.scale.set(1.1, 1.1, 1.55);
      this.muzzleFlashMesh.visible = true;
    }
    for (let i = 0; i < 4; i++) {
      this.spawnParticle(
        muzzle,
        new THREE.Vector3(
          targetDir.x * 4.5 + (Math.random() - 0.5) * 3.2,
          (Math.random() - 0.3) * 2.2,
          targetDir.z * 4.5 + (Math.random() - 0.5) * 3.2
        ),
        i === 0 ? 'spark' : 'cyan',
        0.14 + Math.random() * 0.08,
        0.46,
        0.05
      );
    }
  }

  private sendRadioTip(text: string): void {
    const sibling = this.selectedPilot === 'asher' ? 'Ashlyn' : 'Asher';
    const portrait =
      sibling === 'Ashlyn' ? 'assets/portraits/ashlyn.png' : 'assets/portraits/asher.png';
    this.audio.playRadio();
    this.callbacks.onRadioTip({ speaker: sibling, portrait, text });
  }

  private updateBlastDoors(dt: number): void {
    const slideDist = (TILE - 0.65) * 0.46;
    for (const d of this.blastDoors) {
      const distPlayer = this.playerPos.distanceTo(d.pos);
      const distPepe = this.pepePos.distanceTo(d.pos);
      const shouldOpen = this.escapeActive || distPlayer < 5.4 || distPepe < 4.2;
      const target = shouldOpen ? 1 : 0;
      const prev = d.openAmount;
      d.openAmount = THREE.MathUtils.lerp(d.openAmount, target, 1 - Math.exp(-6.5 * dt));
      if (Math.abs(d.openAmount - prev) > 0.0005) {
        d.leftLeaf.position.x = -d.openAmount * slideDist;
        d.rightLeaf.position.x = d.openAmount * slideDist;
      }
      if (d.openAmount > 0.25) {
        d.statusMat.color.setHex(0x46e8ff).multiplyScalar(2.1);
      } else {
        d.statusMat.color.setHex(0xffaa28).multiplyScalar(2.1);
      }
    }
  }

  update(
    world: SpaceWorld,
    time: number,
    dt: number,
    keys: Set<string>,
    touchMoveX: number,
    touchMoveY: number,
    allowInput: boolean,
    isDefeated = false,
    invulnTimer = 0,
    isAiPepe = true
  ): void {
    if (!this.group.visible) return;

    this.updateFlickerAndAmbientFx(world, time, dt);
    this.updateBlastDoors(dt);
    this.updateParticles(dt);
    this.updateDebris(dt);

    if (this.airDeflectTimer > 0) this.airDeflectTimer = Math.max(0, this.airDeflectTimer - dt);
    if (this.rockWallTimer > 0) {
      this.rockWallTimer = Math.max(0, this.rockWallTimer - dt);
      if (this.rockWallGroup) {
        this.rockWallGroup.visible = this.rockWallTimer > 0;
        const sink = this.rockWallTimer < 0.4 ? this.rockWallTimer / 0.4 : 1;
        this.rockWallGroup.scale.set(1, Math.max(0.05, sink), 1);
      }
    } else if (this.rockWallGroup) {
      this.rockWallGroup.visible = false;
    }

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0 && this.muzzleFlashMesh) {
        this.muzzleFlashMesh.visible = false;
      }
    }

    // Flash pilot during post-hit invulnerability
    if (invulnTimer > 0 && allowInput) {
      this.pilotGroup.visible = Math.floor(time * 22) % 2 === 0;
    } else {
      this.pilotGroup.visible = true;
    }

    if (allowInput) {
      this.updatePilot(time, dt, keys, touchMoveX, touchMoveY);
      this.updatePepe(world, time, dt, isAiPepe);
      this.updateGuards(time, dt);
      this.updateProjectiles(dt);
      this.updatePickupsAndCore(time, dt);
      this.updateEscape(world, time, dt);
      this.updateFollowCamera(world, time, dt);
    } else {
      if (this.pilotAnimator) {
        if (isDefeated && this.pilotAnimator.hasClip('Dead')) {
          this.pilotAnimator.play('Dead', { fadeDuration: 0.2, loopOnce: true });
        } else {
          this.pilotAnimator.play('Idle', { fadeDuration: 0.2 });
        }
        this.pilotAnimator.update(dt);
      }
      if (this.pepeSkeletonAnimator) {
        this.pepeSkeletonAnimator.update(time, dt, { isMoving: false, walkPhase: this.pepeWalkPhase });
      }
      for (const g of this.guards) {
        if (g.dying && !g.removed && g.animator) {
          g.animator.update(dt);
        }
      }
      const ang = time * 0.45;
      this.tmpCamPos.set(
        this.playerPos.x + Math.sin(ang) * 4.2,
        2.6,
        this.playerPos.z + Math.cos(ang) * 4.2
      );
      world.camera.position.lerp(this.tmpCamPos, 1 - Math.exp(-3.5 * dt));
      world.camera.lookAt(this.playerPos.x, 1.2, this.playerPos.z);
    }
  }

  private updatePilot(
    time: number,
    dt: number,
    keys: Set<string>,
    touchMoveX: number,
    touchMoveY: number
  ): void {
    let turnInput = 0;
    let moveInput = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) turnInput += 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) turnInput -= 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) moveInput += 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) moveInput -= 1;

    if (Math.abs(touchMoveX) > 0.08) turnInput -= touchMoveX;
    if (Math.abs(touchMoveY) > 0.08) moveInput -= touchMoveY;

    turnInput = THREE.MathUtils.clamp(turnInput, -1, 1);
    moveInput = THREE.MathUtils.clamp(moveInput, -1, 1);

    this.playerYaw += turnInput * 2.55 * dt;
    const speed = this.escapeActive ? 7.6 : 6.9;
    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);

    const desiredVx = fwdX * moveInput * speed;
    const desiredVz = fwdZ * moveInput * speed;
    this.playerVel.x = THREE.MathUtils.lerp(this.playerVel.x, desiredVx, 1 - Math.exp(-12 * dt));
    this.playerVel.z = THREE.MathUtils.lerp(this.playerVel.z, desiredVz, 1 - Math.exp(-12 * dt));

    if (this.wallCrashCooldown > 0) this.wallCrashCooldown -= dt;
    const preSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    let hitWall = false;
    let bounceX = 0;
    let bounceZ = 0;

    const nextX = this.playerPos.x + this.playerVel.x * dt;
    if (!this.isWallAt(nextX, this.playerPos.z, 0.45)) {
      this.playerPos.x = nextX;
    } else {
      if (Math.abs(this.playerVel.x) > 3.5) {
        hitWall = true;
        bounceX = -Math.sign(this.playerVel.x);
      }
      this.playerVel.x = 0;
    }
    const nextZ = this.playerPos.z + this.playerVel.z * dt;
    if (!this.isWallAt(this.playerPos.x, nextZ, 0.45)) {
      this.playerPos.z = nextZ;
    } else {
      if (Math.abs(this.playerVel.z) > 3.5) {
        hitWall = true;
        bounceZ = -Math.sign(this.playerVel.z);
      }
      this.playerVel.z = 0;
    }

    // Crashing into hallway walls at full speed causes crash damage, big shake, sparks, and bounce-back
    if (hitWall && preSpeed >= 5.6 && this.wallCrashCooldown <= 0) {
      this.wallCrashCooldown = 0.85;
      this.cameraShake = Math.max(this.cameraShake, 0.95);
      const bLen = Math.hypot(bounceX, bounceZ) || 1;
      const nx = bounceX / bLen;
      const nz = bounceZ / bLen;
      const pushedX = this.playerPos.x + nx * 0.55;
      const pushedZ = this.playerPos.z + nz * 0.55;
      if (!this.isWallAt(pushedX, this.playerPos.z, 0.45)) this.playerPos.x = pushedX;
      if (!this.isWallAt(this.playerPos.x, pushedZ, 0.45)) this.playerPos.z = pushedZ;
      this.playerVel.x = nx * 5.2;
      this.playerVel.z = nz * 5.2;
      for (let i = 0; i < 12; i++) {
        this.spawnParticle(
          new THREE.Vector3(this.playerPos.x, 1.15, this.playerPos.z),
          new THREE.Vector3((Math.random() - 0.5) * 7 + nx * 2, 1.2 + Math.random() * 3.5, (Math.random() - 0.5) * 7 + nz * 2),
          i % 2 === 0 ? 'spark' : 'fire',
          0.35,
          0.9,
          0.08
        );
      }
      this.callbacks.onCrashPlayer();
    }

    // --- Realistic Run Cycle, Idle Breathing, Glancing Around & Aiming Pose ---
    const moveMag = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (this.aimPoseTimer > 0) this.aimPoseTimer = Math.max(0, this.aimPoseTimer - dt);
    this.aimRecoil = Math.max(0, this.aimRecoil - dt * 5.8);

    if (this.pilotAnimator) {
      // Custom GLB character: keep feet firmly on the floor and blend clips smoothly (~0.2s)
      this.pilotGroup.position.set(this.playerPos.x, 0, this.playerPos.z);
      this.pilotGroup.rotation.y = this.playerYaw;

      const isMoving = moveMag > 0.35;
      const isFiring = this.aimPoseTimer > 0;
      let clip = 'Idle';
      if (isMoving && isFiring && this.pilotAnimator.hasClip('Run_and_Shoot')) {
        clip = 'Run_and_Shoot';
      } else if (isMoving && this.pilotAnimator.hasClip('Run_02')) {
        clip = 'Run_02';
      }
      this.pilotAnimator.play(clip, { fadeDuration: 0.2 });
      this.pilotAnimator.update(dt);
    } else {
      const runBlend = THREE.MathUtils.clamp(moveMag / 4.2, 0, 1);
      if (moveMag > 0.3) {
        this.walkPhase += dt * moveMag * 2.05;
      } else {
        this.walkPhase = THREE.MathUtils.lerp(
          this.walkPhase,
          Math.round(this.walkPhase / Math.PI) * Math.PI,
          1 - Math.exp(-8 * dt)
        );
      }

      const aimBlend = THREE.MathUtils.clamp(this.aimPoseTimer / 0.22, 0, 1);
      const strideSin = Math.sin(this.walkPhase);
      const strideCos = Math.cos(this.walkPhase);
      const breath = Math.sin(time * 2.3);
      const limbSmooth = 1 - Math.exp(-14 * dt);

      // Vertical stride bounce while running, gentle breathing settle while idle
      const bobY = runBlend > 0.05 ? Math.abs(strideSin) * 0.075 * runBlend : breath * 0.008;
      this.pilotGroup.position.set(this.playerPos.x, bobY, this.playerPos.z);
      this.pilotGroup.rotation.y = this.playerYaw;

      // Legs & Knees (smooth run cycle!)
      const lLegX = strideSin * 0.68 * runBlend;
      const rLegX = -strideSin * 0.68 * runBlend;
      const lShinX = -Math.max(0, -strideCos) * 0.92 * runBlend;
      const rShinX = -Math.max(0, strideCos) * 0.92 * runBlend;
      if (this.pilotLeftLeg) this.pilotLeftLeg.rotation.x = THREE.MathUtils.lerp(this.pilotLeftLeg.rotation.x, lLegX, limbSmooth);
      if (this.pilotLeftShin) this.pilotLeftShin.rotation.x = THREE.MathUtils.lerp(this.pilotLeftShin.rotation.x, lShinX, limbSmooth);
      if (this.pilotRightLeg) this.pilotRightLeg.rotation.x = THREE.MathUtils.lerp(this.pilotRightLeg.rotation.x, rLegX, limbSmooth);
      if (this.pilotRightShin) this.pilotRightShin.rotation.x = THREE.MathUtils.lerp(this.pilotRightShin.rotation.x, rShinX, limbSmooth);

      // TorsoUpper: breathing heave while idle, forward sprint lean while running, tactical twist while aiming!
      if (this.pilotTorsoUpper) {
        const targetTorsoX = THREE.MathUtils.lerp(breath * 0.02, -0.14, runBlend);
        const targetTorsoY = aimBlend * 0.24 - strideSin * 0.08 * runBlend * (1 - aimBlend * 0.7);
        this.pilotTorsoUpper.rotation.x = THREE.MathUtils.lerp(this.pilotTorsoUpper.rotation.x, targetTorsoX, limbSmooth);
        this.pilotTorsoUpper.rotation.y = THREE.MathUtils.lerp(this.pilotTorsoUpper.rotation.y, targetTorsoY, limbSmooth);
        this.pilotTorsoUpper.scale.y = 1.0 + breath * 0.015 * (1 - runBlend * 0.5);
      }

      // Head: subtle glancing around while idle, focused forward when running or aiming!
      if (this.pilotHead) {
        const glanceY = (1 - runBlend) * (1 - aimBlend) * Math.sin(time * 0.75) * Math.sin(time * 0.34) * 0.28;
        const glanceX = (1 - runBlend) * (1 - aimBlend) * Math.sin(time * 0.95) * 0.04;
        const targetHeadY = glanceY - aimBlend * 0.20; // Counter-rotate against torso aim twist so eyes stay locked forward
        this.pilotHead.rotation.y = THREE.MathUtils.lerp(this.pilotHead.rotation.y, targetHeadY, limbSmooth);
        this.pilotHead.rotation.x = THREE.MathUtils.lerp(this.pilotHead.rotation.x, glanceX, limbSmooth);
      }

      // Both Asher and Ashlyn hold the blaster in their robotic right arm (ref 01 & 16)
      const blasterArm = this.pilotRightArm;
      const blasterForearm = this.pilotRightForearm;
      const supportArm = this.pilotLeftArm;
      const supportForearm = this.pilotLeftForearm;

      // Support left arm (natural tactical carry while moving, lifts when aiming)
      if (supportArm) {
        const runSupX = -strideSin * 0.55 * runBlend + 0.14 * (1 - runBlend);
        const targetSupX = THREE.MathUtils.lerp(runSupX, 0.72, aimBlend);
        const targetSupZ = THREE.MathUtils.lerp(0.08, 0.34, aimBlend);
        supportArm.rotation.x = THREE.MathUtils.lerp(supportArm.rotation.x, targetSupX, limbSmooth);
        supportArm.rotation.z = THREE.MathUtils.lerp(supportArm.rotation.z, targetSupZ, limbSmooth);
      }
      if (supportForearm) {
        const runSupForeX = 0.28 + (0.42 + Math.max(0, -strideSin) * 0.32) * runBlend;
        const targetSupForeX = THREE.MathUtils.lerp(runSupForeX, 0.82, aimBlend);
        supportForearm.rotation.x = THREE.MathUtils.lerp(supportForearm.rotation.x, targetSupForeX, limbSmooth);
      }

      // Robotic right blaster arm (extended combat ready pose like ref 16!)
      if (blasterArm) {
        const readyX = 1.18 + strideSin * 0.14 * runBlend + breath * 0.02;
        const aimX = Math.PI * 0.48 + this.aimRecoil * 0.20;
        const targetBArmX = THREE.MathUtils.lerp(readyX, aimX, aimBlend);
        const targetBArmZ = THREE.MathUtils.lerp(-0.10, -0.14, aimBlend);
        blasterArm.rotation.x = THREE.MathUtils.lerp(blasterArm.rotation.x, targetBArmX, limbSmooth);
        blasterArm.rotation.z = THREE.MathUtils.lerp(blasterArm.rotation.z, targetBArmZ, limbSmooth);
      }
      if (blasterForearm) {
        const targetBForeX = THREE.MathUtils.lerp(0.24, 0.10 + this.aimRecoil * 0.15, aimBlend);
        blasterForearm.rotation.x = THREE.MathUtils.lerp(blasterForearm.rotation.x, targetBForeX, limbSmooth);
      }
    }

    // Timers & Shield
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.shieldCooldownTimer > 0) this.shieldCooldownTimer -= dt;
    if (this.shieldActiveTimer > 0) {
      this.shieldActiveTimer -= dt;
      this.shieldMat.uniforms.uTime.value = time;
      this.shieldMat.uniforms.uStrength.value = Math.min(1, this.shieldActiveTimer / 0.35);
    } else {
      this.shieldMat.uniforms.uStrength.value = 0;
    }

    if (keys.has('Space') && this.fireCooldown <= 0) {
      this.tryShoot();
    }
  }

  setPepeElement(element: PepeElement): void {
    this.pepeElement = element;
    this.applyPepeElementVisuals();
  }

  private getPepeElementColors(): { aura: string; ring: string; particle: string } {
    switch (this.pepeElement) {
      case 'water':
        return { aura: '#28b8ff', ring: '#78e8ff', particle: 'water' };
      case 'air':
        return { aura: '#ffffff', ring: '#e8faff', particle: 'air' };
      case 'earth':
        return { aura: '#7e8c44', ring: '#a68b4c', particle: 'earth' };
      case 'normal':
        return { aura: '#f0c464', ring: '#ffd888', particle: 'gold' };
      case 'fire':
      default:
        return { aura: '#ff7418', ring: '#ff9628', particle: 'fire' };
    }
  }

  private applyPepeElementVisuals(): void {
    const { aura, ring } = this.getPepeElementColors();
    const isNormal = this.pepeElement === 'normal';

    if (this.pepeFireAura) {
      const mat = this.pepeFireAura.material as THREE.MeshBasicMaterial;
      mat.color.set(aura).multiplyScalar(isNormal ? 1.1 : 2.35);
    }
    if (this.pepeOrbitalRing) {
      const mat = this.pepeOrbitalRing.material as THREE.MeshBasicMaterial;
      mat.color.set(ring).multiplyScalar(isNormal ? 1.0 : 2.0);
    }
    if (this.pepeForeheadMat) {
      this.pepeForeheadMat.color.set(ring);
      this.pepeForeheadMat.emissive.set(aura);
      this.pepeForeheadMat.emissiveIntensity = isNormal ? 0.6 : 2.4;
    }
  }

  /**
   * Executes Pepe's selected elemental power in Boarding mode (called by F key or 1P AI helper).
   */
  triggerPepePower(element: PepeElement): void {
    this.pepeElement = element;
    this.applyPepeElementVisuals();
    this.pepeFireTimer = 2.2;
    this.audio.playFireAttack();

    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);

    if (element === 'fire') {
      // Fireball blast damaging enemies ahead
      let hitCount = 0;
      for (const g of this.guards) {
        if (!g.alive) continue;
        const dx = g.pos.x - this.playerPos.x;
        const dz = g.pos.z - this.playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 13.5 && (dx * fwdX + dz * fwdZ) / Math.max(dist, 0.01) > 0.25) {
          this.damageGuard(g, 48, true);
          g.staggerTimer = 0.9;
          hitCount++;
        }
      }
      for (let i = 0; i < 24; i++) {
        const spread = (Math.random() - 0.5) * 4.5;
        this.spawnParticle(
          new THREE.Vector3(this.pepePos.x, 0.85, this.pepePos.z),
          new THREE.Vector3(fwdX * (8 + Math.random() * 8) + spread, 0.6 + Math.random() * 2.4, fwdZ * (8 + Math.random() * 8) + spread),
          i % 3 === 0 ? 'spark' : 'fire',
          0.52,
          1.35,
          0.14
        );
      }
      this.callbacks.onToast(hitCount > 0 ? 'Pepe Fireball Blast!' : 'Pepe Fireball!', 1.5);
    } else if (element === 'water') {
      // Water splash heals pilot by 15 health and puts out fires
      this.callbacks.onHealPlayer(15);
      for (const pt of this.particles) {
        if (pt.active && (pt.mesh.material === this.particleMats.fire || pt.mesh.material === this.particleMats.ember)) {
          pt.active = false;
          pt.mesh.visible = false;
        }
      }
      for (let i = 0; i < 22; i++) {
        const ang = (i / 22) * Math.PI * 2;
        this.spawnParticle(
          new THREE.Vector3(this.playerPos.x, 0.95, this.playerPos.z),
          new THREE.Vector3(Math.cos(ang) * 4.2, 1.4 + Math.random() * 1.8, Math.sin(ang) * 4.2),
          i % 3 === 0 ? 'cyan' : 'water',
          0.55,
          1.05,
          0.12
        );
      }
      this.callbacks.onToast('Pepe Water Splash! +15 Health', 1.7);
    } else if (element === 'air') {
      // Air gust knocks enemies back and deflects incoming shots for 3 seconds
      this.airDeflectTimer = 3.0;
      for (const g of this.guards) {
        if (!g.alive) continue;
        const dx = g.pos.x - this.playerPos.x;
        const dz = g.pos.z - this.playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 11.5 && dist > 0.01) {
          const nx = dx / dist;
          const nz = dz / dist;
          const pushX = g.pos.x + nx * 2.8;
          const pushZ = g.pos.z + nz * 2.8;
          if (!this.isWallAt(pushX, g.pos.z, 0.45)) g.pos.x = pushX;
          if (!this.isWallAt(g.pos.x, pushZ, 0.45)) g.pos.z = pushZ;
          g.staggerTimer = 1.1;
          this.damageGuard(g, 18, false);
        }
      }
      for (let i = 0; i < 22; i++) {
        const ang = (i / 22) * Math.PI * 2;
        this.spawnParticle(
          new THREE.Vector3(this.playerPos.x, 1.0, this.playerPos.z),
          new THREE.Vector3(Math.cos(ang) * 7.5, 0.5 + Math.random() * 1.8, Math.sin(ang) * 7.5),
          'air',
          0.42,
          1.15,
          0.1
        );
      }
      this.callbacks.onToast('Pepe Air Gust! Deflecting Shots (3s)', 1.8);
    } else if (element === 'earth') {
      // Earth raises a rock wall in front of the pilot for cover
      const wx = this.playerPos.x + fwdX * 2.25;
      const wz = this.playerPos.z + fwdZ * 2.25;
      this.rockWallPos.set(wx, 0, wz);
      this.rockWallTimer = 8.0;
      if (this.rockWallGroup) {
        this.rockWallGroup.position.copy(this.rockWallPos);
        this.rockWallGroup.rotation.y = this.playerYaw;
        this.rockWallGroup.scale.set(1, 1, 1);
        this.rockWallGroup.visible = true;
      }
      this.cameraShake = Math.max(this.cameraShake, 0.32);
      for (let i = 0; i < 18; i++) {
        this.spawnParticle(
          new THREE.Vector3(wx + (Math.random() - 0.5) * 2.2, 0.25, wz + (Math.random() - 0.5) * 0.8),
          new THREE.Vector3((Math.random() - 0.5) * 4, 2.2 + Math.random() * 2.5, (Math.random() - 0.5) * 4),
          i % 2 === 0 ? 'earth' : 'gold',
          0.52,
          1.0,
          0.12
        );
      }
      this.callbacks.onToast('Pepe Earth Wall Raised!', 1.8);
    }
  }

  private spawnLightningArc(from: THREE.Vector3, to: THREE.Vector3): void {
    const segs = 7;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = new THREE.Vector3().lerpVectors(from, to, t);
      if (i > 0 && i < segs) {
        p.x += (Math.random() - 0.5) * 0.65;
        p.y += (Math.random() - 0.5) * 0.45 + 0.15;
        p.z += (Math.random() - 0.5) * 0.65;
      }
      pts.push(p);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(geo, this.lightningArcMat);
    this.group.add(line);
    this.lightningArcs.push({ line, life: 0.28 });
  }

  private updatePepe(world: SpaceWorld, time: number, dt: number, isAiPepe: boolean): void {
    // Update active energy arcs
    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      const arc = this.lightningArcs[i];
      arc.life -= dt;
      if (arc.life <= 0) {
        this.group.remove(arc.line);
        arc.line.geometry.dispose();
        this.lightningArcs.splice(i, 1);
      }
    }

    if (this.pepeAttackCooldown > 0) this.pepeAttackCooldown -= dt;

    if (isAiPepe && this.pepeFireTimer <= 0 && this.pepeAttackCooldown <= 0 && !this.escapeActive) {
      let nearest: RobotGuard | null = null;
      let nearestDist = 11.5;
      for (const g of this.guards) {
        if (!g.alive) continue;
        const d = g.pos.distanceTo(this.playerPos);
        if (d < nearestDist && this.hasLineOfSight(this.pepePos.x, this.pepePos.z, g.pos.x, g.pos.z)) {
          nearestDist = d;
          nearest = g;
        }
      }
      if (nearest) {
        this.pepeTargetGuard = nearest;
        this.pepeFireTimer = 2.1;
        this.pepeAttackCooldown = this.pepeElement === 'air' ? 5.2 : 5.6;
        this.audio.playFireAttack();
        if (!this.pepeFireTipShown) {
          this.pepeFireTipShown = true;
          this.sendRadioTip('Pepe is backing you up! Press Q to switch his power and F to unleash it anytime!');
        }
      }
    }

    const isPowerActive = this.pepeFireTimer > 0;
    const isNormal = this.pepeElement === 'normal';
    const { aura: fxColor, particle: particleKey } = this.getPepeElementColors();

    // Pepe glows in the color of whichever elemental power he is using (crisp & readable fur!)
    if (this.pepeFireAura) {
      this.pepeFireAura.visible = !isNormal || isPowerActive;
      const mat = this.pepeFireAura.material as THREE.MeshBasicMaterial;
      if (isPowerActive) {
        const sc = 1.12 + Math.sin(time * 28) * 0.12;
        this.pepeFireAura.scale.set(0.90 * sc, 0.82 * sc, 1.28 * sc);
        mat.opacity = isNormal ? 0.12 : 0.24;
      } else {
        const sc = 0.86 + Math.sin(time * 14) * 0.05;
        this.pepeFireAura.scale.set(0.74 * sc, 0.66 * sc, 1.08 * sc);
        mat.opacity = 0.10 + Math.sin(time * 11) * 0.025;
      }
    }

    if (this.pepeOrbitalRing) {
      this.pepeOrbitalRing.visible = !isNormal;
      const rMat = this.pepeOrbitalRing.material as THREE.MeshBasicMaterial;
      rMat.opacity = isPowerActive ? 0.48 : 0.24;
      const pulse = isPowerActive ? 1.22 + Math.sin(time * 22) * 0.10 : 0.94 + Math.sin(time * 5.2) * 0.04;
      this.pepeOrbitalRing.scale.set(pulse, pulse, pulse);
      this.pepeOrbitalRing.rotation.y = time * (isPowerActive ? 6.0 : 2.4);
    }

    // Continuous elemental aura particles trailing off Pepe as he runs beside the pilot
    if (!isNormal && Math.random() < dt * (isPowerActive ? 30 : 16)) {
      const secondary = this.pepeElement === 'fire' ? 'ember' : particleKey;
      this.spawnParticle(
        new THREE.Vector3(
          this.pepePos.x + (Math.random() - 0.5) * 0.44,
          0.16 + Math.random() * 0.36,
          this.pepePos.z + (Math.random() - 0.5) * 0.44
        ),
        new THREE.Vector3(
          (Math.random() - 0.5) * 0.9,
          0.55 + Math.random() * 1.15,
          (Math.random() - 0.5) * 0.9
        ),
        Math.random() > 0.45 ? secondary : particleKey,
        isPowerActive ? 0.36 : 0.42,
        isPowerActive ? 0.58 : 0.32,
        0.04
      );
    }

    // Tinted elemental floor glow directly under Pepe
    world.fxLightB.color.set(fxColor);
    world.fxLightB.position.set(this.pepePos.x, 0.45, this.pepePos.z);
    if (isPowerActive) {
      this.pepeFireTimer -= dt;
      world.fxLightB.intensity = 4.2 + Math.sin(time * 30) * 1.0;
    } else {
      const idleGlow = isNormal ? 0.5 : 1.7 + Math.sin(time * 12.5) * 0.35;
      world.fxLightB.intensity = THREE.MathUtils.lerp(world.fxLightB.intensity, idleGlow, 1 - Math.exp(-8 * dt));
    }

    // Position Pepe beside the pilot in open corridor space
    const followTarget = this.computePepeFollowTarget();
    let targetX = followTarget.x;
    let targetZ = followTarget.z;
    let moveSpeed = this.escapeActive ? 8.2 : 7.4;

    if (isPowerActive && this.pepeTargetGuard && this.pepeTargetGuard.alive) {
      targetX = this.pepeTargetGuard.pos.x;
      targetZ = this.pepeTargetGuard.pos.z;
      moveSpeed = this.pepeElement === 'air' ? 12.0 : 10.6;

      const distToGuard = this.pepePos.distanceTo(this.pepeTargetGuard.pos);
      const strikeRange =
        this.pepeElement === 'water' || this.pepeElement === 'air' ? 4.4 : 1.55;
      if (distToGuard < strikeRange) {
        const primary = this.pepeTargetGuard;
        if (this.pepeElement === 'fire') {
          this.damageGuard(primary, 38, true);
          primary.staggerTimer = 0.85;
          for (const g of this.guards) {
            if (g !== primary && g.alive && g.pos.distanceTo(primary.pos) < 3.6) {
              this.damageGuard(g, 18, true);
              g.staggerTimer = 0.55;
            }
          }
          for (let i = 0; i < 16; i++) {
            this.spawnParticle(
              new THREE.Vector3(primary.pos.x, 1.0, primary.pos.z),
              new THREE.Vector3((Math.random() - 0.5) * 6, 1.5 + Math.random() * 3.5, (Math.random() - 0.5) * 6),
              i % 3 === 0 ? 'spark' : 'fire',
              0.42,
              1.1,
              0.12
            );
          }
        } else if (this.pepeElement === 'water') {
          this.damageGuard(primary, 28, true);
          primary.slowTimer = 5.0;
          primary.staggerTimer = 0.65;
          for (const g of this.guards) {
            if (g !== primary && g.alive && g.pos.distanceTo(primary.pos) < 5.6) {
              this.damageGuard(g, 18, true);
              g.slowTimer = 4.5;
              g.staggerTimer = 0.45;
            }
          }
          for (let i = 0; i < 20; i++) {
            const ang = (i / 20) * Math.PI * 2;
            this.spawnParticle(
              new THREE.Vector3(primary.pos.x, 0.85, primary.pos.z),
              new THREE.Vector3(Math.cos(ang) * 5.6, 0.6 + Math.random() * 1.4, Math.sin(ang) * 5.6),
              i % 4 === 0 ? 'cyan' : 'water',
              0.48,
              1.12,
              0.14
            );
          }
        } else if (this.pepeElement === 'air') {
          this.damageGuard(primary, 30, true);
          primary.staggerTimer = 1.05;
          const pepeOrigin = new THREE.Vector3(this.pepePos.x, 0.55, this.pepePos.z);
          const primaryHit = new THREE.Vector3(primary.pos.x, 1.25, primary.pos.z);
          this.spawnLightningArc(pepeOrigin, primaryHit);
          for (const g of this.guards) {
            if (g !== primary && g.alive && g.pos.distanceTo(primary.pos) < 6.5) {
              this.damageGuard(g, 22, true);
              g.staggerTimer = 0.85;
            }
          }
          for (let i = 0; i < 18; i++) {
            const ang = (i / 18) * Math.PI * 2;
            this.spawnParticle(
              new THREE.Vector3(primary.pos.x, 1.0, primary.pos.z),
              new THREE.Vector3(Math.cos(ang) * 6.5, 1.0 + Math.random() * 2.4, Math.sin(ang) * 6.5),
              'air',
              0.38,
              1.0,
              0.1
            );
          }
        } else if (this.pepeElement === 'earth') {
          this.damageGuard(primary, 42, true);
          primary.staggerTimer = 1.0;
          this.cameraShake = Math.max(this.cameraShake, 0.25);
          for (const g of this.guards) {
            if (g !== primary && g.alive && g.pos.distanceTo(primary.pos) < 4.5) {
              this.damageGuard(g, 24, true);
              g.staggerTimer = 0.75;
            }
          }
          for (let i = 0; i < 18; i++) {
            const ang = (i / 18) * Math.PI * 2;
            this.spawnParticle(
              new THREE.Vector3(primary.pos.x, 0.35, primary.pos.z),
              new THREE.Vector3(Math.cos(ang) * 5.2, 1.8 + Math.random() * 2.6, Math.sin(ang) * 5.2),
              i % 3 === 0 ? 'gold' : 'earth',
              0.46,
              1.1,
              0.14
            );
          }
        } else {
          // Normal agile pounce
          this.damageGuard(primary, 24, false);
          primary.staggerTimer = 0.55;
        }

        this.pepeFireTimer = Math.min(this.pepeFireTimer, 0.45);
        this.pepeTargetGuard = null;
      }
    }

    const dx = targetX - this.pepePos.x;
    const dz = targetZ - this.pepePos.z;
    const dist = Math.hypot(dx, dz);
    const isMoving = dist > 0.32;
    if (isMoving) {
      const step = Math.min(dist, moveSpeed * dt);
      const nx = this.pepePos.x + (dx / dist) * step;
      const nz = this.pepePos.z + (dz / dist) * step;
      if (!this.isWallAt(nx, this.pepePos.z, 0.28)) this.pepePos.x = nx;
      if (!this.isWallAt(this.pepePos.x, nz, 0.28)) this.pepePos.z = nz;
      const desiredYaw = Math.atan2(-dx, -dz);
      let diff = desiredYaw - this.pepeYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.pepeYaw += diff * Math.min(1, dt * 11);
      this.pepeWalkPhase += dt * (isPowerActive ? 18 : 13.5);
    }

    if (this.pepePos.distanceTo(this.playerPos) > 16) {
      this.pepePos.set(this.playerPos.x, 0, this.playerPos.z);
    }

    // Adorable bouncy cub trot when following the pilot!
    if (this.pepeSkeletonAnimator) {
      const bounceY = isMoving ? Math.abs(Math.sin(this.pepeWalkPhase)) * 0.08 : 0;
      this.pepeGroup.position.set(this.pepePos.x, bounceY, this.pepePos.z);
      this.pepeGroup.rotation.y = this.pepeYaw;
      this.pepeSkeletonAnimator.update(time, dt, {
        isMoving,
        walkPhase: this.pepeWalkPhase,
        isPowerActive,
      });
    } else {
      const bounceY = isMoving ? Math.abs(Math.sin(this.pepeWalkPhase)) * 0.145 : Math.sin(time * 3.0) * 0.012;
      this.pepeGroup.position.set(this.pepePos.x, bounceY, this.pepePos.z);
      this.pepeGroup.rotation.y = this.pepeYaw;

      // Bounding quadruped trot cycle (front pair vs back pair slight phase offset for cute pouncy gallop)
      const smooth = 1 - Math.exp(-14 * dt);
      for (let i = 0; i < this.pepeLegs.length; i++) {
        const leg = this.pepeLegs[i];
        const isFront = leg.name.includes('F');
        const isLeft = leg.name.includes('L');
        const phase = this.pepeWalkPhase + (isFront ? 0 : Math.PI * 0.85) + (isLeft ? 0 : 0.35);
        const targetRot = isMoving ? Math.sin(phase) * 0.72 : 0;
        leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, targetRot, smooth);
      }

      if (this.pepeBody) {
        const targetPitch = isMoving ? Math.cos(this.pepeWalkPhase) * 0.14 : 0;
        this.pepeBody.rotation.x = THREE.MathUtils.lerp(this.pepeBody.rotation.x, targetPitch, smooth);
      }
      if (this.pepeHead) {
        const tiltZ = isMoving ? Math.sin(this.pepeWalkPhase * 0.5) * 0.10 : Math.sin(time * 1.8) * 0.14;
        const pitchX = isMoving ? -Math.cos(this.pepeWalkPhase) * 0.08 + 0.06 : Math.sin(time * 2.4) * 0.05;
        this.pepeHead.rotation.z = THREE.MathUtils.lerp(this.pepeHead.rotation.z, tiltZ, smooth);
        this.pepeHead.rotation.x = THREE.MathUtils.lerp(this.pepeHead.rotation.x, pitchX, smooth);
      }
      if (this.pepeTail) {
        this.pepeTail.rotation.y = Math.sin(time * (isPowerActive ? 15 : isMoving ? 9.5 : 4.5)) * 0.42;
        this.pepeTail.rotation.x = isMoving ? 0.18 + Math.sin(this.pepeWalkPhase) * 0.12 : 0.05;
      }
    }
  }

  private updateGuards(time: number, dt: number): void {
    for (const g of this.guards) {
      if (!g.alive) {
        if (g.dying && !g.removed) {
          g.dyingTimer -= dt;
          g.animator?.update(dt);
          g.sparkAccum += dt;
          if (g.sparkAccum >= 0.12) {
            g.sparkAccum = 0;
            for (let i = 0; i < 3; i++) {
              this.spawnParticle(
                new THREE.Vector3(
                  g.pos.x + (Math.random() - 0.5) * 0.7,
                  0.35 + Math.random() * 0.75,
                  g.pos.z + (Math.random() - 0.5) * 0.7
                ),
                new THREE.Vector3(
                  (Math.random() - 0.5) * 6.5,
                  1.5 + Math.random() * 3.5,
                  (Math.random() - 0.5) * 6.5
                ),
                i === 0 ? 'gold' : 'spark',
                0.35,
                0.75,
                0.08
              );
            }
          }
          if (g.dyingTimer < 0.6) {
            const alpha = THREE.MathUtils.clamp(g.dyingTimer / 0.6, 0, 1);
            g.group.traverse((obj) => {
              if (obj instanceof THREE.Mesh || obj instanceof THREE.SkinnedMesh) {
                const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                for (const m of mats) {
                  if (m && 'opacity' in m) {
                    (m as THREE.Material).transparent = true;
                    (m as THREE.Material).opacity = alpha;
                  }
                }
              }
            });
          }
          if (g.dyingTimer <= 0) {
            g.removed = true;
            g.dying = false;
            this.group.remove(g.group);
          }
        }
        continue;
      }

      let speedMult = 1.0;
      if (g.slowTimer > 0) {
        g.slowTimer = Math.max(0, g.slowTimer - dt);
        speedMult = 0.42;
        if (Math.random() < dt * 8) {
          this.spawnParticle(
            new THREE.Vector3(g.pos.x + (Math.random() - 0.5) * 0.6, 0.8 + Math.random() * 1.0, g.pos.z + (Math.random() - 0.5) * 0.6),
            new THREE.Vector3(0, -0.5, 0),
            'water',
            0.35,
            0.55,
            0.08
          );
        }
      }

      if (g.hitFlash > 0) {
        g.hitFlash = Math.max(0, g.hitFlash - dt * 6);
        g.group.scale.setScalar(1 + g.hitFlash * 0.10);
      } else {
        g.group.scale.setScalar(1);
      }

      if (g.staggerTimer > 0) {
        g.staggerTimer -= dt;
        g.group.rotation.z = Math.sin(time * 36) * 0.14;
        g.animator?.update(dt * 0.4);
        continue;
      } else {
        g.group.rotation.z = 0;
      }

      const distToPlayer = g.pos.distanceTo(this.playerPos);
      const seesPlayer = distToPlayer < 16.5 && this.hasLineOfSight(g.pos.x, g.pos.z, this.playerPos.x, this.playerPos.z);
      let isPatrollingOrAttacking = false;
      let isCharging = false;

      if (seesPlayer) {
        isPatrollingOrAttacking = true;
        if (!this.guardTipShown && distToPlayer < 13) {
          this.guardTipShown = true;
          this.sendRadioTip('Helios Guard ahead! Press Space to fire, and Command [⌘] for your shield when its golden eye glows!');
        }

        const dx = this.playerPos.x - g.pos.x;
        const dz = this.playerPos.z - g.pos.z;
        const targetYaw = Math.atan2(-dx, -dz);
        let diff = targetYaw - g.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        g.yaw += diff * Math.min(1, dt * 6.5 * speedMult);

        if (distToPlayer > 7.5 && !g.isCoreGuard) {
          isCharging = true;
          const mx = g.pos.x + (dx / distToPlayer) * 2.2 * speedMult * dt;
          const mz = g.pos.z + (dz / distToPlayer) * 2.2 * speedMult * dt;
          if (!this.isWallAt(mx, g.pos.z, 0.45)) g.pos.x = mx;
          if (!this.isWallAt(g.pos.x, mz, 0.45)) g.pos.z = mz;
          g.walkPhase += dt * 4.8 * speedMult;
        }

        if (g.telegraphTimer > 0) {
          g.telegraphTimer -= dt * (g.slowTimer > 0 ? 0.65 : 1.0);
          if (g.eyeMesh) g.eyeMesh.scale.setScalar(1 + Math.sin(time * 42) * 0.32);
          if (!g.animator) {
            if (g.rightArm) g.rightArm.rotation.x = Math.PI * 0.46;
            if (g.leftArm) g.leftArm.rotation.x = Math.PI * 0.38;
          }
          if (g.telegraphTimer <= 0) {
            if (g.eyeMesh) g.eyeMesh.scale.setScalar(1);
            const dir = this.tmpVec
              .set(this.playerPos.x - g.pos.x, 0, this.playerPos.z - g.pos.z)
              .normalize();
            const origin = new THREE.Vector3(g.pos.x + dir.x * 0.85, 1.46, g.pos.z + dir.z * 0.85);
            this.spawnProjectile('enemy', origin, dir.clone().multiplyScalar(14.0), 14);
            this.spawnParticle(origin, dir.clone().multiplyScalar(2.2), 'red', 0.14, 1.15, 0.08);
            this.spawnParticle(origin, new THREE.Vector3((Math.random() - 0.5) * 2, 0.8, (Math.random() - 0.5) * 2), 'ember', 0.18, 0.55, 0.05);
            this.audio.playEnemyShot();
            g.fireCooldown = 2.2 + Math.random() * 1.0;
          }
        } else {
          g.fireCooldown -= dt * (g.slowTimer > 0 ? 0.55 : 1.0);
          if (g.fireCooldown <= 0) {
            g.telegraphTimer = 0.62;
          }
        }
      } else {
        if (g.eyeMesh) g.eyeMesh.scale.setScalar(1);
        if (!g.animator) {
          if (g.rightArm) g.rightArm.rotation.x = 0.16;
          if (g.leftArm) g.leftArm.rotation.x = 0.12;
        }
        const dx = g.patrolTarget.x - g.pos.x;
        const dz = g.patrolTarget.z - g.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.4) {
          const ang = Math.random() * Math.PI * 2;
          const r = g.isCoreGuard ? 1.1 + Math.random() * 1.2 : 1.6 + Math.random() * 2.4;
          const cx = g.homePos.x + Math.cos(ang) * r;
          const cz = g.homePos.z + Math.sin(ang) * r;
          if (!this.isWallAt(cx, cz, 0.5)) {
            g.patrolTarget.set(cx, 0, cz);
          }
        } else {
          isPatrollingOrAttacking = true;
          const mx = g.pos.x + (dx / d) * 1.7 * speedMult * dt;
          const mz = g.pos.z + (dz / d) * 1.7 * speedMult * dt;
          if (!this.isWallAt(mx, g.pos.z, 0.45)) g.pos.x = mx;
          if (!this.isWallAt(g.pos.x, mz, 0.45)) g.pos.z = mz;
          g.yaw = Math.atan2(-dx, -dz);
          g.walkPhase += dt * 3.8 * speedMult;
        }
      }

      g.group.position.copy(g.pos);
      g.group.rotation.y = g.yaw;
      if (g.animator) {
        let clip = 'Idle';
        if (isCharging && g.animator.hasClip('Run_and_Shoot')) {
          clip = 'Run_and_Shoot';
        } else if (isPatrollingOrAttacking && g.animator.hasClip('Walk_Forward_While_Shooting')) {
          clip = 'Walk_Forward_While_Shooting';
        }
        g.animator.play(clip, { fadeDuration: 0.2, timeScale: speedMult });
        g.animator.update(dt);
      } else {
        const sw = Math.sin(g.walkPhase) * 0.44;
        const swCos = Math.cos(g.walkPhase);
        if (g.leftLeg) g.leftLeg.rotation.x = sw;
        if (g.leftShin) g.leftShin.rotation.x = -Math.max(0, -swCos) * 0.55;
        if (g.rightLeg) g.rightLeg.rotation.x = -sw;
        if (g.rightShin) g.rightShin.rotation.x = -Math.max(0, swCos) * 0.55;
      }
    }
  }

  private spawnGuardBreakApartDebris(pos: THREE.Vector3): void {
    let spawned = 0;
    for (const d of this.debris) {
      if (d.active) continue;
      d.active = true;
      d.life = 1.65 + Math.random() * 0.65;
      d.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.55,
        0.55 + Math.random() * 1.35,
        pos.z + (Math.random() - 0.5) * 0.55
      );
      d.mesh.scale.set(
        0.75 + Math.random() * 0.85,
        0.75 + Math.random() * 0.85,
        0.75 + Math.random() * 0.95
      );
      const ang = Math.random() * Math.PI * 2;
      const spd = 3.2 + Math.random() * 4.8;
      d.vel.set(Math.cos(ang) * spd, 2.8 + Math.random() * 4.4, Math.sin(ang) * spd);
      d.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );
      d.mesh.visible = true;
      spawned++;
      if (spawned >= 8) break;
    }
  }

  private updateDebris(dt: number): void {
    for (const d of this.debris) {
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        d.mesh.visible = false;
        continue;
      }
      d.vel.y -= 14.5 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      if (d.mesh.position.y < 0.09) {
        d.mesh.position.y = 0.09;
        d.vel.y = Math.abs(d.vel.y) * 0.36;
        d.vel.x *= 0.72;
        d.vel.z *= 0.72;
      }
      d.mesh.rotation.x += d.rotVel.x * dt;
      d.mesh.rotation.y += d.rotVel.y * dt;
      d.mesh.rotation.z += d.rotVel.z * dt;
    }
  }

  private damageGuard(guard: RobotGuard, amount: number, byFire = false): void {
    if (!guard.alive) return;
    guard.hp -= amount;
    guard.hitFlash = 1.0;

    if (guard.hp <= 0) {
      guard.alive = false;
      this.audio.playExplosion();
      this.cameraShake = Math.max(this.cameraShake, 0.38);
      this.callbacks.onScoreDelta(180);

      if (guard.animator && guard.animator.hasClip('Shot_and_Fall_Forward')) {
        guard.dying = true;
        guard.sparkAccum = 0;
        guard.animator.play('Shot_and_Fall_Forward', { fadeDuration: 0.2, loopOnce: true });
        guard.dyingTimer = Math.max(2.2, guard.animator.getCurrentClipDuration() + 0.5);
      } else {
        guard.removed = true;
        this.group.remove(guard.group);
        // Break apart into physical tumbling gold-and-white armor chunks!
        this.spawnGuardBreakApartDebris(guard.pos);
      }

      // Bright sparks burst on destruction!
      for (let i = 0; i < 20; i++) {
        this.spawnParticle(
          new THREE.Vector3(guard.pos.x, 1.25, guard.pos.z),
          new THREE.Vector3((Math.random() - 0.5) * 10, 1.2 + Math.random() * 5.5, (Math.random() - 0.5) * 10),
          byFire && i % 2 === 0 ? 'fire' : i % 2 === 0 ? 'spark' : 'gold',
          0.48 + Math.random() * 0.25,
          1.15,
          0.08
        );
      }

      // Check if that dropped the Mission 1 Power Core shield!
      if (this.scenario === 'mission1' && guard.isCoreGuard && !this.isPowerCoreShielded()) {
        if (this.powerCoreShieldMesh) this.powerCoreShieldMesh.visible = false;
        this.callbacks.onToast('Power Core Shield Down! Destroy the Core!', 2.6);
      }

      // Drop 2 glowing cyan Keronoid crystals
      if (this.models) {
        for (let i = 0; i < 2; i++) {
          const km = this.models.keronoid.clone(true);
          km.scale.setScalar(0.52);
          const pos = new THREE.Vector3(
            guard.pos.x + (i === 0 ? -0.45 : 0.45),
            0.75,
            guard.pos.z + (Math.random() - 0.5) * 0.6
          );
          km.position.copy(pos);
          this.group.add(km);
          this.keronoids.push({
            mesh: km,
            pos,
            vel: new THREE.Vector3((Math.random() - 0.5) * 2.5, 0, (Math.random() - 0.5) * 2.5),
            phase: Math.random() * Math.PI * 2,
            active: true,
          });
        }
      }
    } else {
      this.audio.playHit();
      for (let i = 0; i < 6; i++) {
        this.spawnParticle(
          new THREE.Vector3(guard.pos.x, 1.35, guard.pos.z),
          new THREE.Vector3((Math.random() - 0.5) * 6, 1 + Math.random() * 3, (Math.random() - 0.5) * 6),
          byFire ? 'fire' : 'spark',
          0.28,
          0.85,
          0.1
        );
      }
    }
  }

  private damagePowerCore(amount: number): void {
    if (!this.powerCoreActive || this.escapeActive) return;
    if (this.isPowerCoreShielded()) {
      this.audio.playShield();
      this.callbacks.onToast('Shield Active! Destroy the Chamber Guards first!', 1.8);
      for (let i = 0; i < 8; i++) {
        this.spawnParticle(
          new THREE.Vector3(this.powerCorePos.x, 1.8, this.powerCorePos.z),
          new THREE.Vector3((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 7),
          'gold',
          0.3,
          0.95,
          0.1
        );
      }
      return;
    }

    this.powerCoreHp = Math.max(0, this.powerCoreHp - amount);
    this.audio.playHit();
    this.cameraShake = Math.max(this.cameraShake, 0.22);
    for (let i = 0; i < 10; i++) {
      this.spawnParticle(
        new THREE.Vector3(this.powerCorePos.x, 1.7 + (Math.random() - 0.5) * 1.4, this.powerCorePos.z),
        new THREE.Vector3((Math.random() - 0.5) * 9, 1 + Math.random() * 4, (Math.random() - 0.5) * 9),
        i % 2 === 0 ? 'gold' : 'spark',
        0.4,
        1.1,
        0.1
      );
    }

    if (this.powerCoreHp <= 0) {
      this.audio.playExplosion();
      this.cameraShake = 0.9;
      this.callbacks.onScoreDelta(500);
      if (this.powerCoreGroup) this.powerCoreGroup.visible = false;
      for (let i = 0; i < 36; i++) {
        this.spawnParticle(
          new THREE.Vector3(this.powerCorePos.x, 1.8, this.powerCorePos.z),
          new THREE.Vector3((Math.random() - 0.5) * 14, 1 + Math.random() * 8, (Math.random() - 0.5) * 14),
          i % 3 === 0 ? 'gold' : 'fire',
          0.7 + Math.random() * 0.4,
          1.7,
          0.1
        );
      }
      this.beginEscapeSequence();
    }
  }

  private beginEscapeSequence(): void {
    this.escapeActive = true;
    this.escapeTimeLeft = 60.0;
    this.escapeAlarmAccum = 0;
    this.escapeBlastAccum = 0;
    for (const a of this.escapeArrows) a.visible = true;
    this.audio.playAlarm();
    this.sendRadioTip('POWER CORE OVERLOADING! Follow the glowing floor arrows back to Foxtrot 1—you have 60 seconds!');
    this.callbacks.onToast('CORE OVERLOAD! ESCAPE TO FOXTROT 1!', 3.0);
    this.callbacks.onEscapeStarted();
  }

  private updateEscape(world: SpaceWorld, time: number, dt: number): void {
    if (!this.escapeActive) return;

    this.escapeTimeLeft = Math.max(0, this.escapeTimeLeft - dt);

    // Blaring alarms & flashing red emergency lighting
    this.escapeAlarmAccum += dt;
    if (this.escapeAlarmAccum >= 1.45) {
      this.escapeAlarmAccum = 0;
      this.audio.playAlarm();
    }

    const redFlash = Math.sin(time * 9.5) > 0;
    world.fxLightC.color.setHex(0xff2418);
    world.fxLightC.position.set(this.playerPos.x, 2.8, this.playerPos.z);
    world.fxLightC.intensity = redFlash ? 8.5 : 1.2;

    // Pulse glowing floor arrows in sequence pointing back to Foxtrot 1
    for (let i = 0; i < this.escapeArrows.length; i++) {
      const a = this.escapeArrows[i];
      const wave = 0.55 + 0.45 * Math.sin(time * 8.0 - i * 0.85);
      (a.material as THREE.MeshBasicMaterial).opacity = wave;
      a.scale.setScalar(0.92 + wave * 0.16);
    }

    // Periodic ship shake + corridor explosions & sparks along the escape route
    this.escapeBlastAccum += dt;
    if (this.escapeBlastAccum >= 1.25) {
      this.escapeBlastAccum = 0;
      this.cameraShake = Math.max(this.cameraShake, 0.34);
      const ang = Math.random() * Math.PI * 2;
      const dist = 4.5 + Math.random() * 5.5;
      const bx = this.playerPos.x + Math.cos(ang) * dist;
      const bz = this.playerPos.z + Math.sin(ang) * dist;
      for (let i = 0; i < 12; i++) {
        this.spawnParticle(
          new THREE.Vector3(bx, 1.4 + Math.random() * 1.4, bz),
          new THREE.Vector3((Math.random() - 0.5) * 9, 1 + Math.random() * 5, (Math.random() - 0.5) * 9),
          i % 2 === 0 ? 'fire' : 'spark',
          0.45,
          1.2,
          0.1
        );
      }
    }

    // Check if pilot reached Foxtrot 1 in South Airlock!
    if (this.playerPos.distanceTo(this.startAirlockPos) < 3.4) {
      this.escapeActive = false;
      this.callbacks.onEscapeSuccess();
      return;
    }

    // Time ran out -> retry from start of escape
    if (this.escapeTimeLeft <= 0) {
      this.escapeActive = false;
      this.callbacks.onEscapeTimeout();
    }
  }

  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);

      if (this.isWallAt(p.pos.x, p.pos.z, 0.12)) {
        p.active = false;
        p.mesh.visible = false;
        this.spawnParticle(p.pos, new THREE.Vector3(0, 1.5, 0), 'spark', 0.2, 0.75, 0.08);
        continue;
      }

      if (p.owner === 'player') {
        let hitSomething = false;
        for (const g of this.guards) {
          if (!g.alive) continue;
          const d = Math.hypot(p.pos.x - g.pos.x, p.pos.z - g.pos.z);
          if (d < 0.92) {
            this.damageGuard(g, p.damage, false);
            p.active = false;
            p.mesh.visible = false;
            hitSomething = true;
            break;
          }
        }
        if (!hitSomething && this.powerCoreActive && !this.escapeActive) {
          const dc = Math.hypot(p.pos.x - this.powerCorePos.x, p.pos.z - this.powerCorePos.z);
          if (dc < 1.85) {
            this.damagePowerCore(p.damage);
            p.active = false;
            p.mesh.visible = false;
          }
        }
      } else {
        // Pepe's Earth Rock Wall blocks incoming enemy shots!
        if (this.rockWallTimer > 0) {
          const dw = Math.hypot(p.pos.x - this.rockWallPos.x, p.pos.z - this.rockWallPos.z);
          if (dw < 1.35) {
            p.active = false;
            p.mesh.visible = false;
            this.audio.playHit();
            this.spawnParticle(p.pos, new THREE.Vector3(0, 2.2, 0), 'earth', 0.3, 0.9, 0.1);
            continue;
          }
        }
        const d = Math.hypot(p.pos.x - this.playerPos.x, p.pos.z - this.playerPos.z);
        if ((this.shieldActiveTimer > 0 || this.airDeflectTimer > 0) && d < 1.85) {
          p.active = false;
          p.mesh.visible = false;
          this.audio.playShield();
          const deflectColor = this.airDeflectTimer > 0 ? 'air' : 'cyan';
          for (let i = 0; i < 6; i++) {
            this.spawnParticle(
              p.pos,
              new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 6),
              deflectColor,
              0.28,
              0.85,
              0.1
            );
          }
        } else if (d < 0.72) {
          p.active = false;
          p.mesh.visible = false;
          this.cameraShake = 0.55;
          this.callbacks.onDamagePlayer(p.damage);
        }
      }
    }
  }

  private updatePickupsAndCore(time: number, dt: number): void {
    // Rotate Power Core & pulse its shield
    if (this.powerCoreGroup && this.powerCoreGroup.visible) {
      this.powerCoreGroup.children[0].rotation.y = time * 0.9;
      if (this.powerCoreShieldMesh) {
        this.powerCoreShieldMesh.visible = this.isPowerCoreShielded();
        this.powerCoreShieldMesh.rotation.y = -time * 1.1;
      }
    }

    // Collectible Ship Parts
    const totalParts = this.parts.length;
    for (const pt of this.parts) {
      if (pt.collected) continue;
      pt.mesh.children[0].rotation.y = time * 1.4;
      pt.mesh.children[0].position.y = 1.05 + Math.sin(time * 2.6) * 0.16;

      const d = Math.hypot(pt.pos.x - this.playerPos.x, pt.pos.z - this.playerPos.z);
      if (d < 1.65) {
        pt.collected = true;
        pt.mesh.visible = false;
        this.audio.playPartFound();
        this.callbacks.onScoreDelta(300);
        for (let i = 0; i < 16; i++) {
          this.spawnParticle(
            new THREE.Vector3(pt.pos.x, 1.1, pt.pos.z),
            new THREE.Vector3((Math.random() - 0.5) * 7, 1 + Math.random() * 4, (Math.random() - 0.5) * 7),
            i % 2 === 0 ? 'cyan' : 'gold',
            0.55,
            1.1,
            0.1
          );
        }

        const count = this.getPartsFoundCount();
        this.callbacks.onToast(`${pt.label} Recovered! (${count}/${totalParts})`, 2.5);
        if (this.scenario === 'mission1') {
          if (count >= totalParts) {
            this.powerCoreActive = true;
            this.sendRadioTip('Now take out the power core!');
            this.callbacks.onPowerCoreActivated?.();
          } else if (count === 1) {
            this.sendRadioTip(`Great grab! ${totalParts - count} more ship parts left before we hit the Power Core.`);
          } else if (count === 3) {
            this.sendRadioTip(`Three parts secured—only ${totalParts - count} left!`);
          }
        } else {
          if (count === 1) {
            this.sendRadioTip(`Nice! ${pt.label} secured. Follow the corridor beacons for the other two parts.`);
          } else if (count === 2) {
            this.sendRadioTip(`Two parts down—just one left! Grab the final part and we're ready to upgrade Foxtrot 1.`);
          } else if (count >= totalParts) {
            this.callbacks.onVictory();
          }
        }
      }
    }

    // Dropped Keronoids
    for (let i = this.keronoids.length - 1; i >= 0; i--) {
      const k = this.keronoids[i];
      if (!k.active) continue;
      k.vel.multiplyScalar(Math.exp(-4 * dt));
      k.pos.addScaledVector(k.vel, dt);
      k.phase += dt * 3.0;
      k.mesh.position.set(k.pos.x, 0.72 + Math.sin(k.phase) * 0.14, k.pos.z);
      k.mesh.rotation.y += dt * 2.2;

      const d = Math.hypot(k.pos.x - this.playerPos.x, k.pos.z - this.playerPos.z);
      if (d < 4.5) {
        const pullX = (this.playerPos.x - k.pos.x) / Math.max(d, 0.01);
        const pullZ = (this.playerPos.z - k.pos.z) / Math.max(d, 0.01);
        k.pos.x += pullX * 9.5 * dt;
        k.pos.z += pullZ * 9.5 * dt;
      }
      if (d < 1.1) {
        k.active = false;
        this.group.remove(k.mesh);
        this.keronoids.splice(i, 1);
        this.audio.playKeronoid();
        this.callbacks.onKeronoidCollected(1);
      }
    }
  }

  private updateFollowCamera(world: SpaceWorld, time: number, dt: number): void {
    // Smoothly lagged camera yaw following playerYaw for weighty over-the-shoulder feel
    let yawDiff = this.playerYaw - this.camYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.camYaw += yawDiff * (1 - Math.exp(-8.8 * dt));

    // Gentle running sway & vertical stride bob
    const moveMag = Math.hypot(this.playerVel.x, this.playerVel.z);
    const runFactor = THREE.MathUtils.clamp(moveMag / 5.5, 0, 1);
    if (runFactor > 0.05) {
      this.camRunBobPhase += dt * (7.2 + runFactor * 3.8);
    }

    // Aiming push-in when firing or holding aim
    const aiming = this.aimPoseTimer > 0.05 || this.isAimingInput;
    this.camAimBlend = THREE.MathUtils.lerp(
      this.camAimBlend,
      aiming ? 1 : 0,
      1 - Math.exp(-9.5 * dt)
    );

    // Decay recoil pitch kick smoothly
    this.recoilPitch = THREE.MathUtils.lerp(this.recoilPitch, 0, 1 - Math.exp(-14 * dt));

    // Subtle camera roll from turn rate + running sway
    const turnRate = (this.playerYaw - this.lastPlayerYaw) / Math.max(dt, 0.001);
    this.lastPlayerYaw = this.playerYaw;
    const targetRoll =
      THREE.MathUtils.clamp(-turnRate * 0.014, -0.038, 0.038) +
      Math.sin(this.camRunBobPhase) * 0.009 * runFactor;
    this.camRoll = THREE.MathUtils.lerp(this.camRoll, targetRoll, 1 - Math.exp(-8.5 * dt));

    // Natural over-the-shoulder lens (64° desktop / 72° portrait), tightening slightly when aiming
    const baseFov = window.innerWidth < window.innerHeight ? 72 : 64;
    const targetFov = THREE.MathUtils.lerp(baseFov, baseFov - 7.5, this.camAimBlend);
    if (Math.abs(world.camera.fov - targetFov) > 0.05) {
      world.camera.fov = THREE.MathUtils.lerp(world.camera.fov, targetFov, 1 - Math.exp(-10 * dt));
      world.camera.updateProjectionMatrix();
    }

    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);

    // Over-the-shoulder offsets matching ref 16: ~1.18m behind, shoulder height (1.46m), level with horizon,
    // offset right (0.50m) so pilot fills the left third from waist up and hallway stretches down the center
    const backDist = THREE.MathUtils.lerp(1.85, 1.45, this.camAimBlend);
    const rightOff = THREE.MathUtils.lerp(0.95, 0.85, this.camAimBlend);
    const shoulderY = THREE.MathUtils.lerp(1.78, 1.74, this.camAimBlend);

    const swayRight = Math.sin(this.camRunBobPhase) * 0.032 * runFactor;
    const bobUp = Math.abs(Math.cos(this.camRunBobPhase)) * 0.028 * runFactor;

    const anchorX = this.playerPos.x;
    const anchorZ = this.playerPos.z;
    const desiredX = anchorX - fwdX * backDist + rightX * (rightOff + swayRight);
    const desiredZ = anchorZ - fwdZ * backDist + rightZ * (rightOff + swayRight);
    const desiredY = shoulderY + bobUp - this.camPitch * 0.35;

    // Wall collision: check pilot -> camera segment against walls & closed blast doors; slide closer if blocked
    const rayDx = desiredX - anchorX;
    const rayDz = desiredZ - anchorZ;
    const rayLen = Math.hypot(rayDx, rayDz);
    let safeFrac = 1.0;
    const steps = Math.max(6, Math.ceil(rayLen / 0.08));
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      const sx = anchorX + rayDx * f;
      const sz = anchorZ + rayDz * f;
      if (this.isWallAt(sx, sz, 0.28, true)) {
        safeFrac = Math.max(0.22, (i - 1) / steps);
        break;
      }
    }

    this.tmpCamPos.set(
      anchorX + rayDx * safeFrac,
      THREE.MathUtils.clamp(desiredY, 1.24, WALL_H - 0.42),
      anchorZ + rayDz * safeFrac
    );

    // Firing & hit camera shake
    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 3.8);
      const s = this.cameraShake * 0.12;
      this.tmpCamPos.x += (Math.random() - 0.5) * s;
      this.tmpCamPos.y += (Math.random() - 0.5) * s;
      this.tmpCamPos.z += (Math.random() - 0.5) * s * 0.5;
    }

    world.camera.position.lerp(this.tmpCamPos, 1 - Math.exp(-14.0 * dt));

    // Look straight down the hallway center, level with the horizon (shoulder height)
    const lookDist = 14.0;
    const lookPitchY = Math.sin(this.camPitch + this.recoilPitch) * lookDist;
    this.tmpCamLook.set(
      this.playerPos.x + fwdX * lookDist + rightX * (rightOff * 0.85),
      shoulderY - 0.02 + lookPitchY,
      this.playerPos.z + fwdZ * lookDist + rightZ * (rightOff * 0.85)
    );
    world.camera.lookAt(this.tmpCamLook);
    world.camera.rotateZ(this.camRoll);

    // Dynamic corridor/muzzle flash light
    if (this.muzzleFlashTimer > 0) {
      world.fxLightA.color.setHex(0x88e8ff);
      world.fxLightA.position.copy(this.muzzleFlashPos);
      world.fxLightA.intensity = 8.0;
    } else {
      world.fxLightA.color.setHex(0xffe6b2);
      world.fxLightA.position.set(
        this.playerPos.x + fwdX * 2.4,
        2.95,
        this.playerPos.z + fwdZ * 2.4
      );
      const subtleFlicker = 2.6 + Math.sin(time * 5.2) * 0.14;
      world.fxLightA.intensity = THREE.MathUtils.lerp(world.fxLightA.intensity, subtleFlicker, 1 - Math.exp(-12 * dt));
    }
  }

  private updateFlickerAndAmbientFx(world: SpaceWorld, time: number, dt: number): void {
    for (let i = 0; i < this.lightStrips.length; i++) {
      const ls = this.lightStrips[i];
      if (this.escapeActive) {
        const redOn = Math.sin(time * 9.5 + ls.phase * 0.2) > -0.1;
        ls.mat.color.setHex(redOn ? 0xff281c : 0x380806).multiplyScalar(redOn ? 2.2 : 0.45);
      } else if (ls.flickers) {
        const wave = Math.sin(time * 13.0 + ls.phase) * Math.sin(time * 31.0 + ls.phase * 1.7);
        const on = wave > -0.58;
        ls.mat.color.setHex(on ? 0xffd078 : 0x2a2218).multiplyScalar(on ? 2.3 : 0.35);
      }
    }

    // Gently billow corridor light haze / smoke planes
    for (const h of this.hazePlanes) {
      h.mesh.position.x = h.baseX + Math.sin(time * 0.45 + h.phase) * 0.35;
      h.mesh.position.y = h.baseY + Math.cos(time * 0.35 + h.phase) * 0.18;
    }

    if (!this.escapeActive) {
      // Warm overhead corridor pool ahead of the player so distant enemies & shiny floor gleam
      const fwdX = -Math.sin(this.playerYaw);
      const fwdZ = -Math.cos(this.playerYaw);
      world.fxLightC.color.setHex(0xffc966);
      world.fxLightC.position.set(
        this.playerPos.x + fwdX * 8.5,
        3.15,
        this.playerPos.z + fwdZ * 8.5
      );
      world.fxLightC.intensity = 2.8;
    }

    // Continuous drifting orange sparks floating in the corridor air (matches both reference images!)
    this.ambientSparkAccum += dt;
    if (this.ambientSparkAccum >= 0.085) {
      this.ambientSparkAccum = 0;
      const fwdX = -Math.sin(this.playerYaw);
      const fwdZ = -Math.cos(this.playerYaw);
      const rightX = Math.cos(this.playerYaw);
      const rightZ = -Math.sin(this.playerYaw);
      const ahead = 2.0 + Math.random() * 11.5;
      const lat = (Math.random() - 0.5) * 3.8;
      const sx = this.playerPos.x + fwdX * ahead + rightX * lat;
      const sz = this.playerPos.z + fwdZ * ahead + rightZ * lat;
      if (!this.isWallAt(sx, sz, 0.2)) {
        this.spawnParticle(
          new THREE.Vector3(sx, 0.45 + Math.random() * 2.9, sz),
          new THREE.Vector3(
            (Math.random() - 0.5) * 0.65,
            -0.25 + (Math.random() - 0.35) * 0.55,
            (Math.random() - 0.5) * 0.65
          ),
          Math.random() > 0.3 ? 'ember' : 'spark',
          1.15 + Math.random() * 0.9,
          0.20 + Math.random() * 0.14,
          0.03
        );
      }
    }

    this.ambientFxAccum += dt;
    if (this.ambientFxAccum >= 0.16) {
      this.ambientFxAccum = 0;
      if (this.steamVents.length > 0) {
        const v = this.steamVents[Math.floor(Math.random() * this.steamVents.length)];
        if (v.distanceTo(this.playerPos) < 22) {
          this.spawnParticle(
            v,
            new THREE.Vector3((Math.random() - 0.5) * 0.7, 0.9 + Math.random() * 0.7, (Math.random() - 0.5) * 0.7),
            'steam',
            1.35,
            1.0,
            2.6
          );
        }
      }
      if (this.sparkNodes.length > 0 && Math.random() < 0.55) {
        const sp = this.sparkNodes[Math.floor(Math.random() * this.sparkNodes.length)];
        if (sp.distanceTo(this.playerPos) < 22) {
          for (let i = 0; i < 3; i++) {
            this.spawnParticle(
              sp,
              new THREE.Vector3((Math.random() - 0.5) * 3.2, -1.0 - Math.random() * 2.2, (Math.random() - 0.5) * 3.2),
              'ember',
              0.42,
              0.42,
              0.06
            );
          }
        }
      }
    }
  }

  private hasLineOfSight(x0: number, z0: number, x1: number, z1: number): boolean {
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(2, Math.ceil(dist / 0.85));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = x0 + (x1 - x0) * t;
      const sz = z0 + (z1 - z0) * t;
      if (this.isWallAt(sx, sz, 0.12)) return false;
    }
    return true;
  }

  private spawnProjectile(
    owner: 'player' | 'enemy',
    origin: THREE.Vector3,
    vel: THREE.Vector3,
    damage: number
  ): void {
    for (const p of this.projectiles) {
      if (p.active) continue;
      p.active = true;
      p.owner = owner;
      p.pos.copy(origin);
      p.vel.copy(vel);
      p.damage = damage;
      p.life = 1.6;
      p.mesh.geometry = owner === 'player' ? this.playerBoltGeo : this.enemyBoltGeo;
      p.mesh.material = owner === 'player' ? this.playerBoltMat : this.enemyBoltMat;
      p.mesh.position.copy(origin);
      p.mesh.lookAt(origin.x + vel.x, origin.y + vel.y, origin.z + vel.z);
      p.mesh.visible = true;
      return;
    }
  }

  private spawnParticle(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    matKey: keyof typeof this.particleMats,
    life: number,
    startScale: number,
    endScale: number
  ): void {
    for (const pt of this.particles) {
      if (pt.active) continue;
      pt.active = true;
      pt.mesh.material = this.particleMats[matKey];
      pt.mesh.position.copy(pos);
      pt.vel.copy(vel);
      pt.life = life;
      pt.maxLife = life;
      pt.startScale = startScale;
      pt.endScale = endScale;
      pt.mesh.scale.setScalar(startScale);
      pt.mesh.visible = true;
      return;
    }
  }

  private updateParticles(dt: number): void {
    for (const pt of this.particles) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        pt.mesh.visible = false;
        continue;
      }
      pt.mesh.position.addScaledVector(pt.vel, dt);
      const t = 1 - pt.life / pt.maxLife;
      const sc = THREE.MathUtils.lerp(pt.startScale, pt.endScale, t);
      pt.mesh.scale.setScalar(Math.max(0.01, sc));
    }
  }
}
