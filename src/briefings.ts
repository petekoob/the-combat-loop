import type { LevelBriefingConfig, MotionComicBeat, OpeningNarrationBeat, PilotId } from './types';

export const BRIEFING_IMAGES = {
  wideRoom: 'assets/cutscene/18_Mission_control_briefing.jpg',
  commander: 'assets/cutscene/19_Closeup_-_Commander.jpg',
  asher: 'assets/cutscene/20_Closeup_-_Asher.jpg',
  ashlyn: 'assets/cutscene/21_Closeup_-_Ashlyn.jpg',
  pepe: 'assets/cutscene/22_Closeup_-_Pepe.jpg',
  hologram: 'assets/cutscene/07_Helios_battle_hologram.jpg',
} as const;

export const OPENING_NARRATION_BEATS: OpeningNarrationBeat[] = [
  {
    image: 'assets/cutscene/30_Opening_-_Helios_awakens.jpg',
    text: "Mankind's worst fears have come true.",
    voiceUrl: 'assets/audio/vo_narration_1.mp3',
    duration: 5.6,
    fadeFromBlack: true,
  },
  {
    image: 'assets/cutscene/31_Opening_-_Exodus_from_Earth.jpg',
    text: 'After centuries of trying to contain the mistake they made by creating an AI called Helios, humanity took to the stars to escape.',
    voiceUrl: 'assets/audio/vo_narration_2.mp3',
    duration: 13.9,
  },
  {
    image: 'assets/cutscene/32_Opening_-_The_chase.jpg',
    text: 'For the next thousand years, Helios chased them across the galaxy.',
    voiceUrl: 'assets/audio/vo_narration_3.mp3',
    duration: 6.7,
  },
  {
    image: 'assets/cutscene/33_Opening_-_Peace_with_the_aliens.jpg',
    text: 'They thought they had escaped, and found a balance with the alien races.',
    voiceUrl: 'assets/audio/vo_narration_4.mp3',
    duration: 6.6,
  },
  {
    image: 'assets/cutscene/34_Opening_-_Helios_returns.jpg',
    text: 'But after 100 years of peace, Helios finds them again.',
    voiceUrl: 'assets/audio/vo_narration_5.mp3',
    duration: 6.2,
    sfx: 'rumble',
  },
  {
    image: 'assets/cutscene/35_Opening_-_Two_pilots.jpg',
    text: 'It is up to two hotshot pilots, Asher and Ashlyn, to end the cycle, the endless war...',
    voiceUrl: 'assets/audio/vo_narration_6.mp3',
    duration: 9.2,
  },
  {
    image: 'assets/cutscene/00_Title_screen.jpg',
    text: '',
    voiceUrl: 'assets/audio/vo_narration_7.mp3',
    duration: 3.4,
    isTitleHit: true,
  },
];

export function getInitialBriefingBeats(selectedPilot: PilotId, targetShipIndex = 0): MotionComicBeat[] {
  const pilotName: 'Asher' | 'Ashlyn' = selectedPilot === 'ashlyn' ? 'Ashlyn' : 'Asher';
  const deskName: 'Asher' | 'Ashlyn' = selectedPilot === 'ashlyn' ? 'Asher' : 'Ashlyn';
  const pilotImg = selectedPilot === 'ashlyn' ? BRIEFING_IMAGES.ashlyn : BRIEFING_IMAGES.asher;
  const deskImg = selectedPilot === 'ashlyn' ? BRIEFING_IMAGES.asher : BRIEFING_IMAGES.ashlyn;

  return [
    {
      image: BRIEFING_IMAGES.wideRoom,
      cameraMove: 'push_in',
      speaker: 'Commander',
      text: 'Good flying out there, Foxtrot 1. Docking clamps locked. Welcome to Star Command.',
      duration: 0,
    },
    {
      image: BRIEFING_IMAGES.commander,
      cameraMove: 'push_in_face',
      speaker: 'Commander',
      text: "Pilots, gather round. You've earned the full picture. An AI called Helios is trying to take over the universe. Its plan has a name: Project Artemis.",
      duration: 0,
      isCloseup: true,
    },
    {
      image: BRIEFING_IMAGES.hologram,
      cameraMove: 'zoom_out_pulse',
      speaker: 'Commander',
      text: 'Helios has twenty warships in a ring around its control station. We destroy every ship in that ring, then we take down the station.',
      duration: 0,
      showHoloRing: true,
      targetShipIndex,
    },
    {
      image: BRIEFING_IMAGES.hologram,
      cameraMove: 'zoom_out_pulse',
      speaker: 'Commander',
      text: "That's the Combat Loop: salvage parts from every ship you beat, sell them for Kodaks, and upgrade Foxtrot 1 for the next ship in the ring.",
      duration: 0,
      showHoloRing: true,
      targetShipIndex,
    },
    {
      image: pilotImg,
      cameraMove: 'push_in_face',
      speaker: pilotName,
      text: "Twenty warships? Then let's get Foxtrot 1 upgraded and start breaking that ring.",
      duration: 0,
      isCloseup: true,
    },
    {
      image: deskImg,
      cameraMove: 'push_in_face',
      speaker: deskName,
      text: "I'll run sensors from the Mission Control desk. Wait — Pepe's coming too, right?",
      duration: 0,
      isCloseup: true,
    },
    {
      image: BRIEFING_IMAGES.pepe,
      cameraMove: 'push_in_face',
      speaker: 'Pepe',
      text: '*Ears perk up with an eager chirp-growl as his tail sparks bright!*',
      duration: 0,
      sfx: 'pepe_chirp',
      isCloseup: true,
    },
    {
      image: BRIEFING_IMAGES.commander,
      cameraMove: 'push_in_face',
      speaker: 'Commander',
      text: "Your first job is a training run aboard a captured Helios ship. Find the parts you need. It's time.",
      duration: 0,
      isCloseup: true,
    },
  ];
}

export const MOTION_COMIC_BEATS: MotionComicBeat[] = getInitialBriefingBeats('asher', 0);

const SHIP_ORDINALS = [
  'One', 'Two', 'Three', 'Four', 'Five',
  'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen',
  'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty',
];

export function getMission1BriefingBeats(
  selectedPilot: PilotId,
  targetShipIndex = 0,
  missionNumber = 1
): MotionComicBeat[] {
  const pilotName: 'Asher' | 'Ashlyn' = selectedPilot === 'ashlyn' ? 'Ashlyn' : 'Asher';
  const deskName: 'Asher' | 'Ashlyn' = selectedPilot === 'ashlyn' ? 'Asher' : 'Ashlyn';
  const pilotImg = selectedPilot === 'ashlyn' ? BRIEFING_IMAGES.ashlyn : BRIEFING_IMAGES.asher;
  const deskImg = selectedPilot === 'ashlyn' ? BRIEFING_IMAGES.asher : BRIEFING_IMAGES.ashlyn;
  const shipNum = Math.max(1, Math.min(20, missionNumber));
  const shipWord = SHIP_ORDINALS[shipNum - 1] ?? String(shipNum);
  const openingLine =
    shipNum === 1
      ? "Good work on the training run. Now it's real."
      : `Foxtrot 1's upgrades are locked in. Welcome back to Mission Control for Mission ${shipNum}.`;
  const targetLine =
    shipNum === 1
      ? "Helios Ship One. She's guarded by scouts and heavy gun turrets."
      : `Helios Ship ${shipWord} has moved into position on the ring. Expect tougher scouts and heavier turret fire.`;

  return [
    {
      image: BRIEFING_IMAGES.wideRoom,
      cameraMove: 'push_in',
      speaker: 'Commander',
      text: openingLine,
      duration: 0,
    },
    {
      image: BRIEFING_IMAGES.hologram,
      cameraMove: 'zoom_out_pulse',
      speaker: 'Commander',
      text: targetLine,
      duration: 0,
      showHoloRing: true,
      targetShipIndex,
    },
    {
      image: BRIEFING_IMAGES.commander,
      cameraMove: 'push_in_face',
      speaker: 'Commander',
      text: 'Take out the scouts and disable all four turrets. Then dock and board her. Steal every part you can, destroy her power core, and get out before she blows.',
      duration: 0,
      isCloseup: true,
    },
    {
      image: pilotImg,
      cameraMove: 'push_in_face',
      speaker: pilotName,
      text: "Copy that, Commander. Foxtrot 1 is locked and loaded — I'll bring back every part we can carry.",
      duration: 0,
      isCloseup: true,
    },
    {
      image: deskImg,
      cameraMove: 'push_in_face',
      speaker: deskName,
      text: "I'll be on the radio from the Mission Control desk the whole way, tracking patrols and turrets. Good luck out there!",
      duration: 0,
      isCloseup: true,
    },
    {
      image: BRIEFING_IMAGES.pepe,
      cameraMove: 'push_in_face',
      speaker: 'Pepe',
      text: '*Chirps fiercely and puffs a tiny spark — ready for launch!*',
      duration: 0,
      sfx: 'pepe_cub',
      isCloseup: true,
    },
    {
      image: BRIEFING_IMAGES.commander,
      cameraMove: 'push_in_face',
      speaker: 'Commander',
      text: `Move out, Foxtrot 1. Break the ring.`,
      duration: 0,
      isCloseup: true,
    },
  ];
}

export const LEVEL_BRIEFINGS: Record<'training1' | 'training2' | 'mission1', LevelBriefingConfig> = {
  training1: {
    id: 'training1',
    title: 'FLIGHT TEST',
    subtitle: 'Star Command Training Sector • Foxtrot 1',
    objectives: [
      'Learn to fly Foxtrot 1.',
      'Destroy all Helios scouts.',
      'Collect 3 energy crystals to charge your special blast.',
    ],
    controls: [
      { keys: ['←', '↑', '↓', '→'], label: 'Steer' },
      { keys: ['Space'], label: 'Fire cannons' },
      { keys: ['⌘ Cmd'], label: 'Shield' },
      {
        keys: ['E'],
        label: 'Fire charged blast (once 3 energy crystals are collected)',
      },
      { keys: ['Q', 'F'], label: 'Switch / Use Pepe Power (2P: 1-4 & F)' },
    ],
    touchControls: [
      { keys: ['Joystick'], label: 'Steer Foxtrot 1' },
      { keys: ['Tap Screen'], label: 'Fire cannons' },
      { keys: ['SHIELD'], label: 'Activate shield pulse' },
      { keys: ['BLAST'], label: 'Fire charged blast (3 crystals)' },
    ],
  },
  training2: {
    id: 'training2',
    title: 'TRAINING 2: BOARDING',
    subtitle: 'Captured Helios Ship • On-Foot Salvage Run',
    objectives: [
      'Find the 3 ship parts: Engine, Cannon, Shield Generator.',
      'Defeat or avoid the robot guards.',
      'Pepe follows you and helps on his own.',
    ],
    controls: [
      { keys: ['←', '↑', '↓', '→'], label: 'Move' },
      { keys: ['Space'], label: 'Shoot' },
      { keys: ['⌘ Cmd'], label: 'Shield' },
      { keys: ['Q', 'F'], label: 'Switch / Use Pepe Power (2P: 1-4 & F)' },
    ],
    touchControls: [
      { keys: ['Joystick'], label: 'Move pilot' },
      { keys: ['FIRE / Tap'], label: 'Shoot pulse pistol' },
      { keys: ['SHIELD'], label: 'Activate personal shield' },
    ],
  },
  mission1: {
    id: 'mission1',
    title: 'MISSION 1: HELIOS SHIP ONE',
    subtitle: 'Outer Defense Ring • Full Assault & Boarding',
    objectives: [
      'Destroy the escort scouts.',
      "Disable the boss ship's 4 gun turrets.",
      'Fly into the docking bay.',
      'Steal all 5 ship parts.',
      'Destroy the power core.',
      'Escape within 1 minute.',
    ],
    controlsTitle: 'CONTROLS IN SPACE',
    controls: [
      { keys: ['←', '↑', '↓', '→'], label: 'Steer' },
      { keys: ['Space'], label: 'Fire' },
      { keys: ['⌘ Cmd'], label: 'Shield' },
      { keys: ['E'], label: 'Charged blast' },
      { keys: ['Q', 'F'], label: 'Pepe Power (2P: 1-4 & F)' },
    ],
    touchControls: [
      { keys: ['Joystick'], label: 'Steer Foxtrot 1' },
      { keys: ['Tap Screen'], label: 'Fire cannons' },
      { keys: ['SHIELD'], label: 'Shield' },
      { keys: ['BLAST'], label: 'Charged blast' },
    ],
    secondaryControlsTitle: 'CONTROLS ON FOOT',
    secondaryControls: [
      { keys: ['←', '↑', '↓', '→'], label: 'Move' },
      { keys: ['Space'], label: 'Shoot' },
      { keys: ['⌘ Cmd'], label: 'Shield' },
    ],
    secondaryTouchControls: [
      { keys: ['Joystick'], label: 'Move pilot' },
      { keys: ['FIRE / Tap'], label: 'Shoot' },
      { keys: ['SHIELD'], label: 'Shield' },
    ],
  },
};
