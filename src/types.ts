export type GameScreen = 'title' | 'playing' | 'gameover';
export type MissionOutcome = 'none' | 'victory' | 'defeat';
export type GameMode =
  | 'opening_narration'
  | 'training1'
  | 'mission_control'
  | 'character_select'
  | 'training2'
  | 'mission1_intro'
  | 'mission1_space'
  | 'mission1_boarding'
  | 'mission1_escape'
  | 'mission1_outro'
  | 'hangar'
  | 'market';

export type TraderId = 'quartermaster' | 'junker' | 'space_pirate' | 'forgemaster';
export type MarketSubScreen =
  | 'mission_complete'
  | 'hangar'
  | 'arrival'
  | 'map'
  | 'selling'
  | 'trader'
  | 'installing'
  | 'installed'
  | 'mission2_briefing';

export type PilotId = 'asher' | 'ashlyn';
export type PepeElement = 'fire' | 'water' | 'air' | 'earth' | 'normal';
export type BoardingPartId = 'engine' | 'cannon' | 'shield' | 'thruster' | 'corecell';

export type CutsceneShotId =
  | 'establishing_orbit'
  | 'commander_closeup'
  | 'hologram_push_in'
  | 'pilots_reaction'
  | 'asher_focus'
  | 'ashlyn_focus'
  | 'commander_final';

export interface DialogueLine {
  speaker: 'Commander' | 'Asher' | 'Ashlyn' | 'Pepe';
  rank: string;
  portrait: string;
  text: string;
  shot: CutsceneShotId;
  duration: number;
  highlightHolo?: boolean;
}

export interface RadioMessage {
  speaker: 'Commander' | 'Asher' | 'Ashlyn';
  portrait: string;
  text: string;
}

export interface PlayerSnapshot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
}

export interface BoardingPartsState {
  engine: boolean;
  cannon: boolean;
  shield: boolean;
  thruster: boolean;
  corecell: boolean;
}

export interface TurretMarkerData {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  visible: boolean;
  locked: boolean;
}

export type MotionCameraMove =
  | 'push_in'
  | 'pan_left_right'
  | 'push_in_face'
  | 'zoom_out_pulse';

export interface MotionComicBeat {
  image: string;
  cameraMove: MotionCameraMove;
  speaker: 'Commander' | 'Asher' | 'Ashlyn' | 'Pepe';
  text: string;
  duration: number;
  sfx?: 'pepe_growl' | 'pepe_chirp' | 'pepe_cub';
  showHoloRing?: boolean;
  targetShipIndex?: number;
  isCloseup?: boolean;
}

export interface OpeningNarrationBeat {
  image: string;
  text: string;
  duration: number;
  voiceUrl?: string;
  fadeFromBlack?: boolean;
  sfx?: 'rumble';
  isTitleHit?: boolean;
}

export type ProgressionStep =
  | 'training1'
  | 'mission_control'
  | 'character_select'
  | 'training2'
  | 'mission1_intro'
  | 'mission1_space'
  | 'mission1_boarding'
  | 'mission1_escape'
  | 'market_complete'
  | 'hangar';

export interface MarketSaveState {
  inventory: Record<string, number>;
  installedUpgrades: string[];
  selectedGoalId: string;
  hasVisitedArrival: boolean;
}

export interface ProgressSaveData {
  schemaVersion: 1;
  step: ProgressionStep;
  missionNumber: number;
  defeatedRingShips: number;
  mission1Completed: boolean;
  mission1Unlocked: boolean;
  selectedPilot: PilotId;
  pepeElement: PepeElement;
  score: number;
  keronoids: number;
  shipParts: number;
  market: MarketSaveState | null;
}

export interface ControlBinding {
  keys: string[];
  label: string;
}

export interface LevelBriefingConfig {
  id: 'training1' | 'training2' | 'mission1';
  title: string;
  subtitle: string;
  objectives: string[];
  controlsTitle?: string;
  controls: ControlBinding[];
  touchControls: ControlBinding[];
  secondaryControlsTitle?: string;
  secondaryControls?: ControlBinding[];
  secondaryTouchControls?: ControlBinding[];
}

export interface GameStateSnapshot {
  screen: GameScreen;
  mode: GameMode;
  outcome: MissionOutcome;
  selectedPilot: PilotId;
  pepeElement: PepeElement;
  pepeElementSelectActive: boolean;
  pepeCooldown: number;
  pepeCooldownMax: number;
  pepePowerActive: boolean;
  playerCount: 1 | 2;
  missionNumber: number;
  mission1Completed: boolean;
  defeatedRingShips: number;
  briefingActive: boolean;
  userPaused: boolean;
  currentObjective: string;
  score: number;
  lives: number;
  maxLives: number;
  health: number;
  maxHealth: number;
  keronoids: number;
  shipParts: number;
  energyCrystals: number;
  maxEnergyCrystals: number;
  scoutsRemaining: number;
  scoutsTotal: number;
  guardsRemaining: number;
  guardsTotal: number;
  boardingParts: BoardingPartsState;
  boardingPartsFound: number;
  boardingPartsTotal: number;
  bossActive: boolean;
  bossTurretsRemaining: number;
  bossTurretsTotal: number;
  dockingBayOpen: boolean;
  powerCoreActive: boolean;
  powerCoreShielded: boolean;
  powerCoreHp: number;
  powerCoreMaxHp: number;
  escapeTimeLeft: number;
  mission1Unlocked: boolean;
  dialogueIndex: number;
  dialogueTotal: number;
  shieldReady: boolean;
  shieldCooldownRatio: number;
  elapsedSeconds: number;
  marketSubScreen: MarketSubScreen | null;
  savedStepLabel: string | null;
  player: PlayerSnapshot;
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startMission(): void;
  startOpeningNarration(): void;
  continueSavedProgress(): void;
  dismissBriefing(): void;
  toggleUserPause(): void;
  restart(): void;
  debugFireBlast(): void;
  goToMissionControl(): void;
  advanceDialogue(): void;
  skipCutscene(): void;
  selectPilot(pilot: PilotId): void;
  selectPepeElement(element: PepeElement): void;
  cyclePepeElement(): void;
  usePepePower(): void;
  setPlayerCount(count: 1 | 2): void;
  warpToNextPart(): void;
  startMission1(): void;
  debugSkipToBoss(): void;
  debugSkipToEscape(): void;
  completeMission1ToTitle(): void;
  openMissionComplete(): void;
  openHangar(): void;
  openMarketArrival(): void;
  openMarketMap(): void;
  openSelling(): void;
  openTrader(traderId: TraderId): void;
  openUpgradeInstall(upgradeId?: string): void;
  openUpgradeInstalled(upgradeId?: string): void;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}
