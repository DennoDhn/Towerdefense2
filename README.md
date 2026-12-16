# BOLTWERK – Bastion gegen den Rostschwarm

Ein Tower-Defense-Spiel aus der Vogelperspektive im Dieselpunk-Stil. Der Rostschwarm – verrostete, magentafarben glühende Maschinenkäfer – rollt über Schrottplätze, Flussdeltas, Gebirgspässe und Schmelzwerke heran. Du baust, verbesserst und spezialisierst Geschütze, um deine Bastionen zu halten.

**Spielen:** https://dennodhn.github.io/Towerdefense2/ (installierbar als App, danach vollständig offline spielbar)

## Inhalte

| Bereich | Umfang |
| --- | --- |
| Türme | 7 Türme (Bolzer, Rattler-Minigun, Frostkessel, Glutschlund-Flammenwerfer, Donnerkeil-Raketenwerfer, Funkenturm, Mörser) mit je 3 Stufen und 2 Spezialisierungen (14 Spezialisierungen) |
| Gegner | 10 Gegnertypen + 2 Zwischenbosse + 4 Endbosse mit Phasen, Schilden und Brut |
| Karten | 5 Karten mit 10–15 Wellen, eigenen Themen, Wetter und Musik |
| Modi | Feldzug, Albtraum, Endlos, täglicher Auftrag mit Modifikatoren und Serienbonus |
| Fortschritt | Zahnräder als Meta-Währung, Werkstatt (Turm-Freischaltungen, Meisterschaften, Basis-Upgrades, Fähigkeiten), 20 Auszeichnungen, Gegner-Archiv, Statistik |
| Fähigkeiten | Luftschlag, EMP-Welle, Stahlsperre |

### Spielmechaniken mit Tiefe
- **Schadensarten:** Kinetisch (durch Panzerung reduziert), Explosiv (halbe Panzerung), Feuer (ignoriert Panzerung, schwach gegen Schilde), Energie (doppelt gegen Schilde), Kälte.
- **Luft und Boden:** Flammenwerfer und Mörser treffen keine Flieger.
- **Veteranenränge:** Türme sammeln Erfahrung durch Schaden und steigen bis Rang III auf (+Schaden, +Reichweite).
- **Zielwahl** pro Turm (Erster, Letzter, Stärkster, Nächster).
- **Wellenvorschau** und vorzeitiges Rufen von Wellen für Bonusgold.
- **Synergien:** Kälteschock macht verlangsamte Gegner spröde (+30 % Schaden), Panzerbrecher halbiert Panzerung, Napalm hinterlässt brennenden Boden.

## Steuerung
- **Touch/Maus:** Bauplatz antippen → Turm wählen (auf Touch: zweimal tippen zum Bestätigen). Turm antippen → Verbessern, Spezialisieren, Zielwahl, Verkaufen.
- **Tastatur:** Leertaste Welle starten · F Tempo · R Reichweiten · Q/W/E Fähigkeiten · 1–7 Turm im Baumenü · U Verbessern · S Verkaufen · Esc Pause.

## Technik

- **TypeScript + Vite**, keine Laufzeit-Abhängigkeiten, ca. 65 kB gzip JavaScript.
- **Canvas 2D** mit gecachten, prozedural gezeichneten Sprites. Alle Grafiken (Türme, Gegner, Karten, Icons) werden im Code erzeugt.
- **Web Audio:** Alle Soundeffekte werden beim Start synthetisiert. Die Musik ist ein generativer Sequencer, dessen Ebenen auf Bauphase, Welle und Boss reagieren.
- **PWA** über `vite-plugin-pwa` (Workbox): Alles wird vorab gecacht und ist danach offline spielbar. Das Spiel ist als App installierbar (iOS, Android, Desktop).
- **Speicherung** in `localStorage`, versioniert und mit Defaults zusammengeführt. Laufende Einsätze werden zu Beginn jeder Bauphase gesichert und lassen sich fortsetzen.
- **Deployment:** GitHub Actions testet, baut und veröffentlicht nach jedem Push auf `main` in den Branch `gh-pages`.

### Architektur

```
src/
  core/      Zufallsgenerator, Mathe, Speicherstand, Fortschritt/Belohnungen
  data/      Türme, Gegner, Karten & Wellen, Werkstatt, Auszeichnungen, Modifikatoren, Endloswellen
  game/      Deterministische Simulation (ohne DOM): Game, Pfade, Konfiguration, Auto-Spieler
  render/    Renderer, Partikel, Sprite-Zeichner für Türme/Gegner, Kartengenerator
  audio/     SFX-Synthese, Audio-Engine, generative Musik
  ui/        HUD, Baumenü, Turm-Panel, Menüs (DOM-basiert)
  app.ts     Zustandsmaschine, Spielschleife, Eingabe, Verbindung von Simulation ↔ Darstellung ↔ Audio
tests/       Regeln, Kartenvalidierung, automatisierte Balance-Simulation
```

Die Simulation läuft mit festem Zeitschritt (60 Hz) und ist komplett vom Rendering getrennt. Sie meldet Ereignisse (`fx`), auf die Renderer, Audio und UI reagieren. Dadurch kann dieselbe Simulation:
- im Browser gespielt werden,
- im Hauptmenü als Live-Schlacht im Hintergrund laufen (Auto-Spieler),
- in den Tests tausende Spielsekunden ohne Grafik durchrechnen.

### Wichtige Entscheidungen
- **Feste Bauplätze statt freier Platzierung:** besser für Touch-Bedienung und gezieltes Karten-Design. Bauplätze in Kurven decken mehrere Wegabschnitte ab und sind dadurch strategisch wertvoll.
- **Prozedurale Assets:** keine Lizenzprobleme, winzige Downloadgröße, und alles ist sofort offline verfügbar. Der Stil bleibt dadurch über alle Elemente einheitlich.
- **Automatisiertes Balancing:** `tests/balance.test.ts` spielt jede Karte mit verschiedenen Strategien. Ein kompetenter Spieler muss jede Karte gewinnen können, reines Bauen ohne Verbessern darf nicht reichen. Diese Tests laufen bei jedem Deploy.
- **Keine Wartezeiten, keine Echtgeld-Käufe:** Jeder Fortschritt wird erspielt. Wellen startest du selbst, und vorzeitiges Rufen wird belohnt.

## Entwicklung

```bash
npm install
npm run dev      # Entwicklungsserver
npm test         # Regeln, Karten & Balance-Simulation
npm run build    # Produktions-Build nach dist/
npm run icons    # App-Icons neu rendern (benötigt laufenden Dev-Server + Playwright)
```

### GitHub Pages
Der Workflow `.github/workflows/deploy.yml` veröffentlicht nach `gh-pages`. Falls Pages im Repository noch nicht aktiv ist: **Settings → Pages → Source: „Deploy from a branch“ → Branch `gh-pages` / root**.

## Lizenzen
Schriften: Bungee (David Jonathan Ross) und Chakra Petch (Cadson Demak), beide unter der SIL Open Font License 1.1.
