import * as THREE from 'three';
import { CombatLoopGame } from './game';
import { warmupShaders } from './shaderWarmup';
import type { PepeElement, PilotId } from './types';

async function boot(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const game = new CombatLoopGame(canvas);

  await game.init();

  // Warm up all WebGL2 shaders & EffectComposer passes before enabling Start
  await warmupShaders({
    renderer: game.world.renderer,
    scene: game.world.scene,
    camera: game.world.camera,
    composer: game.world.composer,
    deferredObjects: game.getWarmupDeferredObjects(),
    textures: game.getWarmupTextures(),
  });

  // Expose deterministic window.game handle for playtesting
  window.game = {
    get state() {
      return game.getStateSnapshot();
    },
    sim(seconds: number) {
      game.sim(seconds);
    },
    pause() {
      game.pause();
    },
    resume() {
      game.resume();
    },
    startMission() {
      game.startMission();
    },
    startOpeningNarration() {
      game.startOpeningNarration();
    },
    continueSavedProgress() {
      game.continueSavedProgress();
    },
    dismissBriefing() {
      game.dismissBriefing();
    },
    toggleUserPause() {
      game.toggleUserPause();
    },
    restart() {
      game.restart();
    },
    debugFireBlast() {
      game.debugFireBlast();
    },
    goToMissionControl() {
      game.goToMissionControl();
    },
    advanceDialogue() {
      game.advanceDialogue();
    },
    skipCutscene() {
      game.skipCutscene();
    },
    selectPilot(pilot: PilotId) {
      game.selectPilot(pilot);
    },
    selectPepeElement(element: PepeElement) {
      game.selectPepeElement(element);
    },
    cyclePepeElement() {
      game.cyclePepeElement();
    },
    usePepePower() {
      game.usePepePower();
    },
    setPlayerCount(count: 1 | 2) {
      game.setPlayerCount(count);
    },
    warpToNextPart() {
      game.warpToNextPart();
    },
    startMission1() {
      game.startMission1();
    },
    debugSkipToBoss() {
      game.debugSkipToBoss();
    },
    debugSkipToEscape() {
      game.debugSkipToEscape();
    },
    completeMission1ToTitle() {
      game.completeMission1ToTitle();
    },
    openMissionComplete() {
      game.openMissionComplete();
    },
    openHangar() {
      game.openHangar(true);
    },
    openMarketArrival() {
      game.openMarketArrival();
    },
    openMarketMap() {
      game.openMarketMap();
    },
    openSelling() {
      game.openSelling();
    },
    openTrader(traderId) {
      game.openTrader(traderId);
    },
    openUpgradeInstall(upgradeId) {
      game.openUpgradeInstall(upgradeId);
    },
    openUpgradeInstalled(upgradeId) {
      game.openUpgradeInstalled(upgradeId);
    },
  };

  game.hud.setReady();

  // Pause cleanly when tab is hidden
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) game.pause();
    else game.resume();
  });

  const timer = new THREE.Timer();
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.05);
    game.step(dt);
    game.world.render();
  };
  requestAnimationFrame(loop);
}

boot().catch((err) => {
  console.error('Failed to boot The Combat Loop:', err);
});
