import type { TowerDef, TowerId } from './types';

const D = Math.PI / 180;

export const TOWERS: Record<TowerId, TowerDef> = {
  bolzer: {
    id: 'bolzer', name: 'Bolzer', role: 'Allrounder', kind: 'gun', dmgType: 'kinetic',
    desc: 'Robustes Geschütz mit solider Reichweite. Trifft Boden- und Luftziele.',
    air: true, ground: true, unlockCost: 0, defaultTarget: 'first',
    levels: [
      { cost: 70, dmg: 14, rate: 1.25, range: 160 },
      { cost: 60, dmg: 23, rate: 1.35, range: 172 },
      { cost: 95, dmg: 36, rate: 1.45, range: 185 },
    ],
    specs: [
      { id: 'sniper', name: 'Präzisionsgewehr', desc: 'Enorme Reichweite, durchschlägt Panzerung komplett, 25% Chance auf Volltreffer.',
        cost: 200, dmg: 125, rate: 0.6, range: 320, pierce: 1, crit: 0.25, critMult: 2.5 },
      { id: 'twin', name: 'Zwillingsläufe', desc: 'Zwei Läufe im Wechseltakt – mehr als doppelte Feuerrate.',
        cost: 175, dmg: 30, rate: 3.4, range: 190, barrels: 2 },
    ],
  },
  rattler: {
    id: 'rattler', name: 'Rattler', role: 'Minigun', kind: 'minigun', dmgType: 'kinetic',
    desc: 'Rotierende Läufe, die sich warmlaufen müssen – dann regnet es Blei. Schwach gegen Panzerung.',
    air: true, ground: true, unlockCost: 0, defaultTarget: 'first',
    levels: [
      { cost: 120, dmg: 6, rate: 9, range: 150, spinUp: 1.8 },
      { cost: 90, dmg: 8, rate: 10.5, range: 156, spinUp: 1.6 },
      { cost: 130, dmg: 10, rate: 12, range: 162, spinUp: 1.4 },
    ],
    specs: [
      { id: 'vulkan', name: 'Vulkan', desc: 'Sechs Läufe, absurde Feuerrate. Pulverisiert Schwärme.',
        cost: 240, dmg: 11, rate: 22, range: 168, spinUp: 1.4 },
      { id: 'breaker', name: 'Panzerbrecher', desc: 'Wolframkern-Munition: Treffer machen Ziele brüchig (−50% Panzerung, +15% Schaden).',
        cost: 230, dmg: 19, rate: 10, range: 170, spinUp: 1.2, shred: true, pierce: 0.35 },
    ],
  },
  frost: {
    id: 'frost', name: 'Frostkessel', role: 'Verlangsamung', kind: 'frost', dmgType: 'cold',
    desc: 'Stößt Kältewellen aus, die alle Gegner in der Nähe verlangsamen – auch fliegende.',
    air: true, ground: true, unlockCost: 0, defaultTarget: 'first',
    levels: [
      { cost: 90, dmg: 6, rate: 0.65, range: 130, slow: 0.35, slowTime: 2 },
      { cost: 70, dmg: 10, rate: 0.7, range: 136, slow: 0.42, slowTime: 2.2 },
      { cost: 100, dmg: 16, rate: 0.75, range: 142, slow: 0.5, slowTime: 2.4 },
    ],
    specs: [
      { id: 'perma', name: 'Permafrost', desc: '60% Verlangsamung. Jede dritte Welle friert Gegner kurz komplett ein.',
        cost: 190, dmg: 20, rate: 0.8, range: 152, slow: 0.6, slowTime: 2.5, freezeEvery: 3, stun: 1.1 },
      { id: 'shock', name: 'Kälteschock', desc: 'Unterkühlte Gegner werden spröde und erleiden 30% mehr Schaden aus allen Quellen.',
        cost: 200, dmg: 34, rate: 0.8, range: 148, slow: 0.45, slowTime: 2.5, brittle: 0.3 },
    ],
  },
  glut: {
    id: 'glut', name: 'Glutschlund', role: 'Flammenwerfer', kind: 'flame', dmgType: 'fire',
    desc: 'Kurze Reichweite, verheerender Flächenschaden. Setzt Gegner in Brand – Feuer ignoriert Panzerung.',
    air: false, ground: true, unlockCost: 15, defaultTarget: 'first',
    levels: [
      { cost: 110, dmg: 3, rate: 10, range: 125, cone: 22 * D, burnDps: 9, burnTime: 2 },
      { cost: 85, dmg: 4.5, rate: 10, range: 130, cone: 24 * D, burnDps: 14, burnTime: 2 },
      { cost: 120, dmg: 6, rate: 10, range: 136, cone: 26 * D, burnDps: 20, burnTime: 2.2 },
    ],
    specs: [
      { id: 'inferno', name: 'Inferno', desc: 'Napalm entzündet den Boden – brennende Flächen schmelzen alles, was hindurchläuft.',
        cost: 220, dmg: 7, rate: 10, range: 142, cone: 26 * D, burnDps: 28, burnTime: 2.5, napalm: 32 },
      { id: 'blue', name: 'Blauflamme', desc: 'Weißglühendes Gas: breiterer Kegel, mehr Reichweite, ignoriert Feuerresistenz.',
        cost: 220, dmg: 10, rate: 10, range: 158, cone: 36 * D, burnDps: 24, burnTime: 2.2, ignoreResist: true },
    ],
  },
  donner: {
    id: 'donner', name: 'Donnerkeil', role: 'Raketenwerfer', kind: 'rocket', dmgType: 'explosive',
    desc: 'Zielsuchende Raketen mit Flächenschaden. Trifft Boden- und Luftziele.',
    air: true, ground: true, unlockCost: 25, defaultTarget: 'first',
    levels: [
      { cost: 160, dmg: 42, rate: 0.7, range: 200, splash: 55 },
      { cost: 110, dmg: 60, rate: 0.72, range: 210, splash: 60 },
      { cost: 150, dmg: 84, rate: 0.75, range: 220, splash: 66 },
    ],
    specs: [
      { id: 'salvo', name: 'Salvenwerfer', desc: 'Feuert Salven aus vier Kurzstreckenraketen auf verschiedene Ziele.',
        cost: 280, dmg: 55, rate: 0.62, range: 225, splash: 50, salvo: 4 },
      { id: 'bunker', name: 'Bunkerbrecher', desc: 'Schwere Gefechtsköpfe: gewaltiger Schaden, doppelt gegen Bosse.',
        cost: 300, dmg: 290, rate: 0.42, range: 240, splash: 82, bossMult: 2 },
    ],
  },
  funken: {
    id: 'funken', name: 'Funkenturm', role: 'Kettenblitz', kind: 'tesla', dmgType: 'energy',
    desc: 'Blitze springen von Gegner zu Gegner. Doppelter Schaden gegen Energieschilde.',
    air: true, ground: true, unlockCost: 35, defaultTarget: 'first',
    levels: [
      { cost: 150, dmg: 26, rate: 0.95, range: 150, chains: 3, chainRange: 85 },
      { cost: 110, dmg: 38, rate: 1.0, range: 155, chains: 4, chainRange: 90 },
      { cost: 150, dmg: 52, rate: 1.05, range: 162, chains: 5, chainRange: 95 },
    ],
    specs: [
      { id: 'storm', name: 'Sturmspule', desc: 'Blitze springen auf bis zu neun Ziele über große Distanzen.',
        cost: 260, dmg: 62, rate: 1.1, range: 170, chains: 9, chainRange: 125 },
      { id: 'overload', name: 'Überlader', desc: 'Konzentrierte Entladung: hoher Schaden, jeder Treffer betäubt kurz.',
        cost: 260, dmg: 105, rate: 0.95, range: 168, chains: 3, chainRange: 90, stun: 0.45 },
    ],
  },
  moerser: {
    id: 'moerser', name: 'Mörser', role: 'Artillerie', kind: 'mortar', dmgType: 'explosive',
    desc: 'Riesige Reichweite und Flächenschaden, aber träge Granaten und Mindestdistanz. Nur Bodenziele.',
    air: false, ground: true, unlockCost: 50, defaultTarget: 'first',
    levels: [
      { cost: 180, dmg: 72, rate: 0.4, range: 360, splash: 75, minRange: 90 },
      { cost: 120, dmg: 104, rate: 0.42, range: 375, splash: 80, minRange: 90 },
      { cost: 170, dmg: 145, rate: 0.44, range: 390, splash: 86, minRange: 90 },
    ],
    specs: [
      { id: 'howitzer', name: 'Haubitze', desc: 'Kaliber 210: verwüstende Einschläge, deren Druckwelle Gegner betäubt.',
        cost: 320, dmg: 330, rate: 0.4, range: 420, splash: 100, minRange: 100, stun: 0.5 },
      { id: 'cluster', name: 'Streubombe', desc: 'Die Granate zerplatzt in fünf Sprengsätze, die eine große Fläche abdecken.',
        cost: 300, dmg: 150, rate: 0.44, range: 400, splash: 80, minRange: 90, bomblets: 5 },
    ],
  },
};

export const TOWER_ORDER: TowerId[] = ['bolzer', 'rattler', 'frost', 'glut', 'donner', 'funken', 'moerser'];

/** Total gold invested to reach a level (0..2) or spec (level 3). */
export function investedCost(def: TowerDef, level: number, spec: number, costMult = 1): number {
  let c = 0;
  for (let i = 0; i <= Math.min(level, 2); i++) c += def.levels[i].cost;
  if (level >= 3 && spec >= 0) c += def.specs[spec].cost;
  return Math.round(c * costMult);
}
