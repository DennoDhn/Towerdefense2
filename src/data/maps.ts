import type { EnemyId, MapDef, SpawnGroup, WaveDef } from './types';

type G = [EnemyId, number, number, number?, number?];
const W = (...gs: G[]): WaveDef => ({
  groups: gs.map(([e, n, gap, at = 0, path = -1]): SpawnGroup => ({ e, n, gap, at, path })),
});

export const MAPS: MapDef[] = [
  {
    id: 'scrap', name: 'Schrottfeld', subtitle: 'Wo alles begann', theme: 'scrap',
    startGold: 260, hpMult: 1, tier: 1, music: { root: 50, tempo: 96 },
    paths: [[
      { x: -60, y: 200 }, { x: 360, y: 200 }, { x: 360, y: 640 }, { x: 800, y: 640 }, { x: 800, y: 300 },
      { x: 1240, y: 300 }, { x: 1240, y: 700 }, { x: 1660, y: 700 },
    ]],
    pads: [
      { x: 220, y: 330 }, { x: 480, y: 330 }, { x: 480, y: 500 }, { x: 230, y: 520 }, { x: 580, y: 775 },
      { x: 660, y: 480 }, { x: 930, y: 470 }, { x: 1000, y: 180 }, { x: 660, y: 180 }, { x: 1110, y: 480 },
      { x: 1370, y: 520 }, { x: 1370, y: 180 }, { x: 1385, y: 825 }, { x: 960, y: 790 },
    ],
    waves: [
      W(['krabbler', 8, 1.5]),
      W(['krabbler', 12, 1.05]),
      W(['krabbler', 8, 1.0], ['flitzer', 6, 0.8, 9]),
      W(['panzer', 3, 2.6], ['krabbler', 10, 0.9, 4]),
      W(['brecher', 1, 1, 2], ['krabbler', 12, 0.9, 0]),
      W(['flitzer', 14, 0.55], ['krabbler', 10, 1, 8]),
      W(['schwarm', 30, 0.25], ['panzer', 4, 2.2, 6]),
      W(['drohne', 8, 1.2], ['krabbler', 16, 0.7, 4]),
      W(['panzer', 7, 1.6], ['flitzer', 14, 0.5, 6], ['drohne', 6, 1, 14]),
      W(['krabbler', 16, 0.8], ['koloss', 1, 1, 5], ['schwarm', 30, 0.3, 20], ['flitzer', 10, 0.6, 32]),
    ],
  },
  {
    id: 'delta', name: 'Rostdelta', subtitle: 'Brackwasser und Brücken', theme: 'delta',
    startGold: 300, hpMult: 1.12, tier: 2, music: { root: 45, tempo: 100 },
    features: ['river'],
    paths: [[
      { x: -60, y: 460 }, { x: 260, y: 460 }, { x: 260, y: 170 }, { x: 640, y: 170 }, { x: 640, y: 730 },
      { x: 1000, y: 730 }, { x: 1000, y: 300 }, { x: 1320, y: 300 }, { x: 1320, y: 600 }, { x: 1660, y: 600 },
    ]],
    pads: [
      { x: 130, y: 320 }, { x: 390, y: 320 }, { x: 130, y: 610 }, { x: 510, y: 480 }, { x: 510, y: 830 },
      { x: 770, y: 560 }, { x: 870, y: 440 }, { x: 1130, y: 460 }, { x: 1160, y: 170 }, { x: 1450, y: 450 },
      { x: 1190, y: 720 }, { x: 1460, y: 730 }, { x: 880, y: 855 }, { x: 130, y: 170 },
    ],
    waves: [
      W(['krabbler', 10, 1.1], ['flitzer', 4, 0.7, 10]),
      W(['drohne', 6, 1.4], ['krabbler', 8, 1, 3]),
      W(['schild', 5, 1.8], ['krabbler', 10, 0.8, 5]),
      W(['brueter', 4, 2.5], ['flitzer', 10, 0.6, 6]),
      W(['walze', 1, 1, 3], ['schild', 4, 2, 0], ['krabbler', 12, 0.8, 8]),
      W(['heiler', 3, 3], ['panzer', 6, 1.6, 1], ['drohne', 8, 1, 10]),
      W(['schwarm', 40, 0.2], ['brueter', 4, 2.2, 6], ['schild', 4, 1.6, 12]),
      W(['drohne', 14, 0.8], ['heiler', 3, 2.5, 4], ['panzer', 6, 1.5, 6]),
      W(['schild', 10, 1.1], ['brueter', 5, 2, 8], ['flitzer', 16, 0.45, 14], ['zeppelin', 2, 4, 18]),
      W(['krabbler', 20, 0.6], ['mutter', 1, 1, 6], ['schild', 6, 2, 14], ['drohne', 10, 1, 28]),
    ],
  },
  {
    id: 'frost', name: 'Frostpass', subtitle: 'Zwei Wege, ein Ziel', theme: 'frost',
    startGold: 360, hpMult: 1.25, tier: 3, music: { root: 47, tempo: 92 },
    paths: [
      [{ x: -60, y: 220 }, { x: 520, y: 220 }, { x: 520, y: 470 }, { x: 900, y: 470 }, { x: 900, y: 200 },
        { x: 1300, y: 200 }, { x: 1300, y: 700 }, { x: 1660, y: 700 }],
      [{ x: -60, y: 720 }, { x: 680, y: 720 }, { x: 680, y: 470 }, { x: 900, y: 470 }, { x: 900, y: 200 },
        { x: 1300, y: 200 }, { x: 1300, y: 700 }, { x: 1660, y: 700 }],
    ],
    pads: [
      { x: 380, y: 350 }, { x: 650, y: 330 }, { x: 380, y: 590 }, { x: 560, y: 600 }, { x: 810, y: 600 },
      { x: 1030, y: 340 }, { x: 785, y: 330 }, { x: 1170, y: 450 }, { x: 1430, y: 330 }, { x: 1430, y: 560 },
      { x: 1170, y: 800 }, { x: 200, y: 350 }, { x: 200, y: 590 }, { x: 1520, y: 830 }, { x: 1100, y: 110 },
    ],
    waves: [
      W(['krabbler', 8, 1, 0, 0], ['krabbler', 8, 1, 2, 1]),
      W(['flitzer', 10, 0.6, 0, 0], ['panzer', 3, 2.5, 3, 1]),
      W(['drohne', 10, 1], ['schild', 4, 2, 4, 1]),
      W(['brueter', 3, 2.4, 0, 0], ['brueter', 3, 2.4, 1, 1], ['schwarm', 20, 0.25, 8, 0]),
      W(['heiler', 2, 3, 0, 1], ['panzer', 8, 1.4, 1, 1], ['flitzer', 12, 0.5, 6, 0]),
      W(['walze', 1, 1, 2, 0], ['brecher', 1, 1, 6, 1], ['krabbler', 16, 0.7]),
      W(['zeppelin', 3, 3.5], ['drohne', 10, 0.8, 4]),
      W(['schwarm', 50, 0.15], ['schild', 8, 1.3, 5], ['heiler', 3, 2.5, 8, 0]),
      W(['panzer', 12, 1.1], ['brueter', 6, 1.8, 6], ['drohne', 12, 0.7, 10]),
      W(['schild', 12, 0.9], ['zeppelin', 4, 3, 6], ['flitzer', 24, 0.35, 10]),
      W(['heiler', 4, 2], ['walze', 2, 6, 3], ['panzer', 10, 1, 6], ['schwarm', 40, 0.2, 14]),
      W(['koloss', 1, 1, 3, 0], ['walze', 1, 1, 10, 1], ['schild', 10, 1.2, 0], ['zeppelin', 4, 4, 18], ['flitzer', 20, 0.4, 26]),
    ],
  },
  {
    id: 'forge', name: 'Glutwerk', subtitle: 'Die Schmiede des Schwarms', theme: 'forge',
    startGold: 420, hpMult: 1.4, tier: 4, music: { root: 43, tempo: 104 },
    features: ['lava'],
    paths: [
      [{ x: 380, y: -60 }, { x: 380, y: 300 }, { x: 720, y: 300 }, { x: 720, y: 140 }, { x: 1100, y: 140 },
        { x: 1100, y: 450 }, { x: 1350, y: 450 }, { x: 1350, y: 700 }, { x: 1660, y: 700 }],
      [{ x: -60, y: 620 }, { x: 300, y: 620 }, { x: 300, y: 800 }, { x: 760, y: 800 }, { x: 760, y: 600 },
        { x: 1100, y: 600 }, { x: 1100, y: 450 }, { x: 1350, y: 450 }, { x: 1350, y: 700 }, { x: 1660, y: 700 }],
    ],
    pads: [
      { x: 240, y: 200 }, { x: 520, y: 180 }, { x: 550, y: 425 }, { x: 880, y: 250 }, { x: 950, y: 370 },
      { x: 160, y: 495 }, { x: 450, y: 680 }, { x: 620, y: 690 }, { x: 900, y: 720 }, { x: 950, y: 485 },
      { x: 1230, y: 300 }, { x: 1230, y: 580 }, { x: 1480, y: 560 }, { x: 1480, y: 330 }, { x: 1240, y: 830 },
    ],
    waves: [
      W(['glutkaefer', 6, 1.4, 0, 0], ['krabbler', 10, 0.9, 1, 1]),
      W(['flitzer', 12, 0.5, 0, 1], ['drohne', 8, 1, 4, 0]),
      W(['panzer', 6, 1.6], ['glutkaefer', 6, 1.2, 5]),
      W(['schild', 8, 1.4], ['schwarm', 30, 0.2, 6]),
      W(['brueter', 6, 2], ['heiler', 3, 2.5, 3], ['flitzer', 14, 0.45, 10]),
      W(['walze', 1, 1, 2, 1], ['glutkaefer', 12, 0.8, 0, 0], ['zeppelin', 2, 4, 10]),
      W(['schwarm', 60, 0.14], ['panzer', 8, 1.2, 4]),
      W(['zeppelin', 5, 2.6], ['drohne', 16, 0.6, 3], ['schild', 8, 1.2, 8]),
      W(['glutkaefer', 16, 0.6], ['heiler', 4, 2, 4], ['brueter', 6, 1.6, 8]),
      W(['brecher', 2, 5, 0], ['walze', 1, 1, 8], ['panzer', 10, 1, 4], ['flitzer', 20, 0.35, 12]),
      W(['schild', 16, 0.7], ['zeppelin', 6, 2.4, 6], ['schwarm', 50, 0.15, 12]),
      W(['glutkaefer', 14, 0.7], ['hochofen', 1, 1, 6, 1], ['heiler', 4, 2.5, 10], ['drohne', 14, 0.7, 20], ['panzer', 8, 1.2, 30]),
    ],
  },
  {
    id: 'citadel', name: 'Zitadelle', subtitle: 'Das Herz des Rostes', theme: 'citadel',
    startGold: 480, hpMult: 1.55, tier: 5, music: { root: 41, tempo: 108 },
    paths: [
      [{ x: -60, y: 160 }, { x: 300, y: 160 }, { x: 300, y: 520 }, { x: 620, y: 520 }, { x: 620, y: 300 },
        { x: 800, y: 300 }, { x: 800, y: 960 }],
      [{ x: 1660, y: 160 }, { x: 1300, y: 160 }, { x: 1300, y: 520 }, { x: 980, y: 520 }, { x: 980, y: 300 },
        { x: 800, y: 300 }, { x: 800, y: 960 }],
    ],
    pads: [
      { x: 160, y: 300 }, { x: 440, y: 300 }, { x: 160, y: 640 }, { x: 460, y: 650 }, { x: 710, y: 420 },
      { x: 660, y: 690 }, { x: 800, y: 170 },
      { x: 1440, y: 300 }, { x: 1160, y: 300 }, { x: 1440, y: 640 }, { x: 1140, y: 650 }, { x: 890, y: 420 },
      { x: 940, y: 690 }, { x: 660, y: 850 }, { x: 940, y: 850 },
    ],
    waves: [
      W(['krabbler', 12, 0.9], ['flitzer', 8, 0.6, 6]),
      W(['drohne', 12, 0.8], ['panzer', 4, 2, 4]),
      W(['schild', 10, 1.1], ['schwarm', 30, 0.2, 6]),
      W(['brueter', 6, 1.8], ['heiler', 2, 3, 4], ['glutkaefer', 8, 1, 8]),
      W(['brecher', 2, 3, 1], ['zeppelin', 3, 3, 6], ['flitzer', 16, 0.4, 4]),
      W(['panzer', 14, 0.9], ['heiler', 4, 2, 3], ['drohne', 12, 0.7, 10]),
      W(['schwarm', 70, 0.12], ['schild', 10, 1, 6], ['brueter', 4, 2, 12]),
      W(['walze', 2, 4, 2], ['glutkaefer', 14, 0.7], ['zeppelin', 4, 2.5, 12]),
      W(['flitzer', 40, 0.22], ['heiler', 4, 2, 6], ['schild', 12, 0.9, 10]),
      W(['mutter', 1, 1, 3, 0], ['zeppelin', 6, 2.2, 6], ['panzer', 12, 1, 8]),
      W(['brueter', 10, 1.2], ['drohne', 20, 0.5, 6], ['heiler', 6, 1.6, 10]),
      W(['koloss', 1, 1, 2, 1], ['walze', 2, 4, 6, 0], ['schild', 14, 0.8, 10], ['schwarm', 60, 0.15, 16]),
      W(['zeppelin', 10, 1.5], ['glutkaefer', 20, 0.5, 4], ['heiler', 6, 1.5, 10], ['flitzer', 30, 0.3, 16]),
      W(['hochofen', 1, 1, 3], ['panzer', 16, 0.8, 0], ['schild', 14, 0.8, 10], ['drohne', 24, 0.45, 18]),
      W(['schild', 16, 0.8], ['rostkoenig', 1, 1, 8, 0], ['heiler', 6, 2, 14], ['zeppelin', 8, 2, 22], ['schwarm', 80, 0.12, 30], ['brecher', 2, 6, 40]),
    ],
  },
];

export const mapById = (id: string) => MAPS.find((m) => m.id === id)!;
