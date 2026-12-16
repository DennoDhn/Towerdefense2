import type { EnemyDef, EnemyId } from './types';

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  krabbler: {
    id: 'krabbler', name: 'Krabbler', hp: 46, speed: 50, armor: 0, bounty: 5, lifeDmg: 1, size: 13,
    desc: 'Das Fußvolk des Rostschwarms. Einzeln harmlos, in Massen lästig.',
    weakness: 'Keine besondere – alles trifft gut.',
  },
  flitzer: {
    id: 'flitzer', name: 'Flitzer', hp: 30, speed: 98, armor: 0, bounty: 5, lifeDmg: 1, size: 11,
    desc: 'Leicht gebaut und rasend schnell. Rennt an langsamen Geschützen einfach vorbei.',
    weakness: 'Frostkessel, Rattler',
  },
  panzer: {
    id: 'panzer', name: 'Panzerkäfer', hp: 150, speed: 36, armor: 7, bounty: 12, lifeDmg: 2, size: 18,
    desc: 'Dicke Stahlplatten schlucken einen Großteil kinetischer Treffer.',
    weakness: 'Feuer, Explosionen, Präzisionsgewehr',
  },
  schwarm: {
    id: 'schwarm', name: 'Schwärmling', hp: 15, speed: 72, armor: 0, bounty: 1, lifeDmg: 1, size: 8,
    desc: 'Winzig, aber niemals allein. Kommt in Wolken von Dutzenden.',
    weakness: 'Flammen, Minigun, Kettenblitz',
  },
  drohne: {
    id: 'drohne', name: 'Rostdrohne', hp: 62, speed: 64, armor: 0, bounty: 7, lifeDmg: 1, size: 13, flying: true,
    desc: 'Fliegt über alle Bodenfallen hinweg. Flammenwerfer und Mörser sind machtlos.',
    weakness: 'Bolzer, Rattler, Raketen, Blitze',
  },
  schild: {
    id: 'schild', name: 'Schildträger', hp: 90, shield: 130, shieldRegen: 34, speed: 44, armor: 1, bounty: 13, lifeDmg: 2, size: 15,
    desc: 'Ein Energieschild absorbiert Schaden und lädt sich wieder auf, wenn er nicht getroffen wird.',
    weakness: 'Funkenturm (doppelter Schildschaden), Dauerbeschuss',
    resist: { fire: 0.8 },
  },
  brueter: {
    id: 'brueter', name: 'Brüter', hp: 170, speed: 38, armor: 2, bounty: 10, lifeDmg: 2, size: 19,
    split: { id: 'schwarm', count: 5 },
    desc: 'Ein wandelnder Brutkasten. Bei Zerstörung schlüpfen Schwärmlinge heraus.',
    weakness: 'Flächenschaden in Ausgangsnähe vermeiden – früh zerstören',
  },
  heiler: {
    id: 'heiler', name: 'Flicker', hp: 115, speed: 46, armor: 1, bounty: 14, lifeDmg: 1, size: 15,
    healAura: { radius: 95, hps: 14 },
    desc: 'Repariert umstehende Rostbrut laufend. Zuerst ausschalten!',
    weakness: 'Präzisionsgewehr, Raketen',
  },
  glutkaefer: {
    id: 'glutkaefer', name: 'Glutkäfer', hp: 125, speed: 54, armor: 3, bounty: 9, lifeDmg: 1, size: 15,
    resist: { fire: 0.2, cold: 1.5 },
    desc: 'Lebt in der Schmelze. Feuer prallt fast vollständig ab.',
    weakness: 'Frost (+50% Schaden), Blitze',
  },
  zeppelin: {
    id: 'zeppelin', name: 'Rostzeppelin', hp: 300, speed: 34, armor: 5, bounty: 22, lifeDmg: 3, size: 22, flying: true,
    desc: 'Gepanzertes Luftschiff. Langsam, zäh und nur von Flugabwehr zu stoppen.',
    weakness: 'Raketen, Panzerbrecher, Präzisionsgewehr',
  },
  brecher: {
    id: 'brecher', name: 'Brecher', hp: 1150, speed: 30, armor: 5, bounty: 80, lifeDmg: 6, size: 28, miniboss: true,
    desc: 'Ein Abrissbagger, der vom Schwarm übernommen wurde.',
    weakness: 'Konzentriertes Feuer, Raketen',
    boss: { title: 'Zwischenboss', stunResist: 0.5 },
  },
  walze: {
    id: 'walze', name: 'Dampfwalze', hp: 2800, speed: 25, armor: 12, bounty: 110, lifeDmg: 10, size: 30, miniboss: true,
    desc: 'Massiver Stahl. Kinetische Waffen kitzeln sie bestenfalls.',
    weakness: 'Feuer, Mörser, Bunkerbrecher',
    boss: { title: 'Zwischenboss', stunResist: 0.4 },
  },
  koloss: {
    id: 'koloss', name: 'Schrottkoloss', hp: 5200, speed: 21, armor: 6, bounty: 260, lifeDmg: 20, size: 40,
    desc: 'Ein Gigant aus Autowracks. Spuckt unablässig Krabbler aus.',
    weakness: 'Raketen, Mörser – und genug Feuerkraft für die Brut',
    boss: { title: 'Endboss', stunResist: 0.3, spawn: { id: 'krabbler', count: 3, every: 6 },
      phases: [{ at: 0.5, speedMult: 1.25, spawn: { id: 'panzer', count: 2 }, text: 'Der Koloss wird wütend!' }] },
  },
  mutter: {
    id: 'mutter', name: 'Schwarmmutter', hp: 7600, speed: 20, armor: 4, bounty: 320, lifeDmg: 20, size: 40, shield: 900, shieldRegen: 60,
    desc: 'Die Königin der Rostbrut. Gebiert fliegende Drohnen und schützt sich mit Schilden.',
    weakness: 'Funkenturm gegen den Schild, Flugabwehr gegen die Brut',
    boss: { title: 'Endboss', stunResist: 0.3, spawn: { id: 'drohne', count: 2, every: 5 },
      phases: [{ at: 0.6, shield: 1400, spawn: { id: 'schwarm', count: 12 }, text: 'Die Mutter lädt ihren Schild!' },
        { at: 0.25, speedMult: 1.4, spawn: { id: 'drohne', count: 6 }, text: 'Brutrausch!' }] },
  },
  hochofen: {
    id: 'hochofen', name: 'Hochofen-Golem', hp: 10500, speed: 19, armor: 9, bounty: 380, lifeDmg: 20, size: 42,
    resist: { fire: 0, cold: 1.6 },
    desc: 'Glühendes Herz, gusseiserne Haut. Völlig immun gegen Feuer.',
    weakness: 'Frost (+60%), Blitze, Bunkerbrecher',
    boss: { title: 'Endboss', stunResist: 0.25, spawn: { id: 'glutkaefer', count: 2, every: 7 },
      phases: [{ at: 0.5, speedMult: 1.35, spawn: { id: 'glutkaefer', count: 6 }, text: 'Die Schmelze kocht über!' }] },
  },
  rostkoenig: {
    id: 'rostkoenig', name: 'Der Rostkönig', hp: 19500, speed: 18, armor: 8, bounty: 600, lifeDmg: 20, size: 46, shield: 2500, shieldRegen: 80,
    desc: 'Der Ursprung des Schwarms. Wer ihn besiegt, beendet den Rost für immer – oder zumindest für heute.',
    weakness: 'Alles, was du hast',
    boss: { title: 'Finaler Endboss', stunResist: 0.2, spawn: { id: 'schild', count: 1, every: 6 },
      phases: [
        { at: 0.66, shield: 3000, spawn: { id: 'zeppelin', count: 3 }, text: 'Die Krone pulsiert!' },
        { at: 0.33, shield: 3800, speedMult: 1.3, spawn: { id: 'heiler', count: 4 }, text: 'Der König ruft seine Garde!' },
      ] },
  },
};

export const ENEMY_ORDER: EnemyId[] = [
  'krabbler', 'flitzer', 'panzer', 'schwarm', 'drohne', 'schild', 'brueter', 'heiler', 'glutkaefer', 'zeppelin',
  'brecher', 'walze', 'koloss', 'mutter', 'hochofen', 'rostkoenig',
];
