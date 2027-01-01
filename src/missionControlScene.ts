import * as THREE from 'three';
import type { CutsceneShotId, DialogueLine } from './types';
import type { SpaceWorld } from './world';
import {
  CharacterAnimator,
  PepeSkeletonAnimator,
  cloneModelAsset,
  type LoadedModelAsset,
} from './customModels';

export const MISSION_CONTROL_DIALOGUE: DialogueLine[] = [
  {
    speaker: 'Commander',
    rank: 'Star Command • Fleet Commander',
    portrait: 'assets/portraits/commander.png',
    text: 'Good flying out there, Foxtrot 1. Docking clamps are locked. Welcome back to Star Command Mission Control.',
    shot: 'establishing_orbit',
    duration: 5.5,
  },
  {
    speaker: 'Commander',
    rank: 'Star Command • Fleet Commander',
    portrait: 'assets/portraits/commander.png',
    text: 'Listen closely. A rogue AI called Helios is moving to conquer the universe under a protocol known as Project Artemis.',
    shot: 'commander_closeup',
    duration: 5.8,
    highlightHolo: true,
  },
  {
    speaker: 'Commander',
    rank: 'Star Command • Fleet Commander',
    portrait: 'assets/portraits/commander.png',
    text: 'Helios has stationed 20 warships in a defensive ring around its giant Control Station. We must destroy every ship in that ring, then take down the station.',
    shot: 'hologram_push_in',
    duration: 6.8,
    highlightHolo: true,
  },
  {
    speaker: 'Commander',
    rank: 'Star Command • Fleet Commander',
    portrait: 'assets/portraits/commander.png',
    text: 'Salvage parts from enemy ships, sell them for Keronoids, and upgrade Foxtrot 1 between missions.',
    shot: 'pilots_reaction',
    duration: 5.6,
  },
  {
    speaker: 'Asher',
    rank: 'Flight Officer • Pilot / Engineer',
    portrait: 'assets/portraits/asher.png',
    text: 'We are locked and ready, Commander. One of us boards the Helios vessel with Pepe—the other stays at Mission Control on comms.',
    shot: 'asher_focus',
    duration: 5.8,
  },
  {
    speaker: 'Ashlyn',
    rank: 'Flight Officer • Pilot / Engineer',
    portrait: 'assets/portraits/ashlyn.png',
    text: 'Choose who goes in. Whoever stays behind will track enemy patrols and guide you over the radio. Pepe goes with the pilot either way.',
    shot: 'ashlyn_focus',
    duration: 6.0,
  },
  {
    speaker: 'Commander',
    rank: 'Star Command • Fleet Commander',
    portrait: 'assets/portraits/commander.png',
    text: "Your next step: recover three critical upgrade parts for Foxtrot 1. Pilots, it's time to board a Helios ship.",
    shot: 'commander_final',
    duration: 5.8,
  },
];

export function getMission1IntroDialogue(pilot: 'asher' | 'ashlyn'): DialogueLine[] {
  const sibling = pilot === 'asher' ? 'Ashlyn' : 'Asher';
  const siblingPortrait =
    sibling === 'Ashlyn' ? 'assets/portraits/ashlyn.png' : 'assets/portraits/asher.png';
  return [
    {
      speaker: 'Commander',
      rank: 'Star Command • Fleet Commander',
      portrait: 'assets/portraits/commander.png',
      text: 'Helios ship one is guarded by scouts and heavy gun turrets. Take out the scouts, disable the turrets, then dock and board her. Steal every part you can, destroy her power core, and get out.',
      shot: 'commander_closeup',
      duration: 7.4,
      highlightHolo: true,
    },
    {
      speaker: sibling,
      rank: 'Mission Control • Comms & Tactical',
      portrait: siblingPortrait,
      text: "Good luck out there! I'll track every turret and guard from Mission Control—bring Pepe and those parts back in one piece.",
      shot: sibling === 'Ashlyn' ? 'ashlyn_focus' : 'asher_focus',
      duration: 5.2,
    },
  ];
}

export interface MissionControlModels {
  asher: LoadedModelAsset;
  ashlyn: LoadedModelAsset;
  commander: LoadedModelAsset;
  crew: THREE.Object3D;
  pepe: LoadedModelAsset;
  foxtrot: LoadedModelAsset;
  floorTex: THREE.Texture;
  consoleTex: THREE.Texture;
}

interface HumanoidRig {
  root: THREE.Object3D;
  body: THREE.Object3D | null;
  torsoUpper: THREE.Object3D | null;
  head: THREE.Object3D | null;
  leftArm: THREE.Object3D | null;
  leftForearm: THREE.Object3D | null;
  rightArm: THREE.Object3D | null;
  rightForearm: THREE.Object3D | null;
  leftLeg: THREE.Object3D | null;
  leftShin: THREE.Object3D | null;
  rightLeg: THREE.Object3D | null;
  rightShin: THREE.Object3D | null;
  animator: CharacterAnimator | null;
  basePos: THREE.Vector3;
  currentYaw: number;
  phaseOffset: number;
}

interface PepeRig {
  root: THREE.Object3D;
  body: THREE.Object3D | null;
  head: THREE.Object3D | null;
  tail: THREE.Object3D | null;
  legs: THREE.Object3D[];
  skeletonAnimator: PepeSkeletonAnimator | null;
  basePos: THREE.Vector3;
  currentYaw: number;
}

type GestureKind = 'idle' | 'point_holo' | 'cross_arms' | 'nod' | 'gesture_talk' | 'commander_order' | 'console_work';

function yawToward(fromX: number, fromZ: number, toX: number, toZ: number): number {
  // Character GLB models face local -Z, so yaw = atan2(-dx, -dz)
  return Math.atan2(-(toX - fromX), -(toZ - fromZ));
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

export class MissionControlScene {
  readonly group = new THREE.Group();

  private holoRingGroup = new THREE.Group();
  private holoStationMesh: THREE.Mesh | null = null;
  private holoRingShips: THREE.Mesh[] = [];
  private holoMat: THREE.MeshBasicMaterial;
  private holoGoldMat: THREE.MeshBasicMaterial;
  private tableRingMat: THREE.MeshBasicMaterial;

  private commanderRig: HumanoidRig | null = null;
  private asherRig: HumanoidRig | null = null;
  private ashlynRig: HumanoidRig | null = null;
  private crewRigs: HumanoidRig[] = [];
  private pepeRig: PepeRig | null = null;
  private dockedFoxtrot: THREE.Object3D | null = null;

  private steamPuffs: Array<{ mesh: THREE.Mesh; basePos: THREE.Vector3; phase: number; speed: number }> = [];

  private activeShot: CutsceneShotId = 'establishing_orbit';
  private activeSpeaker: DialogueLine['speaker'] = 'Commander';
  private shotTime = 0;
  private shotDuration = 5.5;
  private needsCameraSnap = true;
  private holoPulseTarget = 0;
  private holoPulse = 0;
  private holoSpinAngle = 0;
  private commanderWalkDone = false;

  private tmpCamPos = new THREE.Vector3();
  private tmpCamLook = new THREE.Vector3();
  private baseHoloCyan = new THREE.Color('#28c8f0');
  private baseHoloGold = new THREE.Color('#f5b42e');

  constructor() {
    this.group.name = 'MissionControlScene';
    this.group.visible = false;

    this.holoMat = new THREE.MeshBasicMaterial({
      color: this.baseHoloCyan.clone().multiplyScalar(1.2),
      wireframe: true,
      transparent: true,
      opacity: 0.62,
      toneMapped: false,
    });
    this.holoGoldMat = new THREE.MeshBasicMaterial({
      color: this.baseHoloGold.clone().multiplyScalar(1.45),
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    this.tableRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#22a8d8').multiplyScalar(1.25),
      toneMapped: false,
    });
  }

  private extractHumanoidRig(
    model: THREE.Object3D,
    pos: THREE.Vector3,
    hidePistol: boolean,
    phaseOffset = 0,
    clips: THREE.AnimationClip[] = []
  ): HumanoidRig {
    let body: THREE.Object3D | null = null;
    let torsoUpper: THREE.Object3D | null = null;
    let head: THREE.Object3D | null = null;
    let leftArm: THREE.Object3D | null = null;
    let leftForearm: THREE.Object3D | null = null;
    let rightArm: THREE.Object3D | null = null;
    let rightForearm: THREE.Object3D | null = null;
    let leftLeg: THREE.Object3D | null = null;
    let leftShin: THREE.Object3D | null = null;
    let rightLeg: THREE.Object3D | null = null;
    let rightShin: THREE.Object3D | null = null;

    model.traverse((o) => {
      if (o.name === 'Body') body = o;
      else if (o.name === 'TorsoUpper') torsoUpper = o;
      else if (o.name === 'Head') head = o;
      else if (o.name === 'LeftArm') leftArm = o;
      else if (o.name === 'LeftForearm') leftForearm = o;
      else if (o.name === 'RightArm') rightArm = o;
      else if (o.name === 'RightForearm') rightForearm = o;
      else if (o.name === 'LeftLeg') leftLeg = o;
      else if (o.name === 'LeftShin') leftShin = o;
      else if (o.name === 'RightLeg') rightLeg = o;
      else if (o.name === 'RightShin') rightShin = o;
      else if (hidePistol && o.name === 'PulsePistol') o.visible = false;
    });

    const animator = clips.length > 0 ? new CharacterAnimator(model, clips) : null;
    if (animator) {
      animator.play('Idle', { fadeDuration: 0 });
    }

    model.position.copy(pos);
    return {
      root: model,
      body,
      torsoUpper,
      head,
      leftArm,
      leftForearm,
      rightArm,
      rightForearm,
      leftLeg,
      leftShin,
      rightLeg,
      rightShin,
      animator,
      basePos: pos.clone(),
      currentYaw: model.rotation.y,
      phaseOffset,
    };
  }

  build(models: MissionControlModels): void {
    const floorTex = models.floorTex.clone();
    floorTex.needsUpdate = true;
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(6, 6);

    const consoleTex = models.consoleTex.clone();
    consoleTex.needsUpdate = true;
    consoleTex.wrapS = THREE.RepeatWrapping;
    consoleTex.wrapT = THREE.RepeatWrapping;
    consoleTex.repeat.set(3, 1);

    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#1b202a',
      roughness: 0.52,
      metalness: 0.76,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.58,
      metalness: 0.65,
    });
    const consoleWallMat = new THREE.MeshStandardMaterial({
      map: consoleTex,
      emissive: new THREE.Color('#1a5c78'),
      emissiveMap: consoleTex,
      emissiveIntensity: 0.78,
      roughness: 0.42,
      metalness: 0.55,
    });
    const ceilingLightMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#78c8f0').multiplyScalar(1.25),
      toneMapped: false,
    });
    const amberStripMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#e88a28').multiplyScalar(1.3),
      toneMapped: false,
    });

    // 1. Octagonal Command Deck Floor & Ceiling
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.5, 0.3, 8), floorMat);
    floor.position.set(0, -0.15, 0);
    this.group.add(floor);

    const ceiling = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.5, 0.3, 8), darkMetalMat);
    ceiling.position.set(0, 5.4, 0);
    this.group.add(ceiling);

    // 2. Curved High-Tech Console Bulkhead Walls (wide viewport gap at -Z for docked Foxtrot 1)
    const segCount = 8;
    const radius = 9.4;
    for (let i = 0; i < segCount; i++) {
      const ang = (i / segCount) * Math.PI * 2;
      const wx = Math.sin(ang) * radius;
      const wz = -Math.cos(ang) * radius;

      if (i === 0) {
        const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.35, 0.5), darkMetalMat);
        lowerWall.position.set(wx, 0.675, wz);
        this.group.add(lowerWall);

        const upperWall = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.1, 0.5), darkMetalMat);
        upperWall.position.set(wx, 4.85, wz);
        this.group.add(upperWall);

        const bayTrim = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.08, 0.56), amberStripMat);
        bayTrim.position.set(wx, 1.36, wz);
        this.group.add(bayTrim);
        continue;
      }

      const wall = new THREE.Mesh(new THREE.BoxGeometry(7.4, 5.4, 0.45), consoleWallMat);
      wall.position.set(wx, 2.7, wz);
      wall.rotation.y = -ang;
      this.group.add(wall);

      const pillarAng = ang + Math.PI / segCount;
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 5.4, 0.75), darkMetalMat);
      pillar.position.set(
        Math.sin(pillarAng) * (radius - 0.15),
        2.7,
        -Math.cos(pillarAng) * (radius - 0.15)
      );
      pillar.rotation.y = -pillarAng;
      this.group.add(pillar);
    }

    // Overhead structural lighting strips
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 0.18), ceilingLightMat);
      strip.position.set(Math.sin(ang) * 4.2, 5.2, -Math.cos(ang) * 4.2);
      strip.rotation.y = -ang;
      this.group.add(strip);
    }

    // 3. Docked Foxtrot 1 visible through the dark observation window
    const fox = cloneModelAsset(models.foxtrot);
    fox.scale.setScalar(0.85);
    fox.position.set(0, 2.6, -15.5);
    fox.rotation.set(0.06, Math.PI * 0.32, -0.04);
    this.dockedFoxtrot = fox;
    this.group.add(fox);

    // 4. Centerpiece Holographic Star Map Table
    const tableBase = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.05, 0.92, 8), darkMetalMat);
    tableBase.position.set(0, 0.46, 0);
    this.group.add(tableBase);

    const tableRing = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.045, 8, 32), this.tableRingMat);
    tableRing.rotation.x = Math.PI * 0.5;
    tableRing.position.set(0, 0.94, 0);
    this.group.add(tableRing);

    // Holographic projection: Giant Helios Control Station + Ring of 20 Warships
    this.holoRingGroup.position.set(0, 1.85, 0);
    const stationGeo = new THREE.OctahedronGeometry(0.38, 1);
    this.holoStationMesh = new THREE.Mesh(stationGeo, this.holoMat);
    this.holoRingGroup.add(this.holoStationMesh);

    const stationCore = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), this.holoGoldMat);
    this.holoRingGroup.add(stationCore);

    const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.015, 6, 48), this.holoMat);
    orbitRing.rotation.x = Math.PI * 0.5;
    this.holoRingGroup.add(orbitRing);

    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.01, 6, 48), this.holoMat);
    outerRing.rotation.x = Math.PI * 0.5;
    this.holoRingGroup.add(outerRing);

    const shipGeo = new THREE.ConeGeometry(0.068, 0.2, 4);
    shipGeo.rotateX(Math.PI * 0.5);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const ship = new THREE.Mesh(shipGeo, this.holoGoldMat);
      ship.position.set(Math.cos(a) * 1.22, Math.sin(i * 1.7) * 0.06, Math.sin(a) * 1.22);
      ship.rotation.y = -a;
      this.holoRingGroup.add(ship);
      this.holoRingShips.push(ship);
    }
    this.group.add(this.holoRingGroup);

    // 5. Side Tactical Console Desks & Crew at Stations
    const stationAngles = [-1.15, -0.58, 0.58, 1.15];
    for (let i = 0; i < stationAngles.length; i++) {
      const ang = stationAngles[i];
      const dist = 6.2;
      const dx = Math.sin(ang) * dist;
      const dz = -Math.cos(ang) * dist;

      const desk = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.95, 0.85), darkMetalMat);
      desk.position.set(dx, 0.475, dz);
      desk.rotation.y = -ang;
      this.group.add(desk);

      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 0.42),
        new THREE.MeshStandardMaterial({
          map: consoleTex,
          emissive: i % 2 === 0 ? new THREE.Color('#1d92bd') : new THREE.Color('#c87c24'),
          emissiveIntensity: 0.75,
          roughness: 0.3,
          side: THREE.DoubleSide,
        })
      );
      screen.position.set(dx - Math.sin(ang) * 0.14, 1.14, dz + Math.cos(ang) * 0.14);
      screen.rotation.y = -ang;
      screen.rotation.x = -0.45;
      this.group.add(screen);

      const crewChild = models.crew.getObjectByName(`Crew_${i}`);
      const crew = crewChild ? crewChild.clone(true) : cloneModelAsset(models.commander);
      crew.position.set(0, 0, 0);
      crew.scale.setScalar(0.96);
      const crewPos = new THREE.Vector3(dx - Math.sin(ang) * 0.95, 0, dz + Math.cos(ang) * 0.95);
      crew.rotation.y = -ang;
      const crewRig = this.extractHumanoidRig(
        crew,
        crewPos,
        true,
        i * 1.45 + 0.5,
        crewChild ? [] : models.commander.animations
      );
      this.crewRigs.push(crewRig);
      this.group.add(crew);
    }

    // 6. Main Cast around the Holographic Star Map Table
    // Commander stands at back-center (-Z), walks in from z = -4.85 to z = -2.25 on Shot 1
    const commanderClone = cloneModelAsset(models.commander);
    commanderClone.rotation.y = Math.PI;
    this.commanderRig = this.extractHumanoidRig(
      commanderClone,
      new THREE.Vector3(0, 0, -2.25),
      false,
      0,
      models.commander.animations
    );
    this.group.add(commanderClone);

    // Asher stands on front-left (+Z, -X) facing the table & Commander
    const asherClone = cloneModelAsset(models.asher);
    asherClone.rotation.y = yawToward(-1.32, 2.02, 0, -2.25);
    this.asherRig = this.extractHumanoidRig(
      asherClone,
      new THREE.Vector3(-1.32, 0, 2.02),
      true,
      0,
      models.asher.animations
    );
    this.group.add(asherClone);

    // Ashlyn stands on front-right (+Z, +X) facing the table & Commander
    const ashlynClone = cloneModelAsset(models.ashlyn);
    ashlynClone.rotation.y = yawToward(1.32, 2.02, 0, -2.25);
    this.ashlynRig = this.extractHumanoidRig(
      ashlynClone,
      new THREE.Vector3(1.32, 0, 2.02),
      true,
      0,
      models.ashlyn.animations
    );
    this.group.add(ashlynClone);

    // Pepe sits/stands eagerly beside the front edge of the table between Asher & Ashlyn
    const pepeClone = cloneModelAsset(models.pepe);
    const pepeBase = new THREE.Vector3(0, 0, 2.12);
    pepeClone.position.copy(pepeBase);
    pepeClone.rotation.y = yawToward(0, 2.12, 0, -2.25);
    let pepeBody: THREE.Object3D | null = null;
    let pepeHead: THREE.Object3D | null = null;
    let pepeTail: THREE.Object3D | null = null;
    const pepeLegs: THREE.Object3D[] = [];
    pepeClone.traverse((o) => {
      if (o.name === 'Body') pepeBody = o;
      else if (o.name === 'Head') pepeHead = o;
      else if (o.name === 'Tail') pepeTail = o;
      else if (o.name.startsWith('Leg')) pepeLegs.push(o);
    });
    const pepeSkel = models.pepe.isCustom ? new PepeSkeletonAnimator(pepeClone) : null;
    this.pepeRig = {
      root: pepeClone,
      body: pepeBody,
      head: pepeHead,
      tail: pepeTail,
      legs: pepeLegs,
      skeletonAnimator: pepeSkel && pepeSkel.hasSkeleton ? pepeSkel : null,
      basePos: pepeBase,
      currentYaw: pepeClone.rotation.y,
    };
    this.group.add(pepeClone);

    // 7. Ambient Moody Steam Wisps along deck grates
    const steamGeo = new THREE.SphereGeometry(0.45, 8, 6);
    const steamMat = new THREE.MeshBasicMaterial({
      color: '#5a7896',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const steamSpots: Array<[number, number, number]> = [
      [-5.2, 0.25, -3.5],
      [5.4, 0.25, -2.8],
      [-4.6, 0.25, 2.2],
      [4.8, 0.25, 2.6],
    ];
    for (let i = 0; i < steamSpots.length; i++) {
      const mesh = new THREE.Mesh(steamGeo, steamMat);
      const base = new THREE.Vector3(...steamSpots[i]);
      mesh.position.copy(base);
      this.group.add(mesh);
      this.steamPuffs.push({ mesh, basePos: base, phase: i * 1.5, speed: 0.45 + i * 0.08 });
    }
  }

  enter(world: SpaceWorld, skipWalk = false): void {
    this.group.visible = true;
    this.shotTime = 0;
    this.holoPulse = 0;
    this.holoPulseTarget = 0;
    this.holoSpinAngle = 0;
    this.commanderWalkDone = skipWalk;
    this.needsCameraSnap = true;
    world.setAtmosphere('mission_control');

    // Reset Commander back for his entrance walk up to the holographic table (or place at table for Mission 1 intro)
    if (this.commanderRig) {
      this.commanderRig.root.position.set(0, 0, skipWalk ? this.commanderRig.basePos.z : -4.85);
      this.commanderRig.currentYaw = Math.PI;
      this.commanderRig.root.rotation.y = Math.PI;
    }

    // Position pooled point lights for dark, moody Mission Control lighting
    world.fxLightA.color.setHex(0x2cd8ff);
    world.fxLightA.position.set(0, 2.35, 0);
    world.fxLightA.intensity = 7.5;

    world.fxLightB.color.setHex(0xffa43c);
    world.fxLightB.position.set(-4.5, 3.2, -4.5);
    world.fxLightB.intensity = 3.8;

    world.fxLightC.color.setHex(0x4aa8ff);
    world.fxLightC.position.set(4.5, 3.2, 2.5);
    world.fxLightC.intensity = 3.8;
  }

  exit(): void {
    this.group.visible = false;
  }

  setCutsceneBeat(line: DialogueLine): void {
    const shotChanged = this.activeShot !== line.shot || this.needsCameraSnap;
    this.activeShot = line.shot;
    this.activeSpeaker = line.speaker;
    this.shotDuration = Math.max(1.5, line.duration);
    this.shotTime = 0;
    this.holoPulseTarget = line.highlightHolo || line.shot === 'hologram_push_in' ? 1.0 : 0.0;
    if (shotChanged) {
      this.needsCameraSnap = true;
    }
    // If player advances past the establishing walk-in shot, ensure Commander is already at the table
    if (line.shot !== 'establishing_orbit' && this.commanderRig) {
      this.commanderWalkDone = true;
      this.commanderRig.root.position.set(
        this.commanderRig.basePos.x,
        0,
        this.commanderRig.basePos.z
      );
    }
  }

  setHighlightHolo(active: boolean): void {
    this.holoPulseTarget = active ? 1.0 : 0.0;
  }

  private getSpeakerPosition(speaker: DialogueLine['speaker']): THREE.Vector3 {
    if (speaker === 'Asher' && this.asherRig) return this.asherRig.basePos;
    if (speaker === 'Ashlyn' && this.ashlynRig) return this.ashlynRig.basePos;
    if (speaker === 'Pepe' && this.pepeRig) return this.pepeRig.basePos;
    return this.commanderRig ? this.commanderRig.basePos : new THREE.Vector3(0, 0, -2.25);
  }

  private applyHumanoidPose(
    rig: HumanoidRig,
    targetYaw: number,
    gesture: GestureKind,
    headYawOffset: number,
    time: number,
    dt: number,
    isWalking = false
  ): void {
    const smooth = 1 - Math.exp(-6.5 * dt);
    rig.currentYaw = lerpAngle(rig.currentYaw, targetYaw, smooth);
    rig.root.rotation.y = rig.currentYaw;

    // Custom rigged GLB with AnimationClips: crossfade smoothly (0.2s) and keep feet grounded
    if (rig.animator) {
      rig.root.position.y = 0;
      let clip = 'Idle';
      if (isWalking && rig.animator.hasClip('Run_02')) {
        clip = 'Run_02';
      } else if (gesture === 'point_holo' && rig.animator.hasClip('Alert')) {
        clip = 'Alert';
      } else if (
        (gesture === 'commander_order' || gesture === 'gesture_talk' || gesture === 'nod') &&
        rig.animator.hasClip('Agree_Gesture')
      ) {
        clip = 'Agree_Gesture';
      }
      rig.animator.play(clip, { fadeDuration: 0.2 });
      rig.animator.update(dt);
      return;
    }

    const ph = rig.phaseOffset + rig.basePos.x * 0.7;
    // Subtle natural idle breathing & glancing around
    const breath = Math.sin(time * 2.15 + ph);
    const glanceWave = Math.sin(time * 0.62 + ph * 1.9) * Math.sin(time * 0.29 + ph);
    const naturalGlanceY = Math.abs(headYawOffset) < 0.05 && !isWalking ? glanceWave * 0.16 : 0;
    const naturalGlanceX = !isWalking ? Math.sin(time * 0.85 + ph) * 0.035 : 0;

    // Target joint rotations
    let torsoX = breath * 0.018;
    let torsoScaleY = 1.0 + breath * 0.014;
    let lArmX = 0.04 + breath * 0.02;
    let lArmZ = 0.08;
    let lForeX = 0.18;
    let rArmX = 0.04 + breath * 0.02;
    let rArmZ = -0.08;
    let rForeX = 0.18;
    let headX = naturalGlanceX;
    let headY = headYawOffset + naturalGlanceY;
    let lLegX = 0;
    let lShinX = 0;
    let rLegX = 0;
    let rShinX = 0;

    if (isWalking) {
      const stride = Math.sin(time * 7.8);
      const strideCos = Math.cos(time * 7.8);
      lLegX = stride * 0.44;
      rLegX = -stride * 0.44;
      lShinX = -Math.max(0, -strideCos) * 0.58;
      rShinX = -Math.max(0, strideCos) * 0.58;
      lArmX = -stride * 0.34;
      rArmX = stride * 0.34;
      lForeX = 0.28 + Math.max(0, -stride) * 0.25;
      rForeX = 0.28 + Math.max(0, stride) * 0.25;
      torsoX = -0.06;
      rig.root.position.y = Math.abs(stride) * 0.036;
    } else {
      rig.root.position.y = breath * 0.008;
      if (gesture === 'point_holo') {
        rArmX = 0.96 + Math.sin(time * 3.4) * 0.08;
        rArmZ = -0.14;
        rForeX = 0.24;
        lArmX = 0.22;
        lArmZ = 0.14;
        lForeX = 0.38;
        headX = -0.06 + Math.sin(time * 2.8) * 0.04;
      } else if (gesture === 'cross_arms') {
        rArmX = 0.52;
        rArmZ = -0.44;
        rForeX = 1.15;
        lArmX = 0.52;
        lArmZ = 0.44;
        lForeX = 1.15;
      } else if (gesture === 'nod') {
        rArmX = 0.14;
        lArmX = 0.14;
        rForeX = 0.28;
        lForeX = 0.28;
        headX = -0.18 * (0.5 + 0.5 * Math.sin(time * 4.4));
      } else if (gesture === 'gesture_talk') {
        rArmX = 0.52 + Math.sin(time * 4.2) * 0.14;
        rArmZ = -0.16 + Math.cos(time * 3.1) * 0.08;
        rForeX = 0.65 + Math.sin(time * 4.2 + 0.6) * 0.18;
        lArmX = 0.38 + Math.cos(time * 3.6) * 0.10;
        lArmZ = 0.16;
        lForeX = 0.55 + Math.cos(time * 3.6 + 0.5) * 0.15;
        headX = -0.05 * Math.sin(time * 3.8);
      } else if (gesture === 'commander_order') {
        rArmX = 0.92 + Math.sin(time * 3.8) * 0.10;
        rArmZ = -0.08;
        rForeX = 0.25;
        lArmX = 0.30;
        lArmZ = 0.16;
        lForeX = 0.48;
        headX = -0.14 * (0.5 + 0.5 * Math.sin(time * 3.2));
      } else if (gesture === 'console_work') {
        rArmX = 0.55 + Math.sin(time * 5.2 + ph) * 0.08;
        rArmZ = -0.12;
        rForeX = 0.72 + Math.cos(time * 6.4 + ph) * 0.10;
        lArmX = 0.55 + Math.cos(time * 4.8 + ph) * 0.08;
        lArmZ = 0.12;
        lForeX = 0.72 + Math.sin(time * 5.9 + ph) * 0.10;
        headX = -0.14 + Math.sin(time * 1.1 + ph) * 0.08;
      }
    }

    const limbSmooth = 1 - Math.exp(-9.0 * dt);
    if (rig.torsoUpper) {
      rig.torsoUpper.rotation.x = THREE.MathUtils.lerp(rig.torsoUpper.rotation.x, torsoX, limbSmooth);
      rig.torsoUpper.scale.y = THREE.MathUtils.lerp(rig.torsoUpper.scale.y, torsoScaleY, limbSmooth);
    }
    if (rig.leftArm) {
      rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, lArmX, limbSmooth);
      rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, lArmZ, limbSmooth);
    }
    if (rig.leftForearm) {
      rig.leftForearm.rotation.x = THREE.MathUtils.lerp(rig.leftForearm.rotation.x, lForeX, limbSmooth);
    }
    if (rig.rightArm) {
      rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, rArmX, limbSmooth);
      rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, rArmZ, limbSmooth);
    }
    if (rig.rightForearm) {
      rig.rightForearm.rotation.x = THREE.MathUtils.lerp(rig.rightForearm.rotation.x, rForeX, limbSmooth);
    }
    if (rig.head) {
      rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, headX, limbSmooth);
      rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, headY, limbSmooth);
    }
    if (rig.leftLeg) {
      rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, lLegX, limbSmooth);
    }
    if (rig.leftShin) {
      rig.leftShin.rotation.x = THREE.MathUtils.lerp(rig.leftShin.rotation.x, lShinX, limbSmooth);
    }
    if (rig.rightLeg) {
      rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, rLegX, limbSmooth);
    }
    if (rig.rightShin) {
      rig.rightShin.rotation.x = THREE.MathUtils.lerp(rig.rightShin.rotation.x, rShinX, limbSmooth);
    }
  }

  private updateCharacters(time: number, dt: number, isCharacterSelect: boolean): void {
    const speakerPos = this.getSpeakerPosition(this.activeSpeaker);
    const holoCenterX = 0;
    const holoCenterZ = 0;

    // 1. Commander entrance walk on Shot 1, then facing & gestures
    if (this.commanderRig) {
      let isWalking = false;
      if (!isCharacterSelect && this.activeShot === 'establishing_orbit' && !this.commanderWalkDone) {
        const walkDur = 2.3;
        const t = Math.min(1, this.shotTime / walkDur);
        const ease = t * t * (3 - 2 * t);
        this.commanderRig.root.position.z = THREE.MathUtils.lerp(-4.85, this.commanderRig.basePos.z, ease);
        isWalking = t < 0.98;
        if (t >= 1) this.commanderWalkDone = true;
      }

      let cmdYaw = Math.PI; // Default facing +Z toward table & pilots
      let cmdGesture: GestureKind = 'idle';

      if (isCharacterSelect) {
        cmdYaw = Math.PI;
        cmdGesture = 'cross_arms';
      } else if (this.activeShot === 'establishing_orbit') {
        cmdYaw = Math.PI;
        cmdGesture = isWalking ? 'idle' : 'gesture_talk';
      } else if (this.activeShot === 'commander_closeup') {
        cmdYaw = Math.PI;
        cmdGesture = 'point_holo';
      } else if (this.activeShot === 'hologram_push_in') {
        cmdYaw = Math.PI;
        cmdGesture = 'point_holo';
      } else if (this.activeShot === 'pilots_reaction') {
        cmdYaw = Math.PI;
        cmdGesture = 'gesture_talk';
      } else if (this.activeShot === 'asher_focus' && this.asherRig) {
        cmdYaw = yawToward(
          this.commanderRig.root.position.x,
          this.commanderRig.root.position.z,
          this.asherRig.basePos.x,
          this.asherRig.basePos.z
        );
        cmdGesture = 'nod';
      } else if (this.activeShot === 'ashlyn_focus' && this.ashlynRig) {
        cmdYaw = yawToward(
          this.commanderRig.root.position.x,
          this.commanderRig.root.position.z,
          this.ashlynRig.basePos.x,
          this.ashlynRig.basePos.z
        );
        cmdGesture = 'nod';
      } else if (this.activeShot === 'commander_final') {
        // Turns squarely to the pilots and gives the decisive boarding order
        cmdYaw = Math.PI;
        cmdGesture = 'commander_order';
      }

      this.applyHumanoidPose(this.commanderRig, cmdYaw, cmdGesture, 0, time, dt, isWalking);
    }

    // 2. Asher facing & gestures
    if (this.asherRig) {
      let asherYaw = yawToward(this.asherRig.basePos.x, this.asherRig.basePos.z, speakerPos.x, speakerPos.z);
      let asherGesture: GestureKind = 'idle';
      let asherHeadY = 0;

      if (isCharacterSelect) {
        asherYaw = Math.PI; // Face viewer on character select
        asherGesture = 'cross_arms';
      } else if (this.activeShot === 'hologram_push_in') {
        asherYaw = yawToward(this.asherRig.basePos.x, this.asherRig.basePos.z, holoCenterX, holoCenterZ);
        asherGesture = 'cross_arms';
      } else if (this.activeShot === 'pilots_reaction') {
        // Asher nods and looks over at Ashlyn while listening
        asherYaw = yawToward(this.asherRig.basePos.x, this.asherRig.basePos.z, 0, -1.6);
        asherGesture = 'nod';
        const lookPhase = Math.sin(this.shotTime * 1.35);
        asherHeadY = lookPhase > -0.15 ? -0.48 : 0.05; // Turns head right toward Ashlyn
      } else if (this.activeShot === 'asher_focus') {
        asherYaw = yawToward(this.asherRig.basePos.x, this.asherRig.basePos.z, 0, -2.25);
        asherGesture = 'gesture_talk';
      } else if (this.activeShot === 'ashlyn_focus' && this.ashlynRig) {
        asherYaw = yawToward(
          this.asherRig.basePos.x,
          this.asherRig.basePos.z,
          this.ashlynRig.basePos.x,
          this.ashlynRig.basePos.z
        );
        asherGesture = 'nod';
      } else {
        asherGesture = 'cross_arms';
      }

      this.applyHumanoidPose(this.asherRig, asherYaw, asherGesture, asherHeadY, time, dt);
    }

    // 3. Ashlyn facing & gestures
    if (this.ashlynRig) {
      let ashlynYaw = yawToward(this.ashlynRig.basePos.x, this.ashlynRig.basePos.z, speakerPos.x, speakerPos.z);
      let ashlynGesture: GestureKind = 'idle';
      let ashlynHeadY = 0;

      if (isCharacterSelect) {
        ashlynYaw = Math.PI;
        ashlynGesture = 'idle';
      } else if (this.activeShot === 'hologram_push_in') {
        ashlynYaw = yawToward(this.ashlynRig.basePos.x, this.ashlynRig.basePos.z, holoCenterX, holoCenterZ);
        ashlynGesture = 'idle';
      } else if (this.activeShot === 'pilots_reaction') {
        // Ashlyn nods and looks back at Asher while listening
        ashlynYaw = yawToward(this.ashlynRig.basePos.x, this.ashlynRig.basePos.z, 0, -1.6);
        ashlynGesture = 'nod';
        const lookPhase = Math.sin(this.shotTime * 1.35);
        ashlynHeadY = lookPhase > -0.15 ? 0.48 : -0.05; // Turns head left toward Asher
      } else if (this.activeShot === 'ashlyn_focus') {
        ashlynYaw = yawToward(this.ashlynRig.basePos.x, this.ashlynRig.basePos.z, 0, -2.25);
        ashlynGesture = 'gesture_talk';
      } else if (this.activeShot === 'asher_focus' && this.asherRig) {
        ashlynYaw = yawToward(
          this.ashlynRig.basePos.x,
          this.ashlynRig.basePos.z,
          this.asherRig.basePos.x,
          this.asherRig.basePos.z
        );
        ashlynGesture = 'nod';
      } else {
        ashlynGesture = 'idle';
      }

      this.applyHumanoidPose(this.ashlynRig, ashlynYaw, ashlynGesture, ashlynHeadY, time, dt);
    }

    // 4. Pepe: faces speaker, tilts head & hops up beside the table during reaction shot!
    if (this.pepeRig) {
      const targetYaw = isCharacterSelect
        ? Math.PI
        : yawToward(this.pepeRig.basePos.x, this.pepeRig.basePos.z, speakerPos.x, speakerPos.z);
      const smooth = 1 - Math.exp(-6.5 * dt);
      this.pepeRig.currentYaw = lerpAngle(this.pepeRig.currentYaw, targetYaw, smooth);
      this.pepeRig.root.rotation.y = this.pepeRig.currentYaw;

      const isReaction = !isCharacterSelect && this.activeShot === 'pilots_reaction';
      const isExcited = !isCharacterSelect && (this.activeShot === 'ashlyn_focus' || this.activeShot === 'commander_final');

      let hopY = 0;
      let headTiltZ = 0;
      let headPitchX = 0;
      let tailSpeed = 4.2;
      let tailAmp = 0.28;

      if (isReaction) {
        // Pepe tilts his head curiously and hops up eagerly beside the holographic table!
        const hopWave = Math.sin(this.shotTime * 3.8);
        hopY = hopWave > 0 ? Math.pow(hopWave, 0.85) * 0.52 : 0;
        headTiltZ = Math.sin(this.shotTime * 2.1 + 0.5) * 0.36;
        headPitchX = 0.14 + hopY * 0.35;
        tailSpeed = 9.0;
        tailAmp = 0.45;
      } else if (isExcited) {
        const smallHop = Math.sin(this.shotTime * 4.5);
        hopY = smallHop > 0.3 ? (smallHop - 0.3) * 0.28 : 0;
        headTiltZ = Math.sin(time * 2.4) * 0.16;
        headPitchX = 0.08;
        tailSpeed = 7.0;
        tailAmp = 0.36;
      } else {
        headTiltZ = Math.sin(time * 1.4) * 0.1;
        headPitchX = Math.sin(time * 2.0) * 0.06;
      }

      this.pepeRig.root.position.y = THREE.MathUtils.lerp(
        this.pepeRig.root.position.y,
        hopY,
        1 - Math.exp(-14 * dt)
      );

      if (this.pepeRig.head) {
        this.pepeRig.head.rotation.z = THREE.MathUtils.lerp(this.pepeRig.head.rotation.z, headTiltZ, smooth);
        this.pepeRig.head.rotation.x = THREE.MathUtils.lerp(this.pepeRig.head.rotation.x, headPitchX, smooth);
        this.pepeRig.head.rotation.y = Math.sin(time * 1.5) * 0.14;
      }
      if (this.pepeRig.tail) {
        this.pepeRig.tail.rotation.y = Math.sin(time * tailSpeed) * tailAmp;
      }
      for (const leg of this.pepeRig.legs) {
        leg.rotation.x = hopY > 0.05 ? -0.45 : 0;
      }
    }
  }

  private computeShotCamera(time: number, isCharacterSelect: boolean): void {
    if (isCharacterSelect) {
      const sway = Math.sin(time * 0.35) * 0.35;
      this.tmpCamPos.set(sway, 2.05, 5.15);
      this.tmpCamLook.set(0, 1.32, 0.55);
      return;
    }

    const p = Math.min(1, this.shotTime / this.shotDuration);
    const smoothP = p * p * (3 - 2 * p);

    switch (this.activeShot) {
      case 'establishing_orbit': {
        // Shot 1: Camera slowly circles the holographic table showing the 20 Helios ships & Commander walking in
        const angle = THREE.MathUtils.lerp(0.62, -0.48, p);
        const radius = THREE.MathUtils.lerp(4.95, 4.45, smoothP);
        this.tmpCamPos.set(
          Math.sin(angle) * radius,
          THREE.MathUtils.lerp(2.75, 2.38, smoothP),
          Math.cos(angle) * radius
        );
        this.tmpCamLook.set(0, 1.62, -0.35);
        break;
      }

      case 'commander_closeup': {
        // Shot 2: Tight cinematic close-up on the Commander as he speaks
        this.tmpCamPos.set(
          THREE.MathUtils.lerp(0.46, 0.24, smoothP),
          THREE.MathUtils.lerp(1.68, 1.65, smoothP),
          THREE.MathUtils.lerp(-0.78, -1.06, smoothP)
        );
        this.tmpCamLook.set(0.0, 1.56, -2.25);
        break;
      }

      case 'hologram_push_in': {
        // Shot 4: Push dramatically into the glowing 20-ship hologram ring around Control Station
        const arc = THREE.MathUtils.lerp(0.55, 0.22, smoothP);
        const dist = THREE.MathUtils.lerp(2.95, 1.55, smoothP);
        this.tmpCamPos.set(
          Math.sin(arc) * dist,
          THREE.MathUtils.lerp(2.72, 2.18, smoothP),
          Math.cos(arc) * dist
        );
        this.tmpCamLook.set(0, 1.84, 0);
        break;
      }

      case 'pilots_reaction': {
        // Shot 3: Reaction shot framing Asher, Ashlyn, and Pepe beside the holographic table (unobstructed!)
        this.tmpCamPos.set(
          THREE.MathUtils.lerp(2.45, 2.15, smoothP),
          THREE.MathUtils.lerp(1.36, 1.32, smoothP),
          THREE.MathUtils.lerp(1.05, 1.38, smoothP)
        );
        this.tmpCamLook.set(-0.22, 1.0, 2.1);
        break;
      }

      case 'asher_focus': {
        // Medium shot favoring Asher speaking (with robotic right arm & Pepe nearby)
        this.tmpCamPos.set(
          THREE.MathUtils.lerp(0.45, 0.26, smoothP),
          THREE.MathUtils.lerp(1.62, 1.58, smoothP),
          THREE.MathUtils.lerp(0.18, 0.36, smoothP)
        );
        this.tmpCamLook.set(-1.12, 1.46, 2.02);
        break;
      }

      case 'ashlyn_focus': {
        // Medium shot favoring Ashlyn speaking (with robotic left arm)
        this.tmpCamPos.set(
          THREE.MathUtils.lerp(-0.45, -0.26, smoothP),
          THREE.MathUtils.lerp(1.62, 1.58, smoothP),
          THREE.MathUtils.lerp(0.18, 0.36, smoothP)
        );
        this.tmpCamLook.set(1.12, 1.46, 2.02);
        break;
      }

      case 'commander_final': {
        // Shot 5: Final dramatic close-up of the Commander turning to the pilots
        this.tmpCamPos.set(
          THREE.MathUtils.lerp(-0.48, -0.16, smoothP),
          THREE.MathUtils.lerp(1.67, 1.63, smoothP),
          THREE.MathUtils.lerp(-0.74, -1.04, smoothP)
        );
        this.tmpCamLook.set(0.0, 1.55, -2.25);
        break;
      }
    }
  }

  update(world: SpaceWorld, time: number, dt: number, isCharacterSelect: boolean): void {
    if (!this.group.visible) return;
    this.shotTime += dt;

    // Smoothly ramp holographic glow intensity (especially dramatic during hologram_push_in)
    const targetPulse = !isCharacterSelect && this.activeShot === 'hologram_push_in' ? 1.4 : this.holoPulseTarget;
    this.holoPulse = THREE.MathUtils.lerp(this.holoPulse, targetPulse, 1 - Math.exp(-3.5 * dt));

    // Rotate Holographic Star Map (20 warships orbiting Helios Control Station)
    const spinSpeed = 0.38 + this.holoPulse * 0.62;
    this.holoSpinAngle += spinSpeed * dt;
    this.holoRingGroup.rotation.y = this.holoSpinAngle;

    const glowBoost = 1.0 + this.holoPulse * 0.72 + Math.sin(time * 4.2) * (0.08 + this.holoPulse * 0.14);
    this.holoMat.color.copy(this.baseHoloCyan).multiplyScalar(1.18 * glowBoost);
    this.holoMat.opacity = Math.min(0.95, 0.58 + this.holoPulse * 0.24);
    this.holoGoldMat.color.copy(this.baseHoloGold).multiplyScalar(1.42 * glowBoost);

    if (this.holoStationMesh) {
      this.holoStationMesh.rotation.y = -time * (0.6 + this.holoPulse * 0.45);
      const sc = 1 + Math.sin(time * 3.5) * (0.04 + this.holoPulse * 0.08);
      this.holoStationMesh.scale.setScalar(sc);
    }
    for (let i = 0; i < this.holoRingShips.length; i++) {
      const ship = this.holoRingShips[i];
      ship.position.y = Math.sin(time * (1.8 + this.holoPulse) + i * 1.1) * (0.05 + this.holoPulse * 0.04);
    }

    // Pulse holo light dramatically on hologram focus
    world.fxLightA.intensity = 7.4 + Math.sin(time * 3.2) * 0.9 + this.holoPulse * 3.8;

    if (this.dockedFoxtrot) {
      this.dockedFoxtrot.position.y = 2.6 + Math.sin(time * 0.9) * 0.14;
    }

    // Rising moody steam wisps
    for (const s of this.steamPuffs) {
      const cycle = ((time * s.speed + s.phase) % 2.4) / 2.4;
      s.mesh.position.set(
        s.basePos.x + Math.sin(time + s.phase) * 0.2,
        s.basePos.y + cycle * 2.2,
        s.basePos.z
      );
      s.mesh.scale.setScalar(0.65 + cycle * 1.3);
    }

    // Update cast facing, walk-in, nods, arm gestures, and Pepe's hop
    this.updateCharacters(time, dt, isCharacterSelect);

    // Update film camera (hard cut when shot changes, smooth motion within shot)
    this.computeShotCamera(time, isCharacterSelect);
    if (this.needsCameraSnap && !isCharacterSelect) {
      world.camera.position.copy(this.tmpCamPos);
      world.camera.lookAt(this.tmpCamLook);
      this.needsCameraSnap = false;
    } else if (isCharacterSelect) {
      world.camera.position.lerp(this.tmpCamPos, 1 - Math.exp(-3.8 * dt));
      world.camera.lookAt(this.tmpCamLook);
    } else {
      world.camera.position.lerp(this.tmpCamPos, 1 - Math.exp(-6.5 * dt));
      world.camera.lookAt(this.tmpCamLook);
    }
  }
}
