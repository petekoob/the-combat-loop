import { createAudio, type AudioManager } from '@pillowfort/web-kit/audio';

export class GameAudio {
  private manager: AudioManager;
  private loaded = false;
  private activeBgm: 'training' | 'boarding' | 'monologue' | null = null;
  private narrationAudio: HTMLAudioElement | null = null;
  private narrationPool = new Map<string, HTMLAudioElement>();

  constructor() {
    this.manager = createAudio({
      bgmVolume: 0.36,
      sfxVolume: 0.68,
      defaultSfxMinGapMs: 45,
      muteStorageKey: 'combat_loop_muted',
    });
  }

  async loadAll(): Promise<void> {
    if (this.loaded) return;
    await this.manager.load({
      bgm: 'assets/audio/bgm_training.mp3',
      bgmBoarding: 'assets/audio/bgm_boarding.mp3',
      bgmMonologue: 'assets/audio/bgm_monologue.mp3',
      laser: 'assets/audio/sfx_laser.wav',
      enemyShot: 'assets/audio/sfx_enemy_shot.wav',
      hit: 'assets/audio/sfx_hit.wav',
      explosion: 'assets/audio/sfx_explosion.wav',
      keronoid: 'assets/audio/sfx_keronoid.wav',
      energy: 'assets/audio/sfx_energy_crystal.wav',
      blast: 'assets/audio/sfx_lockon_blast.wav',
      shield: 'assets/audio/sfx_shield.wav',
      damage: 'assets/audio/sfx_damage.wav',
      victory: 'assets/audio/sfx_victory.wav',
      radio: 'assets/audio/sfx_radio.wav',
      fireAttack: 'assets/audio/sfx_fire_attack.wav',
      partFound: 'assets/audio/sfx_part_found.wav',
      uiClick: 'assets/audio/sfx_ui_click.wav',
      alarm: 'assets/audio/sfx_alarm.wav',
      pepeGrowl: 'assets/audio/sfx_pepe_growl.wav',
      objectiveAlert: 'assets/audio/sfx_objective_alert.wav',
      engineIgnition: 'assets/audio/sfx_engine_ignition.wav',
    });
    this.loaded = true;
  }

  preloadNarrationVoices(urls: string[]): void {
    for (const url of urls) {
      if (!url || this.narrationPool.has(url)) continue;
      const el = new Audio(url);
      el.preload = 'auto';
      this.narrationPool.set(url, el);
    }
  }

  playNarrationVoice(url: string, onEnded?: () => void): void {
    this.stopNarrationVoice();
    if (!url) return;
    let el = this.narrationPool.get(url);
    if (!el) {
      el = new Audio(url);
      el.preload = 'auto';
      this.narrationPool.set(url, el);
    }
    this.narrationAudio = el;
    el.muted = this.manager.isMuted();
    el.volume = 0.96;
    el.currentTime = 0;
    el.onended = () => {
      if (this.narrationAudio === el) {
        this.narrationAudio = null;
        onEnded?.();
      }
    };
    el.play().catch(() => {
      // Autoplay blocked in headless/non-gesture environment; timer fallback handles progression
    });
  }

  stopNarrationVoice(): void {
    if (this.narrationAudio) {
      this.narrationAudio.onended = null;
      this.narrationAudio.pause();
      try {
        this.narrationAudio.currentTime = 0;
      } catch {
        // Ignore seek error if metadata not loaded
      }
      this.narrationAudio = null;
    }
  }

  unlockAndStartBgm(track: 'training' | 'boarding' | 'monologue' = 'training'): void {
    this.manager.unlock();
    if (!this.loaded) return;
    if (this.activeBgm !== track) {
      this.activeBgm = track;
      const key =
        track === 'monologue'
          ? 'bgmMonologue'
          : track === 'boarding'
            ? 'bgmBoarding'
            : 'bgm';
      const vol = track === 'monologue' ? 0.34 : track === 'boarding' ? 0.34 : 0.38;
      const fadeMs = track === 'monologue' ? 180 : 650;
      this.manager.playBgm(key, { loop: true, volume: vol, fadeMs });
    }
  }

  isMuted(): boolean {
    return this.manager.isMuted();
  }

  toggleMute(): boolean {
    const next = this.manager.toggleMute();
    if (this.narrationAudio) {
      this.narrationAudio.muted = next;
    }
    if (!next && !this.activeBgm && this.loaded) {
      this.activeBgm = 'training';
      this.manager.playBgm('bgm', { loop: true, volume: 0.38, fadeMs: 300 });
    }
    return next;
  }

  playLaser(): void {
    this.manager.playSfx('laser', { volume: 0.55, jitter: 0.08, minGapMs: 60 });
  }
  playEnemyShot(): void {
    this.manager.playSfx('enemyShot', { volume: 0.45, jitter: 0.06, minGapMs: 120 });
  }
  playHit(): void {
    this.manager.playSfx('hit', { volume: 0.65, jitter: 0.08, minGapMs: 50 });
  }
  playExplosion(): void {
    this.manager.playSfx('explosion', { volume: 0.85, jitter: 0.06, minGapMs: 90 });
  }
  playKeronoid(): void {
    this.manager.playSfx('keronoid', { volume: 0.72, jitter: 0.05, minGapMs: 50 });
  }
  playEnergyCrystal(): void {
    this.manager.playSfx('energy', { volume: 0.85, jitter: 0.03, minGapMs: 100 });
  }
  playLockonBlast(): void {
    this.manager.playSfx('blast', { volume: 0.9, minGapMs: 150 });
  }
  playShield(): void {
    this.manager.playSfx('shield', { volume: 0.75, minGapMs: 120 });
  }
  playDamage(): void {
    this.manager.playSfx('damage', { volume: 0.82, minGapMs: 120 });
  }
  playVictory(): void {
    this.manager.playSfx('victory', { volume: 0.9, minGapMs: 200 });
  }
  playRadio(): void {
    this.manager.playSfx('radio', { volume: 0.55, minGapMs: 200 });
  }
  playFireAttack(): void {
    this.manager.playSfx('fireAttack', { volume: 0.72, jitter: 0.08, minGapMs: 180 });
  }
  playPartFound(): void {
    this.manager.playSfx('partFound', { volume: 0.85, minGapMs: 150 });
  }
  playUiClick(): void {
    this.manager.playSfx('uiClick', { volume: 0.45, minGapMs: 40 });
  }
  playAlarm(): void {
    this.manager.playSfx('alarm', { volume: 0.58, minGapMs: 900 });
  }
  playPepeGrowl(): void {
    this.manager.playSfx('pepeGrowl', { volume: 0.78, minGapMs: 250 });
  }
  playPepeCubSound(kind: 'chirp' | 'growl' = 'chirp'): void {
    if (this.manager.isMuted()) return;
    const ctx = this.manager.context;
    const dest = this.manager.sfxGain;
    if (!ctx || !dest) {
      this.playPepeGrowl();
      return;
    }
    try {
      const now = ctx.currentTime + 0.02;
      if (kind === 'chirp') {
        // Adorable cheetah cub double-chirp + soft purr
        const chirps = [
          { start: 0, f0: 680, f1: 1320, f2: 960, dur: 0.13 },
          { start: 0.15, f0: 780, f1: 1520, f2: 1100, dur: 0.14 },
        ];
        for (const c of chirps) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const filter = ctx.createBiquadFilter();
          osc.type = 'triangle';
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1150, now + c.start);
          filter.Q.setValueAtTime(1.8, now + c.start);

          osc.frequency.setValueAtTime(c.f0, now + c.start);
          osc.frequency.exponentialRampToValueAtTime(c.f1, now + c.start + c.dur * 0.45);
          osc.frequency.exponentialRampToValueAtTime(c.f2, now + c.start + c.dur);

          gain.gain.setValueAtTime(0.001, now + c.start);
          gain.gain.linearRampToValueAtTime(0.32, now + c.start + 0.025);
          gain.gain.exponentialRampToValueAtTime(0.001, now + c.start + c.dur);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(dest);
          osc.start(now + c.start);
          osc.stop(now + c.start + c.dur + 0.02);
        }
      } else {
        // Playful cub purr-growl followed by a bright cub yip
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.exponentialRampToValueAtTime(275, now + 0.14);
        osc.frequency.exponentialRampToValueAtTime(155, now + 0.34);

        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(28, now);
        lfoGain.gain.setValueAtTime(34, now);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(680, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.24, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(now);
        lfo.start(now);
        osc.stop(now + 0.38);
        lfo.stop(now + 0.38);

        // Quick excited yip at the end
        const yip = ctx.createOscillator();
        const yipGain = ctx.createGain();
        yip.type = 'triangle';
        yip.frequency.setValueAtTime(760, now + 0.28);
        yip.frequency.exponentialRampToValueAtTime(1440, now + 0.38);
        yipGain.gain.setValueAtTime(0.001, now + 0.28);
        yipGain.gain.linearRampToValueAtTime(0.24, now + 0.31);
        yipGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
        yip.connect(yipGain);
        yipGain.connect(dest);
        yip.start(now + 0.28);
        yip.stop(now + 0.46);
      }
    } catch {
      this.playPepeGrowl();
    }
  }
  playDeepRumble(): void {
    if (this.manager.isMuted()) return;
    const ctx = this.manager.context;
    const dest = this.manager.sfxGain;
    if (!ctx || !dest) return;
    try {
      const now = ctx.currentTime + 0.02;
      const dur = 3.2;

      // Deep sub-bass ominous drone swell
      const sub1 = ctx.createOscillator();
      const sub2 = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub1.type = 'sine';
      sub2.type = 'triangle';
      sub1.frequency.setValueAtTime(42, now);
      sub1.frequency.exponentialRampToValueAtTime(28, now + dur);
      sub2.frequency.setValueAtTime(63, now);
      sub2.frequency.exponentialRampToValueAtTime(38, now + dur);

      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(0.55, now + 0.45);
      subGain.gain.setValueAtTime(0.48, now + 1.8);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      sub1.connect(subGain);
      sub2.connect(subGain);
      subGain.connect(dest);
      sub1.start(now);
      sub2.start(now);
      sub1.stop(now + dur + 0.05);
      sub2.stop(now + dur + 0.05);

      // Low-passed seismic noise rumble
      const bufLen = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < bufLen; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.04 * white) / 1.04;
        data[i] = last * 3.2;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(140, now);
      filter.frequency.exponentialRampToValueAtTime(65, now + dur);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.42, now + 0.5);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(dest);
      noise.start(now);
    } catch {
      // Ignore if AudioContext unavailable
    }
  }
  playObjectiveAlert(): void {
    this.manager.playSfx('objectiveAlert', { volume: 0.65, minGapMs: 300 });
  }
  playEngineIgnition(): void {
    this.manager.playSfx('engineIgnition', { volume: 0.88, minGapMs: 300 });
  }

  dispose(): void {
    this.stopNarrationVoice();
    this.manager.dispose();
  }
}
