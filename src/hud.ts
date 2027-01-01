import type {
  ControlBinding,
  DialogueLine,
  GameStateSnapshot,
  LevelBriefingConfig,
  MotionComicBeat,
  OpeningNarrationBeat,
  PepeElement,
  PilotId,
  RadioMessage,
  TurretMarkerData,
} from './types';
import type { ModelLoadFailure } from './customModels';

export interface TouchInputState {
  moveX: number;
  moveY: number;
  isTouchDevice: boolean;
}

export interface HudCallbacks {
  onStart: () => void;
  onContinueSaved: () => void;
  onDismissBriefing: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onDockStarCommand: () => void;
  onAdvanceDialogue: () => void;
  onSkipCutscene: () => void;
  onSelectPilot: (pilot: PilotId) => void;
  onSelectPepeElement: (element: PepeElement) => void;
  onUsePepePower: () => void;
  onTogglePlayerCount: () => void;
  onRetryBoarding: () => void;
  onStartMission1: () => void;
  onOpenHangar: () => void;
  onRetryEscape: () => void;
  onToggleMute: () => boolean;
  onTouchShoot: (screenX: number, screenY: number) => void;
  onTouchBlast: () => void;
  onTouchShield: () => void;
}

export class GameHud {
  readonly touchState: TouchInputState = {
    moveX: 0,
    moveY: 0,
    isTouchDevice: false,
  };

  private hudEl = document.getElementById('hud')!;
  private titleEl = document.getElementById('title-screen')!;
  private titleContinueWrap = document.getElementById('title-continue-wrap');
  private btnTitleContinue = document.getElementById('btn-title-continue') as HTMLButtonElement | null;
  private titlePostM1El = document.getElementById('title-post-m1')!;
  private btnTitleReplayM1 = document.getElementById('btn-title-replay-m1') as HTMLButtonElement;
  private btnTitleOpenHangar = document.getElementById('btn-title-open-hangar') as HTMLButtonElement | null;
  private briefingEl = document.getElementById('briefing-screen')!;
  private victoryEl = document.getElementById('victory-screen')!;
  private gameoverEl = document.getElementById('gameover-screen')!;
  private dialogueEl = document.getElementById('dialogue-overlay')!;
  private charSelectEl = document.getElementById('charselect-screen')!;
  private pepeElementEl = document.getElementById('pepe-element-screen')!;
  private cardPepeFire = document.getElementById('card-pepe-fire')!;
  private cardPepeWater = document.getElementById('card-pepe-water')!;
  private cardPepeAir = document.getElementById('card-pepe-air')!;
  private cardPepeEarth = document.getElementById('card-pepe-earth')!;
  private boardingVictoryEl = document.getElementById('boarding-victory-screen')!;
  private boardingDefeatEl = document.getElementById('boarding-defeat-screen')!;
  private escapeTimeoutEl = document.getElementById('escape-timeout-screen')!;
  private mission1VictoryEl = document.getElementById('mission1-victory-screen')!;
  private outroLetterboxEl = document.getElementById('outro-letterbox')!;
  private cutsceneFadeEl = document.getElementById('cutscene-fade')!;

  private comicLayerA = document.getElementById('comic-layer-a') as HTMLImageElement;
  private comicLayerB = document.getElementById('comic-layer-b') as HTMLImageElement;
  private comicGoldPulse = document.getElementById('comic-gold-pulse')!;
  private cutsceneFlashEl = document.getElementById('cutscene-flash');
  private fadeFromBlackTimer: number | null = null;

  private briefingKicker = document.getElementById('briefing-kicker')!;
  private briefingTitle = document.getElementById('briefing-title')!;
  private briefingSub = document.getElementById('briefing-sub')!;
  private briefingObjectives = document.getElementById('briefing-objectives')!;
  private briefingControlsGrid = document.getElementById('briefing-controls-grid')!;
  private briefingControlsTitle = document.getElementById('briefing-controls-title')!;
  private briefingControls = document.getElementById('briefing-controls')!;
  private briefingControlsSecondaryBox = document.getElementById('briefing-controls-secondary-box')!;
  private briefingControlsSecondaryTitle = document.getElementById('briefing-controls-secondary-title')!;
  private briefingControlsSecondary = document.getElementById('briefing-controls-secondary')!;
  private btnBriefingStart = document.getElementById('btn-briefing-start') as HTMLButtonElement;
  private briefingHint = document.getElementById('briefing-hint')!;

  private objectiveTracker = document.getElementById('objective-tracker')!;
  private objectiveTrackerText = document.getElementById('objective-tracker-text')!;
  private objectiveBanner = document.getElementById('objective-banner')!;
  private objectiveBannerKicker = document.getElementById('objective-banner-kicker')!;
  private objectiveBannerText = document.getElementById('objective-banner-text')!;
  private onFootControlsToast = document.getElementById('onfoot-controls-toast')!;

  private btnStart = document.getElementById('btn-start') as HTMLButtonElement;
  private btnPause = document.getElementById('btn-pause') as HTMLButtonElement;
  private btnDockCommand = document.getElementById('btn-dock-command') as HTMLButtonElement;
  private btnPlayAgain = document.getElementById('btn-play-again') as HTMLButtonElement;
  private btnRetry = document.getElementById('btn-retry') as HTMLButtonElement;
  private btnStartMission1 = document.getElementById('btn-start-mission1') as HTMLButtonElement;
  private btnReplayBoarding = document.getElementById('btn-replay-boarding') as HTMLButtonElement;
  private btnFullRestart = document.getElementById('btn-full-restart') as HTMLButtonElement;
  private btnRetryBoarding = document.getElementById('btn-retry-boarding') as HTMLButtonElement;
  private btnRetryEscape = document.getElementById('btn-retry-escape') as HTMLButtonElement;
  private btnReplayMission1 = document.getElementById('btn-replay-mission1') as HTMLButtonElement;
  private btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
  private iconSoundOn = document.getElementById('icon-sound-on')!;
  private iconSoundOff = document.getElementById('icon-sound-off')!;

  private dialoguePortrait = document.getElementById('dialogue-portrait') as HTMLImageElement | null;
  private dialogueSpeaker = document.getElementById('dialogue-speaker')!;
  private dialogueText = document.getElementById('dialogue-text')!;
  private cutsceneHint = document.getElementById('cutscene-hint')!;
  private cutsceneEscChip = document.getElementById('cutscene-esc-chip')!;
  private btnSkipCutscene = document.getElementById('btn-skip-cutscene') as HTMLButtonElement;
  private cutsceneHoloRing = document.getElementById('cutscene-holo-ring') as SVGSVGElement | null;
  private briefingHoloRing = document.getElementById('briefing-holo-ring') as SVGSVGElement | null;
  private briefingHoloStatus = document.getElementById('briefing-holo-status');
  private lastDefeatedRingShips = -1;
  private titleStarsCanvas = document.getElementById('title-stars-canvas') as HTMLCanvasElement | null;
  private titleStars: Array<{ x: number; y: number; r: number; phase: number; speed: number; warm: boolean }> = [];
  private titleStarsTime = 0;

  private cardAsher = document.getElementById('card-asher')!;
  private cardAshlyn = document.getElementById('card-ashlyn')!;

  private hullLabel = document.getElementById('hull-label')!;
  private healthFill = document.getElementById('health-fill')!;
  private hpText = document.getElementById('hp-text')!;
  private life1 = document.getElementById('life-1')!;
  private life2 = document.getElementById('life-2')!;
  private shieldPill = document.getElementById('shield-pill')!;
  private keronoidCount = document.getElementById('keronoid-count')!;
  private scoutsCounterItem = document.getElementById('scouts-counter-item')!;
  private scoutsCount = document.getElementById('scouts-count')!;
  private scoutsSub = this.scoutsCounterItem.querySelector('.counter-sub') as HTMLElement;
  private partsChecklist = document.getElementById('parts-checklist')!;
  private partsProgress = document.getElementById('parts-progress')!;
  private partRowEngine = document.getElementById('part-row-engine')!;
  private partDotEngine = document.getElementById('part-dot-engine')!;
  private partRowCannon = document.getElementById('part-row-cannon')!;
  private partDotCannon = document.getElementById('part-dot-cannon')!;
  private partRowShield = document.getElementById('part-row-shield')!;
  private partDotShield = document.getElementById('part-dot-shield')!;
  private partRowThruster = document.getElementById('part-row-thruster')!;
  private partDotThruster = document.getElementById('part-dot-thruster')!;
  private partRowCorecell = document.getElementById('part-row-corecell')!;
  private partDotCorecell = document.getElementById('part-dot-corecell')!;

  private powerCoreHud = document.getElementById('power-core-hud')!;
  private powerCoreLabel = document.getElementById('power-core-label')!;
  private powerCoreFill = document.getElementById('power-core-fill')!;
  private escapeTimerBanner = document.getElementById('escape-timer-banner')!;
  private escapeTimerVal = document.getElementById('escape-timer-val')!;
  private escapeRedVignette = document.getElementById('escape-red-vignette')!;

  private turretMarkerEls = [
    { el: document.getElementById('turret-marker-0')!, fill: document.getElementById('turret-hp-0')! },
    { el: document.getElementById('turret-marker-1')!, fill: document.getElementById('turret-hp-1')! },
    { el: document.getElementById('turret-marker-2')!, fill: document.getElementById('turret-hp-2')! },
    { el: document.getElementById('turret-marker-3')!, fill: document.getElementById('turret-hp-3')! },
  ];
  private dockingBayMarker = document.getElementById('docking-bay-marker')!;

  private chargeDock = document.getElementById('charge-dock')!;
  private chargePanel = document.getElementById('charge-panel')!;
  private chargeLabel = document.getElementById('charge-label')!;
  private crystalSlots = [
    document.getElementById('slot-1')!,
    document.getElementById('slot-2')!,
    document.getElementById('slot-3')!,
  ];

  private aimReticle = document.getElementById('aim-reticle')!;
  private lockonReticle = document.getElementById('lockon-reticle')!;
  private offscreenIndicator = document.getElementById('offscreen-indicator')!;
  private offscreenPoly = document.getElementById('offscreen-arrow-poly')!;
  private toastEl = document.getElementById('mission-toast')!;

  // Sci-Fi On-Foot Boarding HUD elements (Ref 16)
  private bHudHealthFill = document.getElementById('bhud-health-fill')!;
  private bHudChargeFill = document.getElementById('bhud-charge-fill')!;
  private bHudCrystalVal = document.getElementById('bhud-crystal-val')!;
  private bHudKodakVal = document.getElementById('bhud-kodak-val')!;
  private bHudPartsVal = document.getElementById('bhud-parts-val')!;
  private bHudPepeLabel = document.getElementById('bhud-pepe-label')!;
  private bHudElButtons: Record<'fire' | 'water' | 'air' | 'earth', HTMLButtonElement> = {
    fire: document.getElementById('bhud-el-fire') as HTMLButtonElement,
    water: document.getElementById('bhud-el-water') as HTMLButtonElement,
    air: document.getElementById('bhud-el-air') as HTMLButtonElement,
    earth: document.getElementById('bhud-el-earth') as HTMLButtonElement,
  };

  // Sci-Fi Space Battle HUD elements (Ref 17)
  private sHudHealthFill = document.getElementById('shud-health-fill')!;
  private sHudChargeFill = document.getElementById('shud-charge-fill')!;
  private sHudCrystalVal = document.getElementById('shud-crystal-val')!;
  private sHudKodakVal = document.getElementById('shud-kodak-val')!;
  private sHudShieldTag = document.getElementById('shud-shield-tag')!;
  private sHudShipsVal = document.getElementById('shud-ships-val')!;
  private sHudShipsHead = document.getElementById('shud-ships-head')!;
  private sHudChargeRow = document.getElementById('shud-charge-row')!;

  private damageFlashEl = document.getElementById('damage-flash')!;
  private dangerWarningEl = document.getElementById('danger-warning')!;
  private pepePowerHudEl = document.getElementById('pepe-power-hud')!;
  private btnPepePower = document.getElementById('btn-pepe-power') as HTMLButtonElement;
  private btnPepeMode = document.getElementById('btn-pepe-mode') as HTMLButtonElement;
  private pepeRingFill = document.getElementById('pepe-ring-fill') as unknown as SVGCircleElement;
  private pepeRingIcon = document.getElementById('pepe-ring-icon')!;
  private pepeHudName = document.getElementById('pepe-hud-name')!;
  private pepeHudCd = document.getElementById('pepe-hud-cd')!;
  private pepeHudHint = document.getElementById('pepe-hud-hint')!;
  private damageFlashTimer = 0;

  private modelNoticeEl = document.getElementById('model-fallback-notice');
  private modelNoticeList = document.getElementById('model-notice-list');
  private modelNoticeClose = document.getElementById('model-notice-close') as HTMLButtonElement | null;

  private radioToast = document.getElementById('radio-toast')!;
  private radioPortrait = document.getElementById('radio-portrait') as HTMLImageElement;
  private radioSpeaker = document.getElementById('radio-speaker')!;
  private radioText = document.getElementById('radio-text')!;

  private touchControlsEl = document.getElementById('touch-controls')!;
  private joystickZone = document.getElementById('joystick-zone')!;
  private joystickKnob = document.getElementById('joystick-knob')!;
  private btnTouchBlast = document.getElementById('btn-touch-blast') as HTMLButtonElement;
  private touchBlastTitle = document.getElementById('touch-blast-title')!;
  private touchBlastSub = document.getElementById('touch-blast-sub')!;
  private btnTouchShield = document.getElementById('btn-touch-shield') as HTMLButtonElement;

  private statScouts = document.getElementById('stat-scouts')!;
  private statKeronoids = document.getElementById('stat-keronoids')!;
  private statParts = document.getElementById('stat-parts')!;
  private statTime = document.getElementById('stat-time')!;
  private goScouts = document.getElementById('go-scouts')!;
  private goKeronoids = document.getElementById('go-keronoids')!;
  private bstatGuards = document.getElementById('bstat-guards')!;
  private bstatKeronoids = document.getElementById('bstat-keronoids')!;
  private bstatTime = document.getElementById('bstat-time')!;
  private bgoParts = document.getElementById('bgo-parts')!;
  private bgoKeronoids = document.getElementById('bgo-keronoids')!;
  private m1statParts = document.getElementById('m1stat-parts')!;
  private m1statKeronoids = document.getElementById('m1stat-keronoids')!;
  private m1statScore = document.getElementById('m1stat-score')!;
  private m1statTime = document.getElementById('m1stat-time')!;

  private toastTimer = 0;
  private radioTimer = 0;
  private objectiveBannerTimer = 0;
  private onFootControlsTimer = 0;
  private activeComicLayer: 'a' | 'b' = 'a';
  private currentComicImage = '';
  private joyPointerId: number | null = null;
  private joyCenter = { x: 0, y: 0 };

  constructor(private callbacks: HudCallbacks) {
    this.initTitleStars();
    this.detectTouchCapability();
    this.bindEvents();
  }

  private initTitleStars(): void {
    // Deterministic twinkling star positions distributed across the open space sky of 00_Title_background.jpg
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    this.titleStars = [];
    for (let i = 0; i < 68; i++) {
      // Favor upper-left and upper-right nebula sky zones (y in 0.14..0.62)
      const x = 0.04 + rand() * 0.92;
      const y = 0.14 + rand() * 0.48;
      // Avoid placing bright stars directly over the central character silhouettes
      if (x > 0.39 && x < 0.61 && y > 0.30) continue;
      this.titleStars.push({
        x,
        y,
        r: 0.9 + rand() * 1.9,
        phase: rand() * Math.PI * 2,
        speed: 1.4 + rand() * 2.6,
        warm: rand() > 0.65,
      });
    }
  }

  private renderTitleStars(dt: number): void {
    const canvas = this.titleStarsCanvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(1, Math.round(rect.width));
    const ch = Math.max(1, Math.round(rect.height));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    this.titleStarsTime += dt;
    ctx.clearRect(0, 0, cw, ch);

    for (const s of this.titleStars) {
      const twinkle = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(this.titleStarsTime * s.speed + s.phase), 2.2);
      const px = s.x * cw;
      const py = s.y * ch;
      const r = s.r * (0.75 + 0.45 * twinkle);

      ctx.save();
      ctx.globalAlpha = twinkle * 0.92;
      ctx.fillStyle = s.warm ? '#ffe6a8' : '#d6f0ff';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();

      // Subtle 4-point star sparkle on brighter stars
      if (s.r > 1.75 && twinkle > 0.6) {
        const arm = r * 3.1;
        ctx.strokeStyle = s.warm ? 'rgba(255, 224, 130, 0.75)' : 'rgba(185, 232, 255, 0.75)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(px - arm, py);
        ctx.lineTo(px + arm, py);
        ctx.moveTo(px, py - arm);
        ctx.lineTo(px, py + arm);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private detectTouchCapability(): void {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.touchState.isTouchDevice = coarse || (hasTouch && window.innerWidth <= 920);
    this.applyDeviceCopy();
  }

  private applyDeviceCopy(): void {
    if (this.touchState.isTouchDevice) {
      this.touchControlsEl.classList.add('active');
      this.cutsceneHint.textContent = '▶ Tap';
      this.cutsceneEscChip.style.display = 'none';
    } else {
      this.touchControlsEl.classList.remove('active');
      this.cutsceneHint.textContent = '▶ Space / Click';
      this.cutsceneEscChip.style.display = 'inline-block';
    }
  }

  private bindEvents(): void {
    this.btnStart.addEventListener('click', () => {
      if (!this.btnStart.disabled) this.callbacks.onStart();
    });
    this.btnBriefingStart.addEventListener('click', () => {
      this.callbacks.onDismissBriefing();
    });
    this.btnPause.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onTogglePause();
    });
    this.btnDockCommand.addEventListener('click', () => this.callbacks.onDockStarCommand());
    this.btnPlayAgain.addEventListener('click', () => this.callbacks.onRestart());
    this.btnRetry.addEventListener('click', () => this.callbacks.onRestart());
    this.btnStartMission1.addEventListener('click', () => this.callbacks.onStartMission1());
    this.btnReplayBoarding.addEventListener('click', () => this.callbacks.onRetryBoarding());
    this.btnFullRestart.addEventListener('click', () => this.callbacks.onRestart());
    this.btnRetryBoarding.addEventListener('click', () => this.callbacks.onRetryBoarding());
    this.btnRetryEscape.addEventListener('click', () => this.callbacks.onRetryEscape());
    this.btnReplayMission1.addEventListener('click', () => this.callbacks.onStartMission1());
    this.btnTitleReplayM1.addEventListener('click', () => this.callbacks.onStartMission1());
    this.btnTitleOpenHangar?.addEventListener('click', () => this.callbacks.onOpenHangar());
    this.btnTitleContinue?.addEventListener('click', (e) => { e.stopPropagation(); this.callbacks.onContinueSaved(); });

    this.dialogueEl.addEventListener('click', () => this.callbacks.onAdvanceDialogue());
    this.btnSkipCutscene.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSkipCutscene();
    });
    this.cardAsher.addEventListener('click', () => this.callbacks.onSelectPilot('asher'));
    this.cardAshlyn.addEventListener('click', () => this.callbacks.onSelectPilot('ashlyn'));
    this.cardPepeFire.addEventListener('click', () => this.callbacks.onSelectPepeElement('fire'));
    this.cardPepeWater.addEventListener('click', () => this.callbacks.onSelectPepeElement('water'));
    this.cardPepeAir.addEventListener('click', () => this.callbacks.onSelectPepeElement('air'));
    this.cardPepeEarth.addEventListener('click', () => this.callbacks.onSelectPepeElement('earth'));

    (['fire', 'water', 'air', 'earth'] as const).forEach((el) => {
      this.bHudElButtons[el]?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSelectPepeElement(el);
      });
    });

    this.btnPepePower?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUsePepePower();
    });
    this.btnPepeMode?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onTogglePlayerCount();
    });

    this.btnMute.addEventListener('click', (e) => {
      e.stopPropagation();
      const muted = this.callbacks.onToggleMute();
      this.setMutedVisual(muted);
    });

    this.modelNoticeClose?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.modelNoticeEl?.classList.remove('visible');
    });

    this.joystickZone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.touchState.isTouchDevice) {
        this.touchState.isTouchDevice = true;
        this.applyDeviceCopy();
      }
      this.joyPointerId = e.pointerId;
      this.joystickZone.setPointerCapture(e.pointerId);
      const rect = this.joystickZone.getBoundingClientRect();
      this.joyCenter.x = rect.left + rect.width * 0.5;
      this.joyCenter.y = rect.top + rect.height * 0.5;
      this.updateJoystick(e.clientX, e.clientY);
    });

    this.joystickZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      this.updateJoystick(e.clientX, e.clientY);
    });

    const releaseJoy = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.joyPointerId = null;
      this.touchState.moveX = 0;
      this.touchState.moveY = 0;
      this.joystickKnob.style.transform = 'translate(0px, 0px)';
    };
    this.joystickZone.addEventListener('pointerup', releaseJoy);
    this.joystickZone.addEventListener('pointercancel', releaseJoy);

    this.btnTouchBlast.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onTouchBlast();
    });
    this.btnTouchShield.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onTouchShield();
    });

    const canvas = document.getElementById('game-canvas');
    canvas?.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch') {
          if (!this.touchState.isTouchDevice) {
            this.touchState.isTouchDevice = true;
            this.applyDeviceCopy();
          }
          this.callbacks.onTouchShoot(e.clientX, e.clientY);
        }
      },
      { passive: true }
    );
  }

  private updateJoystick(clientX: number, clientY: number): void {
    const maxR = 42;
    let dx = clientX - this.joyCenter.x;
    let dy = clientY - this.joyCenter.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    this.touchState.moveX = dx / maxR;
    this.touchState.moveY = dy / maxR;
    this.joystickKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  }

  setReady(): void {
    this.btnStart.disabled = false;
    this.btnStart.textContent = '';
    this.btnStart.setAttribute('aria-label', 'LAUNCH');
    this.btnStart.setAttribute('data-gate', 'ready');
    this.updateHoloRings(0);
  }

  private getPortraitForSpeaker(speaker: MotionComicBeat['speaker']): string {
    if (speaker === 'Asher') return 'assets/portraits/asher.png';
    if (speaker === 'Ashlyn') return 'assets/portraits/ashlyn.png';
    if (speaker === 'Pepe') return 'assets/portraits/pepe.png';
    return 'assets/portraits/commander.png';
  }

  private renderHoloRingSvg(
    svg: SVGSVGElement | null,
    defeatedCount: number,
    targetShipIndex: number | null = null
  ): void {
    if (!svg) return;
    const total = 16;
    const cx = 500;
    const cy = 498;
    const rx = 408;
    const ry = 285;
    let html = '';
    for (let i = 0; i < total; i++) {
      // Start at bottom-center (Ship 1) and proceed clockwise around the ring
      const ang = Math.PI * 0.5 + (i / total) * Math.PI * 2;
      const x = cx + Math.cos(ang) * rx;
      const y = cy + Math.sin(ang) * ry;
      const isTarget = targetShipIndex !== null && i === targetShipIndex % total;
      const lit = i < defeatedCount;
      if (isTarget) {
        html += `<g class="holo-ship-node target">
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="46" fill="rgba(255, 168, 42, 0.24)" stroke="#ffae34" stroke-width="3.5" stroke-dasharray="10 6" />
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="28" fill="rgba(255, 224, 96, 0.42)" stroke="#fff09a" stroke-width="3.5" />
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="13" fill="#ffffff" />
        </g>`;
      } else if (lit) {
        html += `<g class="holo-ship-node lit">
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="34" fill="rgba(255, 206, 68, 0.34)" stroke="#ffe066" stroke-width="3.5" />
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="15" fill="#fff2a6" />
        </g>`;
      } else {
        html += `<g class="holo-ship-node">
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="20" fill="rgba(56, 198, 240, 0.08)" stroke="rgba(90, 214, 255, 0.35)" stroke-width="2" stroke-dasharray="5 4" />
        </g>`;
      }
    }
    svg.innerHTML = html;
  }

  updateHoloRings(defeatedCount: number): void {
    if (defeatedCount === this.lastDefeatedRingShips) return;
    this.lastDefeatedRingShips = defeatedCount;
    this.renderHoloRingSvg(this.cutsceneHoloRing, defeatedCount, null);
    this.renderHoloRingSvg(this.briefingHoloRing, defeatedCount, Math.min(defeatedCount, 15));
    if (this.briefingHoloStatus) {
      this.briefingHoloStatus.textContent = `HELIOS RING • ${defeatedCount}/16 DEFEATED`;
    }
  }

  preloadCutsceneImages(urls: string[]): void {
    for (const url of urls) {
      const img = new Image();
      img.src = url;
    }
  }

  setMutedVisual(muted: boolean): void {
    this.iconSoundOn.style.display = muted ? 'none' : 'block';
    this.iconSoundOff.style.display = muted ? 'block' : 'none';
  }

  showToast(message: string, duration = 2.4): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('show');
    this.toastTimer = duration;
  }

  showModelLoadFailures(failures: ModelLoadFailure[]): void {
    if (!this.modelNoticeEl || !this.modelNoticeList) return;
    if (failures.length === 0) {
      this.modelNoticeEl.classList.remove('visible');
      return;
    }
    this.modelNoticeList.innerHTML = '';
    for (const f of failures) {
      const li = document.createElement('li');
      const strong = document.createElement('strong');
      strong.textContent = `${f.label}: `;
      const urlSpan = document.createElement('span');
      urlSpan.className = 'model-notice-url';
      urlSpan.textContent = f.url;
      li.appendChild(strong);
      li.appendChild(urlSpan);
      this.modelNoticeList.appendChild(li);
    }
    this.modelNoticeEl.classList.add('visible');
  }

  showRadioMessage(msg: RadioMessage, duration = 5.4): void {
    this.radioPortrait.src = msg.portrait;
    const role = msg.speaker === 'Commander' ? 'Star Command' : 'Mission Control';
    this.radioSpeaker.textContent = `${msg.speaker} • ${role}`;
    this.radioText.textContent = msg.text;
    this.radioToast.classList.add('show');
    this.radioTimer = duration;
  }

  hideRadioMessage(): void {
    this.radioToast.classList.remove('show');
    this.radioTimer = 0;
  }

  setDialogueLine(line: DialogueLine, _index: number, _total: number): void {
    this.dialogueEl.classList.remove('motion-comic', 'opening-narration', 'narration-title-hit');
    this.comicGoldPulse.classList.remove('active');
    if (this.dialoguePortrait) {
      this.dialoguePortrait.src = line.portrait;
      this.dialoguePortrait.style.display = 'block';
    }
    this.applySpeakerName(line.speaker);
    this.dialogueText.textContent = line.text;
    this.restartSubtitleFade();
  }

  private applySpeakerName(speaker: MotionComicBeat['speaker']): void {
    this.dialogueSpeaker.textContent = speaker.toUpperCase();
    this.dialogueSpeaker.classList.remove(
      'speaker-commander',
      'speaker-asher',
      'speaker-ashlyn',
      'speaker-pepe'
    );
    const cls =
      speaker === 'Asher'
        ? 'speaker-asher'
        : speaker === 'Ashlyn'
          ? 'speaker-ashlyn'
          : speaker === 'Pepe'
            ? 'speaker-pepe'
            : 'speaker-commander';
    this.dialogueSpeaker.classList.add(cls);
  }

  setMotionComicBeat(beat: MotionComicBeat): void {
    if (this.fadeFromBlackTimer !== null) {
      window.clearTimeout(this.fadeFromBlackTimer);
      this.fadeFromBlackTimer = null;
    }
    this.dialogueEl.classList.remove('opening-narration', 'narration-title-hit');
    this.dialogueEl.classList.add('motion-comic');
    this.cutsceneFlashEl?.classList.remove('flash-burst');

    if (this.dialoguePortrait) {
      this.dialoguePortrait.src = this.getPortraitForSpeaker(beat.speaker);
      this.dialoguePortrait.style.display = 'block';
    }
    this.applySpeakerName(beat.speaker);
    this.dialogueText.textContent = beat.text;
    this.restartSubtitleFade();

    if (beat.image !== this.currentComicImage) {
      this.currentComicImage = beat.image;
      const incoming = this.activeComicLayer === 'a' ? this.comicLayerB : this.comicLayerA;
      const outgoing = this.activeComicLayer === 'a' ? this.comicLayerA : this.comicLayerB;
      this.activeComicLayer = this.activeComicLayer === 'a' ? 'b' : 'a';

      incoming.style.zIndex = '2';
      outgoing.style.zIndex = '1';
      incoming.className = 'comic-slide';
      incoming.src = beat.image;
      // Force reflow so the CSS camera move animation and 0.3s crossfade restart cleanly
      void incoming.offsetWidth;
      const moveClass =
        beat.isCloseup || beat.cameraMove === 'push_in_face'
          ? 'move-push-in-face'
          : beat.cameraMove === 'pan_left_right'
            ? 'move-pan-lr'
            : beat.cameraMove === 'zoom_out_pulse'
              ? 'move-zoom-out'
              : 'move-push-in';
      incoming.classList.add(moveClass, 'active');
      outgoing.classList.remove('active');
    }

    const showHolo = Boolean(beat.showHoloRing || beat.cameraMove === 'zoom_out_pulse');
    this.comicGoldPulse.classList.toggle('active', showHolo);
    if (this.cutsceneHoloRing) {
      if (showHolo) {
        const targetIdx = beat.targetShipIndex ?? Math.max(0, this.lastDefeatedRingShips);
        this.renderHoloRingSvg(
          this.cutsceneHoloRing,
          Math.max(0, this.lastDefeatedRingShips),
          targetIdx
        );
      }
      this.cutsceneHoloRing.classList.toggle('active', showHolo);
    }
  }

  setOpeningNarrationBeat(beat: OpeningNarrationBeat): void {
    if (this.fadeFromBlackTimer !== null) {
      window.clearTimeout(this.fadeFromBlackTimer);
      this.fadeFromBlackTimer = null;
    }
    this.dialogueEl.classList.remove('motion-comic');
    this.dialogueEl.classList.add('opening-narration');
    this.dialogueEl.classList.toggle('narration-title-hit', Boolean(beat.isTitleHit));
    this.comicGoldPulse.classList.remove('active');
    this.cutsceneFlashEl?.classList.remove('flash-burst');
    if (this.cutsceneHoloRing) {
      this.cutsceneHoloRing.classList.remove('active');
    }

    this.dialogueText.textContent = beat.text;
    this.restartSubtitleFade();

    const incoming = this.activeComicLayer === 'a' ? this.comicLayerB : this.comicLayerA;
    const outgoing = this.activeComicLayer === 'a' ? this.comicLayerA : this.comicLayerB;
    this.activeComicLayer = this.activeComicLayer === 'a' ? 'b' : 'a';
    this.currentComicImage = beat.image;

    incoming.style.zIndex = '2';
    outgoing.style.zIndex = '1';
    incoming.className = beat.isTitleHit ? 'comic-slide flash-in' : 'comic-slide narration-fade';
    incoming.src = beat.image;
    void incoming.offsetWidth;

    if (beat.isTitleHit) {
      incoming.classList.add('move-push-in', 'active');
      outgoing.classList.remove('active');
      if (this.cutsceneFlashEl) {
        void this.cutsceneFlashEl.offsetWidth;
        this.cutsceneFlashEl.classList.add('flash-burst');
      }
    } else if (beat.fadeFromBlack) {
      outgoing.classList.remove('active');
      // Brief beat on pure black, then smoothly fade in image 30
      this.fadeFromBlackTimer = window.setTimeout(() => {
        this.fadeFromBlackTimer = null;
        incoming.classList.add('move-push-in', 'active');
      }, 360);
    } else {
      incoming.classList.add('move-push-in', 'active');
      outgoing.classList.remove('active');
    }
  }

  private restartSubtitleFade(): void {
    this.dialogueText.classList.remove('line-appear');
    this.cutsceneHint.classList.remove('prompt-ready');
    void this.dialogueText.offsetWidth;
    this.dialogueText.classList.add('line-appear');
    this.cutsceneHint.classList.add('prompt-ready');
  }

  clearMotionComic(): void {
    if (this.fadeFromBlackTimer !== null) {
      window.clearTimeout(this.fadeFromBlackTimer);
      this.fadeFromBlackTimer = null;
    }
    this.dialogueEl.classList.remove('motion-comic', 'opening-narration', 'narration-title-hit');
    this.comicLayerA.classList.remove('active');
    this.comicLayerB.classList.remove('active');
    this.comicGoldPulse.classList.remove('active');
    this.cutsceneFlashEl?.classList.remove('flash-burst');
    if (this.cutsceneHoloRing) {
      this.cutsceneHoloRing.classList.remove('active');
    }
    this.currentComicImage = '';
  }

  setCutsceneFade(active: boolean): void {
    this.cutsceneFadeEl.classList.toggle('active', active);
  }

  private renderControlsList(container: HTMLElement, bindings: ControlBinding[]): void {
    container.innerHTML = '';
    for (const b of bindings) {
      const row = document.createElement('div');
      row.className = 'control-row';
      const keysWrap = document.createElement('div');
      keysWrap.className = 'control-keys';
      for (const k of b.keys) {
        const kbd = document.createElement('span');
        kbd.className = 'kbd-key';
        kbd.textContent = k;
        keysWrap.appendChild(kbd);
      }
      const lbl = document.createElement('span');
      lbl.textContent = b.label;
      row.appendChild(keysWrap);
      row.appendChild(lbl);
      container.appendChild(row);
    }
  }

  showBriefing(config: LevelBriefingConfig, isPause: boolean): void {
    this.briefingKicker.textContent = isPause ? 'PAUSED' : 'MISSION BRIEFING';
    this.briefingTitle.textContent = config.title;
    this.briefingSub.textContent = config.subtitle;

    this.briefingObjectives.innerHTML = '';
    config.objectives.forEach((obj, idx) => {
      const li = document.createElement('li');
      const num = document.createElement('span');
      num.className = 'obj-num';
      num.textContent = String(idx + 1);
      const txt = document.createElement('span');
      txt.textContent = obj;
      li.appendChild(num);
      li.appendChild(txt);
      this.briefingObjectives.appendChild(li);
    });

    const isTouch = this.touchState.isTouchDevice;
    this.briefingControlsTitle.textContent = config.controlsTitle ?? 'CONTROLS';
    this.renderControlsList(this.briefingControls, isTouch ? config.touchControls : config.controls);

    if (config.secondaryControls && config.secondaryControls.length > 0) {
      this.briefingControlsGrid.classList.add('dual');
      this.briefingControlsSecondaryBox.style.display = 'block';
      this.briefingControlsSecondaryTitle.textContent = config.secondaryControlsTitle ?? 'CONTROLS ON FOOT';
      this.renderControlsList(
        this.briefingControlsSecondary,
        isTouch && config.secondaryTouchControls ? config.secondaryTouchControls : config.secondaryControls
      );
    } else {
      this.briefingControlsGrid.classList.remove('dual');
      this.briefingControlsSecondaryBox.style.display = 'none';
    }

    this.btnBriefingStart.textContent = isPause ? 'RESUME' : 'START';
    if (isTouch) {
      this.briefingHint.textContent = isPause ? 'Tap RESUME to continue' : 'Tap START to launch';
    } else {
      this.briefingHint.textContent = isPause
        ? 'Press P, Space, or Click to Resume'
        : 'Press Space or Click to Start • Press P anytime to Pause';
    }
    this.briefingEl.classList.add('visible');
  }

  hideBriefing(): void {
    this.briefingEl.classList.remove('visible');
  }

  setObjective(shortText: string, bannerText?: string, bannerKicker = 'MISSION UPDATE'): void {
    this.objectiveTrackerText.textContent = shortText;
    this.objectiveTracker.classList.toggle('visible', shortText.length > 0);
    if (bannerText) {
      this.objectiveBannerKicker.textContent = bannerKicker;
      this.objectiveBannerText.textContent = bannerText;
      this.objectiveBanner.classList.add('show');
      this.objectiveBannerTimer = 3.0;
    }
  }

  showOnFootControlsToast(duration = 5.0): void {
    this.onFootControlsToast.classList.add('show');
    this.onFootControlsTimer = duration;
  }

  clearInLevelOverlays(): void {
    this.objectiveBanner.classList.remove('show');
    this.objectiveBannerTimer = 0;
    this.objectiveTracker.classList.remove('visible');
    this.onFootControlsToast.classList.remove('show');
    this.onFootControlsTimer = 0;
  }

  triggerDamageFlash(): void {
    this.damageFlashEl.classList.add('active');
    this.damageFlashTimer = 0.24;
  }

  update(state: GameStateSnapshot, dt: number): void {
    if (this.damageFlashTimer > 0) {
      this.damageFlashTimer -= dt;
      if (this.damageFlashTimer <= 0) {
        this.damageFlashEl.classList.remove('active');
      }
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastEl.classList.remove('show');
      }
    }
    if (this.radioTimer > 0) {
      this.radioTimer -= dt;
      if (this.radioTimer <= 0) {
        this.radioToast.classList.remove('show');
      }
    }
    if (this.objectiveBannerTimer > 0) {
      this.objectiveBannerTimer -= dt;
      if (this.objectiveBannerTimer <= 0) {
        this.objectiveBanner.classList.remove('show');
      }
    }
    if (this.onFootControlsTimer > 0) {
      this.onFootControlsTimer -= dt;
      if (this.onFootControlsTimer <= 0) {
        this.onFootControlsToast.classList.remove('show');
      }
    }

    const isTitle = state.screen === 'title';
    const isPepeSelect = state.pepeElementSelectActive && state.screen === 'playing';
    const isBriefingOrPause = (state.briefingActive || state.userPaused || isPepeSelect) && state.screen === 'playing';
    const isCutsceneDialogue =
      (state.mode === 'opening_narration' ||
        state.mode === 'mission_control' ||
        state.mode === 'mission1_intro') &&
      state.screen === 'playing';
    const isCharSelect = state.mode === 'character_select' && state.screen === 'playing';
    const isSpacePlaying =
      (state.mode === 'training1' || state.mode === 'mission1_space') &&
      state.screen === 'playing' &&
      !isBriefingOrPause;
    const isFootPlaying =
      (state.mode === 'training2' ||
        state.mode === 'mission1_boarding' ||
        state.mode === 'mission1_escape') &&
      state.screen === 'playing' &&
      !isBriefingOrPause;
    const isOutro = state.mode === 'mission1_outro' && state.screen === 'playing';

    const isT1Victory = state.mode === 'training1' && state.screen === 'gameover' && state.outcome === 'victory';
    const isSpaceDefeat =
      (state.mode === 'training1' || state.mode === 'mission1_space') &&
      state.screen === 'gameover' &&
      state.outcome === 'defeat';
    const isT2Victory = state.mode === 'training2' && state.screen === 'gameover' && state.outcome === 'victory';
    const isFootDefeat =
      (state.mode === 'training2' || state.mode === 'mission1_boarding') &&
      state.screen === 'gameover' &&
      state.outcome === 'defeat';
    const isEscapeTimeout =
      state.mode === 'mission1_escape' && state.screen === 'gameover' && state.outcome === 'defeat';
    const isM1Victory =
      state.mode === 'mission1_outro' && state.screen === 'gameover' && state.outcome === 'victory';

    this.updateHoloRings(state.defeatedRingShips);
    this.titleEl.classList.toggle('visible', isTitle);
    const hasSave = Boolean(isTitle && state.savedStepLabel);
    if (this.titleContinueWrap) {
      this.titleContinueWrap.classList.toggle('visible', hasSave);
    }
    if (this.btnTitleContinue && state.savedStepLabel) {
      this.btnTitleContinue.textContent = `CONTINUE: ${state.savedStepLabel}`;
    }
    this.titlePostM1El.classList.toggle('visible', isTitle && state.mission1Completed && !hasSave);
    if (isTitle) {
      this.renderTitleStars(dt);
    }
    this.hudEl.classList.toggle('visible', isSpacePlaying || isFootPlaying);
    this.hudEl.classList.toggle('space-mode', isSpacePlaying);
    this.hudEl.classList.toggle('boarding-mode', isFootPlaying);
    this.hudEl.classList.toggle('has-touch', this.touchState.isTouchDevice);
    this.dialogueEl.classList.toggle('visible', isCutsceneDialogue);
    this.charSelectEl.classList.toggle('visible', isCharSelect);
    this.pepeElementEl.classList.toggle('visible', isPepeSelect);
    this.victoryEl.classList.toggle('visible', isT1Victory);
    this.gameoverEl.classList.toggle('visible', isSpaceDefeat);
    this.boardingVictoryEl.classList.toggle('visible', isT2Victory);
    this.boardingDefeatEl.classList.toggle('visible', isFootDefeat);
    this.escapeTimeoutEl.classList.toggle('visible', isEscapeTimeout);
    this.mission1VictoryEl.classList.toggle('visible', isM1Victory);
    this.outroLetterboxEl.classList.toggle('visible', isOutro);

    // Keep radio toast visible during Mission 1 Final Cutscene!
    if (isOutro) {
      this.hudEl.classList.remove('visible');
    }

    if (isT1Victory) {
      const defeated = state.scoutsTotal - state.scoutsRemaining;
      this.statScouts.textContent = `${defeated}/${state.scoutsTotal}`;
      this.statKeronoids.textContent = String(state.keronoids);
      this.statParts.textContent = String(state.shipParts);
      this.statTime.textContent = this.formatTime(state.elapsedSeconds);
    } else if (isSpaceDefeat) {
      const defeated = state.scoutsTotal - state.scoutsRemaining;
      this.goScouts.textContent = `${defeated}/${state.scoutsTotal}`;
      this.goKeronoids.textContent = String(state.keronoids);
    } else if (isT2Victory) {
      const defeated = state.guardsTotal - state.guardsRemaining;
      this.bstatGuards.textContent = `${defeated}/${state.guardsTotal}`;
      this.bstatKeronoids.textContent = String(state.keronoids);
      this.bstatTime.textContent = this.formatTime(state.elapsedSeconds);
    } else if (isFootDefeat) {
      this.bgoParts.textContent = `${state.boardingPartsFound}/${state.boardingPartsTotal}`;
      this.bgoKeronoids.textContent = String(state.keronoids);
    } else if (isM1Victory) {
      this.m1statParts.textContent = `${state.boardingPartsFound}/${state.boardingPartsTotal}`;
      this.m1statKeronoids.textContent = String(state.keronoids);
      this.m1statScore.textContent = String(state.score);
      this.m1statTime.textContent = this.formatTime(state.elapsedSeconds);
    }

    if (!isSpacePlaying && !isFootPlaying) {
      this.dangerWarningEl.classList.remove('visible');
      this.escapeRedVignette.classList.remove('visible');
      this.escapeTimerBanner.classList.remove('visible');
      this.powerCoreHud.classList.remove('visible');
      for (const tm of this.turretMarkerEls) tm.el.style.display = 'none';
      this.dockingBayMarker.style.display = 'none';
      return;
    }

    // Pulsing red DANGER warning below 25 health
    this.dangerWarningEl.classList.toggle('visible', state.health > 0 && state.health < 25);

    // Bottom-Left Pepe Elemental Power & Cooldown Ring (Space & Boarding)
    const pepeMeta: Record<PepeElement, { label: string; icon: string; color: string }> = {
      fire: { label: 'FIRE', icon: '🔥', color: '#ff7a18' },
      water: { label: 'WATER', icon: '💧', color: '#28b8ff' },
      air: { label: 'AIR', icon: '💨', color: '#f0fbff' },
      earth: { label: 'EARTH', icon: '🪨', color: '#8a9a48' },
      normal: { label: 'FIRE', icon: '🔥', color: '#ff7a18' },
    };
    const pInfo = pepeMeta[state.pepeElement] ?? pepeMeta.fire;
    const cdRatio = Math.max(0, Math.min(1, state.pepeCooldown / Math.max(0.1, state.pepeCooldownMax)));
    const ringCircumference = 163.36;
    this.pepeRingFill.style.stroke = pInfo.color;
    this.pepeRingFill.style.strokeDashoffset = (ringCircumference * cdRatio).toFixed(2);
    this.pepeRingIcon.textContent = pInfo.icon;
    this.pepeRingIcon.style.color = pInfo.color;
    this.pepeHudName.textContent = pInfo.label;
    this.pepeHudName.style.color = pInfo.color;
    this.pepePowerHudEl.classList.toggle('active', state.pepePowerActive);
    this.btnPepeMode.textContent = state.playerCount === 2 ? '2P' : '1P';
    this.pepeHudCd.textContent =
      state.pepeCooldown > 0.05 ? `${state.pepeCooldown.toFixed(1)}s` : 'READY [F]';
    this.pepeHudHint.textContent =
      state.playerCount === 2 ? '1-4: Pick • F: Use' : 'Q: Switch • F: Use';

    // Mode-specific HUD widgets
    this.hullLabel.textContent = isFootPlaying
      ? `${state.selectedPilot === 'asher' ? 'Asher' : 'Ashlyn'} Suit`
      : 'Foxtrot 1 Hull';
    this.scoutsCounterItem.style.display = isSpacePlaying ? 'flex' : 'none';
    this.partsChecklist.classList.toggle('visible', isFootPlaying);
    this.chargeDock.style.display = 'none';

    // Health bar
    const hpPct = Math.max(0, Math.min(100, Math.round((state.health / state.maxHealth) * 100)));
    this.healthFill.style.width = `${hpPct}%`;
    this.hpText.textContent = `${hpPct}%`;
    this.healthFill.classList.toggle('mid', hpPct <= 60 && hpPct > 30);
    this.healthFill.classList.toggle('low', hpPct <= 30);

    // Sci-Fi Space Battle HUD updates (Ref 17)
    if (isSpacePlaying) {
      this.sHudHealthFill.style.width = `${hpPct}%`;
      this.sHudHealthFill.classList.toggle('mid', hpPct <= 60 && hpPct > 35);
      this.sHudHealthFill.classList.toggle('low', hpPct <= 35);

      const maxE = Math.max(1, state.maxEnergyCrystals);
      const chargePct = Math.max(0, Math.min(100, Math.round((state.energyCrystals / maxE) * 100)));
      const charged = state.energyCrystals >= maxE;
      this.sHudChargeFill.style.width = `${chargePct}%`;
      this.sHudChargeRow.classList.toggle('ready', charged);
      this.sHudCrystalVal.textContent = charged
        ? this.touchState.isTouchDevice
          ? 'READY'
          : 'E READY'
        : `${state.energyCrystals}/${maxE}`;
      this.sHudKodakVal.textContent = String(state.keronoids);
      this.sHudShieldTag.classList.toggle('cooldown', !state.shieldReady);
      this.sHudShieldTag.textContent = state.shieldReady ? 'SHIELD ⌘' : 'RECHARGING';

      const defeatedScouts = Math.max(0, state.scoutsTotal - state.scoutsRemaining);
      if (state.bossActive) {
        if (state.dockingBayOpen) {
          this.sHudShipsHead.textContent = 'BAY OPEN';
          this.sHudShipsVal.textContent = 'DOCK';
        } else {
          this.sHudShipsHead.textContent = 'TURRETS';
          this.sHudShipsVal.textContent = `${state.bossTurretsTotal - state.bossTurretsRemaining}/${state.bossTurretsTotal}`;
        }
      } else {
        this.sHudShipsHead.textContent = 'SHIPS';
        this.sHudShipsVal.textContent = `${defeatedScouts}/20`;
      }
    }

    // Sci-Fi Boarding HUD updates (Ref 16)
    if (isFootPlaying) {
      this.bHudHealthFill.style.width = `${hpPct}%`;
      this.bHudHealthFill.classList.toggle('mid', hpPct <= 60 && hpPct > 35);
      this.bHudHealthFill.classList.toggle('low', hpPct <= 35);
      const chargePct = Math.max(0, Math.min(100, Math.round((state.energyCrystals / Math.max(1, state.maxEnergyCrystals)) * 100)));
      this.bHudChargeFill.style.width = `${chargePct}%`;
      this.bHudCrystalVal.textContent = `${state.energyCrystals}/${state.maxEnergyCrystals}`;
      this.bHudKodakVal.textContent = String(state.keronoids);
      const totalParts = Math.max(1, state.boardingPartsTotal);
      this.bHudPartsVal.textContent = `${state.boardingPartsFound}/${totalParts}`;

      const elLabelMap: Record<PepeElement, { text: string; color: string }> = {
        fire: { text: 'FIRE', color: '#ff9c54' },
        water: { text: 'WATER', color: '#72e8ff' },
        air: { text: 'AIR', color: '#e0f6ff' },
        earth: { text: 'EARTH', color: '#94ec74' },
        normal: { text: 'NORMAL', color: '#f4d88c' },
      };
      const elInfo = elLabelMap[state.pepeElement] ?? elLabelMap.fire;
      this.bHudPepeLabel.textContent = elInfo.text;
      this.bHudPepeLabel.style.color = elInfo.color;
      (['fire', 'water', 'air', 'earth'] as const).forEach((el) => {
        this.bHudElButtons[el]?.classList.toggle('active', state.pepeElement === el);
      });
    }

    // 2 Lives
    this.life1.classList.toggle('lost', state.lives < 1);
    this.life2.classList.toggle('lost', state.lives < 2);

    // Shield pill
    this.shieldPill.classList.toggle('cooldown', !state.shieldReady);
    this.shieldPill.textContent = state.shieldReady ? 'Shield [⌘]' : 'Recharging...';

    // Keronoids
    this.keronoidCount.textContent = String(state.keronoids);

    // Power Core & Escape widgets
    const showCore = isFootPlaying && state.powerCoreActive && state.mode !== 'mission1_escape';
    const showEscape = state.mode === 'mission1_escape' && state.screen === 'playing';
    this.powerCoreHud.classList.toggle('visible', showCore);
    if (showCore) {
      this.powerCoreLabel.textContent = state.powerCoreShielded
        ? 'POWER CORE SHIELDED • CLEAR GUARDS'
        : 'DESTROY HELIOS POWER CORE';
      const corePct = Math.max(0, Math.min(100, (state.powerCoreHp / Math.max(1, state.powerCoreMaxHp)) * 100));
      this.powerCoreFill.style.width = `${corePct.toFixed(1)}%`;
    }

    this.escapeTimerBanner.classList.toggle('visible', showEscape);
    this.escapeRedVignette.classList.toggle('visible', showEscape);
    if (showEscape) {
      this.escapeTimerVal.textContent = this.formatTime(Math.ceil(state.escapeTimeLeft));
    }

    if (isSpacePlaying) {
      if (state.bossActive) {
        this.scoutsCount.textContent = state.dockingBayOpen ? 'DOCK' : String(state.bossTurretsRemaining);
        this.scoutsSub.textContent = state.dockingBayOpen ? 'Bay Open' : 'Turrets';
      } else {
        this.scoutsCount.textContent = String(state.scoutsRemaining);
        this.scoutsSub.textContent = 'Scouts';
      }

      const charged = state.energyCrystals >= state.maxEnergyCrystals;
      for (let i = 0; i < this.crystalSlots.length; i++) {
        this.crystalSlots[i].classList.toggle('filled', i < state.energyCrystals);
      }
      this.chargePanel.classList.toggle('ready', charged);
      this.chargeLabel.textContent = charged
        ? this.touchState.isTouchDevice
          ? '3/3 BLAST READY!'
          : '3/3 BLAST [E]'
        : `${state.energyCrystals}/${state.maxEnergyCrystals} Energy`;

      this.touchBlastTitle.textContent = 'BLAST';
      this.btnTouchBlast.classList.toggle('ready', charged);
      this.touchBlastSub.textContent = charged ? 'READY' : `${state.energyCrystals}/3`;
    } else {
      const isM1 = state.boardingPartsTotal >= 5;
      this.partsProgress.textContent = `${state.boardingPartsFound}/${state.boardingPartsTotal} Found`;
      this.setPartRow(this.partRowEngine, this.partDotEngine, state.boardingParts.engine);
      this.setPartRow(this.partRowCannon, this.partDotCannon, state.boardingParts.cannon);
      this.setPartRow(this.partRowShield, this.partDotShield, state.boardingParts.shield);
      this.partRowThruster.style.display = isM1 ? 'flex' : 'none';
      this.partRowCorecell.style.display = isM1 ? 'flex' : 'none';
      if (isM1) {
        this.setPartRow(this.partRowThruster, this.partDotThruster, state.boardingParts.thruster);
        this.setPartRow(this.partRowCorecell, this.partDotCorecell, state.boardingParts.corecell);
      }

      this.touchBlastTitle.textContent = 'FIRE';
      this.btnTouchBlast.classList.add('ready');
      this.touchBlastSub.textContent = 'SPACE';
    }
  }

  private setPartRow(row: HTMLElement, dot: HTMLElement, found: boolean): void {
    row.classList.toggle('found', found);
    dot.textContent = found ? '✓' : '';
  }

  updateTurretMarkers(
    markers: TurretMarkerData[],
    dockingBay: { x: number; y: number; visible: boolean }
  ): void {
    for (let i = 0; i < this.turretMarkerEls.length; i++) {
      const tm = this.turretMarkerEls[i];
      const data = markers[i];
      if (data && data.visible) {
        tm.el.style.display = 'flex';
        tm.el.style.left = `${data.x.toFixed(1)}px`;
        tm.el.style.top = `${data.y.toFixed(1)}px`;
        tm.el.classList.toggle('locked', data.locked);
        const pct = Math.max(0, Math.min(100, (data.hp / Math.max(1, data.maxHp)) * 100));
        tm.fill.style.width = `${pct.toFixed(1)}%`;
      } else {
        tm.el.style.display = 'none';
      }
    }

    if (dockingBay.visible) {
      this.dockingBayMarker.style.display = 'flex';
      this.dockingBayMarker.style.left = `${dockingBay.x.toFixed(1)}px`;
      this.dockingBayMarker.style.top = `${dockingBay.y.toFixed(1)}px`;
    } else {
      this.dockingBayMarker.style.display = 'none';
    }
  }

  updateReticles(
    aimPos: { x: number; y: number; visible: boolean },
    lockPos: { x: number; y: number; visible: boolean; charged?: boolean },
    offscreen: { x: number; y: number; angleRad: number; color: string; visible: boolean }
  ): void {
    if (aimPos.visible) {
      this.aimReticle.style.display = 'block';
      this.aimReticle.style.transform = `translate3d(${aimPos.x.toFixed(1)}px, ${aimPos.y.toFixed(1)}px, 0)`;
    } else {
      this.aimReticle.style.display = 'none';
    }

    if (lockPos.visible) {
      this.lockonReticle.style.display = 'block';
      this.lockonReticle.classList.toggle('charged', Boolean(lockPos.charged));
      this.lockonReticle.style.transform = `translate3d(${lockPos.x.toFixed(1)}px, ${lockPos.y.toFixed(1)}px, 0)`;
    } else {
      this.lockonReticle.style.display = 'none';
      this.lockonReticle.classList.remove('charged');
    }

    if (offscreen.visible) {
      this.offscreenIndicator.style.display = 'block';
      this.offscreenIndicator.style.transform = `translate3d(${offscreen.x.toFixed(1)}px, ${offscreen.y.toFixed(1)}px, 0) rotate(${offscreen.angleRad.toFixed(3)}rad)`;
      this.offscreenPoly.setAttribute('fill', offscreen.color);
    } else {
      this.offscreenIndicator.style.display = 'none';
    }
  }

  private formatTime(sec: number): string {
    const s = Math.max(0, Math.floor(sec));
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  }
}
