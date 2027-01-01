import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadState, saveState, registerAutoSave } from '@pillowfort/web-kit/platform';
import { applyRealisticSpaceStyle, createShieldRippleMaterial } from './celStyle';
import { SpaceWorld } from './world';
import { GameAudio } from './audio';
import { GameHud } from './hud';
import { MissionControlScene } from './missionControlScene';
import { BoardingScene } from './boardingScene';
import { MarketFlowController } from './marketFlow';
import {
  BRIEFING_IMAGES,
  LEVEL_BRIEFINGS,
  MOTION_COMIC_BEATS,
  OPENING_NARRATION_BEATS,
  getInitialBriefingBeats,
  getMission1BriefingBeats,
} from './briefings';
import {
  cloneModelAsset,
  createFoxtrotExhaustAttachment,
  loadAllCustomModels,
} from './customModels';
import type {
  GameMode,
  GameScreen,
  GameStateSnapshot,
  LevelBriefingConfig,
  MissionOutcome,
  MotionComicBeat,
  PepeElement,
  PilotId,
  ProgressSaveData,
  ProgressionStep,
  TraderId,
  TurretMarkerData,
} from './types';

interface HeliosScout {
  group: THREE.Group;
  eyeMesh: THREE.Mesh | null;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  homePos: THREE.Vector3;
  orbitRadius: number;
  orbitSpeed: number;
  orbitPhase: number;
  hp: number;
  maxHp: number;
  fireCooldown: number;
  telegraphTimer: number;
  hitFlash: number;
  alive: boolean;
}

interface BossTurret {
  id: number;
  node: THREE.Object3D;
  worldPos: THREE.Vector3;
  hp: number;
  maxHp: number;
  fireCooldown: number;
  hitFlash: number;
  alive: boolean;
}

interface Projectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  owner: 'player' | 'enemy' | 'blast';
  life: number;
  damage: number;
  homingTarget: HeliosScout | null;
  homingTurret: BossTurret | null;
  active: boolean;
}

interface Pickup {
  mesh: THREE.Object3D;
  kind: 'keronoid' | 'part' | 'energy';
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  phase: number;
  active: boolean;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  active: boolean;
}

const ARENA_RADIUS = 105;
const ARENA_Y_LIMIT = 34;
const SCOUT_COUNT = 6;
const MAX_LIVES = 2;
const MAX_HEALTH = 100;
const MAX_ENERGY = 3;
const FIXED_DT = 1 / 60;

export class CombatLoopGame {
  readonly world: SpaceWorld;
  readonly audio: GameAudio;
  readonly hud: GameHud;
  readonly missionControl: MissionControlScene;
  readonly boarding: BoardingScene;

  private gltfLoader = new GLTFLoader();
  private texLoader = new THREE.TextureLoader();
  private training1Group = new THREE.Group();
  private foxtrotGroup = new THREE.Group();
  private foxtrotModel: THREE.Object3D | null = null;
  private flameOuter: THREE.Object3D | null = null;
  private flameInner: THREE.Object3D | null = null;
  private shieldShell: THREE.Mesh | null = null;
  private shieldMat: THREE.ShaderMaterial;

  private scoutTemplate: THREE.Object3D | null = null;
  private keronoidTemplate: THREE.Object3D | null = null;
  private energyTemplate: THREE.Object3D | null = null;
  private shipPartTemplate: THREE.Object3D | null = null;
  private distantMothership: THREE.Object3D | null = null;
  private extraTextures: THREE.Texture[] = [];

  private scouts: HeliosScout[] = [];
  private projectiles: Projectile[] = [];
  private pickups: Pickup[] = [];
  private particles: Particle[] = [];

  // Shared pooled geometries/materials for HDR glowing VFX & projectiles (zero runtime allocations!)
  private playerLaserGeo = new THREE.CapsuleGeometry(0.13, 2.35, 4, 8);
  private playerLaserMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ff8c1a').multiplyScalar(2.6),
    toneMapped: false,
  });
  private enemyOrbGeo = new THREE.CapsuleGeometry(0.22, 1.45, 6, 10);
  private enemyOrbMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ff1e26').multiplyScalar(2.7),
    toneMapped: false,
  });
  private blastGeo = new THREE.OctahedronGeometry(0.88, 1);
  private blastMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#32d4ff').multiplyScalar(2.8),
    toneMapped: false,
  });
  private particleGeo = new THREE.SphereGeometry(0.28, 10, 8);
  private debrisGeo = new THREE.DodecahedronGeometry(0.32, 0);
  private particleMats: Record<string, THREE.Material> = {
    flame: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff7a18').multiplyScalar(2.1),
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    }),
    fireballCore: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffd250').multiplyScalar(2.6),
      transparent: true,
      opacity: 0.96,
      toneMapped: false,
    }),
    fireballOrange: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff5e12').multiplyScalar(2.2),
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
    }),
    fireballRed: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#d82a0e').multiplyScalar(1.75),
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
    }),
    debrisDark: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#383e46'),
      roughness: 0.5,
      metalness: 0.65,
    }),
    debrisGold: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e8b84a'),
      emissive: new THREE.Color('#ff7a18'),
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.82,
    }),
    spark: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffda62').multiplyScalar(2.2),
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
    }),
    cyan: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38d8ff').multiplyScalar(2.2),
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
    }),
    magenta: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#44c8ff').multiplyScalar(2.2),
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
    }),
    red: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff2828').multiplyScalar(2.2),
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
    }),
    air: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#eefaff').multiplyScalar(2.2),
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
    }),
    earth: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#7c8e42').multiplyScalar(1.8),
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    }),
  };

  readonly market: MarketFlowController;

  // Simulation state
  private screen: GameScreen = 'title';
  private mode: GameMode = 'training1';
  private outcome: MissionOutcome = 'none';
  private selectedPilot: PilotId = 'asher';
  private pepeElement: PepeElement = 'fire';
  private pepeElementSelectActive = false;
  private pendingPepeSelectCallback: (() => void) | null = null;
  private playerCount: 1 | 2 = 1;
  private missionNumber = 0;
  private pepePowerCooldown = 0;
  private pepePowerCooldownMax = 8;
  private pepePowerActiveTimer = 0;
  private spaceAirDeflectTimer = 0;
  private spaceEarthShieldTimer = 0;
  private spaceRockShieldGroup: THREE.Group | null = null;
  private spacePepeGlowMesh: THREE.Mesh | null = null;
  private mission1Completed = false;
  private defeatedRingShips = 0;
  private activeComicBeats: MotionComicBeat[] = MOTION_COMIC_BEATS;
  private dialogueIndex = 0;
  private mission1Unlocked = false;
  private currentScoutTotal = SCOUT_COUNT;

  // Mission 1 Boss Warship & Final Cutscene state
  private bossGroup = new THREE.Group();
  private bossModel: THREE.Object3D | null = null;
  private bossTurrets: BossTurret[] = [];
  private bossActive = false;
  private bossArrivalProgress = 0;
  private dockingBayOpen = false;
  private dockingBayObj: THREE.Object3D | null = null;
  private bayDoorL: THREE.Object3D | null = null;
  private bayDoorR: THREE.Object3D | null = null;
  private bossDockBeacon: THREE.Group | null = null;
  private lockedTurret: BossTurret | null = null;
  private outroTimer = 0;
  private outroBlastStage = 0;
  private outroRadioFired = false;
  private outroBigBoomMesh: THREE.Mesh | null = null;

  private paused = false;
  private briefingActive = false;
  private userPaused = false;
  private currentObjective = '';
  private pendingObjectiveBanner: { short: string; banner: string; kicker?: string } | null = null;
  private motionComicIndex = 0;
  private narrationIndex = 0;
  private narrationTimer = 0;
  private cutsceneFadeTimer = 0;
  private cutsceneFadingOut = false;
  private simTime = 0;
  private elapsedSeconds = 0;
  private score = 0;
  private lives = MAX_LIVES;
  private health = MAX_HEALTH;
  private keronoids = 0;
  private shipParts = 0;
  private energyCrystals = 0;
  private energyRespawnTimer = 0;
  private t1CoachStage = 0;
  private savedProgress: ProgressSaveData | null = null;
  private currentSaveStep: ProgressionStep | null = null;
  private readonly saveStorageKey = 'combat_loop_progress_v1';

  // Player flight state
  private playerPos = new THREE.Vector3(0, 0, 26);
  private playerVel = new THREE.Vector3(0, 0, -14);
  private playerYaw = 0;
  private playerPitch = 0;
  private playerBank = 0;
  private camYaw = 0;
  private camPitch = 0;
  private camLookCurrent = new THREE.Vector3(2.4, 1.45, 4);
  private asteroidCrashCooldown = 0;
  private fireCooldown = 0;
  private shieldActiveTimer = 0;
  private shieldCooldownTimer = 0;
  private invulnTimer = 0;
  private cameraShake = 0;
  private flameTrailAccum = 0;

  // Input state
  private keys = new Set<string>();
  private mouseDown = false;

  // Reusable scratch vectors
  private tmpForward = new THREE.Vector3();
  private tmpRight = new THREE.Vector3();
  private tmpUp = new THREE.Vector3();
  private tmpVec = new THREE.Vector3();
  private tmpVec2 = new THREE.Vector3();
  private tmpCamPos = new THREE.Vector3();
  private tmpCamLook = new THREE.Vector3();
  private tmpRaycaster = new THREE.Raycaster();
  private tmpQuat = new THREE.Quaternion();
  private tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  private lockedScout: HeliosScout | null = null;
  private crystalHaloRingGeo = new THREE.TorusGeometry(1.75, 0.08, 8, 32);
  private crystalHaloRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#2cd4ff').multiplyScalar(2.2),
    transparent: true,
    opacity: 0.82,
    toneMapped: false,
  });
  private crystalAuraGeo = new THREE.SphereGeometry(1.15, 16, 12);
  private crystalAuraMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#28bfff').multiplyScalar(1.8),
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  constructor(canvas: HTMLCanvasElement) {
    this.world = new SpaceWorld(canvas);
    this.audio = new GameAudio();
    this.shieldMat = createShieldRippleMaterial();
    this.missionControl = new MissionControlScene();
    this.boarding = new BoardingScene(this.audio, {
      onRadioTip: (msg) => this.hud.showRadioMessage(msg, 5.4),
      onToast: (text, dur) => this.hud.showToast(text, dur),
      onKeronoidCollected: (amount) => {
        this.keronoids += amount;
        this.score += amount * 50;
      },
      onScoreDelta: (delta) => {
        this.score += delta;
      },
      onDamagePlayer: (amount) => this.damagePlayer(amount),
      onCrashPlayer: () => this.handlePlayerCrash(),
      onHealPlayer: (amount) => this.healPlayer(amount),
      onVictory: () => this.triggerBoardingVictory(),
      onPowerCoreActivated: () => {
        this.setObjective('Destroy the power core', 'NEW OBJECTIVE: DESTROY THE POWER CORE');
      },
      onEscapeStarted: () => {
        this.mode = 'mission1_escape';
        this.setObjective('Escape back to Foxtrot 1', 'ESCAPE! 1:00', 'CORE OVERLOAD');
        this.saveProgressStep('mission1_escape');
      },
      onEscapeSuccess: () => this.startMission1Outro(),
      onEscapeTimeout: () => {
        this.screen = 'gameover';
        this.outcome = 'defeat';
        this.audio.playExplosion();
      },
    });

    this.hud = new GameHud({
      onStart: () => this.startOpeningNarration(),
      onContinueSaved: () => this.continueSavedProgress(),
      onDismissBriefing: () => this.dismissBriefing(),
      onTogglePause: () => this.toggleUserPause(),
      onRestart: () => {
        if (this.mode === 'mission1_space') this.startMission1Space();
        else this.restart();
      },
      onDockStarCommand: () => this.goToMissionControl(),
      onAdvanceDialogue: () => this.advanceDialogue(false),
      onSkipCutscene: () => this.skipCutscene(),
      onSelectPilot: (pilot) => this.selectPilot(pilot),
      onSelectPepeElement: (element) => this.selectPepeElement(element),
      onUsePepePower: () => this.usePepePower(),
      onTogglePlayerCount: () => this.setPlayerCount(this.playerCount === 1 ? 2 : 1),
      onRetryBoarding: () => {
        if (this.mode === 'mission1_boarding') this.startMission1Boarding();
        else this.startTraining2(this.selectedPilot);
      },
      onStartMission1: () => this.startMission1(),
      onOpenHangar: () => this.openHangar(false),
      onRetryEscape: () => this.retryMission1Escape(),
      onToggleMute: () => this.audio.toggleMute(),
      onTouchShoot: (sx, sy) => this.handleTouchShoot(sx, sy),
      onTouchBlast: () => {
        if (this.isFootMode()) this.boarding.tryShoot();
        else this.tryFireLockonBlast();
      },
      onTouchShield: () => {
        if (this.isFootMode()) this.boarding.tryActivateShield();
        else this.tryActivateShield();
      },
    });

    this.market = new MarketFlowController({
      getKodaks: () => this.keronoids,
      setKodaks: (val) => {
        this.keronoids = Math.max(0, Math.round(val));
      },
      playUiClick: () => this.audio.playUiClick(),
      playVictory: () => this.audio.playVictory(),
      playRadio: () => this.audio.playRadio(),
      onUpgradeInstalled: (upgradeId) => {
        if (upgradeId === 'reinforced_shield') {
          this.health = MAX_HEALTH;
        }
        this.saveProgressStep('hangar');
      },
      onReplayMission1: () => this.startMission1(),
      onContinueToNextMission: () => this.showThanksScreen(),
      onReturnToTitle: () => this.completeMission1ToTitle(),
      onStateChanged: () => {
        const sub = this.market.getSubScreen();
        this.saveProgressStep(sub === 'mission_complete' ? 'market_complete' : 'hangar');
      },
    });

    this.playerLaserGeo.rotateX(Math.PI / 2);
    this.enemyOrbGeo.rotateX(Math.PI / 2);
    this.world.scene.add(this.training1Group);
    this.world.scene.add(this.missionControl.group);
    this.world.scene.add(this.boarding.group);
    this.bossGroup.visible = false;
    this.training1Group.add(this.bossGroup);
    this.bindInputListeners(canvas);
  }

  async init(): Promise<void> {
    const [
      ,
      customBundle,
      propsGltf,
      crewGltf,
      partsGltf,
      wallTex,
      floorTex,
      consoleTex,
    ] = await Promise.all([
      this.world.loadSkybox('assets/textures/nebula_skybox.png'),
      loadAllCustomModels(this.gltfLoader),
      this.gltfLoader.loadAsync('assets/models/props.glb'),
      this.gltfLoader.loadAsync('assets/models/crew.glb'),
      this.gltfLoader.loadAsync('assets/models/boarding_parts.glb'),
      this.texLoader.loadAsync('assets/textures/helios_wall_panel.png'),
      this.texLoader.loadAsync('assets/textures/helios_floor_grate.png'),
      this.texLoader.loadAsync('assets/textures/command_console.png'),
      this.audio.loadAll(),
    ]);

    if (customBundle.failures.length > 0) {
      console.warn(
        '[Models] Using scaled placeholders for unavailable remote v2 GLBs:',
        customBundle.failures.map((f) => `${f.id} (${f.reason})`).join(', ')
      );
    }

    const {
      asher,
      ashlyn,
      asherArmor,
      ashlynArmor,
      commander,
      pepe,
      heliosGuard,
      foxtrot,
      heliosScout,
      heliosMothership,
    } = customBundle.models;

    wallTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.colorSpace = THREE.SRGBColorSpace;
    consoleTex.colorSpace = THREE.SRGBColorSpace;
    this.extraTextures.push(wallTex, floorTex, consoleTex);

    // 1. Setup Foxtrot 1 (player's ship in all flight levels & docking)
    if (!foxtrot.isCustom) {
      applyRealisticSpaceStyle(foxtrot.scene, { preset: 'foxtrot' });
      this.centerObjectOrigin(foxtrot.scene);
      foxtrot.scene.scale.setScalar(0.95);
    }
    this.foxtrotModel = cloneModelAsset(foxtrot);
    this.flameOuter = null;
    this.flameInner = null;
    this.foxtrotModel.traverse((obj) => {
      if (obj.name === 'FlameExhaustOuter') this.flameOuter = obj;
      if (obj.name === 'FlameExhaustInner') this.flameInner = obj;
    });
    this.foxtrotGroup.add(this.foxtrotModel);

    // Attach engine flame exhaust if the custom Foxtrot 1 GLB doesn't have built-in flame meshes
    if (!this.flameOuter || !this.flameInner) {
      this.foxtrotModel.updateMatrixWorld(true);
      const foxBox = new THREE.Box3().setFromObject(this.foxtrotModel);
      const rearZ = Math.max(1.2, foxBox.max.z * 0.88);
      const exhaust = createFoxtrotExhaustAttachment(rearZ);
      this.flameOuter = exhaust.flameOuter;
      this.flameInner = exhaust.flameInner;
      this.foxtrotGroup.add(exhaust.group);
    }

    // Hull-hugging Shield Pulse distortion ripple shell around Foxtrot 1
    const shieldGeo = new THREE.SphereGeometry(2.65, 24, 18);
    shieldGeo.scale(0.98, 0.55, 1.32);
    this.shieldShell = new THREE.Mesh(shieldGeo, this.shieldMat);
    this.shieldShell.visible = true;
    this.foxtrotGroup.add(this.shieldShell);

    // Pepe's Space Earth Rock Shield (orbiting rock barrier around Foxtrot 1)
    const rockShield = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#7a6846',
      emissive: '#4d6428',
      emissiveIntensity: 0.45,
      roughness: 0.85,
      metalness: 0.14,
    });
    const rockGeo = new THREE.DodecahedronGeometry(0.55, 0);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const chunk = new THREE.Mesh(rockGeo, rockMat);
      chunk.position.set(Math.cos(ang) * 2.85, Math.sin(ang * 2) * 0.42, Math.sin(ang) * 3.05);
      chunk.scale.set(0.9, 0.65, 1.15);
      rockShield.add(chunk);
    }
    rockShield.visible = false;
    this.spaceRockShieldGroup = rockShield;
    this.foxtrotGroup.add(rockShield);

    // Pepe's Elemental Glow Aura around Foxtrot 1 cockpit when Pepe activates a power in space
    const pepeGlowGeo = new THREE.SphereGeometry(1.15, 16, 12);
    pepeGlowGeo.scale(0.95, 0.65, 1.15);
    const pepeGlowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff7a18').multiplyScalar(1.35),
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.spacePepeGlowMesh = new THREE.Mesh(pepeGlowGeo, pepeGlowMat);
    this.spacePepeGlowMesh.position.set(0, 0.35, -0.2);
    this.spacePepeGlowMesh.visible = false;
    this.foxtrotGroup.add(this.spacePepeGlowMesh);

    this.training1Group.add(this.foxtrotGroup);

    // 2. Setup Helios Scout template (from v2 helios-scout.glb)
    this.scoutTemplate = cloneModelAsset(heliosScout);
    if (!heliosScout.isCustom) {
      applyRealisticSpaceStyle(this.scoutTemplate, { preset: 'helios' });
    }

    // 2b. Setup Helios Boss Warship (Mission 1) + Distant Helios Mothership hanging in the nebula
    this.bossModel = cloneModelAsset(heliosMothership);
    if (!heliosMothership.isCustom) {
      applyRealisticSpaceStyle(this.bossModel, { preset: 'helios' });
    }
    this.bossModel.scale.setScalar(1.35);
    this.bossGroup.add(this.bossModel);
    this.setupBossSubnodes();

    this.distantMothership = cloneModelAsset(heliosMothership);
    if (!heliosMothership.isCustom) {
      applyRealisticSpaceStyle(this.distantMothership, { preset: 'helios' });
    }
    this.distantMothership.scale.setScalar(3.6);
    this.distantMothership.position.set(34, 24, -235);
    this.distantMothership.rotation.set(0.06, Math.PI * 0.72, -0.05);
    this.training1Group.add(this.distantMothership);

    // Huge golden explosion sphere for Mission 1 Final Cutscene
    const boomGeo = new THREE.SphereGeometry(1, 20, 14);
    const boomMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffca38').multiplyScalar(2.6),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.outroBigBoomMesh = new THREE.Mesh(boomGeo, boomMat);
    this.outroBigBoomMesh.visible = false;
    this.training1Group.add(this.outroBigBoomMesh);

    // 3. Extract props from props.glb
    const asteroidTemplates: THREE.Object3D[] = [];
    const propChildren = [...propsGltf.scene.children];
    for (const child of propChildren) {
      propsGltf.scene.remove(child);
      child.position.set(0, 0, 0);
      if (child.name.startsWith('Asteroid_')) {
        applyRealisticSpaceStyle(child, { preset: 'asteroid' });
        this.centerObjectOrigin(child);
        asteroidTemplates.push(child);
      } else if (child.name === 'KeronoidCrystal') {
        applyRealisticSpaceStyle(child, { preset: 'crystal' });
        this.centerObjectOrigin(child);
        this.keronoidTemplate = child;
      } else if (child.name === 'EnergyCrystal') {
        applyRealisticSpaceStyle(child, { preset: 'blue_crystal' });
        this.centerObjectOrigin(child);
        child.scale.setScalar(1.45);
        this.energyTemplate = child;
      } else if (child.name === 'ShipPart') {
        applyRealisticSpaceStyle(child, { preset: 'salvage' });
        this.centerObjectOrigin(child);
        this.shipPartTemplate = child;
      }
    }

    // 4. Extract 5 boarding parts + PowerCore from boarding_parts.glb
    let partEngine: THREE.Object3D = new THREE.Group();
    let partCannon: THREE.Object3D = new THREE.Group();
    let partShield: THREE.Object3D = new THREE.Group();
    let partThruster: THREE.Object3D = new THREE.Group();
    let partCoreCell: THREE.Object3D = new THREE.Group();
    let powerCore: THREE.Object3D = new THREE.Group();
    for (const child of [...partsGltf.scene.children]) {
      partsGltf.scene.remove(child);
      child.position.set(0, 0, 0);
      if (child.name === 'Part_Engine') partEngine = child;
      else if (child.name === 'Part_Cannon') partCannon = child;
      else if (child.name === 'Part_ShieldGen') partShield = child;
      else if (child.name === 'Part_Thruster') partThruster = child;
      else if (child.name === 'Part_CoreCell') partCoreCell = child;
      else if (child.name === 'PowerCore') powerCore = child;
    }

    if (!heliosGuard.isCustom) {
      /* custom rigged robot keeps its own textures: the ship bump-map style breaks skinned meshes on some GPUs */
    }

    // 5. Build Mission Control (navy flight suits) & Boarding (black boarding armor) 3D worlds
    this.missionControl.build({
      asher,
      ashlyn,
      commander,
      crew: crewGltf.scene,
      pepe,
      foxtrot,
      floorTex,
      consoleTex,
    });

    this.boarding.build({
      asher: asherArmor,
      ashlyn: ashlynArmor,
      pepe,
      heliosGuard,
      foxtrot,
      partEngine,
      partCannon,
      partShield,
      partThruster,
      partCoreCell,
      powerCore,
      keronoid: this.keronoidTemplate ?? new THREE.Group(),
      wallTex,
      floorTex,
    });

    this.world.populateAsteroids(asteroidTemplates);
    this.initPools();

    for (const pUrl of [
      'assets/portraits/commander.png',
      'assets/portraits/asher.png',
      'assets/portraits/ashlyn.png',
      'assets/portraits/pepe.png',
      'assets/portraits/pepe_fire.png',
      'assets/portraits/pepe_water.png',
      'assets/portraits/pepe_air.png',
      'assets/portraits/pepe_earth.png',
      'assets/cutscene/00_Title_screen.jpg',
      'assets/cutscene/30_Opening_-_Helios_awakens.jpg',
      'assets/cutscene/31_Opening_-_Exodus_from_Earth.jpg',
      'assets/cutscene/32_Opening_-_The_chase.jpg',
      'assets/cutscene/33_Opening_-_Peace_with_the_aliens.jpg',
      'assets/cutscene/34_Opening_-_Helios_returns.jpg',
      'assets/cutscene/35_Opening_-_Two_pilots.jpg',
      'assets/cutscene/18_Mission_control_briefing.jpg',
      'assets/cutscene/07_Helios_battle_hologram.jpg',
      'assets/cutscene/04_Foxtrot_1_launch.jpg',
      'assets/cutscene/02_Commander.jpg',
    ]) {
      const img = new Image();
      img.src = pUrl;
    }

    this.audio.preloadNarrationVoices(
      OPENING_NARRATION_BEATS.map((b) => b.voiceUrl ?? '').filter(Boolean)
    );

    await this.loadSavedProgress();
    registerAutoSave(
      () => {
        const snap = this.buildSaveSnapshot();
        return snap ?? undefined;
      },
      { intervalMs: 12000, key: this.saveStorageKey }
    );

    this.setupLevelEntities();
    this.updateTitleCamera(0);
    this.hud.setMutedVisual(this.audio.isMuted());
  }

  getWarmupDeferredObjects(): THREE.Object3D[] {
    const list: THREE.Object3D[] = [];
    if (this.keronoidTemplate) list.push(this.keronoidTemplate);
    if (this.shipPartTemplate) list.push(this.shipPartTemplate);
    return list;
  }

  getWarmupTextures(): THREE.Texture[] {
    const list: THREE.Texture[] = [...this.extraTextures];
    if (this.world.skyTexture) list.push(this.world.skyTexture);
    return list;
  }

  private isSpaceMode(): boolean {
    return this.mode === 'training1' || this.mode === 'mission1_space';
  }

  private isFootMode(): boolean {
    return (
      this.mode === 'training2' ||
      this.mode === 'mission1_boarding' ||
      this.mode === 'mission1_escape'
    );
  }

  private setupBossSubnodes(): void {
    if (!this.bossModel) return;
    this.bossTurrets = [];
    this.dockingBayObj = null;
    this.bayDoorL = null;
    this.bayDoorR = null;

    this.bossModel.traverse((obj) => {
      if (obj.name.startsWith('Turret_') && obj.name.length === 8) {
        const idx = Number(obj.name.slice(7));
        if (!Number.isNaN(idx)) {
          this.bossTurrets.push({
            id: idx,
            node: obj,
            worldPos: new THREE.Vector3(),
            hp: 90,
            maxHp: 90,
            fireCooldown: 1.5 + idx * 0.45,
            hitFlash: 0,
            alive: true,
          });
        }
      } else if (obj.name === 'DockingBay') {
        this.dockingBayObj = obj;
      } else if (obj.name === 'BayDoorL') {
        this.bayDoorL = obj;
      } else if (obj.name === 'BayDoorR') {
        this.bayDoorR = obj;
      }
    });
    this.bossTurrets.sort((a, b) => a.id - b.id);

    // Attach 4 glowing gun turrets if the v2 mothership GLB does not define Turret_0..3 subnodes
    if (this.bossTurrets.length === 0) {
      const turretOffsets: Array<[number, number, number]> = [
        [-1.8, 9.0, 3.5],
        [1.8, 9.0, 3.5],
        [-2.0, 8.6, 11.2],
        [2.0, 8.6, 11.2],
      ];
      const baseGeo = new THREE.CylinderGeometry(1.1, 1.45, 1.1, 8);
      const barrelGeo = new THREE.CylinderGeometry(0.24, 0.3, 2.6, 6);
      barrelGeo.rotateX(Math.PI * 0.5);
      const hullMat = new THREE.MeshStandardMaterial({
        color: '#e8dfc8',
        roughness: 0.38,
        metalness: 0.65,
      });
      const coreMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ff4a38').multiplyScalar(2.1),
        toneMapped: false,
      });
      turretOffsets.forEach(([tx, ty, tz], idx) => {
        const node = new THREE.Group();
        node.name = `Turret_${idx}`;
        node.position.set(tx, ty, tz);
        const base = new THREE.Mesh(baseGeo, hullMat);
        const barrel = new THREE.Mesh(barrelGeo, hullMat);
        barrel.position.set(0, 0.25, 1.15);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.58, 10, 8), coreMat);
        core.position.set(0, 0.55, 0.2);
        node.add(base, barrel, core);
        this.bossModel!.add(node);
        this.bossTurrets.push({
          id: idx,
          node,
          worldPos: new THREE.Vector3(),
          hp: 90,
          maxHp: 90,
          fireCooldown: 1.5 + idx * 0.45,
          hitFlash: 0,
          alive: true,
        });
      });
    }

    if (!this.dockingBayObj) {
      const bay = new THREE.Group();
      bay.name = 'DockingBay';
      bay.position.set(0, 4.0, -4.5);
      this.bossModel.add(bay);
      this.dockingBayObj = bay;
    }

    // Glowing docking beacon & animated arrow in front of the docking bay
    const beacon = new THREE.Group();
    const ringGeo = new THREE.TorusGeometry(4.2, 0.28, 10, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38f2ff').multiplyScalar(2.4),
      toneMapped: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    beacon.add(ring);

    const arrowGeo = new THREE.ConeGeometry(1.4, 3.2, 4);
    arrowGeo.rotateX(Math.PI * 0.5);
    const arrowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffd038').multiplyScalar(2.4),
      toneMapped: false,
    });
    const arrow = new THREE.Mesh(arrowGeo, arrowMat);
    arrow.position.set(0, 0, -5.2);
    beacon.add(arrow);
    beacon.visible = false;
    this.bossDockBeacon = beacon;
    this.bossGroup.add(beacon);
  }

  private getCurrentBriefingConfig(): LevelBriefingConfig {
    if (this.mode === 'training2') return LEVEL_BRIEFINGS.training2;
    if (
      this.mode === 'mission1_space' ||
      this.mode === 'mission1_boarding' ||
      this.mode === 'mission1_escape'
    ) {
      return LEVEL_BRIEFINGS.mission1;
    }
    return LEVEL_BRIEFINGS.training1;
  }

  private openLevelBriefing(
    levelKey: 'training1' | 'training2' | 'mission1',
    initialObjective: { short: string; banner: string; kicker?: string }
  ): void {
    this.briefingActive = true;
    this.userPaused = false;
    this.keys.clear();
    this.mouseDown = false;
    this.pendingObjectiveBanner = initialObjective;
    this.currentObjective = initialObjective.short;
    this.hud.clearInLevelOverlays();
    this.hud.showBriefing(LEVEL_BRIEFINGS[levelKey], false);
  }

  dismissBriefing(): void {
    if (this.userPaused) {
      this.toggleUserPause();
      return;
    }
    if (!this.briefingActive) return;
    this.audio.playUiClick();
    this.briefingActive = false;
    this.hud.hideBriefing();
    if (this.pendingObjectiveBanner) {
      const ob = this.pendingObjectiveBanner;
      this.pendingObjectiveBanner = null;
      this.setObjective(ob.short, ob.banner, ob.kicker);
    }
    if (this.mode === 'training1' && this.t1CoachStage === 0) {
      this.t1CoachStage = 1;
      this.audio.playRadio();
      const ctrlText = this.hud.touchState.isTouchDevice
        ? 'Use the joystick to steer, tap to fire, and SHIELD to block fire. Take out all 6 Helios scouts!'
        : 'Arrow keys steer, Space fires cannons, and Command triggers your shield. Take out all 6 Helios scouts!';
      this.hud.showRadioMessage(
        {
          speaker: 'Commander',
          portrait: 'assets/portraits/commander.png',
          text: `Foxtrot 1, you're live! ${ctrlText}`,
        },
        6.5
      );
    }
  }

  toggleUserPause(): void {
    if (this.screen !== 'playing' || this.briefingActive) return;
    if (!this.isSpaceMode() && !this.isFootMode()) return;
    this.audio.playUiClick();
    this.userPaused = !this.userPaused;
    if (this.userPaused) {
      this.keys.clear();
      this.mouseDown = false;
      this.hud.showBriefing(this.getCurrentBriefingConfig(), true);
    } else {
      this.hud.hideBriefing();
    }
  }

  private setObjective(shortText: string, bannerText?: string, kicker = 'MISSION UPDATE'): void {
    this.currentObjective = shortText;
    this.hud.setObjective(shortText, bannerText, kicker);
    if (bannerText) {
      this.audio.playObjectiveAlert();
    }
  }

  private getSpaceEnemyShotDamage(): number {
    if (this.missionNumber <= 0) return 5;
    return Math.min(25, 10 + Math.max(0, this.missionNumber - 1) * 2);
  }

  private getCrashDamage(): number {
    if (this.missionNumber <= 0) return 20;
    return Math.min(70, 35 + Math.max(0, this.missionNumber - 1) * 5);
  }

  private getEnemyFireRateMult(): number {
    return Math.pow(1.1, Math.max(0, this.missionNumber - 1));
  }

  private getEnemyHpMult(): number {
    return Math.pow(1.1, Math.max(0, this.missionNumber - 1));
  }

  private getPepePowerCooldownDuration(el: PepeElement): number {
    switch (el) {
      case 'water':
        return 20;
      case 'air':
        return 12;
      case 'earth':
        return 15;
      case 'fire':
      default:
        return 8;
    }
  }

  private getPepePowerGlowHex(el: PepeElement): string {
    switch (el) {
      case 'water':
        return '#28b8ff';
      case 'air':
        return '#ffffff';
      case 'earth':
        return '#7e8c44';
      case 'fire':
      default:
        return '#ff7a18';
    }
  }

  setPlayerCount(count: 1 | 2): void {
    this.playerCount = count;
    this.audio.playUiClick();
    this.hud.showToast(
      count === 2
        ? '2-Player Mode: P2 controls Pepe (1-4 Pick • F Use)'
        : '1-Player Mode: Pepe AI Helper (Q Switch • F Use)',
      2.2
    );
  }

  cyclePepeElement(): void {
    const order: PepeElement[] = ['fire', 'water', 'air', 'earth'];
    const idx = order.indexOf(this.pepeElement);
    const next = order[(idx + 1) % order.length];
    this.selectPepeElement(next);
  }

  usePepePower(): void {
    if (this.screen !== 'playing' || this.briefingActive || this.userPaused || this.pepeElementSelectActive) return;
    if (!this.isSpaceMode() && !this.isFootMode()) return;
    if (this.pepePowerCooldown > 0) return;

    const el: PepeElement = this.pepeElement === 'normal' ? 'fire' : this.pepeElement;
    const cd = this.getPepePowerCooldownDuration(el);
    this.pepePowerCooldown = cd;
    this.pepePowerCooldownMax = cd;
    this.pepePowerActiveTimer = 2.2;

    if (this.isFootMode()) {
      this.boarding.triggerPepePower(el);
      return;
    }

    // Space battle Pepe elemental powers
    this.audio.playFireAttack();
    if (this.spacePepeGlowMesh) {
      const mat = this.spacePepeGlowMesh.material as THREE.MeshBasicMaterial;
      mat.color.set(this.getPepePowerGlowHex(el)).multiplyScalar(2.2);
      this.spacePepeGlowMesh.visible = true;
    }

    if (el === 'fire') {
      // Fireball blast damaging enemies ahead
      this.tmpForward.set(0, 0, -1).applyQuaternion(this.foxtrotGroup.quaternion).normalize();
      let hits = 0;
      for (const s of this.scouts) {
        if (!s.alive) continue;
        this.tmpVec.subVectors(s.pos, this.playerPos);
        const dist = this.tmpVec.length();
        if (dist < 68 && this.tmpVec.dot(this.tmpForward) / Math.max(dist, 0.01) > 0.35) {
          this.damageScout(s, 45, false);
          hits++;
        }
      }
      if (this.bossActive) {
        for (const t of this.bossTurrets) {
          if (!t.alive) continue;
          this.tmpVec.subVectors(t.worldPos, this.playerPos);
          const dist = this.tmpVec.length();
          if (dist < 75 && this.tmpVec.dot(this.tmpForward) / Math.max(dist, 0.01) > 0.35) {
            this.damageBossTurret(t, 45, false);
            hits++;
          }
        }
      }
      const origin = this.tmpVec.copy(this.playerPos).addScaledVector(this.tmpForward, 3.2);
      for (let i = 0; i < 24; i++) {
        const vel = this.tmpForward.clone().multiplyScalar(24 + Math.random() * 18).add(
          new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14)
        );
        this.spawnParticle(origin, vel, i % 3 === 0 ? 'fireballCore' : 'fireballOrange', 0.55, 1.4, 0.15);
      }
      this.cameraShake = Math.max(this.cameraShake, 0.38);
      this.hud.showToast(hits > 0 ? 'Pepe Fireball Blast!' : 'Pepe Fireball!', 1.5);
    } else if (el === 'water') {
      // Water splash heals pilot by 15 health and puts out fires
      this.healPlayer(15);
      for (const pt of this.particles) {
        if (pt.active && (pt.mesh.material === this.particleMats.flame || pt.mesh.material === this.particleMats.fireballOrange)) {
          pt.active = false;
          pt.mesh.visible = false;
        }
      }
      for (let i = 0; i < 20; i++) {
        const vel = new THREE.Vector3((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16);
        this.spawnParticle(this.playerPos, vel, 'cyan', 0.5, 1.1, 0.1);
      }
      this.hud.showToast('Pepe Water Splash! +15 Health', 1.7);
    } else if (el === 'air') {
      // Air gust knocks enemies back and deflects incoming shots for 3 seconds
      this.spaceAirDeflectTimer = 3.0;
      for (const s of this.scouts) {
        if (!s.alive) continue;
        const dist = s.pos.distanceTo(this.playerPos);
        if (dist < 42 && dist > 0.01) {
          this.tmpVec.subVectors(s.pos, this.playerPos).normalize();
          s.homePos.addScaledVector(this.tmpVec, 14);
          s.pos.addScaledVector(this.tmpVec, 14);
        }
      }
      for (let i = 0; i < 22; i++) {
        const vel = new THREE.Vector3((Math.random() - 0.5) * 24, (Math.random() - 0.5) * 24, (Math.random() - 0.5) * 24);
        this.spawnParticle(this.playerPos, vel, 'air', 0.45, 1.2, 0.1);
      }
      this.hud.showToast('Pepe Air Gust! Deflecting Shots (3s)', 1.8);
    } else if (el === 'earth') {
      // Earth raises a rock shield around Foxtrot 1
      this.spaceEarthShieldTimer = 6.0;
      if (this.spaceRockShieldGroup) this.spaceRockShieldGroup.visible = true;
      for (let i = 0; i < 18; i++) {
        const vel = new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
        this.spawnParticle(this.playerPos, vel, 'earth', 0.5, 1.0, 0.12, true);
      }
      this.hud.showToast('Pepe Rock Shield Raised!', 1.8);
    }
  }

  private healPlayer(amount: number): void {
    this.health = Math.min(MAX_HEALTH, this.health + amount);
    this.audio.playEnergyCrystal();
  }

  private handlePlayerCrash(pushNormal?: THREE.Vector3): void {
    if (this.screen !== 'playing') return;
    if (this.isSpaceMode() && pushNormal) {
      this.playerPos.addScaledVector(pushNormal, 2.2);
      this.playerVel.copy(pushNormal).multiplyScalar(18);
      this.cameraShake = Math.max(this.cameraShake, 1.15);
      this.spawnBurst(this.playerPos, 'fireballOrange', 14);
      this.spawnBurst(this.playerPos, 'spark', 10);
    }
    const baseCrash = this.getCrashDamage();
    const shieldUp = this.isFootMode()
      ? this.boarding.shieldActiveTimer > 0
      : this.shieldActiveTimer > 0 || this.spaceEarthShieldTimer > 0;
    const dmg = shieldUp ? Math.ceil(baseCrash * 0.5) : baseCrash;
    if (shieldUp) {
      this.audio.playShield();
      this.hud.showToast(`Shield Absorbed Half Crash Damage (-${dmg})`, 1.4);
    }
    this.damagePlayer(dmg);
  }

  private isValidProgressionStep(step: unknown): step is ProgressionStep {
    return (
      step === 'training1' ||
      step === 'mission_control' ||
      step === 'character_select' ||
      step === 'training2' ||
      step === 'mission1_intro' ||
      step === 'mission1_space' ||
      step === 'mission1_boarding' ||
      step === 'mission1_escape' ||
      step === 'market_complete' ||
      step === 'hangar'
    );
  }

  private async loadSavedProgress(): Promise<void> {
    try {
      const raw = await loadState<ProgressSaveData | null>(this.saveStorageKey, null);
      if (!raw || typeof raw !== 'object' || !this.isValidProgressionStep(raw.step)) {
        this.savedProgress = null;
        return;
      }
      const pilot: PilotId = raw.selectedPilot === 'ashlyn' ? 'ashlyn' : 'asher';
      const el: PepeElement =
        raw.pepeElement === 'water' ||
        raw.pepeElement === 'air' ||
        raw.pepeElement === 'earth' ||
        raw.pepeElement === 'fire'
          ? raw.pepeElement
          : 'fire';
      this.savedProgress = {
        schemaVersion: 1,
        step: raw.step,
        missionNumber: Number.isFinite(raw.missionNumber) ? Math.max(0, Math.floor(raw.missionNumber)) : 0,
        defeatedRingShips: Number.isFinite(raw.defeatedRingShips)
          ? Math.max(0, Math.min(20, Math.floor(raw.defeatedRingShips)))
          : 0,
        mission1Completed: Boolean(raw.mission1Completed),
        mission1Unlocked: Boolean(raw.mission1Unlocked),
        selectedPilot: pilot,
        pepeElement: el,
        score: Number.isFinite(raw.score) ? Math.max(0, Math.floor(raw.score)) : 0,
        keronoids: Number.isFinite(raw.keronoids) ? Math.max(0, Math.floor(raw.keronoids)) : 0,
        shipParts: Number.isFinite(raw.shipParts) ? Math.max(0, Math.floor(raw.shipParts)) : 0,
        market: raw.market && typeof raw.market === 'object' ? raw.market : null,
      };
    } catch {
      this.savedProgress = null;
    }
  }

  private buildSaveSnapshot(): ProgressSaveData | null {
    if (!this.currentSaveStep) return this.savedProgress;
    return {
      schemaVersion: 1,
      step: this.currentSaveStep,
      missionNumber: this.missionNumber,
      defeatedRingShips: this.defeatedRingShips,
      mission1Completed: this.mission1Completed,
      mission1Unlocked: this.mission1Unlocked,
      selectedPilot: this.selectedPilot,
      pepeElement: this.pepeElement,
      score: this.score,
      keronoids: this.keronoids,
      shipParts: this.shipParts,
      market: this.market.exportState(),
    };
  }

  private saveProgressStep(step: ProgressionStep): void {
    this.currentSaveStep = step;
    const snap = this.buildSaveSnapshot();
    if (!snap) return;
    this.savedProgress = snap;
    void saveState(this.saveStorageKey, snap).catch(() => {});
  }

  private getSavedStepLabel(): string | null {
    const p = this.savedProgress;
    if (!p) return null;
    const mNum = Math.max(1, p.missionNumber || p.defeatedRingShips + 1);
    switch (p.step) {
      case 'training1':
        return 'TRAINING 1';
      case 'mission_control':
        return 'MISSION CONTROL';
      case 'character_select':
        return 'SELECT PILOT';
      case 'training2':
        return 'TRAINING 2';
      case 'mission1_intro':
        return `MISSION ${mNum} BRIEFING`;
      case 'mission1_space':
        return `MISSION ${mNum} SPACE`;
      case 'mission1_boarding':
        return `MISSION ${mNum} BOARDING`;
      case 'mission1_escape':
        return `MISSION ${mNum} ESCAPE`;
      case 'market_complete':
      case 'hangar':
        return 'HANGAR & MARKET';
      default:
        return null;
    }
  }

  continueSavedProgress(): void {
    const p = this.savedProgress;
    if (!p) {
      this.startOpeningNarration();
      return;
    }
    this.audio.stopNarrationVoice();
    this.audio.playUiClick();
    this.selectedPilot = p.selectedPilot;
    this.pepeElement = p.pepeElement;
    this.missionNumber = p.missionNumber;
    this.defeatedRingShips = p.defeatedRingShips;
    this.mission1Completed = p.mission1Completed;
    this.mission1Unlocked = p.mission1Unlocked;
    this.score = p.score;
    this.keronoids = p.keronoids;
    this.shipParts = p.shipParts;
    this.market.importState(p.market);

    switch (p.step) {
      case 'training1':
        this.startMission();
        break;
      case 'mission_control':
        this.goToMissionControl();
        break;
      case 'character_select':
        this.screen = 'playing';
        this.outcome = 'none';
        this.finishMotionComicToCharSelect();
        break;
      case 'training2':
        this.startTraining2(this.selectedPilot);
        break;
      case 'mission1_intro':
        this.startMissionBriefing(Math.max(1, this.missionNumber || this.defeatedRingShips + 1));
        break;
      case 'mission1_space':
        this.startMission1Space();
        break;
      case 'mission1_boarding':
        this.startMission1Boarding();
        break;
      case 'mission1_escape':
        this.startMission1Boarding();
        if (this.pepeElementSelectActive) this.selectPepeElement(this.pepeElement);
        this.boarding.triggerEscapeNow();
        break;
      case 'market_complete':
        this.openMissionComplete();
        break;
      case 'hangar':
        this.openHangar(false);
        break;
      default:
        this.startMission();
        break;
    }
  }

  startMission(): void {
    const fromTitle = this.screen === 'title';
    this.audio.stopNarrationVoice();
    this.audio.unlockAndStartBgm('training');
    if (fromTitle) {
      this.audio.playEngineIgnition();
    }
    this.missionNumber = 0;
    this.t1CoachStage = 0;
    this.mode = 'training1';
    this.screen = 'playing';
    this.outcome = 'none';
    this.bossActive = false;
    this.bossGroup.visible = false;
    this.dockingBayOpen = false;
    if (this.outroBigBoomMesh) this.outroBigBoomMesh.visible = false;
    this.missionControl.exit();
    this.boarding.exit();
    this.hud.clearMotionComic();
    this.world.spaceEnvGroup.visible = true;
    this.training1Group.visible = true;
    this.world.setAtmosphere('space');
    this.hud.hideRadioMessage();
    this.currentScoutTotal = SCOUT_COUNT;
    this.resetMissionState();
    this.saveProgressStep('training1');
    this.openLevelBriefing('training1', {
      short: 'Destroy all 6 Helios scouts',
      banner: 'NEW OBJECTIVE: DESTROY ALL HELIOS SCOUTS',
    });
  }

  restart(): void {
    this.startMission();
  }

  private playOpeningNarrationBeat(index: number): void {
    const beat = OPENING_NARRATION_BEATS[index];
    if (!beat) return;

    this.narrationIndex = index;
    this.dialogueIndex = index;
    this.narrationTimer = beat.duration;
    this.hud.setOpeningNarrationBeat(beat);

    if (beat.sfx === 'rumble') {
      this.audio.playDeepRumble();
    }

    if (beat.voiceUrl) {
      const capturedIdx = index;
      const postLineHold = beat.isTitleHit ? 1.5 : 0.45;
      this.audio.playNarrationVoice(beat.voiceUrl, () => {
        if (
          this.mode === 'opening_narration' &&
          this.screen === 'playing' &&
          !this.cutsceneFadingOut &&
          this.narrationIndex === capturedIdx
        ) {
          this.narrationTimer = Math.min(this.narrationTimer, postLineHold);
        }
      });
    } else {
      this.audio.stopNarrationVoice();
    }
  }

  startOpeningNarration(): void {
    this.audio.stopNarrationVoice();
    this.audio.unlockAndStartBgm('monologue');
    this.mode = 'opening_narration';
    this.screen = 'playing';
    this.outcome = 'none';
    this.briefingActive = false;
    this.userPaused = false;
    this.pepeElementSelectActive = false;
    this.hud.hideBriefing();
    this.hud.clearInLevelOverlays();
    this.hud.clearMotionComic();
    this.cutsceneFadingOut = false;
    this.cutsceneFadeTimer = 0;
    this.hud.setCutsceneFade(false);

    this.world.spaceEnvGroup.visible = false;
    this.training1Group.visible = false;
    this.missionControl.exit();
    this.boarding.exit();
    this.hud.hideRadioMessage();

    this.hud.preloadCutsceneImages([
      ...OPENING_NARRATION_BEATS.map((b) => b.image),
      ...Object.values(BRIEFING_IMAGES),
    ]);

    this.playOpeningNarrationBeat(0);
  }

  goToMissionControl(): void {
    this.audio.stopNarrationVoice();
    this.audio.unlockAndStartBgm('boarding');
    this.audio.playUiClick();
    this.mode = 'mission_control';
    this.screen = 'playing';
    this.outcome = 'none';
    this.briefingActive = false;
    this.userPaused = false;
    this.pepeElementSelectActive = false;
    this.hud.hideBriefing();
    this.hud.clearInLevelOverlays();
    this.hud.clearMotionComic();
    this.hud.preloadCutsceneImages(Object.values(BRIEFING_IMAGES));
    const targetShip = Math.min(this.defeatedRingShips, 15);
    this.activeComicBeats = getInitialBriefingBeats(this.selectedPilot, targetShip);
    this.motionComicIndex = 0;
    this.dialogueIndex = 0;
    this.cutsceneFadingOut = false;
    this.cutsceneFadeTimer = 0;
    this.hud.setCutsceneFade(false);

    this.world.spaceEnvGroup.visible = false;
    this.training1Group.visible = false;
    this.missionControl.exit();
    this.boarding.exit();
    this.hud.hideRadioMessage();

    this.saveProgressStep('mission_control');
    const first = this.activeComicBeats[0];
    this.hud.setMotionComicBeat(first);
  }

  private startMissionBriefing(nextMissionNum: number): void {
    this.audio.stopNarrationVoice();
    this.audio.unlockAndStartBgm('boarding');
    this.audio.playUiClick();
    this.mission1Unlocked = true;
    this.missionNumber = Math.max(1, Math.min(20, nextMissionNum));
    this.mode = 'mission1_intro';
    this.screen = 'playing';
    this.outcome = 'none';
    this.briefingActive = false;
    this.userPaused = false;
    this.pepeElementSelectActive = false;
    this.hud.hideBriefing();
    this.hud.clearInLevelOverlays();
    this.hud.clearMotionComic();
    this.hud.preloadCutsceneImages(Object.values(BRIEFING_IMAGES));
    const targetShip = Math.min(this.defeatedRingShips, 15);
    this.activeComicBeats = getMission1BriefingBeats(this.selectedPilot, targetShip, this.missionNumber);
    this.motionComicIndex = 0;
    this.dialogueIndex = 0;
    this.cutsceneFadingOut = false;
    this.cutsceneFadeTimer = 0;
    this.hud.setCutsceneFade(false);

    this.world.spaceEnvGroup.visible = false;
    this.training1Group.visible = false;
    this.missionControl.exit();
    this.boarding.exit();
    this.hud.hideRadioMessage();

    this.saveProgressStep('mission1_intro');
    const first = this.activeComicBeats[0];
    this.hud.setMotionComicBeat(first);
  }

  startMission1(): void {
    const nextNum = this.mission1Completed ? Math.max(2, this.defeatedRingShips + 1) : 1;
    this.startMissionBriefing(nextNum);
  }

  startMission1Space(): void {
    this.audio.stopNarrationVoice();
    this.audio.unlockAndStartBgm('training');
    if (this.missionNumber < 1) this.missionNumber = 1;
    this.mode = 'mission1_space';
    this.screen = 'playing';
    this.outcome = 'none';
    this.bossActive = false;
    this.bossArrivalProgress = 0;
    this.dockingBayOpen = false;
    this.bossGroup.visible = false;
    if (this.bossDockBeacon) this.bossDockBeacon.visible = false;
    if (this.outroBigBoomMesh) this.outroBigBoomMesh.visible = false;

    this.missionControl.exit();
    this.boarding.exit();
    this.hud.clearMotionComic();
    this.world.spaceEnvGroup.visible = true;
    this.training1Group.visible = true;
    this.world.setAtmosphere('space');
    this.hud.hideRadioMessage();

    this.currentScoutTotal = 8;
    this.resetMissionState();
    this.saveProgressStep('mission1_space');
    this.openLevelBriefing('mission1', {
      short: 'Destroy the escort scouts',
      banner: 'NEW OBJECTIVE: DESTROY THE SCOUTS',
    });
  }

  private spawnHeliosBoss(): void {
    this.bossActive = true;
    this.bossArrivalProgress = 0;
    this.dockingBayOpen = false;
    this.bossGroup.visible = true;
    this.bossGroup.position.set(0, 6, -150);
    this.bossGroup.rotation.set(0, Math.PI, 0); // Bow facing +Z toward Foxtrot 1!
    const hpMult = this.getEnemyHpMult();
    for (const t of this.bossTurrets) {
      t.maxHp = Math.round(90 * hpMult);
      t.hp = t.maxHp;
      t.alive = true;
      t.hitFlash = 0;
      t.fireCooldown = (1.6 + t.id * 0.45) / this.getEnemyFireRateMult();
      t.node.visible = true;
    }
    if (this.bayDoorL) this.bayDoorL.position.x = -0.95;
    if (this.bayDoorR) this.bayDoorR.position.x = 0.95;
    if (this.bossDockBeacon) this.bossDockBeacon.visible = false;

    this.audio.playRadio();
    const sibling = this.selectedPilot === 'asher' ? 'Ashlyn' : 'Asher';
    this.hud.showRadioMessage(
      {
        speaker: sibling,
        portrait: sibling === 'Ashlyn' ? 'assets/portraits/ashlyn.png' : 'assets/portraits/asher.png',
        text: 'Helios Ship One just dropped out of warp! Take out all 4 red gun turrets—your charged blast can lock onto them!',
      },
      6.0
    );
    this.setObjective('Disable the 4 gun turrets', 'NEW OBJECTIVE: DISABLE THE TURRETS');
  }

  private openPepeElementSelect(onChosen: () => void): void {
    this.pepeElementSelectActive = true;
    this.pendingPepeSelectCallback = onChosen;
    this.briefingActive = false;
    this.userPaused = false;
    this.keys.clear();
    this.mouseDown = false;
    this.hud.hideBriefing();
    this.hud.clearInLevelOverlays();
  }

  selectPepeElement(element: PepeElement): void {
    this.pepeElement = element;
    this.boarding.setPepeElement(element);
    this.audio.playUiClick();
    this.audio.playPepeGrowl();
    this.pepeElementSelectActive = false;
    const cb = this.pendingPepeSelectCallback;
    this.pendingPepeSelectCallback = null;
    if (cb) cb();
  }

  showThanksScreen(): void {
    const el = document.getElementById("thanks-screen");
    if (!el) {
      this.completeMission1ToTitle();
      return;
    }
    this.mission1Completed = true;
    this.mission1Unlocked = true;
    this.audio.playVictory();
    this.saveProgressStep("market_complete");
    el.classList.add("visible");
    if (!(el as HTMLElement).dataset.wired) {
      (el as HTMLElement).dataset.wired = "1";
      const hide = () => el.classList.remove("visible");
      document.getElementById("btn-thanks-replay")?.addEventListener("click", () => {
        this.audio.playUiClick();
        hide();
        this.startMission1();
      });
      document.getElementById("btn-thanks-hangar")?.addEventListener("click", () => {
        this.audio.playUiClick();
        hide();
        this.openHangar(false);
      });
      document.getElementById("btn-thanks-title")?.addEventListener("click", () => {
        this.audio.playUiClick();
        hide();
        this.completeMission1ToTitle();
      });
    }
  }
  completeMission1ToTitle(): void {
    this.market.close();
    this.mission1Completed = true;
    this.mission1Unlocked = true;
    this.score += 1000;
    this.audio.playVictory();
    this.screen = 'title';
    this.mode = 'training1';
    this.outcome = 'none';
    this.briefingActive = false;
    this.userPaused = false;
    this.pepeElementSelectActive = false;
    this.pendingPepeSelectCallback = null;
    this.bossActive = false;
    this.bossGroup.visible = false;
    if (this.outroBigBoomMesh) this.outroBigBoomMesh.visible = false;
    this.boarding.exit();
    this.missionControl.exit();
    this.world.spaceEnvGroup.visible = true;
    this.training1Group.visible = true;
    this.world.setAtmosphere('space');
    this.hud.hideBriefing();
    this.hud.clearInLevelOverlays();
    this.hud.hideRadioMessage();
    this.updateTitleCamera(0);
  }

  private enterMarketShell(mode: 'hangar' | 'market'): void {
    this.mission1Completed = true;
    this.mission1Unlocked = true;
    this.screen = 'playing';
    this.mode = mode;
    this.outcome = 'none';
    this.briefingActive = false;
    this.userPaused = false;
    this.pepeElementSelectActive = false;
    this.pendingPepeSelectCallback = null;
    this.bossActive = false;
    this.bossGroup.visible = false;
    if (this.outroBigBoomMesh) this.outroBigBoomMesh.visible = false;
    this.boarding.exit();
    this.missionControl.exit();
    this.hud.hideBriefing();
    this.hud.clearInLevelOverlays();
    this.hud.hideRadioMessage();
  }

  openMissionComplete(): void {
    this.enterMarketShell('hangar');
    this.market.openMissionComplete();
  }

  openHangar(grantMissionLoot = false): void {
    this.enterMarketShell('hangar');
    this.market.openHangar(grantMissionLoot);
  }

  openMarketArrival(): void {
    this.enterMarketShell('market');
    this.market.openArrival();
  }

  openMarketMap(): void {
    this.enterMarketShell('market');
    this.market.openMap();
  }

  openSelling(): void {
    this.enterMarketShell('market');
    this.market.openSelling();
  }

  openTrader(traderId: TraderId): void {
    this.enterMarketShell('market');
    this.market.openTrader(traderId);
  }

  openUpgradeInstall(upgradeId?: string): void {
    this.enterMarketShell('hangar');
    this.market.openUpgradeInstall(
      upgradeId === 'afterburner' || upgradeId === 'twin_cannons' || upgradeId === 'reinforced_shield'
        ? upgradeId
        : undefined
    );
  }

  openUpgradeInstalled(upgradeId?: string): void {
    this.enterMarketShell('hangar');
    this.market.openUpgradeInstalled(
      upgradeId === 'afterburner' || upgradeId === 'twin_cannons' || upgradeId === 'reinforced_shield'
        ? upgradeId
        : undefined
    );
  }

  startMission1Boarding(): void {
    this.audio.stopNarrationVoice();
    this.audio.unlockAndStartBgm('boarding');
    if (this.missionNumber < 1) this.missionNumber = 1;
    this.mode = 'mission1_boarding';
    this.screen = 'playing';
    this.outcome = 'none';
    this.briefingActive = false;
    this.userPaused = false;
    this.hud.hideBriefing();
    this.lives = MAX_LIVES;
    this.health = MAX_HEALTH;
    this.invulnTimer = 1.0;
    this.pepePowerCooldown = 0;
    this.pepePowerActiveTimer = 0;
    this.bossGroup.visible = false;
    this.hud.updateTurretMarkers([], { x: 0, y: 0, visible: false });

    this.world.spaceEnvGroup.visible = false;
    this.training1Group.visible = false;
    this.missionControl.exit();

    this.saveProgressStep('mission1_boarding');
    this.boarding.start(this.world, this.selectedPilot, 'mission1', this.missionNumber);
    this.openPepeElementSelect(() => {
      this.setObjective('Steal all 5 ship parts', 'NEW OBJECTIVE: STEAL THE PARTS');
      this.hud.showOnFootControlsToast(5.5);
    });
  }

  retryMission1Escape(): void {
    this.mode = 'mission1_escape';
    this.screen = 'playing';
    this.outcome = 'none';
    this.briefingActive = false;
    this.userPaused = false;
    this.hud.hideBriefing();
    this.health = MAX_HEALTH;
    this.lives = MAX_LIVES;
    this.boarding.retryEscape(this.world);
    this.setObjective('Escape back to Foxtrot 1', 'ESCAPE! 1:00', 'CORE OVERLOAD');
  }

  private startMission1Outro(): void {
    this.mode = 'mission1_outro';
    this.screen = 'playing';
    this.outcome = 'none';
    this.briefingActive = false;
    this.userPaused = false;
    this.hud.hideBriefing();
    this.hud.clearInLevelOverlays();
    this.outroTimer = 0;
    this.outroBlastStage = 0;
    this.outroRadioFired = false;

    this.boarding.exit();
    this.missionControl.exit();
    this.world.spaceEnvGroup.visible = true;
    this.training1Group.visible = true;
    this.world.setAtmosphere('space');

    // Position boss warship & Foxtrot 1 blasting out of the docking bay!
    this.bossGroup.visible = true;
    this.bossGroup.position.set(0, 0, 0);
    this.bossGroup.rotation.set(0, Math.PI, 0);
    this.bossGroup.scale.setScalar(1);
    for (const t of this.bossTurrets) t.node.visible = false;
    if (this.bossDockBeacon) this.bossDockBeacon.visible = false;
    if (this.outroBigBoomMesh) {
      this.outroBigBoomMesh.visible = false;
      this.outroBigBoomMesh.scale.setScalar(1);
    }

    // Clear active scouts/pickups/projectiles so final shot is pure cinematic spectacle
    for (const s of this.scouts) {
      s.alive = false;
      this.training1Group.remove(s.group);
    }
    for (const p of this.projectiles) {
      p.active = false;
      p.mesh.visible = false;
    }

    this.playerPos.set(0, -1.8, 12);
    this.foxtrotGroup.position.copy(this.playerPos);
    this.foxtrotGroup.rotation.set(0.08, Math.PI, 0); // Flying away toward +Z!
    this.audio.playLockonBlast();
    this.hud.updateTurretMarkers([], { x: 0, y: 0, visible: false });
    this.hud.updateReticles(
      { x: 0, y: 0, visible: false },
      { x: 0, y: 0, visible: false },
      { x: 0, y: 0, angleRad: 0, color: '#f8c924', visible: false }
    );
  }

  debugSkipToBoss(): void {
    if (this.mode !== 'mission1_space') this.startMission1Space();
    if (this.briefingActive) this.dismissBriefing();
    for (const s of this.scouts) {
      if (s.alive) {
        s.alive = false;
        this.training1Group.remove(s.group);
      }
    }
    if (!this.bossActive) this.spawnHeliosBoss();
    this.bossArrivalProgress = 1;
    this.bossGroup.position.set(0, 4, -58);
    this.playerPos.set(0, 4, -12);
    this.playerYaw = 0;
    this.playerPitch = 0;
    this.energyCrystals = MAX_ENERGY;
  }

  debugSkipToEscape(): void {
    if (this.mode !== 'mission1_boarding' && this.mode !== 'mission1_escape') {
      this.startMission1Boarding();
    }
    if (this.pepeElementSelectActive) this.selectPepeElement(this.pepeElement);
    if (this.briefingActive) this.dismissBriefing();
    this.boarding.triggerEscapeNow();
  }

  private finishMotionComicToCharSelect(): void {
    this.cutsceneFadingOut = false;
    this.cutsceneFadeTimer = 0;
    this.hud.clearMotionComic();
    this.mode = 'character_select';
    this.missionControl.exit();
    this.world.spaceEnvGroup.visible = true;
    this.training1Group.visible = false;
    this.world.setAtmosphere('space');
    this.hud.setCutsceneFade(false);
    this.saveProgressStep('character_select');
  }

  private finishCutscene(): void {
    this.audio.stopNarrationVoice();
    if (this.mode === 'opening_narration') {
      this.cutsceneFadingOut = false;
      this.cutsceneFadeTimer = 0;
      this.hud.clearMotionComic();
      this.hud.setCutsceneFade(false);
      this.startMission();
    } else if (this.mode === 'mission1_intro') {
      this.cutsceneFadingOut = false;
      this.cutsceneFadeTimer = 0;
      this.hud.clearMotionComic();
      this.hud.setCutsceneFade(false);
      this.startMission1Space();
    } else {
      this.finishMotionComicToCharSelect();
    }
  }

  advanceDialogue(silent = false): void {
    if (
      (this.mode !== 'opening_narration' &&
        this.mode !== 'mission_control' &&
        this.mode !== 'mission1_intro') ||
      this.screen !== 'playing'
    ) {
      return;
    }
    if (this.cutsceneFadingOut) return;

    if (this.mode === 'opening_narration') {
      this.audio.stopNarrationVoice();
      if (!silent) this.audio.playUiClick();
      const next = this.narrationIndex + 1;
      if (next >= OPENING_NARRATION_BEATS.length) {
        this.cutsceneFadingOut = true;
        this.cutsceneFadeTimer = 0.45;
        this.hud.setCutsceneFade(true);
        return;
      }
      this.playOpeningNarrationBeat(next);
      return;
    }

    if (!silent) this.audio.playUiClick();
    this.motionComicIndex += 1;
    this.dialogueIndex = this.motionComicIndex;

    if (this.motionComicIndex >= this.activeComicBeats.length) {
      this.cutsceneFadingOut = true;
      this.cutsceneFadeTimer = 0.42;
      this.hud.setCutsceneFade(true);
      return;
    }

    const beat = this.activeComicBeats[this.motionComicIndex];
    this.hud.setMotionComicBeat(beat);
    if (beat.sfx === 'pepe_chirp') {
      this.audio.playPepeCubSound('chirp');
    } else if (beat.sfx === 'pepe_cub') {
      this.audio.playPepeCubSound('growl');
    } else if (beat.sfx === 'pepe_growl') {
      this.audio.playPepeGrowl();
    }
  }

  skipCutscene(): void {
    if (
      (this.mode !== 'opening_narration' &&
        this.mode !== 'mission_control' &&
        this.mode !== 'mission1_intro') ||
      this.screen !== 'playing'
    ) {
      return;
    }
    this.audio.stopNarrationVoice();
    this.audio.playUiClick();
    if (this.mode === 'opening_narration') {
      this.narrationIndex = OPENING_NARRATION_BEATS.length;
      this.dialogueIndex = OPENING_NARRATION_BEATS.length;
      this.finishCutscene();
      return;
    }
    this.motionComicIndex = this.activeComicBeats.length;
    this.dialogueIndex = this.activeComicBeats.length;
    this.finishCutscene();
  }

  selectPilot(pilot: PilotId): void {
    this.audio.playUiClick();
    this.selectedPilot = pilot;
    this.startTraining2(pilot);
  }

  startTraining2(pilot: PilotId): void {
    this.audio.stopNarrationVoice();
    this.audio.unlockAndStartBgm('boarding');
    this.selectedPilot = pilot;
    this.missionNumber = 0;
    this.mode = 'training2';
    this.screen = 'playing';
    this.outcome = 'none';
    this.lives = MAX_LIVES;
    this.health = MAX_HEALTH;
    this.invulnTimer = 1.0;
    this.pepePowerCooldown = 0;
    this.pepePowerActiveTimer = 0;
    this.elapsedSeconds = 0;

    this.world.spaceEnvGroup.visible = false;
    this.training1Group.visible = false;
    this.missionControl.exit();
    this.hud.clearMotionComic();

    this.saveProgressStep('training2');
    this.boarding.start(this.world, pilot, 'training2', 0);
    this.openPepeElementSelect(() => {
      this.openLevelBriefing('training2', {
        short: 'Find the 3 ship parts',
        banner: 'NEW OBJECTIVE: FIND THE SHIP PARTS',
      });
    });
  }

  warpToNextPart(): void {
    if (this.isFootMode()) {
      this.boarding.warpToNextPart();
    }
  }

  private triggerBoardingVictory(): void {
    this.mission1Unlocked = true;
    this.screen = 'gameover';
    this.outcome = 'victory';
    this.hud.clearInLevelOverlays();
    this.audio.playVictory();
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
  }

  getStateSnapshot(): GameStateSnapshot {
    let aliveScouts = 0;
    for (const s of this.scouts) {
      if (s.alive) aliveScouts++;
    }
    let aliveTurrets = 0;
    for (const t of this.bossTurrets) {
      if (t.alive) aliveTurrets++;
    }
    const isFoot = this.isFootMode();
    const px = isFoot ? this.boarding.playerPos.x : this.playerPos.x;
    const py = isFoot ? this.boarding.playerPos.y : this.playerPos.y;
    const pz = isFoot ? this.boarding.playerPos.z : this.playerPos.z;
    const vx = isFoot ? this.boarding.playerVel.x : this.playerVel.x;
    const vy = isFoot ? this.boarding.playerVel.y : this.playerVel.y;
    const vz = isFoot ? this.boarding.playerVel.z : this.playerVel.z;
    const yaw = isFoot ? this.boarding.playerYaw : this.playerYaw;
    const pitch = isFoot ? 0 : this.playerPitch;
    const shieldCd = isFoot ? this.boarding.shieldCooldownTimer : this.shieldCooldownTimer;
    const dialogueTotal =
      this.mode === 'opening_narration' ? OPENING_NARRATION_BEATS.length : this.activeComicBeats.length;

    return {
      screen: this.screen,
      mode: this.mode,
      outcome: this.outcome,
      selectedPilot: this.selectedPilot,
      pepeElement: this.pepeElement,
      pepeElementSelectActive: this.pepeElementSelectActive,
      pepeCooldown: Math.max(0, Number(this.pepePowerCooldown.toFixed(2))),
      pepeCooldownMax: this.pepePowerCooldownMax,
      pepePowerActive: this.pepePowerActiveTimer > 0,
      playerCount: this.playerCount,
      missionNumber: this.missionNumber,
      mission1Completed: this.mission1Completed,
      defeatedRingShips: this.defeatedRingShips,
      briefingActive: this.briefingActive,
      userPaused: this.userPaused,
      currentObjective: this.currentObjective,
      score: this.score,
      lives: this.lives,
      maxLives: MAX_LIVES,
      health: Math.max(0, Math.round(this.health)),
      maxHealth: MAX_HEALTH,
      keronoids: this.keronoids,
      shipParts: this.shipParts,
      energyCrystals: this.energyCrystals,
      maxEnergyCrystals: MAX_ENERGY,
      scoutsRemaining: aliveScouts,
      scoutsTotal: this.currentScoutTotal,
      guardsRemaining: this.boarding.getAliveGuardsCount(),
      guardsTotal: this.boarding.getTotalGuardsCount(),
      boardingParts: this.boarding.getPartsState(),
      boardingPartsFound: this.boarding.getPartsFoundCount(),
      boardingPartsTotal: this.boarding.getPartsTotalCount(),
      bossActive: this.bossActive,
      bossTurretsRemaining: aliveTurrets,
      bossTurretsTotal: this.bossTurrets.length,
      dockingBayOpen: this.dockingBayOpen,
      powerCoreActive: this.boarding.powerCoreActive,
      powerCoreShielded: this.boarding.isPowerCoreShielded(),
      powerCoreHp: this.boarding.powerCoreHp,
      powerCoreMaxHp: this.boarding.powerCoreMaxHp,
      escapeTimeLeft: this.boarding.escapeTimeLeft,
      mission1Unlocked: this.mission1Unlocked,
      dialogueIndex: this.dialogueIndex,
      dialogueTotal,
      shieldReady: shieldCd <= 0,
      shieldCooldownRatio: Math.max(0, Math.min(1, 1 - shieldCd / 4.5)),
      elapsedSeconds: this.elapsedSeconds,
      marketSubScreen: this.market.isActive() ? this.market.getSubScreen() : null,
      savedStepLabel: this.getSavedStepLabel(),
      player: {
        x: Number(px.toFixed(2)),
        y: Number(py.toFixed(2)),
        z: Number(pz.toFixed(2)),
        vx: Number(vx.toFixed(2)),
        vy: Number(vy.toFixed(2)),
        vz: Number(vz.toFixed(2)),
        yaw: Number(yaw.toFixed(3)),
        pitch: Number(pitch.toFixed(3)),
      },
    };
  }

  /**
   * Deterministic simulation step (used by both rAF and window.game.sim).
   */
  step(dt: number): void {
    if (this.paused) return;
    this.simTime += dt;

    // Post-Mission 1 Hangar, Upgrade Installation & Magneto Market
    if (this.mode === 'hangar' || this.mode === 'market') {
      this.market.step(dt);
      this.hud.update(this.getStateSnapshot(), dt);
      this.hud.updateReticles(
        { x: 0, y: 0, visible: false },
        { x: 0, y: 0, visible: false },
        { x: 0, y: 0, angleRad: 0, color: '#f8c924', visible: false }
      );
      return;
    }

    // Opening Narration (auto-advances when line finishes, or on click/Space) & Mission Control Briefings (manual advance only)
    if (
      (this.mode === 'opening_narration' ||
        this.mode === 'mission_control' ||
        this.mode === 'mission1_intro') &&
      this.screen === 'playing'
    ) {
      if (this.cutsceneFadingOut) {
        this.cutsceneFadeTimer -= dt;
        if (this.cutsceneFadeTimer <= 0) {
          this.finishCutscene();
        }
      } else if (this.mode === 'opening_narration') {
        if (this.narrationTimer > 0) {
          this.narrationTimer -= dt;
          if (this.narrationTimer <= 0) {
            this.advanceDialogue(true);
          }
        }
      }
      this.hud.update(this.getStateSnapshot(), dt);
      this.hud.updateReticles(
        { x: 0, y: 0, visible: false },
        { x: 0, y: 0, visible: false },
        { x: 0, y: 0, angleRad: 0, color: '#f8c924', visible: false }
      );
      return;
    }

    // Character Select screen over gentle space nebula backdrop
    if (this.mode === 'character_select') {
      this.world.updateEnvironment(this.simTime, dt);
      this.hud.update(this.getStateSnapshot(), dt);
      this.hud.updateReticles(
        { x: 0, y: 0, visible: false },
        { x: 0, y: 0, visible: false },
        { x: 0, y: 0, angleRad: 0, color: '#f8c924', visible: false }
      );
      return;
    }

    // Freeze gameplay simulation while Mission Briefing, Pepe Element Select, or User Pause is open
    if ((this.briefingActive || this.userPaused || this.pepeElementSelectActive) && this.screen === 'playing') {
      this.hud.update(this.getStateSnapshot(), 0);
      this.hud.updateReticles(
        { x: 0, y: 0, visible: false },
        { x: 0, y: 0, visible: false },
        { x: 0, y: 0, angleRad: 0, color: '#f8c924', visible: false }
      );
      return;
    }

    // Shared Pepe cooldown timers during active gameplay
    if (this.screen === 'playing' && (this.isSpaceMode() || this.isFootMode())) {
      if (this.pepePowerCooldown > 0) this.pepePowerCooldown = Math.max(0, this.pepePowerCooldown - dt);
      if (this.pepePowerActiveTimer > 0) this.pepePowerActiveTimer = Math.max(0, this.pepePowerActiveTimer - dt);
    }

    // Scene 2 & Mission 1 Phase 2/3: On-Foot Boarding & Escape
    if (this.isFootMode()) {
      if (this.screen === 'playing') {
        this.elapsedSeconds += dt;
        if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
        this.pollGamepad();
        this.boarding.setAiming(this.mouseDown || this.keys.has('Space'));
        if (this.mouseDown && this.boarding.fireCooldown <= 0) {
          this.boarding.tryShoot();
        }
      } else {
        this.boarding.setAiming(false);
      }
      this.boarding.update(
        this.world,
        this.simTime,
        dt,
        this.keys,
        this.hud.touchState.moveX,
        this.hud.touchState.moveY,
        this.screen === 'playing',
        this.screen === 'gameover' && this.outcome === 'defeat',
        this.invulnTimer,
        this.playerCount === 1
      );
      if (this.screen === 'playing') {
        this.updateBoardingReticle();
      } else {
        this.hud.updateReticles(
          { x: 0, y: 0, visible: false },
          { x: 0, y: 0, visible: false },
          { x: 0, y: 0, angleRad: 0, color: '#46dcff', visible: false }
        );
      }
      this.hud.update(this.getStateSnapshot(), dt);
      return;
    }

    // Mission 1 Final Cutscene: Foxtrot 1 blasts out of boss ship -> chain explosions -> huge golden explosion!
    if (this.mode === 'mission1_outro') {
      this.world.updateEnvironment(this.simTime, dt);
      this.updateParticles(dt);
      if (this.screen === 'playing') {
        this.updateMission1Outro(dt);
      }
      this.hud.update(this.getStateSnapshot(), dt);
      return;
    }

    // Training 1 & Mission 1 Phase 1: Space Battle
    if (this.distantMothership) {
      this.distantMothership.visible = !this.bossActive;
      this.distantMothership.position.y = 24 + Math.sin(this.simTime * 0.18) * 1.8;
    }
    this.world.updateEnvironment(this.simTime, dt);
    this.updateParticles(dt);

    if (this.screen === 'title') {
      this.updateTitleCamera(dt);
      this.animateFoxtrotExhaust(dt, 1.0);
      this.updatePickups(dt, false);
      this.updateScoutsIdle(dt);
      this.hud.update(this.getStateSnapshot(), dt);
      this.hud.updateReticles(
        { x: 0, y: 0, visible: false },
        { x: 0, y: 0, visible: false },
        { x: 0, y: 0, angleRad: 0, color: '#f8c924', visible: false }
      );
      return;
    }

    if (this.screen === 'playing') {
      this.elapsedSeconds += dt;
      this.pollGamepad();
      this.updatePlayer(dt);
      this.updateScouts(dt);
      if (this.mode === 'mission1_space' && this.bossActive) {
        this.updateHeliosBoss(dt);
      }
      this.updateProjectiles(dt);
      this.updatePickups(dt, true);
      this.updateFollowCamera(dt);
      this.updateHudReticles();

      if (this.energyRespawnTimer > 0) {
        this.energyRespawnTimer -= dt;
        const hasTargets =
          this.getAliveScouts().length > 0 ||
          (this.bossActive && !this.dockingBayOpen);
        if (this.energyRespawnTimer <= 0 && hasTargets) {
          this.spawnThreeEnergyCrystals();
          this.hud.showToast('3 Fresh Blue Energy Crystals Appeared!', 2.2);
        }
      }
    } else {
      // Victory / GameOver gentle orbit around Foxtrot 1
      this.animateFoxtrotExhaust(dt, 0.7);
      const orbitAng = this.simTime * 0.45;
      this.tmpCamPos.set(
        this.playerPos.x + Math.sin(orbitAng) * 12,
        this.playerPos.y + 4.5,
        this.playerPos.z + Math.cos(orbitAng) * 12
      );
      this.world.camera.position.lerp(this.tmpCamPos, 1 - Math.exp(-3 * dt));
      this.world.camera.lookAt(this.playerPos.x, this.playerPos.y + 0.8, this.playerPos.z);
      this.hud.updateReticles(
        { x: 0, y: 0, visible: false },
        { x: 0, y: 0, visible: false },
        { x: 0, y: 0, angleRad: 0, color: '#f8c924', visible: false }
      );
    }

    this.hud.update(this.getStateSnapshot(), dt);
  }

  sim(seconds: number): void {
    const steps = Math.max(1, Math.round(seconds / FIXED_DT));
    for (let i = 0; i < steps; i++) {
      this.step(FIXED_DT);
    }
  }

  debugFireBlast(): void {
    this.energyCrystals = MAX_ENERGY;
    this.tryFireLockonBlast();
  }

  private resetMissionState(): void {
    this.score = 0;
    this.lives = MAX_LIVES;
    this.health = MAX_HEALTH;
    this.keronoids = 0;
    this.shipParts = 0;
    this.energyCrystals = 0;
    this.energyRespawnTimer = 0;
    this.elapsedSeconds = 0;
    this.fireCooldown = 0;
    this.shieldActiveTimer = 0;
    this.shieldCooldownTimer = 0;
    this.invulnTimer = 1.0;
    this.cameraShake = 0;
    this.asteroidCrashCooldown = 0;

    this.playerPos.set(0, 0, 28);
    this.playerVel.set(0, 0, -15.5);
    this.playerYaw = 0;
    this.playerPitch = 0;
    this.playerBank = 0;
    this.camYaw = 0;
    this.camPitch = 0;
    this.foxtrotGroup.position.copy(this.playerPos);
    this.foxtrotGroup.rotation.set(0, 0, 0);
    this.shieldMat.uniforms.uStrength.value = 0;

    // Clear active projectiles
    for (const p of this.projectiles) {
      p.active = false;
      p.mesh.visible = false;
    }

    this.setupLevelEntities();
    // Snap close chase camera behind, slightly above, and offset right so Foxtrot 1 sits in lower-left third
    this.world.camera.position.set(0, 2.5, 28 + 8.6);
    this.camLookCurrent.set(0, 1.1, 28 - 24);
    this.world.camera.lookAt(this.camLookCurrent);
  }

  private setupLevelEntities(): void {
    // Remove previous scouts and pickups
    for (const s of this.scouts) this.training1Group.remove(s.group);
    this.scouts.length = 0;
    for (const pk of this.pickups) this.training1Group.remove(pk.mesh);
    this.pickups.length = 0;

    const isM1 = this.mode === 'mission1_space';
    const scoutHomes: Array<[number, number, number]> = isM1
      ? [
          [-20, 4, -18],
          [20, 5, -20],
          [0, 9, -38],
          [-36, -2, -48],
          [36, 4, -50],
          [-16, -6, -66],
          [16, 7, -68],
          [0, 0, -82],
        ]
      : [
          [-18, 4, -18],
          [18, 5, -20],
          [0, 8, -42],
          [-34, -2, -52],
          [34, 3, -55],
          [0, -4, -76],
        ];
    this.currentScoutTotal = scoutHomes.length;

    if (this.scoutTemplate) {
      for (let i = 0; i < scoutHomes.length; i++) {
        const [hx, hy, hz] = scoutHomes[i];
        const group = new THREE.Group();
        const model = this.scoutTemplate.clone(true);
        let eyeMesh: THREE.Mesh | null = null;
        model.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.name === 'HeliosEye') {
            eyeMesh = obj;
          }
        });
        group.add(model);
        group.position.set(hx, hy, hz);
        this.training1Group.add(group);

        const hpMult = this.getEnemyHpMult();
        const scoutHp = Math.round((isM1 ? 65 : 60) * hpMult);
        this.scouts.push({
          group,
          eyeMesh,
          pos: new THREE.Vector3(hx, hy, hz),
          vel: new THREE.Vector3(),
          homePos: new THREE.Vector3(hx, hy, hz),
          orbitRadius: (isM1 ? 9 : 7) + (i % 3) * 3.5,
          orbitSpeed: (isM1 ? 0.78 : 0.45) + (i % 2) * 0.22,
          orbitPhase: i * 1.15,
          hp: scoutHp,
          maxHp: scoutHp,
          fireCooldown: ((isM1 ? 1.6 : 2.2) + i * 0.55) / this.getEnemyFireRateMult(),
          telegraphTimer: 0,
          hitFlash: 0,
          alive: true,
        });
      }
    }

    this.spawnThreeEnergyCrystals();
  }

  private spawnThreeEnergyCrystals(): void {
    if (!this.energyTemplate) return;
    // Clear any existing uncollected energy crystals first
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      if (this.pickups[i].kind === 'energy') {
        this.training1Group.remove(this.pickups[i].mesh);
        this.pickups.splice(i, 1);
      }
    }

    // 3 glowing blue Energy Crystals floating prominently in the space battle sector
    const positions: Array<[number, number, number]> = [
      [-4, 2.2, -6],      // Prominent along the opening sightline
      [20, 5.5, -28],
      [-22, -1.5, -42],
    ];
    for (let i = 0; i < positions.length; i++) {
      const [x, y, z] = positions[i];
      const holder = new THREE.Group();
      const crystal = this.energyTemplate.clone(true);
      const ringA = new THREE.Mesh(this.crystalHaloRingGeo, this.crystalHaloRingMat);
      ringA.rotation.x = Math.PI * 0.35;
      const ringB = new THREE.Mesh(this.crystalHaloRingGeo, this.crystalHaloRingMat);
      ringB.rotation.set(-Math.PI * 0.35, Math.PI * 0.5, 0);
      ringB.scale.setScalar(0.82);
      const aura = new THREE.Mesh(this.crystalAuraGeo, this.crystalAuraMat);
      holder.add(crystal, ringA, ringB, aura);
      holder.position.set(x, y, z);
      this.training1Group.add(holder);

      this.pickups.push({
        mesh: holder,
        kind: 'energy',
        pos: new THREE.Vector3(x, y, z),
        vel: new THREE.Vector3(),
        phase: i * 2.1,
        active: true,
      });
    }
  }

  private updateTitleCamera(dt: number): void {
    const t = this.simTime;
    this.playerPos.set(Math.sin(t * 0.4) * 3.5, Math.sin(t * 0.7) * 0.8 - 1.2, 24);
    this.foxtrotGroup.position.copy(this.playerPos);
    this.foxtrotGroup.rotation.set(
      Math.sin(t * 0.65) * 0.06,
      Math.sin(t * 0.4) * 0.14,
      -Math.cos(t * 0.4) * 0.18
    );
    // Heroic rear-three-quarter framing showing Foxtrot 1 in lower-left third & scouts ahead
    this.tmpCamPos.set(
      this.playerPos.x,
      this.playerPos.y + 2.5,
      this.playerPos.z + 8.6.0
    );
    if (dt === 0) {
      this.world.camera.position.copy(this.tmpCamPos);
    } else {
      this.world.camera.position.lerp(this.tmpCamPos, 1 - Math.exp(-4 * dt));
    }
    this.world.camera.lookAt(this.playerPos.x, this.playerPos.y + 1.1, this.playerPos.z - 22);
  }

  private updatePlayer(dt: number): void {
    // Simplified, intuitive Arrow-key steering (+ WASD secondary aliases + touch joystick)
    let turnInput = 0;
    let pitchInput = 0;

    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) turnInput += 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) turnInput -= 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) pitchInput += 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) pitchInput -= 1;

    // Virtual joystick smoothly adds steering
    if (Math.abs(this.hud.touchState.moveX) > 0.05) {
      turnInput -= this.hud.touchState.moveX;
    }
    if (Math.abs(this.hud.touchState.moveY) > 0.05) {
      pitchInput -= this.hud.touchState.moveY;
    }

    turnInput = THREE.MathUtils.clamp(turnInput, -1, 1);
    pitchInput = THREE.MathUtils.clamp(pitchInput, -1, 1);

    // Smooth, responsive arcade space flight steering
    this.playerYaw += turnInput * 2.15 * dt;
    if (Math.abs(pitchInput) > 0.05) {
      this.playerPitch = THREE.MathUtils.clamp(this.playerPitch + pitchInput * 1.55 * dt, -0.52, 0.52);
    } else {
      // Gently auto-level pitch when Up/Down is released so flying feels effortless
      this.playerPitch = THREE.MathUtils.lerp(this.playerPitch, 0, 1 - Math.exp(-3.0 * dt));
    }

    const targetBank = THREE.MathUtils.clamp(turnInput * 0.58, -0.62, 0.62);
    this.playerBank = THREE.MathUtils.lerp(this.playerBank, targetBank, 1 - Math.exp(-8 * dt));

    // Compute Foxtrot 1 orientation
    this.tmpEuler.set(this.playerPitch, this.playerYaw, this.playerBank, 'YXZ');
    this.foxtrotGroup.quaternion.setFromEuler(this.tmpEuler);

    // Comfortable auto-cruise forward speed (no separate throttle juggling needed)
    const targetSpeed = 15.5;

    this.tmpForward.set(0, 0, -1).applyQuaternion(this.foxtrotGroup.quaternion).normalize();
    this.tmpRight.set(1, 0, 0).applyQuaternion(this.foxtrotGroup.quaternion).normalize();

    this.tmpVec.copy(this.tmpForward).multiplyScalar(targetSpeed);
    // Subtle lateral strafe feel when turning for crisp dodging
    this.tmpVec.addScaledVector(this.tmpRight, -turnInput * 5.2);
    this.playerVel.lerp(this.tmpVec, 1 - Math.exp(-6.5 * dt));
    this.playerPos.addScaledVector(this.playerVel, dt);

    // Soft spherical arena boundary keeps player in the training sector
    const horizDist = Math.hypot(this.playerPos.x, this.playerPos.z + 30);
    if (horizDist > ARENA_RADIUS) {
      const pull = (horizDist - ARENA_RADIUS) * 0.65;
      this.playerPos.x -= (this.playerPos.x / horizDist) * pull;
      this.playerPos.z -= ((this.playerPos.z + 30) / horizDist) * pull;
    }
    this.playerPos.y = THREE.MathUtils.clamp(this.playerPos.y, -ARENA_Y_LIMIT, ARENA_Y_LIMIT);

    // Crash detection: asteroids, drifting debris, enemy ships, and boss warship hull
    if (this.asteroidCrashCooldown > 0) this.asteroidCrashCooldown -= dt;
    let crashed = false;
    const crashNormal = this.tmpVec;

    for (const ast of this.world.asteroids) {
      const d = this.playerPos.distanceTo(ast.mesh.position);
      const minDist = ast.radius + 2.25;
      if (d < minDist && d > 0.01) {
        crashNormal.subVectors(this.playerPos, ast.mesh.position).normalize();
        this.playerPos.addScaledVector(crashNormal, minDist - d);
        crashed = true;
        break;
      }
    }
    if (!crashed && this.world.checkDebrisCollision(this.playerPos, this.simTime, crashNormal)) {
      crashed = true;
    }
    if (!crashed) {
      for (const s of this.scouts) {
        if (!s.alive) continue;
        const d = this.playerPos.distanceTo(s.pos);
        if (d < 3.6 && d > 0.01) {
          crashNormal.subVectors(this.playerPos, s.pos).normalize();
          this.playerPos.addScaledVector(crashNormal, 3.6 - d);
          s.homePos.addScaledVector(crashNormal, -5.0);
          s.pos.addScaledVector(crashNormal, -5.0);
          crashed = true;
          break;
        }
      }
    }
    if (!crashed && this.bossActive && !this.dockingBayOpen) {
      const d = this.playerPos.distanceTo(this.bossGroup.position);
      if (d < 14.5 && d > 0.01) {
        crashNormal.subVectors(this.playerPos, this.bossGroup.position).normalize();
        this.playerPos.addScaledVector(crashNormal, 14.5 - d);
        crashed = true;
      }
    }
    if (crashed && this.asteroidCrashCooldown <= 0) {
      this.asteroidCrashCooldown = 0.85;
      this.handlePlayerCrash(crashNormal);
    }

    this.foxtrotGroup.position.copy(this.playerPos);

    // Timers & Shield / Pepe space power visuals
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.shieldCooldownTimer > 0) this.shieldCooldownTimer -= dt;
    if (this.spaceAirDeflectTimer > 0) this.spaceAirDeflectTimer = Math.max(0, this.spaceAirDeflectTimer - dt);
    if (this.spaceEarthShieldTimer > 0) {
      this.spaceEarthShieldTimer = Math.max(0, this.spaceEarthShieldTimer - dt);
      if (this.spaceRockShieldGroup) {
        this.spaceRockShieldGroup.visible = this.spaceEarthShieldTimer > 0;
        this.spaceRockShieldGroup.rotation.y += dt * 2.6;
        this.spaceRockShieldGroup.rotation.z = Math.sin(this.simTime * 2.4) * 0.18;
      }
    } else if (this.spaceRockShieldGroup) {
      this.spaceRockShieldGroup.visible = false;
    }

    if (this.spacePepeGlowMesh) {
      if (this.pepePowerActiveTimer > 0) {
        this.spacePepeGlowMesh.visible = true;
        const pulse = 1.0 + Math.sin(this.simTime * 24) * 0.12;
        this.spacePepeGlowMesh.scale.set(0.95 * pulse, 0.68 * pulse, 1.2 * pulse);
      } else {
        this.spacePepeGlowMesh.visible = false;
      }
    }

    // Flash ship while invulnerable after taking a hit
    if (this.foxtrotModel) {
      this.foxtrotModel.visible = this.invulnTimer <= 0 || Math.floor(this.simTime * 22) % 2 === 0;
    }

    if (this.shieldActiveTimer > 0) {
      this.shieldActiveTimer -= dt;
      this.shieldMat.uniforms.uTime.value = this.simTime;
      const fade = Math.min(1, this.shieldActiveTimer / 0.35);
      this.shieldMat.uniforms.uStrength.value = fade;
    } else {
      this.shieldMat.uniforms.uStrength.value = 0;
    }

    // Continuous shooting while holding Space (or optional mouse click)
    if ((this.keys.has('Space') || this.mouseDown) && this.fireCooldown <= 0) {
      this.firePlayerLasers();
    }

    // Flame exhaust animation + subtle twin-nozzle exhaust embers
    const speedNorm = 1.05;
    this.animateFoxtrotExhaust(dt, speedNorm);
    this.flameTrailAccum += dt * 16;
    while (this.flameTrailAccum >= 1) {
      this.flameTrailAccum -= 1;
      const side = Math.random() > 0.5 ? 0.44 : -0.44;
      const nozzlePos = this.tmpVec
        .set(side, -0.02, 2.45)
        .applyQuaternion(this.foxtrotGroup.quaternion)
        .add(this.playerPos);
      this.spawnParticle(
        nozzlePos,
        this.tmpVec2.copy(this.tmpForward).multiplyScalar(-8.5).add(
          new THREE.Vector3((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9)
        ),
        'flame',
        0.16,
        0.24,
        0.04
      );
    }
  }

  private animateFoxtrotExhaust(_dt: number, power: number): void {
    const flicker = 0.88 + Math.sin(this.simTime * 42) * 0.14 + Math.cos(this.simTime * 27) * 0.08;
    if (this.flameOuter) {
      this.flameOuter.scale.set(0.95 + (power - 0.8) * 0.25, 0.95 + (power - 0.8) * 0.25, power * flicker);
    }
    if (this.flameInner) {
      this.flameInner.scale.set(1.0, 1.0, power * (0.95 + Math.sin(this.simTime * 55) * 0.16));
    }
    this.world.fxLightA.color.setHex(0xff7722);
    this.world.fxLightA.intensity = 4.2 + flicker * 1.4;
    this.tmpVec.set(0, 0.15, 2.75).applyQuaternion(this.foxtrotGroup.quaternion).add(this.playerPos);
    this.world.fxLightA.position.copy(this.tmpVec);
    this.world.fxLightB.intensity = 0;
    this.world.fxLightC.intensity = 0;
  }

  private updateFollowCamera(dt: number): void {
    // Close chase camera behind & slightly above Foxtrot 1, offset to the right so
    // Foxtrot 1 sits in the lower-left third at a three-quarter rear angle.
    // Smoothly lag camera yaw & pitch behind the ship when turning.
    const yawLag = 1 - Math.exp(-3.8 * dt);
    const pitchLag = 1 - Math.exp(-4.4 * dt);
    this.camYaw = THREE.MathUtils.lerp(this.camYaw, this.playerYaw, yawLag);
    this.camPitch = THREE.MathUtils.lerp(this.camPitch, this.playerPitch * 0.72, pitchLag);

    this.tmpEuler.set(this.camPitch, this.camYaw, 0, 'YXZ');
    this.tmpQuat.setFromEuler(this.tmpEuler);
    this.tmpForward.set(0, 0, -1).applyQuaternion(this.tmpQuat).normalize();
    this.tmpRight.set(1, 0, 0).applyQuaternion(this.tmpQuat).normalize();
    this.tmpUp.set(0, 1, 0);

    // Close rear-right-above chase offset
    this.tmpCamPos
      .copy(this.playerPos)
      .addScaledVector(this.tmpForward, -8.6)
      .addScaledVector(this.tmpUp, 2.5)
      .addScaledVector(this.tmpRight, 0);

    this.world.camera.position.lerp(this.tmpCamPos, 1 - Math.exp(-6.5 * dt));

    // Look ahead, slightly above, and slightly right so Foxtrot 1 sits in the lower-left third
    this.tmpCamLook
      .copy(this.playerPos)
      .addScaledVector(this.tmpForward, 24)
      .addScaledVector(this.tmpUp, 1.1)
      .addScaledVector(this.tmpRight, 0);
    this.camLookCurrent.lerp(this.tmpCamLook, 1 - Math.exp(-7.2 * dt));

    // Apply snappy multi-axis camera shake when firing, getting hit, or crashing
    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 3.8);
      const s = this.cameraShake * this.cameraShake * 0.75 + this.cameraShake * 0.22;
      const sx = (Math.sin(this.simTime * 71.3) * 0.55 + (Math.random() - 0.5) * 0.9) * s;
      const sy = (Math.cos(this.simTime * 63.7) * 0.55 + (Math.random() - 0.5) * 0.9) * s;
      this.world.camera.position.x += sx;
      this.world.camera.position.y += sy;
      this.tmpVec.copy(this.camLookCurrent);
      this.tmpVec.x += sx * 0.65;
      this.tmpVec.y += sy * 0.65;
      this.world.camera.lookAt(this.tmpVec);
    } else {
      this.world.camera.lookAt(this.camLookCurrent);
    }
  }

  /**
   * Finds the best alive Helios Scout inside Foxtrot 1's forward firing cone for smooth aim-assist.
   */
  private findForwardAimAssistTarget(): HeliosScout | null {
    this.tmpForward.set(0, 0, -1).applyQuaternion(this.foxtrotGroup.quaternion).normalize();
    let best: HeliosScout | null = null;
    let bestScore = Infinity;
    const minCosAngle = Math.cos(THREE.MathUtils.degToRad(22));

    for (const s of this.scouts) {
      if (!s.alive) continue;
      this.tmpVec2.subVectors(s.pos, this.playerPos);
      const dist = this.tmpVec2.length();
      if (dist < 2 || dist > 105) continue;
      const cosAng = this.tmpVec2.dot(this.tmpForward) / dist;
      if (cosAng < minCosAngle) continue;
      // Prefer targets closest to center crosshair, slightly weighted by proximity
      const score = (1 - cosAng) * 140 + dist * 0.15;
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }
    return best;
  }

  private firePlayerLasers(overrideNdc?: THREE.Vector2): void {
    this.fireCooldown = 0.18;
    this.cameraShake = Math.max(this.cameraShake, 0.18);
    this.audio.playLaser();

    this.tmpForward.set(0, 0, -1).applyQuaternion(this.foxtrotGroup.quaternion).normalize();
    const aimPoint = this.tmpVec.copy(this.playerPos).addScaledVector(this.tmpForward, 85);

    if (overrideNdc) {
      // Touch tap-to-shoot aims toward tapped point with soft aim-assist
      this.tmpRaycaster.setFromCamera(overrideNdc, this.world.camera);
      aimPoint.copy(this.tmpRaycaster.ray.origin).addScaledVector(this.tmpRaycaster.ray.direction, 85);
      let bestScout: HeliosScout | null = null;
      let bestRayDist = 5.2;
      for (const s of this.scouts) {
        if (!s.alive) continue;
        const distToRay = this.tmpRaycaster.ray.distanceToPoint(s.pos);
        if (distToRay < bestRayDist) {
          bestRayDist = distToRay;
          bestScout = s;
        }
      }
      if (bestScout) aimPoint.copy(bestScout.pos);
    } else {
      // Spacebar forward firing with smart forward-cone aim-assist
      const assistTarget = this.findForwardAimAssistTarget();
      if (assistTarget) {
        aimPoint.copy(assistTarget.pos);
      }
    }

    // Spawn twin orange bolts from Foxtrot 1's left & right side cannon pods
    const podOffsets = [
      new THREE.Vector3(-0.62, 0.05, -2.05),
      new THREE.Vector3(0.62, 0.05, -2.05),
    ];
    for (const off of podOffsets) {
      const muzzle = off.applyQuaternion(this.foxtrotGroup.quaternion).add(this.playerPos);
      const dir = this.tmpVec2.subVectors(aimPoint, muzzle).normalize();
      this.spawnProjectile('player', muzzle, dir.multiplyScalar(96), 14, null);
      this.spawnParticle(muzzle, dir.clone().multiplyScalar(0.15), 'flame', 0.12, 0.85, 0.1);
    }
  }

  private handleTouchShoot(screenX: number, screenY: number): void {
    if (this.screen !== 'playing') return;
    if (this.mode === 'mission_control' || this.mode === 'mission1_intro' || this.mode === 'character_select' || this.mode === 'mission1_outro') return;
    if (this.isFootMode()) {
      this.boarding.tryShoot();
      return;
    }
    if (this.fireCooldown > 0) return;
    const ndc = new THREE.Vector2(
      (screenX / Math.max(window.innerWidth, 1)) * 2 - 1,
      -(screenY / Math.max(window.innerHeight, 1)) * 2 + 1
    );
    this.firePlayerLasers(ndc);
  }

  private tryFireLockonBlast(): void {
    if (this.screen !== 'playing') return;
    if (this.energyCrystals < MAX_ENERGY) {
      this.hud.showToast(`Need ${MAX_ENERGY - this.energyCrystals} more Energy Crystal(s)!`, 1.6);
      return;
    }
    const targetScout = this.findForwardAimAssistTarget() ?? this.findNearestScout();
    const targetTurret = !targetScout && this.bossActive ? this.findNearestAliveTurret() : null;
    if (!targetScout && !targetTurret) return;

    this.energyCrystals = 0;
    this.energyRespawnTimer = 3.2;
    this.cameraShake = Math.max(this.cameraShake, 0.65);
    this.audio.playLockonBlast();
    this.hud.showToast('CHARGED BLAST FIRED!', 1.8);
    if (this.mode === 'training1') {
      this.setObjective('Destroy remaining Helios scouts');
    }

    const origin = this.tmpVec
      .set(0, 0.2, -2.2)
      .applyQuaternion(this.foxtrotGroup.quaternion)
      .add(this.playerPos);
    const targetPos = targetScout ? targetScout.pos : targetTurret!.worldPos;
    const dir = this.tmpVec2.subVectors(targetPos, origin).normalize();
    this.spawnProjectile('blast', origin, dir.multiplyScalar(54), 120, targetScout, targetTurret);

    for (let i = 0; i < 14; i++) {
      const randVel = new THREE.Vector3(
        (Math.random() - 0.5) * 18,
        (Math.random() - 0.5) * 18,
        (Math.random() - 0.5) * 18
      );
      this.spawnParticle(origin, randVel, 'cyan', 0.45, 1.3, 0.1);
    }
  }

  private tryActivateShield(): void {
    if (this.screen !== 'playing') return;
    if (this.shieldCooldownTimer > 0) return;
    this.shieldActiveTimer = 1.65;
    this.shieldCooldownTimer = 4.5;
    this.audio.playShield();
    this.hud.showToast('Shield Pulse Active!', 1.2);
  }

  private updateScoutsIdle(dt: number): void {
    for (const s of this.scouts) {
      if (!s.alive) continue;
      s.orbitPhase += s.orbitSpeed * dt;
      s.pos.set(
        s.homePos.x + Math.cos(s.orbitPhase) * s.orbitRadius,
        s.homePos.y + Math.sin(s.orbitPhase * 1.4) * 2.5,
        s.homePos.z + Math.sin(s.orbitPhase) * s.orbitRadius
      );
      s.group.position.copy(s.pos);
      s.group.lookAt(this.playerPos);
    }
  }

  private updateScouts(dt: number): void {
    for (const s of this.scouts) {
      if (!s.alive) continue;
      s.orbitPhase += s.orbitSpeed * dt;
      s.pos.set(
        s.homePos.x + Math.cos(s.orbitPhase) * s.orbitRadius,
        s.homePos.y + Math.sin(s.orbitPhase * 1.3) * 3.0,
        s.homePos.z + Math.sin(s.orbitPhase) * s.orbitRadius
      );
      s.group.position.copy(s.pos);

      // Face player smoothly
      const lookMat = new THREE.Matrix4().lookAt(s.pos, this.playerPos, THREE.Object3D.DEFAULT_UP);
      this.tmpQuat.setFromRotationMatrix(lookMat);
      s.group.quaternion.slerp(this.tmpQuat, 1 - Math.exp(-3.5 * dt));

      // Hit flash recovery
      if (s.hitFlash > 0) {
        s.hitFlash = Math.max(0, s.hitFlash - dt * 5);
        s.group.scale.setScalar(1 + s.hitFlash * 0.14);
      } else {
        s.group.scale.setScalar(1);
      }

      // Slow, telegraphed attacks firing vivid red plasma shots
      const distToPlayer = s.pos.distanceTo(this.playerPos);
      if (distToPlayer < 88) {
        if (s.telegraphTimer > 0) {
          s.telegraphTimer -= dt;
          if (s.eyeMesh) {
            const pulse = 1.0 + Math.sin(this.simTime * 36) * 0.22;
            s.eyeMesh.scale.setScalar(pulse);
          }
          if (s.telegraphTimer <= 0) {
            if (s.eyeMesh) s.eyeMesh.scale.setScalar(1);
            const dir = this.tmpVec.subVectors(this.playerPos, s.pos).normalize();
            const spawnPos = this.tmpVec2.copy(s.pos).addScaledVector(dir, 1.8);
            this.spawnProjectile('enemy', spawnPos, dir.multiplyScalar(25), this.getSpaceEnemyShotDamage(), null);
            this.audio.playEnemyShot();
            s.fireCooldown = (3.2 + Math.random() * 1.6) / this.getEnemyFireRateMult();
          }
        } else {
          s.fireCooldown -= dt;
          if (s.fireCooldown <= 0) {
            s.telegraphTimer = 0.72;
          }
        }
      }
    }
  }

  private damageScout(scout: HeliosScout, amount: number, isBlast = false): void {
    if (!scout.alive) return;
    scout.hp -= amount;
    scout.hitFlash = 1.0;

    if (scout.hp <= 0) {
      scout.alive = false;
      this.training1Group.remove(scout.group);
      this.score += isBlast ? 250 : 150;
      this.cameraShake = Math.max(this.cameraShake, isBlast ? 0.85 : 0.48);
      this.audio.playExplosion();

      // Dramatic orange fireball + tumbling hull debris explosion!
      const coreCount = isBlast ? 5 : 3;
      for (let i = 0; i < coreCount; i++) {
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 4
        );
        this.spawnParticle(scout.pos, vel, 'fireballCore', 0.48 + Math.random() * 0.2, 2.0, 4.6);
      }

      const flameCount = isBlast ? 22 : 16;
      for (let i = 0; i < flameCount; i++) {
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * 20,
          (Math.random() - 0.5) * 20,
          (Math.random() - 0.5) * 20
        );
        const kind = i % 3 === 0 ? 'fireballRed' : 'fireballOrange';
        this.spawnParticle(scout.pos, vel, kind, 0.55 + Math.random() * 0.38, 1.5 + Math.random() * 0.9, 0.25);
      }

      // Tumbling metallic & golden hull debris chunks flying out of the fireball
      const debrisCount = isBlast ? 14 : 10;
      for (let i = 0; i < debrisCount; i++) {
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * 30,
          (Math.random() - 0.5) * 30,
          (Math.random() - 0.5) * 30
        );
        const kind = i % 2 === 0 ? 'debrisDark' : 'debrisGold';
        this.spawnParticle(scout.pos, vel, kind, 0.95 + Math.random() * 0.5, 0.9 + Math.random() * 0.7, 0.35, true);
      }

      // Bright orange/gold embers (plus blue shock sparks if killed by charged blast)
      for (let i = 0; i < 10; i++) {
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * 34,
          (Math.random() - 0.5) * 34,
          (Math.random() - 0.5) * 34
        );
        this.spawnParticle(scout.pos, vel, isBlast && i % 2 === 0 ? 'cyan' : 'spark', 0.45 + Math.random() * 0.25, 0.9, 0.06);
      }

      // Drop glowing cyan Keronoid crystals (2-3) and floating ship parts (1-2)
      this.spawnLootDrop(scout.pos);

      // Check wave completion!
      if (this.getAliveScouts().length === 0) {
        if (this.mode === 'mission1_space' && !this.bossActive) {
          this.spawnHeliosBoss();
        } else if (this.mode === 'training1') {
          this.triggerVictory();
        }
      }
    } else {
      this.audio.playHit();
      for (let i = 0; i < 6; i++) {
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        );
        this.spawnParticle(scout.pos, vel, 'spark', 0.28, 0.9, 0.1);
      }
    }
  }

  private findNearestAliveTurret(): BossTurret | null {
    let best: BossTurret | null = null;
    let bestDist = Infinity;
    for (const t of this.bossTurrets) {
      if (!t.alive) continue;
      const d = t.worldPos.distanceTo(this.playerPos);
      if (d < bestDist) {
        bestDist = d;
        best = t;
      }
    }
    return best;
  }

  private updateHeliosBoss(dt: number): void {
    // Dramatic warp-in approach to hover at (0, 4, -58)
    if (this.bossArrivalProgress < 1) {
      this.bossArrivalProgress = Math.min(1, this.bossArrivalProgress + dt * 0.45);
      const ease = 1 - Math.pow(1 - this.bossArrivalProgress, 3);
      this.bossGroup.position.set(0, THREE.MathUtils.lerp(18, 4, ease), THREE.MathUtils.lerp(-165, -58, ease));
    } else {
      // Gentle looming warship drift
      this.bossGroup.position.x = Math.sin(this.simTime * 0.22) * 8.0;
      this.bossGroup.position.y = 4 + Math.sin(this.simTime * 0.45) * 1.4;
    }
    this.bossGroup.updateMatrixWorld(true);

    // Update 4 Gun Turrets
    let aliveTurrets = 0;
    for (const t of this.bossTurrets) {
      if (!t.alive) continue;
      aliveTurrets++;
      t.node.getWorldPosition(t.worldPos);

      if (t.hitFlash > 0) {
        t.hitFlash = Math.max(0, t.hitFlash - dt * 6);
        t.node.scale.setScalar(1 + t.hitFlash * 0.18);
      } else {
        t.node.scale.setScalar(1);
      }

      if (this.bossArrivalProgress >= 0.85) {
        t.fireCooldown -= dt;
        if (t.fireCooldown <= 0) {
          t.fireCooldown = (2.4 + Math.random() * 1.2) / this.getEnemyFireRateMult();
          const dir = this.tmpVec.subVectors(this.playerPos, t.worldPos).normalize();
          const spawnPos = this.tmpVec2.copy(t.worldPos).addScaledVector(dir, 2.5);
          this.spawnProjectile('enemy', spawnPos, dir.multiplyScalar(28), this.getSpaceEnemyShotDamage(), null, null);
          this.audio.playEnemyShot();
        }
      }
    }

    // Open Docking Bay once all 4 turrets are destroyed!
    if (aliveTurrets === 0 && !this.dockingBayOpen) {
      this.dockingBayOpen = true;
      this.audio.playVictory();
      const sibling = this.selectedPilot === 'asher' ? 'Ashlyn' : 'Asher';
      this.hud.showRadioMessage(
        {
          speaker: sibling,
          portrait: sibling === 'Ashlyn' ? 'assets/portraits/ashlyn.png' : 'assets/portraits/asher.png',
          text: 'All turrets down! The docking bay is wide open—fly Foxtrot 1 right into the glowing hangar!',
        },
        6.0
      );
      this.setObjective('Fly into the docking bay', 'NEW OBJECTIVE: DOCK WITH THE BOSS SHIP');
    }

    if (this.dockingBayOpen) {
      // Slide docking bay blast doors wide open
      if (this.bayDoorL) this.bayDoorL.position.x = THREE.MathUtils.lerp(this.bayDoorL.position.x, -3.2, 1 - Math.exp(-3.5 * dt));
      if (this.bayDoorR) this.bayDoorR.position.x = THREE.MathUtils.lerp(this.bayDoorR.position.x, 3.2, 1 - Math.exp(-3.5 * dt));

      const bayPos = new THREE.Vector3();
      if (this.dockingBayObj) {
        this.dockingBayObj.getWorldPosition(bayPos);
      } else {
        bayPos.copy(this.bossGroup.position).add(new THREE.Vector3(0, -2, 12));
      }

      if (this.bossDockBeacon) {
        this.bossDockBeacon.visible = true;
        // Local docking bay is at (0, -2.1, -11.0) in scaled boss space
        this.bossDockBeacon.position.set(0, -2.2, -13.5);
        this.bossDockBeacon.rotation.z = this.simTime * 1.4;
        const pulse = 1 + Math.sin(this.simTime * 5.0) * 0.12;
        this.bossDockBeacon.scale.setScalar(pulse);
      }

      // Fly Foxtrot 1 into the glowing docking bay to board!
      if (this.playerPos.distanceTo(bayPos) < 11.5) {
        this.startMission1Boarding();
      }
    }
  }

  private damageBossTurret(turret: BossTurret, amount: number, isBlast = false): void {
    if (!turret.alive) return;
    turret.hp -= amount;
    turret.hitFlash = 1.0;

    if (turret.hp <= 0) {
      turret.alive = false;
      turret.node.visible = false;
      this.score += isBlast ? 350 : 250;
      this.cameraShake = Math.max(this.cameraShake, 0.85);
      this.audio.playExplosion();
      for (let i = 0; i < 26; i++) {
        this.spawnParticle(
          turret.worldPos,
          new THREE.Vector3((Math.random() - 0.5) * 28, (Math.random() - 0.5) * 28, (Math.random() - 0.5) * 28),
          i % 2 === 0 ? 'flame' : 'spark',
          0.6 + Math.random() * 0.35,
          1.7,
          0.1
        );
      }
      this.spawnLootDrop(turret.worldPos);
      let rem = 0;
      for (const t of this.bossTurrets) if (t.alive) rem++;
      if (rem > 0) {
        this.hud.showToast(`Turret Destroyed! (${4 - rem}/4)`, 2.0);
      }
    } else {
      this.audio.playHit();
      this.spawnBurst(turret.worldPos, 'spark', 6);
    }
  }

  private updateMission1Outro(dt: number): void {
    this.outroTimer += dt;
    this.animateFoxtrotExhaust(dt, 2.2);

    // Foxtrot 1 blasts out of the docking bay at full speed toward +Z and banks gracefully away!
    const t = this.outroTimer;
    this.playerPos.set(
      Math.sin(Math.max(0, t - 1.2) * 0.55) * 16,
      -1.5 + t * 2.8,
      12 + t * 28
    );
    this.foxtrotGroup.position.copy(this.playerPos);
    this.foxtrotGroup.rotation.set(0.10, Math.PI + Math.sin(t * 0.4) * 0.25, -Math.min(0.45, Math.max(0, t - 1.0) * 0.22));

    // Flame trail behind Foxtrot 1
    this.spawnParticle(
      this.playerPos.clone().add(new THREE.Vector3(0, 0, -2.5)),
      new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, -10),
      Math.random() > 0.4 ? 'flame' : 'spark',
      0.35,
      1.3,
      0.1
    );

    // Chain explosions cracking the Helios Boss Ship apart (t = 0.8s .. 4.2s)
    if (t > 0.7 && t < 4.3) {
      const targetStage = Math.floor((t - 0.7) / 0.42);
      if (targetStage > this.outroBlastStage) {
        this.outroBlastStage = targetStage;
        this.audio.playExplosion();
        const bx = (Math.random() - 0.5) * 26;
        const by = (Math.random() - 0.5) * 9;
        const bz = (Math.random() - 0.5) * 28;
        const bpos = new THREE.Vector3(bx, by, bz);
        for (let i = 0; i < 20; i++) {
          this.spawnParticle(
            bpos,
            new THREE.Vector3((Math.random() - 0.5) * 24, (Math.random() - 0.5) * 24, (Math.random() - 0.5) * 24),
            i % 2 === 0 ? 'flame' : 'spark',
            0.7 + Math.random() * 0.35,
            2.2,
            0.15
          );
        }
      }
      // Boss warship shudders & cracks apart
      this.bossGroup.position.set(
        (Math.random() - 0.5) * 0.8,
        (Math.random() - 0.5) * 0.8,
        (Math.random() - 0.5) * 0.8
      );
      this.bossGroup.rotation.z = Math.sin(t * 9) * 0.08;
    }

    // HUGE Golden Explosion at t = 4.3s!
    if (t >= 4.3 && this.outroBigBoomMesh) {
      if (!this.outroBigBoomMesh.visible) {
        this.outroBigBoomMesh.visible = true;
        this.outroBigBoomMesh.position.set(0, 1, 0);
        this.bossGroup.visible = false;
        this.audio.playExplosion();
        this.audio.playLockonBlast();
        for (let i = 0; i < 55; i++) {
          this.spawnParticle(
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3((Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60),
            i % 3 === 0 ? 'flame' : 'spark',
            1.4 + Math.random() * 0.6,
            3.5,
            0.2
          );
        }
      }
      const boomAge = t - 4.3;
      const sc = 3 + boomAge * 26;
      this.outroBigBoomMesh.scale.setScalar(sc);
      const bMat = this.outroBigBoomMesh.material as THREE.MeshBasicMaterial;
      bMat.opacity = Math.max(0, 0.95 - boomAge * 0.42);
    }

    // Mission Control sibling cheers on the radio at t = 5.0s!
    if (t >= 5.0 && !this.outroRadioFired) {
      this.outroRadioFired = true;
      const sibling = this.selectedPilot === 'asher' ? 'Ashlyn' : 'Asher';
      this.audio.playRadio();
      this.hud.showRadioMessage(
        {
          speaker: sibling,
          portrait: sibling === 'Ashlyn' ? 'assets/portraits/ashlyn.png' : 'assets/portraits/asher.png',
          text: 'WOOHOO!! Direct hit—Helios Ship One is space dust! Amazing flying, welcome home!',
        },
        5.0
      );
    }

    // Cinematic exterior camera framing both Foxtrot 1 escaping and the exploding boss warship!
    const camX = THREE.MathUtils.lerp(28, 48, Math.min(1, t / 6.5));
    const camY = THREE.MathUtils.lerp(14, 24, Math.min(1, t / 6.5));
    const camZ = THREE.MathUtils.lerp(42, 92, Math.min(1, t / 6.5));
    this.world.camera.position.set(camX, camY, camZ);
    this.world.camera.lookAt(
      THREE.MathUtils.lerp(0, this.playerPos.x * 0.35, Math.min(1, t / 6.5)),
      THREE.MathUtils.lerp(2, this.playerPos.y * 0.35, Math.min(1, t / 6.5)),
      THREE.MathUtils.lerp(6, this.playerPos.z * 0.32, Math.min(1, t / 6.5))
    );

    // Finish Final Cutscene -> enter Step 1 Mission 1 Complete salvage screen
    if (t >= 7.8) {
      this.score += 1000;
      this.audio.playVictory();
      this.openMissionComplete();
    }
  }

  private spawnLootDrop(origin: THREE.Vector3): void {
    const keroCount = 2 + (Math.random() > 0.5 ? 1 : 0);
    if (this.keronoidTemplate) {
      for (let i = 0; i < keroCount; i++) {
        const mesh = this.keronoidTemplate.clone(true);
        const offset = new THREE.Vector3(
          (Math.random() - 0.5) * 3.5,
          (Math.random() - 0.5) * 2.5,
          (Math.random() - 0.5) * 3.5
        );
        const pos = origin.clone().add(offset);
        mesh.position.copy(pos);
        this.training1Group.add(mesh);
        this.pickups.push({
          mesh,
          kind: 'keronoid',
          pos,
          vel: offset.clone().multiplyScalar(1.6),
          phase: Math.random() * Math.PI * 2,
          active: true,
        });
      }
    }

    if (this.shipPartTemplate) {
      const partCount = 1 + (Math.random() > 0.55 ? 1 : 0);
      for (let i = 0; i < partCount; i++) {
        const mesh = this.shipPartTemplate.clone(true);
        const offset = new THREE.Vector3(
          (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 3,
          (Math.random() - 0.5) * 4
        );
        const pos = origin.clone().add(offset);
        mesh.position.copy(pos);
        this.training1Group.add(mesh);
        this.pickups.push({
          mesh,
          kind: 'part',
          pos,
          vel: offset.clone().multiplyScalar(1.4),
          phase: Math.random() * Math.PI * 2,
          active: true,
        });
      }
    }
  }

  private damagePlayer(amount: number): void {
    if (this.invulnTimer > 0 || this.screen !== 'playing') return;
    this.health -= amount;
    this.cameraShake = Math.max(this.cameraShake, 0.85);
    this.audio.playDamage();

    if (this.isSpaceMode()) {
      for (let i = 0; i < 10; i++) {
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16
        );
        this.spawnParticle(this.playerPos, vel, 'red', 0.35, 1.1, 0.1);
      }
    }

    if (this.health <= 0) {
      this.lives -= 1;
      if (this.lives > 0) {
        this.health = MAX_HEALTH;
        this.invulnTimer = 2.4;
        if (this.isSpaceMode()) {
          this.shieldActiveTimer = 1.8;
          this.hud.showToast(`Hull Restored! ${this.lives} Life Remaining`, 2.2);
        } else {
          this.boarding.shieldActiveTimer = 1.8;
          this.hud.showToast(`Suit Restored! ${this.lives} Life Remaining`, 2.2);
        }
      } else {
        this.health = 0;
        this.screen = 'gameover';
        this.outcome = 'defeat';
      }
    }
  }

  private triggerVictory(): void {
    this.screen = 'gameover';
    this.outcome = 'victory';
    this.audio.playVictory();
    for (let i = 0; i < 24; i++) {
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 20,
        4 + Math.random() * 14,
        (Math.random() - 0.5) * 20
      );
      this.spawnParticle(this.playerPos, vel, i % 2 === 0 ? 'cyan' : 'spark', 1.1, 1.4, 0.1);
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

      // Homing curve for charged Lock-On Blast (tracks Scouts OR Boss Turrets!)
      if (p.owner === 'blast') {
        if (p.homingTarget && p.homingTarget.alive) {
          const desired = this.tmpVec.subVectors(p.homingTarget.pos, p.pos).normalize().multiplyScalar(58);
          p.vel.lerp(desired, 1 - Math.exp(-7.5 * dt));
        } else if (p.homingTurret && p.homingTurret.alive) {
          const desired = this.tmpVec.subVectors(p.homingTurret.worldPos, p.pos).normalize().multiplyScalar(58);
          p.vel.lerp(desired, 1 - Math.exp(-7.5 * dt));
        } else {
          p.homingTarget = this.findNearestScout();
          p.homingTurret = !p.homingTarget && this.bossActive ? this.findNearestAliveTurret() : null;
        }
        this.spawnParticle(
          p.pos,
          new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4),
          'cyan',
          0.32,
          1.2,
          0.1
        );
      }

      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);

      if (p.owner === 'player' || p.owner === 'blast') {
        const hitRadius = p.owner === 'blast' ? 3.8 : 2.6;
        let hit = false;
        for (const s of this.scouts) {
          if (!s.alive) continue;
          if (p.pos.distanceTo(s.pos) < hitRadius) {
            this.damageScout(s, p.damage, p.owner === 'blast');
            p.active = false;
            p.mesh.visible = false;
            hit = true;
            break;
          }
        }
        if (!hit && this.bossActive) {
          const turretHitRadius = p.owner === 'blast' ? 4.8 : 3.6;
          for (const t of this.bossTurrets) {
            if (!t.alive) continue;
            if (p.pos.distanceTo(t.worldPos) < turretHitRadius) {
              this.damageBossTurret(t, p.damage, p.owner === 'blast');
              p.active = false;
              p.mesh.visible = false;
              break;
            }
          }
        }
      } else if (p.owner === 'enemy') {
        const dist = p.pos.distanceTo(this.playerPos);
        const deflecting =
          this.shieldActiveTimer > 0 ||
          this.spaceAirDeflectTimer > 0 ||
          this.spaceEarthShieldTimer > 0;
        if (deflecting && dist < 4.4) {
          // Shield Pulse, Air Gust (3s), or Earth Rock Shield blocks/deflects incoming enemy shots!
          p.active = false;
          p.mesh.visible = false;
          this.audio.playShield();
          const fxKey = this.spaceAirDeflectTimer > 0 ? 'air' : this.spaceEarthShieldTimer > 0 ? 'earth' : 'cyan';
          for (let i = 0; i < 8; i++) {
            this.spawnParticle(
              p.pos,
              new THREE.Vector3((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16),
              fxKey,
              0.3,
              1.0,
              0.1
            );
          }
        } else if (dist < 2.4) {
          p.active = false;
          p.mesh.visible = false;
          this.damagePlayer(p.damage);
        }
      }
    }
  }

  private updatePickups(dt: number, allowCollect: boolean): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      if (!pk.active) continue;

      pk.vel.multiplyScalar(Math.exp(-2.2 * dt));
      pk.pos.addScaledVector(pk.vel, dt);
      pk.phase += dt * 2.4;

      pk.mesh.position.set(pk.pos.x, pk.pos.y + Math.sin(pk.phase) * 0.45, pk.pos.z);
      pk.mesh.rotation.y += (pk.kind === 'energy' ? 1.2 : 1.9) * dt;
      if (pk.kind === 'part') pk.mesh.rotation.x += 1.1 * dt;

      if (!allowCollect) continue;

      const dist = pk.pos.distanceTo(this.playerPos);
      const magnetRadius = pk.kind === 'energy' ? 9.5 : 14.0;
      const collectRadius = pk.kind === 'energy' ? 3.8 : 3.2;

      if (dist < magnetRadius) {
        const pull = this.tmpVec.subVectors(this.playerPos, pk.pos).normalize();
        pk.pos.addScaledVector(pull, (24 + (magnetRadius - dist) * 2.2) * dt);
      }

      if (dist < collectRadius) {
        pk.active = false;
        this.training1Group.remove(pk.mesh);
        this.pickups.splice(i, 1);

        if (pk.kind === 'keronoid') {
          this.keronoids += 1;
          this.score += 50;
          this.audio.playKeronoid();
          this.spawnBurst(pk.pos, 'cyan', 8);
        } else if (pk.kind === 'part') {
          this.shipParts += 1;
          this.score += 35;
          this.health = Math.min(MAX_HEALTH, this.health + 8);
          this.audio.playKeronoid();
          this.spawnBurst(pk.pos, 'spark', 8);
        } else if (pk.kind === 'energy') {
          this.energyCrystals = Math.min(MAX_ENERGY, this.energyCrystals + 1);
          this.score += 100;
          this.audio.playEnergyCrystal();
          this.spawnBurst(pk.pos, 'cyan', 14);
          if (this.energyCrystals >= MAX_ENERGY) {
            if (this.mode === 'training1') {
              this.setObjective(
                this.hud.touchState.isTouchDevice
                  ? 'Tap BLAST to fire charged blast'
                  : 'Press E to fire charged blast',
                this.hud.touchState.isTouchDevice
                  ? 'NEW OBJECTIVE: FIRE CHARGED BLAST'
                  : 'NEW OBJECTIVE: FIRE CHARGED BLAST [E]'
              );
              if (this.t1CoachStage < 3) {
                this.t1CoachStage = 3;
                this.audio.playRadio();
                this.hud.showRadioMessage(
                  {
                    speaker: 'Commander',
                    portrait: 'assets/portraits/commander.png',
                    text: this.hud.touchState.isTouchDevice
                      ? 'Charged blast is hot! Lock onto a Helios scout and tap BLAST!'
                      : 'Charged blast is hot! Aim near a Helios scout and press E to unleash it!',
                  },
                  5.5
                );
              }
            } else {
              this.hud.showToast(
                this.hud.touchState.isTouchDevice
                  ? 'CHARGED BLAST READY! Tap BLAST!'
                  : 'CHARGED BLAST READY! Press E!',
                2.8
              );
            }
          } else {
            this.hud.showToast(`Energy Crystal ${this.energyCrystals}/${MAX_ENERGY}`, 1.4);
            if (this.mode === 'training1' && this.t1CoachStage < 2) {
              this.t1CoachStage = 2;
              this.audio.playRadio();
              this.hud.showRadioMessage(
                {
                  speaker: 'Commander',
                  portrait: 'assets/portraits/commander.png',
                  text: 'Nice grab! Collect 3 glowing blue Energy Crystals to charge your lock-on blast.',
                },
                5.0
              );
            }
          }
        }
      }
    }
  }

  private findBestOnScreenScout(w: number, h: number): HeliosScout | null {
    const assist = this.findForwardAimAssistTarget();
    if (assist) {
      const proj = this.tmpVec.copy(assist.pos).project(this.world.camera);
      if (proj.z < 1) {
        const sx = (proj.x * 0.5 + 0.5) * w;
        const sy = (-proj.y * 0.5 + 0.5) * h;
        if (sx > 24 && sx < w - 24 && sy > 24 && sy < h - 24) return assist;
      }
    }
    let best: HeliosScout | null = null;
    let bestScore = Infinity;
    for (const s of this.scouts) {
      if (!s.alive) continue;
      const proj = this.tmpVec.copy(s.pos).project(this.world.camera);
      if (proj.z >= 1) continue;
      const sx = (proj.x * 0.5 + 0.5) * w;
      const sy = (-proj.y * 0.5 + 0.5) * h;
      if (sx < 28 || sx > w - 28 || sy < 28 || sy > h - 28) continue;
      const centerDist = Math.hypot(proj.x, proj.y);
      const worldDist = s.pos.distanceTo(this.playerPos);
      const score = centerDist * 80 + worldDist * 0.25;
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }
    return best;
  }

  private updateHudReticles(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;

    // Subtle forward nose aim marker
    this.tmpForward.set(0, 0, -1).applyQuaternion(this.foxtrotGroup.quaternion).normalize();
    const targetedScout = this.findBestOnScreenScout(w, h);
    const targetedTurret = !targetedScout && this.bossActive ? this.findNearestAliveTurret() : null;

    const aimWorld = targetedScout
      ? this.tmpVec.copy(targetedScout.pos)
      : this.tmpVec.copy(this.playerPos).addScaledVector(this.tmpForward, 65);
    const aimProj = aimWorld.project(this.world.camera);
    const aimX = (aimProj.x * 0.5 + 0.5) * w;
    const aimY = (-aimProj.y * 0.5 + 0.5) * h;
    const aimVisible = !this.hud.touchState.isTouchDevice && !targetedScout && aimProj.z < 1;

    // Bracket reticle always locks onto the targeted enemy (and pulses charged-blue at 3/3 crystals!)
    this.lockedScout = targetedScout;
    this.lockedTurret = targetedTurret;
    let lockX = 0;
    let lockY = 0;
    let lockVisible = false;
    const blastCharged = this.energyCrystals >= MAX_ENERGY;

    const lockTargetPos = this.lockedScout
      ? this.lockedScout.pos
      : this.lockedTurret
        ? this.lockedTurret.worldPos
        : null;
    if (lockTargetPos) {
      const proj = this.tmpVec.copy(lockTargetPos).project(this.world.camera);
      if (proj.z < 1) {
        lockX = (proj.x * 0.5 + 0.5) * w;
        lockY = (-proj.y * 0.5 + 0.5) * h;
        lockVisible = lockX > 20 && lockX < w - 20 && lockY > 20 && lockY < h - 20;
      }
    }

    // Project 4 Boss Turret red markers + individual health bars & Docking Bay marker
    const turretMarkers: TurretMarkerData[] = [];
    let dockingBayScreen = { x: 0, y: 0, visible: false };
    if (this.mode === 'mission1_space' && this.bossActive) {
      for (const t of this.bossTurrets) {
        if (!t.alive) {
          turretMarkers.push({ id: t.id, x: 0, y: 0, hp: 0, maxHp: t.maxHp, visible: false, locked: false });
          continue;
        }
        const proj = this.tmpVec.copy(t.worldPos).project(this.world.camera);
        const sx = (proj.x * 0.5 + 0.5) * w;
        const sy = (-proj.y * 0.5 + 0.5) * h;
        const vis = proj.z < 1 && sx > 16 && sx < w - 16 && sy > 16 && sy < h - 16;
        turretMarkers.push({
          id: t.id,
          x: sx,
          y: sy,
          hp: t.hp,
          maxHp: t.maxHp,
          visible: vis,
          locked: blastCharged && this.lockedTurret?.id === t.id,
        });
      }
      if (this.dockingBayOpen) {
        const bayPos = new THREE.Vector3();
        if (this.dockingBayObj) this.dockingBayObj.getWorldPosition(bayPos);
        else bayPos.copy(this.bossGroup.position).add(new THREE.Vector3(0, -2, 12));
        const proj = this.tmpVec.copy(bayPos).project(this.world.camera);
        const sx = (proj.x * 0.5 + 0.5) * w;
        const sy = (-proj.y * 0.5 + 0.5) * h;
        dockingBayScreen = {
          x: sx,
          y: sy - 24,
          visible: proj.z < 1 && sx > 24 && sx < w - 24 && sy > 24 && sy < h - 24,
        };
      }
    }
    this.hud.updateTurretMarkers(turretMarkers, dockingBayScreen);

    // Off-screen directional arrow toward nearest Scout, Boss Turret, or Open Docking Bay
    let targetPos: THREE.Vector3 | null = null;
    let indicatorColor = '#f8c924';
    const nearestScout = this.findNearestScout();
    if (nearestScout) {
      targetPos = nearestScout.pos;
    } else if (this.bossActive && !this.dockingBayOpen) {
      const nt = this.findNearestAliveTurret();
      if (nt) {
        targetPos = nt.worldPos;
        indicatorColor = '#ff3e3e';
      }
    } else if (this.bossActive && this.dockingBayOpen) {
      const bayPos = new THREE.Vector3();
      if (this.dockingBayObj) this.dockingBayObj.getWorldPosition(bayPos);
      else bayPos.copy(this.bossGroup.position);
      targetPos = bayPos;
      indicatorColor = '#46dcff';
    }

    let offVisible = false;
    let offX = 0;
    let offY = 0;
    let offAngle = 0;

    if (targetPos) {
      const proj = this.tmpVec.copy(targetPos).project(this.world.camera);
      const isBehind = proj.z > 1;
      let sx = (proj.x * 0.5 + 0.5) * w;
      let sy = (-proj.y * 0.5 + 0.5) * h;
      if (isBehind) {
        sx = w - sx;
        sy = h - sy;
      }
      const offScreen = isBehind || sx < 32 || sx > w - 32 || sy < 32 || sy > h - 32;
      if (offScreen) {
        const cx = w * 0.5;
        const cy = h * 0.5;
        const dx = sx - cx;
        const dy = sy - cy;
        offAngle = Math.atan2(dy, dx) + Math.PI * 0.5;
        const pad = 44;
        const scale = Math.min(
          (w * 0.5 - pad) / Math.max(Math.abs(dx), 1e-4),
          (h * 0.5 - pad) / Math.max(Math.abs(dy), 1e-4)
        );
        offX = cx + dx * scale;
        offY = cy + dy * scale;
        offVisible = true;
      }
    }

    this.hud.updateReticles(
      { x: aimX, y: aimY, visible: aimVisible },
      { x: lockX, y: lockY, visible: lockVisible, charged: blastCharged },
      { x: offX, y: offY, angleRad: offAngle, color: indicatorColor, visible: offVisible }
    );
  }

  private updateBoardingReticle(): void {
    this.hud.updateReticles(
      { x: 0, y: 0, visible: false },
      { x: 0, y: 0, visible: false },
      { x: 0, y: 0, angleRad: 0, color: '#46dcff', visible: false }
    );
  }

  private initPools(): void {
    // Projectile pool
    for (let i = 0; i < 64; i++) {
      const mesh = new THREE.Mesh(this.playerLaserGeo, this.playerLaserMat);
      mesh.visible = false;
      this.training1Group.add(mesh);
      this.projectiles.push({
        mesh,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        owner: 'player',
        life: 0,
        damage: 14,
        homingTarget: null,
        homingTurret: null,
        active: false,
      });
    }

    // Particle & debris pool
    for (let i = 0; i < 240; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, this.particleMats.flame);
      mesh.visible = false;
      this.training1Group.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        startScale: 1,
        endScale: 0.1,
        active: false,
      });
    }
  }

  private spawnProjectile(
    owner: 'player' | 'enemy' | 'blast',
    origin: THREE.Vector3,
    vel: THREE.Vector3,
    damage: number,
    homingTarget: HeliosScout | null,
    homingTurret: BossTurret | null = null
  ): void {
    for (const p of this.projectiles) {
      if (p.active) continue;
      p.active = true;
      p.owner = owner;
      p.pos.copy(origin);
      p.vel.copy(vel);
      p.damage = damage;
      p.homingTarget = homingTarget;
      p.homingTurret = homingTurret;
      p.life = owner === 'blast' ? 3.5 : owner === 'enemy' ? 4.2 : 1.7;

      if (owner === 'player') {
        p.mesh.geometry = this.playerLaserGeo;
        p.mesh.material = this.playerLaserMat;
      } else if (owner === 'enemy') {
        p.mesh.geometry = this.enemyOrbGeo;
        p.mesh.material = this.enemyOrbMat;
      } else {
        p.mesh.geometry = this.blastGeo;
        p.mesh.material = this.blastMat;
      }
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
    endScale: number,
    useDebrisGeo = false
  ): void {
    for (const pt of this.particles) {
      if (pt.active) continue;
      pt.active = true;
      pt.mesh.geometry = useDebrisGeo ? this.debrisGeo : this.particleGeo;
      pt.mesh.material = this.particleMats[matKey];
      pt.mesh.position.copy(pos);
      pt.vel.copy(vel);
      if (useDebrisGeo) {
        pt.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
        pt.rotVel.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
      } else {
        pt.mesh.rotation.set(0, 0, 0);
        pt.rotVel.set(0, 0, 0);
      }
      pt.life = life;
      pt.maxLife = life;
      pt.startScale = startScale;
      pt.endScale = endScale;
      pt.mesh.scale.setScalar(startScale);
      pt.mesh.visible = true;
      return;
    }
  }

  private spawnBurst(pos: THREE.Vector3, matKey: keyof typeof this.particleMats, count: number): void {
    for (let i = 0; i < count; i++) {
      this.spawnParticle(
        pos,
        new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        matKey,
        0.38 + Math.random() * 0.2,
        1.05,
        0.08
      );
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
      if (pt.rotVel.lengthSq() > 0) {
        pt.mesh.rotation.x += pt.rotVel.x * dt;
        pt.mesh.rotation.y += pt.rotVel.y * dt;
        pt.mesh.rotation.z += pt.rotVel.z * dt;
      }
      const t = 1 - pt.life / pt.maxLife;
      const sc = THREE.MathUtils.lerp(pt.startScale, pt.endScale, t);
      pt.mesh.scale.setScalar(Math.max(0.01, sc));
    }
  }

  private getAliveScouts(): HeliosScout[] {
    return this.scouts.filter((s) => s.alive);
  }

  private findNearestScout(): HeliosScout | null {
    let best: HeliosScout | null = null;
    let bestDist = Infinity;
    for (const s of this.scouts) {
      if (!s.alive) continue;
      const d = s.pos.distanceTo(this.playerPos);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    return best;
  }

  private centerObjectOrigin(obj: THREE.Object3D): void {
    const box = new THREE.Box3().setFromObject(obj);
    const center = box.getCenter(new THREE.Vector3());
    obj.position.sub(center);
  }

  private bindInputListeners(canvas: HTMLCanvasElement): void {
    window.addEventListener('keydown', (e) => {
      // Title screen: Enter or Space starts the opening monologue once ready
      if (this.screen === 'title') {
        if (e.code === 'Space' || e.code === 'Enter') {
          const btn = document.getElementById('btn-start') as HTMLButtonElement | null;
          if (btn && !btn.disabled) {
            e.preventDefault();
            this.startOpeningNarration();
          }
        }
        return;
      }

      // Pepe Elemental Power overlay: 1 = Fire, 2 = Water, 3 = Air, 4 = Earth
      if (this.pepeElementSelectActive && this.screen === 'playing') {
        if (e.code === 'Digit1') {
          e.preventDefault();
          this.selectPepeElement('fire');
        } else if (e.code === 'Digit2') {
          e.preventDefault();
          this.selectPepeElement('water');
        } else if (e.code === 'Digit3') {
          e.preventDefault();
          this.selectPepeElement('air');
        } else if (e.code === 'Digit4') {
          e.preventDefault();
          this.selectPepeElement('earth');
        }
        return;
      }

      // Mission Briefing overlay: Space or Enter starts the level
      if (this.briefingActive && this.screen === 'playing') {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          this.dismissBriefing();
        }
        return;
      }

      // User Pause overlay: P, Escape, Space, or Enter resumes
      if (this.userPaused && this.screen === 'playing') {
        if (e.code === 'KeyP' || e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          this.toggleUserPause();
        }
        return;
      }

      if (
        (this.mode === 'opening_narration' ||
          this.mode === 'mission_control' ||
          this.mode === 'mission1_intro') &&
        this.screen === 'playing'
      ) {
        if (e.code === 'Escape') {
          e.preventDefault();
          this.skipCutscene();
        } else if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          this.advanceDialogue(false);
        }
        return;
      }

      // Press P during any active gameplay level to pause and review objectives & controls
      if (e.code === 'KeyP' && this.screen === 'playing' && (this.isSpaceMode() || this.isFootMode())) {
        e.preventDefault();
        this.toggleUserPause();
        return;
      }

      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        if (this.screen === 'playing') e.preventDefault();
      }

      const isCommandKey = e.key === 'Meta' || e.code === 'MetaLeft' || e.code === 'MetaRight';
      if (isCommandKey && this.screen === 'playing') {
        e.preventDefault();
        if (this.isFootMode()) this.boarding.tryActivateShield();
        else if (this.isSpaceMode()) this.tryActivateShield();
      }

      const isBlastKey =
        e.code === 'KeyE' || e.key === 'Alt' || e.code === 'AltLeft' || e.code === 'AltRight';
      if (isBlastKey && this.screen === 'playing') {
        e.preventDefault();
        if (this.isSpaceMode()) this.tryFireLockonBlast();
      }

      this.keys.add(e.code);
      if (this.screen === 'playing' && (this.isSpaceMode() || this.isFootMode())) {
        if (e.code === 'KeyQ') {
          e.preventDefault();
          this.cyclePepeElement();
        } else if (e.code === 'KeyF') {
          e.preventDefault();
          this.usePepePower();
        } else if (e.code === 'Digit1') {
          this.selectPepeElement('fire');
        } else if (e.code === 'Digit2') {
          this.selectPepeElement('water');
        } else if (e.code === 'Digit3') {
          this.selectPepeElement('air');
        } else if (e.code === 'Digit4') {
          this.selectPepeElement('earth');
        } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
          if (this.isSpaceMode()) this.tryActivateShield();
          else this.boarding.tryActivateShield();
        }
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
      this.boarding.setAiming(false);
    });

    let lastMouseX: number | null = null;
    let lastMouseY: number | null = null;
    let touchLookPointerId: number | null = null;
    let lastTouchX = 0;
    let lastTouchY = 0;

    canvas.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'touch') {
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
      }
    });

    canvas.addEventListener('pointerleave', () => {
      lastMouseX = null;
      lastMouseY = null;
    });

    canvas.addEventListener('pointermove', (e) => {
      if (
        this.screen !== 'playing' ||
        this.briefingActive ||
        this.userPaused ||
        this.pepeElementSelectActive ||
        !this.isFootMode()
      ) {
        if (e.pointerType !== 'touch') {
          lastMouseX = e.clientX;
          lastMouseY = e.clientY;
        }
        return;
      }

      if (e.pointerType === 'touch') {
        if (e.pointerId === touchLookPointerId) {
          const dx = e.clientX - lastTouchX;
          const dy = e.clientY - lastTouchY;
          lastTouchX = e.clientX;
          lastTouchY = e.clientY;
          this.boarding.addLookDelta(dx * 1.45, dy * 1.1);
        }
        return;
      }

      if (document.pointerLockElement === canvas) {
        this.boarding.addLookDelta(e.movementX, e.movementY);
      } else {
        if (lastMouseX !== null && lastMouseY !== null) {
          const dx = e.clientX - lastMouseX;
          const dy = e.clientY - lastMouseY;
          if (Math.abs(dx) < 120 && Math.abs(dy) < 120) {
            this.boarding.addLookDelta(dx * 0.85, dy * 0.65);
          }
        }
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
      }
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        if (
          this.isFootMode() &&
          this.screen === 'playing' &&
          !this.briefingActive &&
          !this.userPaused &&
          !this.pepeElementSelectActive &&
          touchLookPointerId === null
        ) {
          touchLookPointerId = e.pointerId;
          lastTouchX = e.clientX;
          lastTouchY = e.clientY;
        }
        return;
      }
      if (this.screen !== 'playing' || this.briefingActive || this.userPaused) return;
      if (
        this.mode === 'mission_control' ||
        this.mode === 'mission1_intro' ||
        this.mode === 'character_select' ||
        this.mode === 'mission1_outro'
      ) return;
      this.audio.unlockAndStartBgm(this.isFootMode() ? 'boarding' : 'training');
      if (e.button === 0) {
        this.mouseDown = true;
        if (this.isFootMode()) {
          this.boarding.tryShoot();
        } else if (this.fireCooldown <= 0) {
          this.firePlayerLasers();
        }
      } else if (e.button === 2) {
        if (this.isFootMode()) this.boarding.tryActivateShield();
        else this.tryActivateShield();
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch' && e.pointerId === touchLookPointerId) {
        touchLookPointerId = null;
      }
      if (e.button === 0) this.mouseDown = false;
    });
    window.addEventListener('pointercancel', (e) => {
      if (e.pointerType === 'touch' && e.pointerId === touchLookPointerId) {
        touchLookPointerId = null;
      }
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private pollGamepad(): void {
    const pads = navigator.getGamepads?.();
    if (!pads) return;
    const gp = pads[0];
    if (!gp) return;
    const ax = Math.abs(gp.axes[0] ?? 0) > 0.15 ? gp.axes[0] : 0;
    const ay = Math.abs(gp.axes[1] ?? 0) > 0.15 ? gp.axes[1] : 0;
    if (ax !== 0 || ay !== 0) {
      this.hud.touchState.moveX = ax;
      this.hud.touchState.moveY = ay;
    }
    if (gp.buttons[0]?.pressed || gp.buttons[7]?.pressed) {
      if (this.isFootMode()) this.boarding.tryShoot();
      else if (this.fireCooldown <= 0) this.firePlayerLasers();
    }
    if (gp.buttons[3]?.pressed || gp.buttons[4]?.pressed) {
      if (this.isSpaceMode()) this.tryFireLockonBlast();
    }
    if (gp.buttons[1]?.pressed || gp.buttons[5]?.pressed) {
      if (this.isFootMode()) this.boarding.tryActivateShield();
      else this.tryActivateShield();
    }
  }
}
