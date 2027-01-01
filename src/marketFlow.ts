import type { MarketSubScreen, TraderId } from './types';

export type PartId =
  | 'engine'
  | 'cannon'
  | 'shield_generator'
  | 'thruster_fin'
  | 'power_cell'
  | 'helios_circuit'
  | 'scrap_metal'
  | 'shield_booster_coil'
  | 'bent_thruster_fin'
  | 'cannon_barrel'
  | 'targeting_lens'
  | 'afterburner_nozzle'
  | 'engine_core';

export interface PartDef {
  id: PartId;
  name: string;
  aliases: string[];
  /** Optional base part ID that this bought part can also fulfill in upgrade goals */
  countsAs?: PartId;
}

export const PARTS: Record<PartId, PartDef> = {
  engine: { id: 'engine', name: 'Engine', aliases: ['engine', 'drive'] },
  cannon: { id: 'cannon', name: 'Cannon', aliases: ['cannon', 'gun', 'weapon'] },
  shield_generator: { id: 'shield_generator', name: 'Shield Generator', aliases: ['shield generator', 'shield'] },
  thruster_fin: { id: 'thruster_fin', name: 'Thruster Fin', aliases: ['thruster fin', 'thruster', 'fin'] },
  power_cell: { id: 'power_cell', name: 'Power Cell', aliases: ['power cell', 'cell', 'battery'] },
  helios_circuit: { id: 'helios_circuit', name: 'Helios Circuit', aliases: ['helios circuit', 'circuit', 'helios'] },
  scrap_metal: { id: 'scrap_metal', name: 'Scrap Metal', aliases: ['scrap metal', 'scrap', 'metal'] },
  shield_booster_coil: {
    id: 'shield_booster_coil',
    name: 'Shield Booster Coil',
    aliases: ['shield booster coil', 'booster coil', 'coil'],
    countsAs: 'helios_circuit',
  },
  bent_thruster_fin: {
    id: 'bent_thruster_fin',
    name: 'Bent Thruster Fin',
    aliases: ['bent thruster fin', 'bent fin'],
    countsAs: 'thruster_fin',
  },
  cannon_barrel: {
    id: 'cannon_barrel',
    name: 'Cannon Barrel',
    aliases: ['cannon barrel', 'barrel'],
    countsAs: 'cannon',
  },
  targeting_lens: {
    id: 'targeting_lens',
    name: 'Targeting Lens',
    aliases: ['targeting lens', 'lens'],
    countsAs: 'power_cell',
  },
  afterburner_nozzle: {
    id: 'afterburner_nozzle',
    name: 'Afterburner Nozzle',
    aliases: ['afterburner nozzle', 'nozzle'],
    countsAs: 'thruster_fin',
  },
  engine_core: {
    id: 'engine_core',
    name: 'Engine Core',
    aliases: ['engine core', 'core'],
    countsAs: 'engine',
  },
};

export type UpgradeGoalId = 'afterburner' | 'twin_cannons' | 'reinforced_shield';

export interface UpgradeStatBar {
  label: string;
  beforeText: string;
  afterText: string;
  beforePct: number;
  afterPct: number;
}

export interface UpgradeGoalDef {
  id: UpgradeGoalId;
  name: string;
  slotLabel: 'Engine' | 'Cannons' | 'Shield';
  upgradedSlotValue: string;
  requiredParts: PartId[];
  cost: number;
  description: string;
  installTitle: string;
  stats: UpgradeStatBar[];
}

export const UPGRADE_GOALS: UpgradeGoalDef[] = [
  {
    id: 'afterburner',
    name: 'Afterburner Engine',
    slotLabel: 'Engine',
    upgradedSlotValue: 'Afterburner',
    requiredParts: ['engine', 'thruster_fin'],
    cost: 100,
    description: 'Faster ship plus a speed boost.',
    installTitle: 'INSTALLING AFTERBURNER ENGINE...',
    stats: [
      { label: 'Ship Speed', beforeText: '100%', afterText: '130% (+30%)', beforePct: 68, afterPct: 95 },
      { label: 'Speed Boost', beforeText: 'None', afterText: 'Shift Boost Active', beforePct: 12, afterPct: 100 },
    ],
  },
  {
    id: 'twin_cannons',
    name: 'Twin Cannons',
    slotLabel: 'Cannons',
    upgradedSlotValue: 'Twin Cannons',
    requiredParts: ['cannon', 'power_cell'],
    cost: 150,
    description: 'More damage.',
    installTitle: 'INSTALLING TWIN CANNONS...',
    stats: [
      { label: 'Damage', beforeText: '10', afterText: '18', beforePct: 52, afterPct: 94 },
      { label: 'Shots per Volley', beforeText: '1', afterText: '2', beforePct: 48, afterPct: 96 },
    ],
  },
  {
    id: 'reinforced_shield',
    name: 'Reinforced Shield',
    slotLabel: 'Shield',
    upgradedSlotValue: 'Reinforced',
    requiredParts: ['shield_generator', 'helios_circuit'],
    cost: 120,
    description: 'Longer shield, more health.',
    installTitle: 'INSTALLING REINFORCED SHIELD...',
    stats: [
      { label: 'Shield Time', beforeText: '3 sec', afterText: '5 sec', beforePct: 58, afterPct: 96 },
      { label: 'Hull Health', beforeText: '100', afterText: '130', beforePct: 72, afterPct: 98 },
    ],
  },
];

export interface TraderForSaleItem {
  id: string;
  name: string;
  price: number;
  partId?: PartId;
  isMysteryCrate?: boolean;
  note?: string;
}

export interface TraderBuyOffer {
  price: number;
  note?: string;
}

export interface TraderProfile {
  id: TraderId;
  name: string;
  shortName: string;
  hoverDesc: string;
  speechLine: string;
  image: string;
  portrait: string;
  buys: Partial<Record<PartId, TraderBuyOffer>>;
  sells: TraderForSaleItem[];
}

export const TRADERS: Record<TraderId, TraderProfile> = {
  quartermaster: {
    id: 'quartermaster',
    name: 'Star Command Quartermaster',
    shortName: 'Quartermaster',
    hoverDesc: 'Fair price for any part. Bonus for Helios tech.',
    speechLine: "Everything's by the book here, pilot.",
    image: 'assets/market/12_Trader_-_Quartermaster.jpg',
    portrait: 'assets/portraits/trader_quartermaster.png',
    buys: {
      helios_circuit: { price: 45, note: 'includes +15 Helios tech bonus' },
      scrap_metal: { price: 10 },
      thruster_fin: { price: 30 },
      engine: { price: 40 },
      cannon: { price: 40 },
      power_cell: { price: 30 },
      shield_generator: { price: 40 },
      shield_booster_coil: { price: 45 },
      bent_thruster_fin: { price: 18 },
      cannon_barrel: { price: 45 },
      targeting_lens: { price: 50 },
      afterburner_nozzle: { price: 45 },
      engine_core: { price: 55 },
    },
    sells: [
      { id: 'shield_booster_coil', name: 'Shield Booster Coil', price: 70, partId: 'shield_booster_coil', note: 'Counts as Helios Circuit' },
      { id: 'shield_generator', name: 'Shield Generator', price: 90, partId: 'shield_generator' },
    ],
  },
  junker: {
    id: 'junker',
    name: 'Junker',
    shortName: 'Junker',
    hoverDesc: 'Buys scrap and broken parts. Sells cheap random parts.',
    speechLine: "One pilot's junk is my treasure!",
    image: 'assets/market/13_Trader_-_Junker.jpg',
    portrait: 'assets/portraits/trader_junker.png',
    buys: {
      scrap_metal: { price: 20 },
      thruster_fin: { price: 15 },
      helios_circuit: { price: 20 },
      bent_thruster_fin: { price: 15 },
    },
    sells: [
      { id: 'mystery_crate', name: 'Mystery Crate', price: 30, isMysteryCrate: true, note: 'Random part' },
      { id: 'bent_thruster_fin', name: 'Bent Thruster Fin', price: 25, partId: 'bent_thruster_fin', note: 'Counts as Thruster Fin' },
    ],
  },
  space_pirate: {
    id: 'space_pirate',
    name: 'Space Pirate',
    shortName: 'Space Pirate',
    hoverDesc: 'Pays the most for weapons parts.',
    speechLine: 'Got anything that goes boom?',
    image: 'assets/market/14_Trader_-_Space_Pirate.jpg',
    portrait: 'assets/portraits/trader_space_pirate.png',
    buys: {
      cannon: { price: 80 },
      power_cell: { price: 40 },
      scrap_metal: { price: 5 },
      cannon_barrel: { price: 55 },
      targeting_lens: { price: 65 },
    },
    sells: [
      { id: 'cannon_barrel', name: 'Cannon Barrel', price: 75, partId: 'cannon_barrel', note: 'Counts as Cannon' },
      { id: 'targeting_lens', name: 'Targeting Lens', price: 95, partId: 'targeting_lens', note: 'Counts as Power Cell' },
    ],
  },
  forgemaster: {
    id: 'forgemaster',
    name: 'Magneto Forgemaster',
    shortName: 'Forgemaster',
    hoverDesc: 'Pays well for power cells and metal. Sells engine parts.',
    speechLine: "Bring me metal and I'll make you fly.",
    image: 'assets/market/15_Trader_-_Forgemaster.jpg',
    portrait: 'assets/portraits/trader_forgemaster.png',
    buys: {
      power_cell: { price: 60 },
      scrap_metal: { price: 15 },
      engine: { price: 50 },
      engine_core: { price: 70 },
      afterburner_nozzle: { price: 55 },
    },
    sells: [
      { id: 'afterburner_nozzle', name: 'Afterburner Nozzle', price: 85, partId: 'afterburner_nozzle', note: 'Counts as Thruster Fin' },
      { id: 'engine_core', name: 'Engine Core', price: 110, partId: 'engine_core', note: 'Counts as Engine' },
    ],
  },
};

export const TRADER_ORDER: TraderId[] = ['quartermaster', 'space_pirate', 'junker', 'forgemaster'];

const MYSTERY_CRATE_POOL: PartId[] = [
  'thruster_fin',
  'power_cell',
  'helios_circuit',
  'scrap_metal',
  'cannon',
  'engine',
  'shield_generator',
];

export interface MarketFlowCallbacks {
  getKodaks: () => number;
  setKodaks: (value: number) => void;
  playUiClick: () => void;
  playVictory: () => void;
  playRadio: () => void;
  onUpgradeInstalled: (upgradeId: UpgradeGoalId) => void;
  onReplayMission1: () => void;
  onContinueToNextMission: () => void;
  onReturnToTitle: () => void;
  onStateChanged?: () => void;
}

export class MarketFlowController {
  private rootEl = document.getElementById('market-overlay')!;
  private stageImg = document.getElementById('market-stage-img') as HTMLImageElement;
  private stageDim = document.getElementById('market-stage-dim')!;

  // Corner live goal tracker (shown on all market screens)
  private cornerTracker = document.getElementById('market-corner-goal')!;
  private cornerGoalName = document.getElementById('corner-goal-name')!;
  private cornerGoalList = document.getElementById('corner-goal-list')!;
  private cornerKodaksVal = document.getElementById('corner-kodaks-val')!;

  // Layers
  private layerMissionComplete = document.getElementById('mkt-layer-mission-complete')!;
  private layerHangar = document.getElementById('mkt-layer-hangar')!;
  private layerArrival = document.getElementById('mkt-layer-arrival')!;
  private layerMap = document.getElementById('mkt-layer-map')!;
  private layerSelling = document.getElementById('mkt-layer-selling')!;
  private layerTrader = document.getElementById('mkt-layer-trader')!;
  private layerInstalling = document.getElementById('mkt-layer-installing')!;
  private layerInstalled = document.getElementById('mkt-layer-installed')!;
  private layerMission2 = document.getElementById('mkt-layer-mission2')!;

  // Step 1: Mission Complete
  private mcPartsList = document.getElementById('mc-parts-list')!;
  private mcKodaksText = document.getElementById('mc-kodaks-text')!;

  // Step 2: Upgrade Planner (Hangar)
  private hangarShipCanvas = document.getElementById('hangar-ship-canvas') as HTMLCanvasElement | null;
  private hangarPartEngine = document.getElementById('hangar-part-engine')!;
  private hangarPartCannons = document.getElementById('hangar-part-cannons')!;
  private hangarPartShield = document.getElementById('hangar-part-shield')!;
  private hangarKodaksVal = document.getElementById('hangar-kodaks-val')!;
  private hangarInvList = document.getElementById('hangar-inv-list')!;
  private hangarGoalTabs = document.getElementById('hangar-goal-tabs')!;
  private hangarGoalDesc = document.getElementById('hangar-goal-desc')!;
  private hangarChecklist = document.getElementById('hangar-checklist')!;
  private hangarHint = document.getElementById('hangar-hint')!;
  private btnHangarInstall = document.getElementById('btn-hangar-install') as HTMLButtonElement;

  // Step 5: Selling (Rohan's design)
  private sellInput = document.getElementById('sell-part-input') as HTMLInputElement;
  private sellPartBtns = document.getElementById('sell-part-buttons')!;
  private sellBuyersWrap = document.getElementById('sell-buyers-wrap')!;
  private sellBuyersList = document.getElementById('sell-buyers-list')!;
  private sellTransferModal = document.getElementById('sell-transfer-modal')!;
  private sellTransferPortrait = document.getElementById('sell-transfer-portrait') as HTMLImageElement;
  private sellTransferDelta = document.getElementById('sell-transfer-delta')!;
  private sellTransferBalances = document.getElementById('sell-transfer-balances')!;
  private sellTransferCoins = document.getElementById('sell-transfer-coins')!;
  private sellFeedback = document.getElementById('sell-feedback')!;
  private sellKodaksVal = document.getElementById('sell-kodaks-val')!;

  // Step 6: Trader Stalls
  private traderTitle = document.getElementById('trader-stall-name')!;
  private traderKodaksVal = document.getElementById('trader-kodaks-val')!;
  private traderSpeech = document.getElementById('trader-stall-speech')!;
  private traderYourItems = document.getElementById('trader-your-items')!;
  private traderForSale = document.getElementById('trader-for-sale')!;
  private traderToast = document.getElementById('trader-stall-toast')!;

  // Step 7: Installing & Installed
  private installLabel = document.getElementById('install-bar-label')!;
  private installFill = document.getElementById('install-bar-fill')!;
  private installPct = document.getElementById('install-bar-pct')!;
  private installedShipCanvas = document.getElementById('installed-ship-canvas') as HTMLCanvasElement | null;
  private installedName = document.getElementById('installed-upgrade-name')!;
  private installedStats = document.getElementById('installed-stats-list')!;

  // State
  private active = false;
  private subScreen: MarketSubScreen = 'mission_complete';
  private selectedGoalId: UpgradeGoalId = 'twin_cannons';
  private activeTrader: TraderId = 'quartermaster';
  private installedUpgrades = new Set<UpgradeGoalId>();
  private inventory: Record<PartId, number> = this.createEmptyInventory();
  private installProgress = 0;
  private lastInstalledGoal: UpgradeGoalDef = UPGRADE_GOALS[1];
  private shipSpinAngle = 0;
  private brokerAudio: HTMLAudioElement | null = null;
  private arrivalAudioCtx: AudioContext | null = null;
  private arrivalAmbienceTimer: number | null = null;
  private hasVisitedArrival = false;
  private preloaded = false;

  constructor(private cb: MarketFlowCallbacks) {
    this.grantMission1Rewards();
    this.bindEvents();
  }

  private preloadAssets(): void {
    if (this.preloaded) return;
    this.preloaded = true;
    const urls = [
      'assets/market/08_Hangar.jpg',
      'assets/market/09_Installing_twin_cannons.jpg',
      'assets/market/10_Magneto_Market_-_arrival.jpg',
      'assets/market/11_Magneto_Market_-_map.jpg',
      'assets/market/12_Trader_-_Quartermaster.jpg',
      'assets/market/13_Trader_-_Junker.jpg',
      'assets/market/14_Trader_-_Space_Pirate.jpg',
      'assets/market/15_Trader_-_Forgemaster.jpg',
      'assets/portraits/trader_quartermaster.png',
      'assets/portraits/trader_junker.png',
      'assets/portraits/trader_space_pirate.png',
      'assets/portraits/trader_forgemaster.png',
    ];
    for (const url of urls) {
      const img = new Image();
      img.src = url;
    }
  }

  private createEmptyInventory(): Record<PartId, number> {
    return {
      engine: 0,
      cannon: 0,
      shield_generator: 0,
      thruster_fin: 0,
      power_cell: 0,
      helios_circuit: 0,
      scrap_metal: 0,
      shield_booster_coil: 0,
      bent_thruster_fin: 0,
      cannon_barrel: 0,
      targeting_lens: 0,
      afterburner_nozzle: 0,
      engine_core: 0,
    };
  }

  grantMission1Rewards(): void {
    if (this.installedUpgrades.size === 0) {
      this.inventory = this.createEmptyInventory();
      this.cb.setKodaks(Math.max(this.cb.getKodaks(), 110));
      this.selectedGoalId = 'twin_cannons';
    } else {
      this.cb.setKodaks(this.cb.getKodaks() + 110);
    }
    this.inventory.engine += 1;
    this.inventory.cannon += 1;
    this.inventory.shield_generator += 1;
    this.inventory.thruster_fin += 1;
    this.inventory.power_cell += 1;
    this.inventory.helios_circuit += 1;
    this.inventory.scrap_metal += 2;
    this.hasVisitedArrival = false;
  }

  exportState(): {
    inventory: Record<string, number>;
    installedUpgrades: string[];
    selectedGoalId: string;
    hasVisitedArrival: boolean;
  } {
    return {
      inventory: { ...this.inventory },
      installedUpgrades: Array.from(this.installedUpgrades),
      selectedGoalId: this.selectedGoalId,
      hasVisitedArrival: this.hasVisitedArrival,
    };
  }

  importState(
    data: {
      inventory?: Record<string, number>;
      installedUpgrades?: string[];
      selectedGoalId?: string;
      hasVisitedArrival?: boolean;
    } | null
  ): void {
    this.inventory = this.createEmptyInventory();
    this.installedUpgrades.clear();
    this.selectedGoalId = 'twin_cannons';
    this.hasVisitedArrival = false;
    if (!data) return;
    if (data.inventory && typeof data.inventory === 'object') {
      for (const pid of Object.keys(PARTS) as PartId[]) {
        const v = Number(data.inventory[pid]);
        if (Number.isFinite(v) && v >= 0) {
          this.inventory[pid] = Math.floor(v);
        }
      }
    }
    if (Array.isArray(data.installedUpgrades)) {
      for (const u of data.installedUpgrades) {
        if (u === 'afterburner' || u === 'twin_cannons' || u === 'reinforced_shield') {
          this.installedUpgrades.add(u);
        }
      }
    }
    if (
      data.selectedGoalId === 'afterburner' ||
      data.selectedGoalId === 'twin_cannons' ||
      data.selectedGoalId === 'reinforced_shield'
    ) {
      this.selectedGoalId = data.selectedGoalId;
    }
    this.hasVisitedArrival = Boolean(data.hasVisitedArrival);
  }

  isActive(): boolean {
    return this.active;
  }

  getSubScreen(): MarketSubScreen {
    return this.subScreen;
  }

  getInstalledUpgrades(): UpgradeGoalId[] {
    return Array.from(this.installedUpgrades);
  }

  openMissionComplete(): void {
    this.grantMission1Rewards();
    this.active = true;
    this.subScreen = 'mission_complete';
    this.rootEl.classList.add('visible');
    this.stopArrivalAmbience();
    this.render();
    this.cb.onStateChanged?.();
  }

  openHangar(grantMissionLoot = false): void {
    if (grantMissionLoot) {
      this.grantMission1Rewards();
    }
    this.active = true;
    this.subScreen = 'hangar';
    this.rootEl.classList.add('visible');
    this.stopArrivalAmbience();
    this.render();
    this.cb.onStateChanged?.();
  }

  openArrival(): void {
    this.active = true;
    this.subScreen = 'arrival';
    this.hasVisitedArrival = true;
    this.rootEl.classList.add('visible');
    this.render();
    this.startArrivalAmbience();
  }

  openMap(): void {
    this.active = true;
    this.subScreen = 'map';
    this.rootEl.classList.add('visible');
    this.stopArrivalAmbience();
    this.render();
  }

  openSelling(): void {
    this.active = true;
    this.subScreen = 'selling';
    this.rootEl.classList.add('visible');
    this.stopArrivalAmbience();
    this.sellTransferModal.classList.remove('visible');
    this.sellBuyersWrap.classList.remove('visible');
    this.sellInput.value = '';
    this.sellFeedback.textContent = '';
    this.render();
    this.playBrokerVoice();
  }

  openTrader(traderId: TraderId): void {
    this.active = true;
    this.activeTrader = traderId;
    this.subScreen = 'trader';
    this.rootEl.classList.add('visible');
    this.stopArrivalAmbience();
    this.traderToast.textContent = '';
    this.render();
  }

  openUpgradeInstall(goalId?: UpgradeGoalId): void {
    const goal = UPGRADE_GOALS.find((g) => g.id === (goalId ?? this.selectedGoalId)) ?? UPGRADE_GOALS[1];
    this.selectedGoalId = goal.id;
    this.lastInstalledGoal = goal;
    this.active = true;
    this.subScreen = 'installing';
    this.installProgress = 0;
    this.rootEl.classList.add('visible');
    this.stopArrivalAmbience();
    this.render();
  }

  openUpgradeInstalled(goalId?: UpgradeGoalId): void {
    const goal = UPGRADE_GOALS.find((g) => g.id === (goalId ?? this.selectedGoalId)) ?? UPGRADE_GOALS[1];
    this.selectedGoalId = goal.id;
    this.lastInstalledGoal = goal;
    this.installedUpgrades.add(goal.id);
    this.active = true;
    this.subScreen = 'installed';
    this.rootEl.classList.add('visible');
    this.stopArrivalAmbience();
    this.render();
  }

  openMission2Briefing(): void {
    this.active = true;
    this.subScreen = 'mission2_briefing';
    this.rootEl.classList.add('visible');
    this.stopArrivalAmbience();
    this.render();
  }

  close(): void {
    this.active = false;
    this.rootEl.classList.remove('visible');
    this.stopArrivalAmbience();
    this.stopBrokerVoice();
  }

  step(dt: number): void {
    if (!this.active) return;
    this.shipSpinAngle += dt * 0.72;
    if (this.subScreen === 'hangar' && this.hangarShipCanvas) {
      this.drawHologramShip(this.hangarShipCanvas, this.shipSpinAngle, false);
    } else if (this.subScreen === 'installed' && this.installedShipCanvas) {
      this.drawHologramShip(this.installedShipCanvas, this.shipSpinAngle, true);
    } else if (this.subScreen === 'installing') {
      if (this.installProgress < 1) {
        this.installProgress = Math.min(1, this.installProgress + dt * 0.36);
        const pct = Math.round(this.installProgress * 100);
        this.installFill.style.width = `${pct}%`;
        this.installPct.textContent = `${pct}%`;
        if (this.installProgress >= 1) {
          this.installedUpgrades.add(this.lastInstalledGoal.id);
          this.cb.onUpgradeInstalled(this.lastInstalledGoal.id);
          this.cb.playVictory();
          this.subScreen = 'installed';
          this.render();
        }
      }
    }
  }

  // ---- Inventory & Goal Helpers ----

  private getSelectedGoal(): UpgradeGoalDef {
    return UPGRADE_GOALS.find((g) => g.id === this.selectedGoalId) ?? UPGRADE_GOALS[1];
  }

  private findMatchingInventoryPart(reqPart: PartId): PartId | null {
    if ((this.inventory[reqPart] ?? 0) > 0) return reqPart;
    for (const pid of Object.keys(PARTS) as PartId[]) {
      if (PARTS[pid].countsAs === reqPart && (this.inventory[pid] ?? 0) > 0) {
        return pid;
      }
    }
    return null;
  }

  private isGoalReady(goal: UpgradeGoalDef): boolean {
    if (this.installedUpgrades.has(goal.id)) return false;
    if (this.cb.getKodaks() < goal.cost) return false;
    for (const req of goal.requiredParts) {
      if (!this.findMatchingInventoryPart(req)) return false;
    }
    return true;
  }

  private getBestOfferPriceInMarket(partId: PartId): number {
    let best = 0;
    for (const tid of TRADER_ORDER) {
      const offer = TRADERS[tid].buys[partId];
      if (offer && offer.price > best) best = offer.price;
    }
    return best;
  }

  private getBuyersForPart(partId: PartId): Array<{ traderId: TraderId; price: number; note?: string }> {
    const list: Array<{ traderId: TraderId; price: number; note?: string }> = [];
    for (const tid of TRADER_ORDER) {
      const offer = TRADERS[tid].buys[partId];
      if (offer) {
        list.push({ traderId: tid, price: offer.price, note: offer.note });
      }
    }
    list.sort((a, b) => b.price - a.price);
    return list;
  }

  private resolvePartQuery(raw: string): PartId | null {
    const q = raw.trim().toLowerCase();
    if (!q) return null;
    const owned = (Object.keys(PARTS) as PartId[]).filter((pid) => (this.inventory[pid] ?? 0) > 0);
    // Exact name match first
    for (const pid of owned) {
      if (PARTS[pid].name.toLowerCase() === q) return pid;
    }
    // Partial alias match
    for (const pid of owned) {
      const p = PARTS[pid];
      if (p.name.toLowerCase().includes(q) || p.aliases.some((a) => a.includes(q) || q.includes(a))) {
        return pid;
      }
    }
    return null;
  }

  private getGoalHint(goal: UpgradeGoalDef): string {
    if (this.installedUpgrades.has(goal.id)) {
      return `${goal.name} is already installed on Foxtrot 1. Pick another upgrade or launch Mission 2.`;
    }
    const kodaks = this.cb.getKodaks();
    const missingParts = goal.requiredParts.filter((p) => !this.findMatchingInventoryPart(p));
    if (missingParts.length > 0) {
      const mp = missingParts[0];
      if (mp === 'cannon') return 'Buy a Cannon Barrel from the Space Pirate to replace the missing Cannon.';
      if (mp === 'power_cell') return 'Buy a Targeting Lens from the Space Pirate or try a Mystery Crate from the Junker.';
      if (mp === 'thruster_fin') return 'Buy a Bent Thruster Fin from the Junker or Afterburner Nozzle from the Forgemaster.';
      if (mp === 'engine') return 'Buy an Engine Core from the Forgemaster.';
      if (mp === 'shield_generator') return 'Buy a Shield Generator from the Quartermaster.';
      if (mp === 'helios_circuit') return 'Buy a Shield Booster Coil from the Quartermaster.';
    }
    if (kodaks < goal.cost) {
      const needed = goal.cost - kodaks;
      if (this.inventory.scrap_metal > 0) {
        const scrapVal = this.inventory.scrap_metal * 20;
        return `Sell your Scrap Metal to the Junker to get ${scrapVal} more Kodaks.`;
      }
      // Suggest selling a non-required part
      const spare = (Object.keys(PARTS) as PartId[]).find(
        (pid) => (this.inventory[pid] ?? 0) > 0 && !goal.requiredParts.includes(pid)
      );
      if (spare) {
        const buyers = this.getBuyersForPart(spare);
        if (buyers.length > 0) {
          const top = TRADERS[buyers[0].traderId];
          return `Sell your ${PARTS[spare].name} to the ${top.shortName} for ${buyers[0].price} Kodaks (need ${needed} more).`;
        }
      }
      return `Visit Magneto Market to earn ${needed} more Kodaks.`;
    }
    return `All checklist items green — click INSTALL to mount ${goal.name} on Foxtrot 1!`;
  }

  private executeInstallSelectedGoal(): void {
    const goal = this.getSelectedGoal();
    if (!this.isGoalReady(goal)) return;
    // Consume required parts and Kodaks
    for (const req of goal.requiredParts) {
      const matched = this.findMatchingInventoryPart(req);
      if (matched) this.inventory[matched] = Math.max(0, this.inventory[matched] - 1);
    }
    this.cb.setKodaks(Math.max(0, this.cb.getKodaks() - goal.cost));
    this.cb.playUiClick();
    this.openUpgradeInstall(goal.id);
  }

  // ---- Audio Helpers ----

  private playBrokerVoice(): void {
    try {
      this.stopBrokerVoice();
      const audio = new Audio('assets/audio/vo_broker_sell.mp3');
      audio.volume = 0.9;
      this.brokerAudio = audio;
      audio.play().catch(() => {
        this.speakFallback('What are you looking to sell?');
      });
    } catch {
      this.speakFallback('What are you looking to sell?');
    }
  }

  private stopBrokerVoice(): void {
    if (this.brokerAudio) {
      this.brokerAudio.pause();
      this.brokerAudio = null;
    }
    try {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }

  private speakFallback(text: string): void {
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = 'en-US';
        utt.rate = 1.02;
        window.speechSynthesis.speak(utt);
      }
    } catch {
      // Ignore
    }
  }

  private startArrivalAmbience(): void {
    this.stopArrivalAmbience();
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.arrivalAudioCtx = ctx;

      const triggerBurst = () => {
        if (!this.arrivalAudioCtx || this.subScreen !== 'arrival') return;
        const now = ctx.currentTime;

        // 1. Metallic anvil hammer clang
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(620 + Math.random() * 140, now);
        osc.frequency.exponentialRampToValueAtTime(240, now + 0.28);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.34);

        // 2. Steam hiss + crowd murmur filtered noise
        const bufLen = Math.floor(ctx.sampleRate * 0.55);
        const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * 0.4;
        const noise = ctx.createBufferSource();
        noise.buffer = buf;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = Math.random() > 0.5 ? 1800 : 520;
        filter.Q.value = 1.4;
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.025, now + 0.15);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
        noise.connect(filter);
        filter.connect(nGain);
        nGain.connect(ctx.destination);
        noise.start(now + 0.15);
      };

      triggerBurst();
      this.arrivalAmbienceTimer = window.setInterval(triggerBurst, 1900);
    } catch {
      // Ignore if AudioContext blocked
    }
  }

  private stopArrivalAmbience(): void {
    if (this.arrivalAmbienceTimer !== null) {
      window.clearInterval(this.arrivalAmbienceTimer);
      this.arrivalAmbienceTimer = null;
    }
    if (this.arrivalAudioCtx) {
      this.arrivalAudioCtx.close().catch(() => {});
      this.arrivalAudioCtx = null;
    }
  }

  // ---- Event Binding ----

  private bindEvents(): void {
    // Step 1
    document.getElementById('btn-mc-continue-hangar')?.addEventListener('click', () => {
      this.cb.playUiClick();
      this.openHangar(false);
    });

    // Step 2: Hangar Upgrade Planner
    document.getElementById('btn-hangar-go-market')?.addEventListener('click', () => {
      this.cb.playUiClick();
      if (!this.hasVisitedArrival) this.openArrival();
      else this.openMap();
    });
    this.btnHangarInstall.addEventListener('click', () => {
      this.executeInstallSelectedGoal();
    });

    // Step 3: Arrival (click anywhere or press Space)
    this.layerArrival.addEventListener('click', () => {
      if (this.subScreen !== 'arrival') return;
      this.cb.playUiClick();
      this.openMap();
    });
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (this.subScreen === 'arrival' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        this.cb.playUiClick();
        this.openMap();
      }
    });

    // Step 4: Market Map
    for (const tid of TRADER_ORDER) {
      document.getElementById(`hotspot-${tid}`)?.addEventListener('click', () => {
        this.cb.playUiClick();
        this.openTrader(tid);
      });
    }
    document.getElementById('btn-map-sell')?.addEventListener('click', () => {
      this.cb.playUiClick();
      this.openSelling();
    });
    document.getElementById('btn-map-hangar')?.addEventListener('click', () => {
      this.cb.playUiClick();
      this.openHangar(false);
    });

    // Step 5: Selling (Rohan's design)
    document.getElementById('btn-find-buyers')?.addEventListener('click', () => {
      this.cb.playUiClick();
      this.runFindBuyers();
    });
    this.sellInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.cb.playUiClick();
        this.runFindBuyers();
      }
    });
    document.getElementById('btn-sell-replay-voice')?.addEventListener('click', () => {
      this.playBrokerVoice();
    });
    document.getElementById('btn-sell-else')?.addEventListener('click', () => {
      this.cb.playUiClick();
      this.sellTransferModal.classList.remove('visible');
      this.sellBuyersWrap.classList.remove('visible');
      this.sellInput.value = '';
      this.sellFeedback.textContent = '';
      this.render();
    });
    document.getElementById('btn-sell-go-hangar')?.addEventListener('click', () => {
      this.cb.playUiClick();
      this.openHangar(false);
    });
    document.getElementById('btn-sell-back-map')?.addEventListener('click', () => {
      this.cb.playUiClick();
      this.openMap();
    });

    // Step 6: Trader Stall
    document.getElementById('btn-trader-back-market')?.addEventListener('click', () => {
      this.cb.playUiClick();
      this.openMap();
    });
    document.getElementById('btn-trader-hangar')?.addEventListener('click', () => {
      this.cb.playUiClick();
      this.openHangar(false);
    });

    // Step 7: Upgrade Installed -> Mission Control for Next Mission Briefing (Step 9)
    document.getElementById('btn-installed-continue')?.addEventListener('click', () => {
      this.cb.playUiClick();
      this.close();
      this.cb.onContinueToNextMission();
    });

    // Mission 2 Briefing actions
    document.getElementById('btn-m2-hangar')?.addEventListener('click', () => {
      this.cb.playUiClick();
      this.openHangar(false);
    });
    document.getElementById('btn-m2-replay-m1')?.addEventListener('click', () => {
      this.cb.playUiClick();
      this.close();
      this.cb.onReplayMission1();
    });
    document.getElementById('btn-m2-title')?.addEventListener('click', () => {
      this.cb.playUiClick();
      this.close();
      this.cb.onReturnToTitle();
    });
  }

  // ---- Render All Screens ----

  private render(): void {
    this.preloadAssets();
    const layers: Array<[MarketSubScreen, HTMLElement]> = [
      ['mission_complete', this.layerMissionComplete],
      ['hangar', this.layerHangar],
      ['arrival', this.layerArrival],
      ['map', this.layerMap],
      ['selling', this.layerSelling],
      ['trader', this.layerTrader],
      ['installing', this.layerInstalling],
      ['installed', this.layerInstalled],
      ['mission2_briefing', this.layerMission2],
    ];
    for (const [id, el] of layers) {
      el.classList.toggle('active', this.subScreen === id);
    }

    // Background image & dimming
    let imgSrc = 'assets/market/08_Hangar.jpg';
    let dimLevel: 'none' | 'light' | 'heavy' = 'none';
    if (this.subScreen === 'mission_complete') {
      imgSrc = 'assets/market/08_Hangar.jpg';
      dimLevel = 'heavy';
    } else if (this.subScreen === 'hangar' || this.subScreen === 'installed' || this.subScreen === 'mission2_briefing') {
      imgSrc = 'assets/market/08_Hangar.jpg';
      dimLevel = this.subScreen === 'mission2_briefing' ? 'heavy' : 'light';
    } else if (this.subScreen === 'installing') {
      imgSrc = 'assets/market/09_Installing_twin_cannons.jpg';
      dimLevel = 'none';
    } else if (this.subScreen === 'arrival') {
      imgSrc = 'assets/market/10_Magneto_Market_-_arrival.jpg';
      dimLevel = 'none';
    } else if (this.subScreen === 'map') {
      imgSrc = 'assets/market/11_Magneto_Market_-_map.jpg';
      dimLevel = 'none';
    } else if (this.subScreen === 'selling') {
      imgSrc = 'assets/market/11_Magneto_Market_-_map.jpg';
      dimLevel = 'heavy';
    } else if (this.subScreen === 'trader') {
      imgSrc = TRADERS[this.activeTrader].image;
      dimLevel = 'none';
    }

    if (this.stageImg.getAttribute('src') !== imgSrc) {
      this.stageImg.src = imgSrc;
    }
    this.stageDim.dataset.dim = dimLevel;

    // Corner live goal checklist on all market screens
    const showCornerTracker =
      this.subScreen === 'arrival' ||
      this.subScreen === 'map' ||
      this.subScreen === 'selling' ||
      this.subScreen === 'trader';
    this.cornerTracker.classList.toggle('visible', showCornerTracker);
    if (showCornerTracker) {
      this.renderCornerTracker();
    }

    if (this.subScreen === 'mission_complete') this.renderMissionComplete();
    else if (this.subScreen === 'hangar') this.renderHangarPlanner();
    else if (this.subScreen === 'selling') this.renderSellingScreen();
    else if (this.subScreen === 'trader') this.renderTraderStall();
    else if (this.subScreen === 'installing') this.renderInstallingScreen();
    else if (this.subScreen === 'installed') this.renderInstalledScreen();
  }

  private renderCornerTracker(): void {
    const goal = this.getSelectedGoal();
    const kodaks = this.cb.getKodaks();
    this.cornerGoalName.textContent = `GOAL: ${goal.name.toUpperCase()}`;
    this.cornerKodaksVal.textContent = `${kodaks} Kodaks`;

    let html = '';
    for (const req of goal.requiredParts) {
      const has = Boolean(this.findMatchingInventoryPart(req));
      html += `<div class="corner-check-row ${has ? 'ok' : 'miss'}">
        <span class="chk-icon">${has ? '✓' : '✗'}</span>
        <span>${PARTS[req].name}</span>
      </div>`;
    }
    const hasKodaks = kodaks >= goal.cost;
    html += `<div class="corner-check-row ${hasKodaks ? 'ok' : 'miss'}">
      <span class="chk-icon">${hasKodaks ? '✓' : '✗'}</span>
      <span>${hasKodaks ? `${goal.cost} Kodaks` : `${kodaks}/${goal.cost} Kodaks (need ${goal.cost - kodaks})`}</span>
    </div>`;
    this.cornerGoalList.innerHTML = html;
  }

  private renderMissionComplete(): void {
    this.mcKodaksText.textContent = `Kodaks earned: ${this.cb.getKodaks()}`;
    const displayOrder: PartId[] = [
      'engine',
      'cannon',
      'shield_generator',
      'thruster_fin',
      'power_cell',
      'helios_circuit',
      'scrap_metal',
    ];
    this.mcPartsList.innerHTML = displayOrder
      .map((pid) => {
        const count = this.inventory[pid] ?? 0;
        const suffix = count > 1 ? ` ×${count}` : '';
        return `<div class="mc-part-pill">${PARTS[pid].name}${suffix}</div>`;
      })
      .join('');
  }

  private renderHangarPlanner(): void {
    const kodaks = this.cb.getKodaks();
    this.hangarKodaksVal.textContent = `${kodaks} Kodaks`;
    this.hangarPartEngine.textContent = this.installedUpgrades.has('afterburner') ? 'Afterburner' : 'Standard';
    this.hangarPartCannons.textContent = this.installedUpgrades.has('twin_cannons') ? 'Twin Cannons' : 'Single';
    this.hangarPartShield.textContent = this.installedUpgrades.has('reinforced_shield') ? 'Reinforced' : 'Standard';

    // Inventory list
    const owned = (Object.keys(PARTS) as PartId[]).filter((pid) => (this.inventory[pid] ?? 0) > 0);
    if (owned.length === 0) {
      this.hangarInvList.innerHTML = '<div class="mkt-muted">No parts in cargo bay.</div>';
    } else {
      this.hangarInvList.innerHTML = owned
        .map((pid) => {
          const count = this.inventory[pid];
          return `<div class="hangar-inv-chip"><span>${PARTS[pid].name}</span><span class="qty">×${count}</span></div>`;
        })
        .join('');
    }

    // Three upgrade goal tabs
    this.hangarGoalTabs.innerHTML = '';
    for (const g of UPGRADE_GOALS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const installed = this.installedUpgrades.has(g.id);
      btn.className = `goal-tab-btn${g.id === this.selectedGoalId ? ' active' : ''}${installed ? ' done' : ''}`;
      btn.innerHTML = `<span class="gt-name">${g.name}</span><span class="gt-cost">${installed ? 'INSTALLED' : `${g.cost} Kodaks`}</span>`;
      btn.addEventListener('click', () => {
        this.cb.playUiClick();
        this.selectedGoalId = g.id;
        this.render();
      });
      this.hangarGoalTabs.appendChild(btn);
    }

    // Active goal checklist
    const goal = this.getSelectedGoal();
    this.hangarGoalDesc.textContent = goal.description;

    let checklistHtml = '';
    for (const req of goal.requiredParts) {
      const matched = this.findMatchingInventoryPart(req);
      const ok = Boolean(matched);
      const extra = matched && matched !== req ? ` (via ${PARTS[matched].name})` : '';
      checklistHtml += `<div class="check-row ${ok ? 'ok' : 'miss'}">
        <span class="check-mark">${ok ? '✓' : '✗'}</span>
        <span>${PARTS[req].name}${extra}</span>
      </div>`;
    }
    const kodaksOk = kodaks >= goal.cost;
    const kodaksCopy = kodaksOk
      ? `${goal.cost} Kodaks (You have ${kodaks})`
      : `You have ${kodaks}, need ${goal.cost - kodaks} more`;
    checklistHtml += `<div class="check-row ${kodaksOk ? 'ok' : 'miss'}">
      <span class="check-mark">${kodaksOk ? '✓' : '✗'}</span>
      <span>${kodaksCopy}</span>
    </div>`;
    this.hangarChecklist.innerHTML = checklistHtml;

    this.hangarHint.textContent = this.getGoalHint(goal);
    const ready = this.isGoalReady(goal);
    this.btnHangarInstall.disabled = !ready;
    this.btnHangarInstall.classList.toggle('ready', ready);

    if (this.hangarShipCanvas) {
      this.drawHologramShip(this.hangarShipCanvas, this.shipSpinAngle, false);
    }
  }

  // ---- Step 5: Selling (Rohan's Design) ----

  private renderSellingScreen(): void {
    this.sellKodaksVal.textContent = `${this.cb.getKodaks()} Kodaks`;
    const owned = (Object.keys(PARTS) as PartId[]).filter((pid) => (this.inventory[pid] ?? 0) > 0);

    this.sellPartBtns.innerHTML = '';
    if (owned.length === 0) {
      this.sellPartBtns.innerHTML = '<div class="mkt-muted">You have no parts left to sell.</div>';
      return;
    }

    for (const pid of owned) {
      const count = this.inventory[pid];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sell-part-chip';
      btn.textContent = count > 1 ? `${PARTS[pid].name} ×${count}` : PARTS[pid].name;
      btn.addEventListener('click', () => {
        this.cb.playUiClick();
        this.sellInput.value = PARTS[pid].name;
        this.runFindBuyers();
      });
      this.sellPartBtns.appendChild(btn);
    }
  }

  private runFindBuyers(): void {
    const pid = this.resolvePartQuery(this.sellInput.value);
    if (!pid) {
      this.sellFeedback.textContent = 'Part not found in your cargo. Type a part name or click one of your parts below.';
      this.sellBuyersWrap.classList.remove('visible');
      return;
    }

    const qty = this.inventory[pid] ?? 0;
    const buyers = this.getBuyersForPart(pid);
    if (buyers.length === 0) {
      this.sellFeedback.textContent = `No traders are buying ${PARTS[pid].name} right now.`;
      this.sellBuyersWrap.classList.remove('visible');
      return;
    }

    this.sellFeedback.textContent = `Buyers for ${PARTS[pid].name}${qty > 1 ? ` (×${qty})` : ''}:`;
    this.sellBuyersList.innerHTML = '';

    buyers.forEach((b, idx) => {
      const trader = TRADERS[b.traderId];
      const total = b.price * qty;
      const isBest = idx === 0;
      const row = document.createElement('div');
      row.className = `buyer-row${isBest ? ' best' : ''}`;
      row.innerHTML = `
        <img class="buyer-portrait" src="${trader.portrait}" alt="${trader.name}">
        <div class="buyer-info">
          <div class="buyer-name-row">
            <span class="buyer-name">${trader.name}</span>
            ${isBest ? '<span class="best-offer-badge">BEST OFFER</span>' : ''}
          </div>
          <div class="buyer-offer">
            ${b.price} Kodaks each${qty > 1 ? ` • <strong>Total: ${total} Kodaks (×${qty})</strong>` : ` • <strong>Total: ${total} Kodaks</strong>`}
            ${b.note ? ` <span class="buyer-note">(${b.note})</span>` : ''}
          </div>
        </div>
        <button class="gold-btn sm-btn buyer-sell-btn" type="button">SELL</button>
      `;

      row.querySelector('.buyer-sell-btn')?.addEventListener('click', () => {
        this.completeBrokerSale(pid, qty, b.traderId, total);
      });
      this.sellBuyersList.appendChild(row);
    });

    this.sellBuyersWrap.classList.add('visible');
  }

  private completeBrokerSale(partId: PartId, qty: number, traderId: TraderId, totalEarned: number): void {
    const oldBal = this.cb.getKodaks();
    const newBal = oldBal + totalEarned;
    this.inventory[partId] = Math.max(0, (this.inventory[partId] ?? 0) - qty);
    this.cb.setKodaks(newBal);
    this.cb.playVictory();

    const trader = TRADERS[traderId];
    this.sellTransferPortrait.src = trader.portrait;
    this.sellTransferPortrait.alt = trader.name;
    this.sellTransferDelta.textContent = `+${totalEarned} Kodaks`;
    this.sellTransferBalances.textContent = `${oldBal} Kodaks → ${newBal} Kodaks`;

    // Restart flying coin animation
    this.sellTransferCoins.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const coin = document.createElement('span');
      coin.className = 'fly-coin';
      coin.style.animationDelay = `${i * 0.09}s`;
      coin.textContent = 'K';
      this.sellTransferCoins.appendChild(coin);
    }

    this.sellBuyersWrap.classList.remove('visible');
    this.sellTransferModal.classList.add('visible');
    this.renderCornerTracker();
    this.renderSellingScreen();
  }

  // ---- Step 6: Trader Stalls ----

  private renderTraderStall(): void {
    const trader = TRADERS[this.activeTrader];
    const kodaks = this.cb.getKodaks();
    this.traderTitle.textContent = trader.name.toUpperCase();
    this.traderKodaksVal.textContent = `${kodaks} Kodaks`;
    this.traderSpeech.textContent = `"${trader.speechLine}"`;

    // Column 1: YOUR ITEMS - OFFER
    const owned = (Object.keys(PARTS) as PartId[]).filter(
      (pid) => (this.inventory[pid] ?? 0) > 0 && Boolean(trader.buys[pid])
    );
    this.traderYourItems.innerHTML = '';
    if (owned.length === 0) {
      this.traderYourItems.innerHTML = '<div class="mkt-muted">No items this trader wants.</div>';
    } else {
      for (const pid of owned) {
        const offer = trader.buys[pid]!;
        const count = this.inventory[pid];
        const bestPrice = this.getBestOfferPriceInMarket(pid);
        const isBest = offer.price >= bestPrice && bestPrice > 0;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `stall-row${isBest ? ' best-price' : ''}`;
        btn.innerHTML = `
          <div class="stall-row-main">
            <span class="stall-item-name">${PARTS[pid].name}${count > 1 ? ` ×${count}` : ''}</span>
            ${isBest ? '<span class="best-price-tag">BEST PRICE</span>' : ''}
          </div>
          <div class="stall-row-sub">
            <span class="stall-note">${offer.note ?? 'Click to sell 1'}</span>
            <span class="stall-price">+${offer.price} K</span>
          </div>
        `;
        btn.addEventListener('click', () => {
          this.inventory[pid] = Math.max(0, this.inventory[pid] - 1);
          this.cb.setKodaks(this.cb.getKodaks() + offer.price);
          this.cb.playUiClick();
          this.traderToast.textContent = `Sold ${PARTS[pid].name} for +${offer.price} Kodaks!`;
          this.render();
        });
        this.traderYourItems.appendChild(btn);
      }
    }

    // Column 2: FOR SALE - PRICE
    this.traderForSale.innerHTML = '';
    for (const item of trader.sells) {
      const canAfford = kodaks >= item.price;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stall-row buy-row';
      btn.disabled = !canAfford;
      btn.innerHTML = `
        <div class="stall-row-main">
          <span class="stall-item-name">${item.name}</span>
          <span class="stall-price">${item.price} K</span>
        </div>
        <div class="stall-row-sub">
          <span class="stall-note">${item.note ?? 'Counts toward upgrades'}</span>
          <span class="stall-buy-lbl">${canAfford ? 'BUY' : 'LOW KODAKS'}</span>
        </div>
      `;
      btn.addEventListener('click', () => {
        if (this.cb.getKodaks() < item.price) return;
        this.cb.setKodaks(this.cb.getKodaks() - item.price);
        this.cb.playUiClick();
        if (item.isMysteryCrate) {
          const picked = MYSTERY_CRATE_POOL[Math.floor(Math.random() * MYSTERY_CRATE_POOL.length)];
          this.inventory[picked] = (this.inventory[picked] ?? 0) + 1;
          this.traderToast.textContent = `Mystery Crate opened! Found: ${PARTS[picked].name}!`;
        } else if (item.partId) {
          this.inventory[item.partId] = (this.inventory[item.partId] ?? 0) + 1;
          this.traderToast.textContent = `Bought ${item.name} — added to cargo!`;
        }
        this.render();
      });
      this.traderForSale.appendChild(btn);
    }
  }

  // ---- Step 7: Installing & Upgrade Installed ----

  private renderInstallingScreen(): void {
    this.installLabel.textContent = this.lastInstalledGoal.installTitle;
    const pct = Math.round(this.installProgress * 100);
    this.installFill.style.width = `${pct}%`;
    this.installPct.textContent = `${pct}%`;
  }

  private renderInstalledScreen(): void {
    const goal = this.lastInstalledGoal;
    this.installedName.textContent = goal.name.toUpperCase();
    this.installedStats.innerHTML = goal.stats
      .map(
        (s) => `
        <div class="stat-upgrade-row">
          <div class="stat-upgrade-head">
            <span class="stat-upgrade-label">${s.label}</span>
            <span class="stat-upgrade-vals">
              <span class="before">${s.beforeText}</span>
              <span class="arrow">→</span>
              <span class="after">${s.afterText}</span>
            </span>
          </div>
          <div class="stat-bar-track">
            <div class="stat-bar-before" style="width:${s.beforePct}%"></div>
            <div class="stat-bar-after" style="width:${s.afterPct}%"></div>
          </div>
        </div>
      `
      )
      .join('');
    if (this.installedShipCanvas) {
      this.drawHologramShip(this.installedShipCanvas, this.shipSpinAngle, true);
    }
  }

  // ---- Blue-Green Rotating Hologram Foxtrot 1 Renderer ----

  private drawHologramShip(canvas: HTMLCanvasElement, angle: number, upgradedHighlight: boolean): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.52;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    // Hologram base emitter rings
    ctx.save();
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(cx, cy + 46, 86 - i * 22, 18 - i * 4, 0, 0, Math.PI * 2);
      ctx.strokeStyle = i === 0 ? 'rgba(56, 232, 238, 0.55)' : 'rgba(56, 232, 238, 0.25)';
      ctx.lineWidth = i === 0 ? 1.8 : 1;
      ctx.stroke();
    }

    // Project 3D ship vertices (x: wing span, y: height, z: nose-to-tail)
    const proj = (x: number, y: number, z: number): [number, number] => {
      const rx = x * cosA - z * sinA;
      const rz = x * sinA + z * cosA;
      const scale = 250 / (290 + rz);
      return [cx + rx * scale, cy - y * scale + rz * 0.16];
    };

    const drawPoly = (pts: Array<[number, number, number]>, fill: string, stroke: string, lw = 1.6) => {
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const [sx, sy] = proj(p[0], p[1], p[2]);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    };

    const tealFill = 'rgba(42, 224, 232, 0.18)';
    const tealStroke = '#46f0f8';
    const goldStroke = '#ffd858';
    const goldFill = 'rgba(255, 210, 72, 0.28)';

    // Main swept delta wings
    drawPoly(
      [
        [0, 0, 56],
        [74, -4, -36],
        [24, -2, -48],
        [-24, -2, -48],
        [-74, -4, -36],
      ],
      tealFill,
      tealStroke,
      1.7
    );

    // Center fuselage & nose
    drawPoly(
      [
        [0, 4, 86],
        [15, 6, 18],
        [18, 8, -46],
        [-18, 8, -46],
        [-15, 6, 18],
      ],
      'rgba(60, 240, 245, 0.26)',
      tealStroke,
      1.8
    );

    // Cockpit canopy
    drawPoly(
      [
        [0, 16, 36],
        [10, 18, 6],
        [8, 15, -18],
        [-8, 15, -18],
        [-10, 18, 6],
      ],
      'rgba(140, 255, 255, 0.35)',
      '#aefaff',
      1.5
    );

    // Twin engine pods (gold highlight if Afterburner installed)
    const hasEngine = this.installedUpgrades.has('afterburner') || (upgradedHighlight && this.lastInstalledGoal.id === 'afterburner');
    for (const side of [-1, 1]) {
      drawPoly(
        [
          [side * 22, 6, -24],
          [side * 34, 6, -24],
          [side * 34, -4, -56],
          [side * 22, -4, -56],
        ],
        hasEngine ? goldFill : tealFill,
        hasEngine ? goldStroke : tealStroke,
        hasEngine ? 2.2 : 1.4
      );
    }

    // Wing cannons (twin barrels if Twin Cannons installed)
    const hasTwin = this.installedUpgrades.has('twin_cannons') || (upgradedHighlight && this.lastInstalledGoal.id === 'twin_cannons');
    const cannonOffsets = hasTwin ? [-56, -42, 42, 56] : [-48, 48];
    ctx.strokeStyle = hasTwin ? goldStroke : '#76f8ff';
    ctx.lineWidth = hasTwin ? 2.6 : 1.8;
    for (const ox of cannonOffsets) {
      const [x1, y1] = proj(ox, -2, -16);
      const [x2, y2] = proj(ox, -2, hasTwin ? 44 : 26);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // Reinforced shield bubble aura
    const hasShield = this.installedUpgrades.has('reinforced_shield') || (upgradedHighlight && this.lastInstalledGoal.id === 'reinforced_shield');
    if (hasShield) {
      ctx.beginPath();
      ctx.ellipse(cx, cy - 4, 92, 48, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Subtle hologram scanlines
    ctx.fillStyle = 'rgba(56, 232, 238, 0.06)';
    for (let y = 0; y < h; y += 6) {
      ctx.fillRect(0, y, w, 2);
    }
    ctx.restore();
  }
}
