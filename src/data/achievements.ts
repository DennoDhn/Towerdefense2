import type { SaveData } from '../core/save';
import type { RunResult } from '../core/progress';

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  reward: number;
  /** checked after each run (or on workshop purchase when run is null) */
  check: (s: SaveData, r: RunResult | null) => boolean;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first_win', name: 'Erste Verteidigungslinie', desc: 'Gewinne deinen ersten Einsatz.', reward: 5, check: (s) => s.stats.wins >= 1 },
  { id: 'perfect', name: 'Makellos', desc: 'Gewinne eine Karte, ohne Integrität zu verlieren.', reward: 10, check: (_, r) => !!r && r.won && r.lives === r.maxLives },
  { id: 'kills_1k', name: 'Schrottsammler', desc: 'Zerstöre insgesamt 1.000 Gegner.', reward: 10, check: (s) => s.stats.kills >= 1000 },
  { id: 'kills_10k', name: 'Schrottbaron', desc: 'Zerstöre insgesamt 10.000 Gegner.', reward: 30, check: (s) => s.stats.kills >= 10000 },
  { id: 'boss', name: 'Kolossbrecher', desc: 'Besiege einen Endboss.', reward: 10, check: (s) => s.stats.bossKills >= 1 },
  { id: 'king', name: 'Königsmörder', desc: 'Besiege den Rostkönig.', reward: 40, check: (s) => !!s.maps['citadel']?.stars },
  { id: 'all_stars', name: 'Sternenregen', desc: 'Erreiche 3 Sterne auf allen Karten.', reward: 50, check: (s) => ['scrap', 'delta', 'frost', 'forge', 'citadel'].every((m) => (s.maps[m]?.stars ?? 0) >= 3) },
  { id: 'nightmare', name: 'Albtraumfänger', desc: 'Gewinne eine Karte im Albtraum-Modus.', reward: 25, check: (s) => Object.values(s.maps).some((m) => (m?.nightmare ?? 0) > 0) },
  { id: 'nightmare_all', name: 'Schlaflos', desc: 'Gewinne alle Karten im Albtraum-Modus.', reward: 80, check: (s) => ['scrap', 'delta', 'frost', 'forge', 'citadel'].every((m) => (s.maps[m]?.nightmare ?? 0) > 0) },
  { id: 'veteran', name: 'Kampferprobt', desc: 'Bringe einen Turm auf Veteranenrang III.', reward: 10, check: (_, r) => !!r && r.maxRank >= 3 },
  { id: 'specs', name: 'Spezialist', desc: 'Nutze alle 14 Spezialisierungen mindestens einmal.', reward: 25, check: (s) => s.specsUsed.length >= 14 },
  { id: 'endless_20', name: 'Durchhalter', desc: 'Erreiche Welle 20 im Endlos-Modus.', reward: 20, check: (s) => Object.values(s.maps).some((m) => (m?.endless ?? 0) >= 20) },
  { id: 'endless_40', name: 'Unerschütterlich', desc: 'Erreiche Welle 40 im Endlos-Modus.', reward: 50, check: (s) => Object.values(s.maps).some((m) => (m?.endless ?? 0) >= 40) },
  { id: 'daily', name: 'Pflichtbewusst', desc: 'Schließe einen Tagesauftrag ab.', reward: 10, check: (s) => s.daily.completed >= 1 },
  { id: 'daily_streak', name: 'Eiserne Routine', desc: 'Schließe 3 Tagesaufträge in Folge ab.', reward: 30, check: (s) => s.daily.streak >= 3 },
  { id: 'minimal', name: 'Minimalist', desc: 'Gewinne eine Karte mit höchstens 5 Türmen.', reward: 25, check: (_, r) => !!r && r.won && r.towers <= 5 },
  { id: 'early', name: 'Ungeduldig', desc: 'Rufe in einem Einsatz 6 Wellen vorzeitig.', reward: 10, check: (_, r) => !!r && r.earlyCalls >= 6 },
  { id: 'rich', name: 'Dagobert', desc: 'Besitze 2.500 Gold gleichzeitig.', reward: 10, check: (_, r) => !!r && r.maxGold >= 2500 },
  { id: 'all_towers', name: 'Volles Arsenal', desc: 'Schalte alle Türme frei.', reward: 15, check: (s) => ['glut', 'donner', 'funken', 'moerser'].every((t) => (s.workshop[`unlock_${t}`] ?? 0) > 0) },
  { id: 'master', name: 'Meisterschmied', desc: 'Bringe eine Turm-Meisterschaft auf Stufe 3.', reward: 15, check: (s) => Object.entries(s.workshop).some(([k, v]) => k.startsWith('mastery_') && v >= 3) },
];
