# BOLTWERK – Bastion gegen den Rostschwarm

Ein Tower-Defense-Spiel aus der Vogelperspektive im Dieselpunk-Stil. Der Rostschwarm – verrostete Maschinenkäfer mit magentafarbenem Glühen – rollt über Schrottplätze, Flussdeltas, Giftsümpfe, Gebirgspässe, Schmelzwerke und eine sturmgepeitschte Küste. Du baust Geschütze, verbesserst und spezialisierst sie und kombinierst ihre Schadensarten, um deine Bastionen zu halten.

**Spielen:** https://dennodhn.github.io/Towerdefense2/ – als App installierbar und danach vollständig offline spielbar.

Keine Echtgeldkäufe, keine Werbung, keine Wartezeiten. Jede Belohnung wird erspielt.

---

## Version 2.0 – was neu ist

Version 1.0 bleibt im Branch `release/v1.0` erhalten. Version 2 erweitert sie in drei Phasen. Funktionierende Systeme wurden beibehalten und gezielt ausgebaut.

### Kampf und Inhalte

| Bereich | v1.0 | v2.0 |
| --- | --- | --- |
| Türme | 7 | **11** – neu: Lanze (Laser), Ätzer (Säure/Gift), Hangar (Drohnen), Leitstand (Unterstützung) |
| Spezialisierungen | 14 | **22** |
| Gegner | 10 + 2 Zwischenbosse + 4 Bosse | **13 + 3 Zwischenbosse + 6 Bosse** – neu: Schleicher (getarnt), Störer (Störsender), Gräber (taucht unter), Brutpanzer, Kesselwurm, Sturmfestung |
| Karten | 5 | **7** – neu: Giftmoor (gegabelte Wege, Giftpfützen), Sturmküste (zwei getrennte Fronten mit eigenen Ein- und Ausgängen, Gewitter) |
| Schadensarten | 5 | **6** – neu: Gift |

**Neue Mechaniken**
- **Synergien:** Schadensarten reagieren miteinander.
  - *Thermoschock:* Frost auf brennende Gegner entlädt die Hitze als Bonusschaden.
  - *Verpuffung:* Feuer auf vergiftete Gegner löst eine Explosion im Umkreis aus.
  - *Supraleitung:* Energie trifft unterkühlte Gegner mit +35 % Schaden.
  - *Säurefraß:* Der Ätzer zersetzt Panzerung, davon profitieren alle kinetischen Türme.
- **Bossfähigkeiten mit Vorwarnung:** Jeder Boss hat eigene Spezialangriffe, angekündigt durch einen roten Kreis mit Countdown und Warnton.
  - Rammbock: kurzzeitig doppeltes Tempo
  - Bodenstampfer und Erdbeben: Türme im Umkreis betäubt
  - Hitzewelle, Blitzschlag und Kronen-EMP: legen die wertvollste Turmgruppe lahm
  - Brutschild: Schilde für Boss und Begleiter

  Wer den Boss während der Warnung lange genug betäubt (Funkenturm, Überlader, EMP), **unterbricht den Angriff**. Bosse haben damit ein echtes Gegenspiel statt nur viele Lebenspunkte.
- **Tarnung, Störsender, Untergraben:**
  - Schleicher sind nur aus der Nähe sichtbar; der Leitstand mit Radar enttarnt sie.
  - Störer bremsen die Feuerrate naher Türme.
  - Gräber und der Kesselwurm tauchen unter und sind dann unverwundbar. Gift und Feuer wirken trotzdem weiter.
- **Unterstützungsturm:** Der Leitstand verstärkt Schaden, Feuerrate und Reichweite benachbarter Türme. Mehrere Leitstände addieren sich nicht.
- **Sichtbarer Ausbau:** Türme erhalten mit jeder Stufe Panzerplatten und Warnleuchten. Spezialisierungen haben eigene Silhouetten und Waffen sowie einen farbigen Rand.

**Kampfgefühl**
- Laserstrahlen heizen sich sichtbar auf; der Klang wird dabei lauter.
- Säureblasen, Korrosionsspuren und schwärmende Drohnen.
- Erdbeben, Blitze im Sturm, Rauchspuren bei Sturmangriffen.
- Bossauftritte mit eigenem Stinger: Die Musik wird dafür kurz zurückgenommen.

### Fortschritt und Modi

- **Kommandantenrang (1–50):** Jeder Einsatz bringt Erfahrung, auch eine Niederlage. Jeder Aufstieg zahlt Zahnräder aus und schaltet Titel und Lackierungen frei.
- **Aufträge:** Drei laufende Ziele über alle Modi, zum Beispiel „Zerstöre 50 Panzerkäfer“, „Löse 40 Synergien aus“ oder „Unterbrich 3 Bossangriffe“. Nach jedem Einsatz darfst du einen Auftrag kostenlos tauschen. Aufträge laufen nicht ab.
- **Einsätze-Zentrale** mit drei Bereichen:
  - Tagesauftrag mit Serienbonus
  - Wochenoperation: schwerer, gilt die ganze Woche, 120 Zahnräder
  - Aufträge
- **Neue Modi:**
  - *Rekrut:* leichter Schwierigkeitsgrad für alle Karten. Ein Sieg schaltet die nächste Karte frei, bringt aber nur halbe Belohnung und keine Sterne oder Auszeichnungen.
  - *Bossjagd:* neun Bosse hintereinander, verfügbar nach dem ersten Sieg auf einer Karte.
- Albtraum und Endlos bleiben erhalten.
- **Lackierungen:** Neun rein kosmetische Turmlackierungen, freigeschaltet über Rang, die Auszeichnung „Königsmörder“ oder drei Wochenoperationen.
- **30 Auszeichnungen** (vorher 20).
- **Archiv:**
  - Turmlexikon mit allen Spezialisierungen; bereits genutzte sind abgehakt.
  - Erklärung der Synergien.
  - Statistik mit Rekorden, Rang und erfüllten Aufträgen.
- **Bestzeit und Bossjagd-Fortschritt** pro Karte in der Kartenauswahl.

### Audio
- **Arrangierte generative Musik:**
  - Die Musik wechselt alle 4–8 Takte zwischen Intro, Strophe, Refrain, Breakdown und Steigerung.
  - Schlagzeug-Fills leiten jeden Abschnitt ein.
  - Fünf Akkordfolgen wechseln sich ab.
  - Jede Karte hat ein eigenes Leitmotiv, das sich langsam verändert.
  - Steigerungsteile werden um einen Ganzton höher gespielt.

  Dadurch entsteht keine erkennbare Schleife.
- **Spannung vor Bosswellen:** In der Bauphase vor einem Boss laufen pulsierender Bass, Herzschlag-Kick, Trommelwirbel und ansteigendes Rauschen.
- **Bossmusik:** eigene, phrygisch gefärbte Akkordfolgen, dichteres Schlagzeug, höheres Tempo und ein bläserartiges Leitmotiv.
- **Intensität:** Filter und Hi-Hat-Dichte folgen dem Geschehen – Gegnerzahl, verlorene Integrität und Bosskampf.
- **Neue Effekte:** Laser (Dauerton), Säure, Drohnen, Klaxon-Warnung, Donner, Erdbeben, Synergie, Untergraben, Rammstoß und Schild.

### Technik, Bedienung und Komfort
- **Spielstand exportieren und importieren:** als Datei oder Code (`BOLTWERK1:…`), unter Einstellungen. Der Import wird geprüft, eine Vorschau zeigt Rang und Siege, und die Übernahme muss bestätigt werden.
- **Speicherformat v2:** Alte Spielstände werden automatisch übernommen (Migration, getestet).
- **PWA-Updates:** Ein Update wird nie mitten in der Schlacht eingespielt. Im Menü erscheint „Neue Version – Jetzt aktualisieren“. Installierte Apps suchen stündlich nach Updates.
- **Dynamische Auflösung:** Wenn das Gerät die Bildrate nicht hält, sinkt die interne Auflösung in Stufen bis 60 % und steigt bei Reserven wieder. Eine auf 30 Hz begrenzte Bildrate (Stromsparmodus) wird erkannt und nicht fälschlich herunterskaliert.
- **Partikelbudget:** Bei sehr vielen Gegnern werden kosmetische Partikel automatisch reduziert.
- **Baumenü:** Zwei Ringe für 11 Türme. Die Tasten 1–9 und 0 wählen Türme. Die Bestätigung per zweitem Tippen ist abschaltbar. Der Werte-Vergleich zeigt bei Verbesserungen und Spezialisierungen ▲/▼.
- **Kontext-Tipps:** Jede neue Mechanik wird beim ersten Auftreten einmal erklärt: Vorwarnungen, Synergien, lahmgelegte Türme sowie Tarnung und Störer in den Niederlage-Tipps.
- **Fairness:**
  - Im Albtraum steigt der Lebenspunkte-Bonus über die ersten Wellen an.
  - Tagesauftrag und Wochenoperation nutzen nie dieselbe Karte und nie widersprüchliche Modifikatoren.
  - Im Endlos-Modus kommen die Bosse pro Lauf in eigener Reihenfolge. Ihre Stärke richtet sich nach dem Platz in der Reihenfolge, nicht nach dem Boss. Es gibt keine feste „Wand“ mehr.

---

## Spielmechaniken im Überblick

**Schadensarten**

| Schadensart | Panzerung | Schilde |
| --- | --- | --- |
| Kinetisch | voll wirksam | normal |
| Explosiv | halb wirksam | normal |
| Feuer | ignoriert | ×0,5 |
| Energie | voll wirksam | ×2 |
| Kälte | – | – |
| Gift | ignoriert | ×0,3 |

Kälte verlangsamt.

- **Luft und Boden:** Flammenwerfer, Ätzer und Mörser treffen keine Flieger.
- **Veteranenränge:** Türme steigen durch Schaden bis Rang III auf. Gift- und Brandschaden werden dem Verursacher gutgeschrieben.
- **Zielwahl** pro Turm (Erster, Letzter, Stärkster, Nächster).
- **Wellenvorschau** und vorzeitiges Rufen von Wellen für Bonusgold.

## Steuerung
- **Touch/Maus:** Bauplatz antippen und einen Turm wählen; auf Touch zum Bestätigen ein zweites Mal tippen (abschaltbar). Einen Turm antippen öffnet Verbessern, Spezialisieren, Zielwahl und Verkaufen.
- **Tastatur:**

  | Taste | Aktion |
  | --- | --- |
  | Leertaste | Welle starten |
  | F | Tempo |
  | R | Reichweiten |
  | Q / W / E | Fähigkeiten |
  | 1–9, 0 | Turm im Baumenü |
  | U | Verbessern |
  | S | Verkaufen |
  | Esc | Pause |

## Technik

- **TypeScript + Vite**, keine Laufzeit-Abhängigkeiten. Etwa 85 kB gzip JavaScript, 800 kB Gesamt-Precache inklusive Schriften und Icons.
- **Canvas 2D** mit gecachten, prozedural gezeichneten Sprites. Alle Grafiken werden im Code erzeugt; Lackierungen zeichnen die Sprites neu.
- **Web Audio:** Alle Effekte werden beim Start synthetisiert. Die Musik ist ein arrangierender Sequencer.
- **PWA** über `vite-plugin-pwa` (Workbox, Update auf Nachfrage).
- **Speicherung** in `localStorage`, versioniert (v2) mit Migration. Laufende Einsätze werden in jeder Bauphase gesichert und lassen sich fortsetzen.
- **Deployment:** GitHub Actions prüft Typen, führt alle Tests aus, baut und veröffentlicht nach jedem Push auf `main`.
- **Keine externen Dienste:** kein Server, keine Analyse, keine Werbung.

### Architektur

```
src/
  core/      Zufall, Mathe, Speicherstand (Export/Import/Migration), Fortschritt, Karriere & Aufträge
  data/      Türme, Gegner, Karten & Wellen, Werkstatt, Auszeichnungen, Modifikatoren, Endlos- & Bossjagd-Wellen
  game/      Deterministische Simulation (ohne DOM): Game, Pfade, Konfiguration, Auto-Spieler
  render/    Renderer, Partikel, Sprite-Zeichner für Türme/Gegner, Kartengenerator
  audio/     SFX-Synthese, Audio-Engine (Loops, Ducking), arrangierende Musik
  ui/        HUD, Baumenü, Turm-Panel, Menüs (DOM-basiert)
  app.ts     Zustandsmaschine, Spielschleife, Eingabe, Verbindung Simulation ↔ Darstellung ↔ Audio
tests/       Regeln, Karten, Balance-Simulation, Wirtschaft, Karriere/Speicherstand/Modi
```

Die Simulation läuft mit festem Zeitschritt (60 Hz) und ist vom Rendering getrennt. Sie meldet Ereignisse (`fx`), auf die Renderer, Audio und UI reagieren. Dieselbe Simulation läuft:
- im Browser,
- als Live-Schlacht im Hauptmenü,
- in den Tests, die tausende Spielsekunden ohne Grafik durchrechnen.

### Designentscheidungen in v2
- **Neue Türme mit klarer Rolle:**
  - Lanze: Einzelziel-Dauerschaden, der mit der Zeit steigt – der Bosskiller.
  - Ätzer: Panzerung zersetzen und Gift verteilen.
  - Hangar: Drohnen mit großer Reichweite gegen Flieger und Nachzügler.
  - Leitstand: verstärkt andere Türme statt selbst zu schießen, enttarnt mit Radar.

  Keiner ist überall der beste. `tests/economy.test.ts` hält den Schaden pro Gold aller Türme innerhalb eines Korridors um den Median.
- **Bosse mit Gegenspiel:** Jede Fähigkeit wird angekündigt und lässt sich unterbrechen. Wer betäubt, wird belohnt; wer alles auf eine Stelle konzentriert, riskiert, dass die Gruppe lahmgelegt wird.
- **Gegner, die zum Umdenken zwingen:** Tarnung verlangt Radar oder enge Stellungen. Störer verlangen Reichweite. Gräber verlangen Dauerschaden.
- **Fortschritt ohne Druck:** Aufträge laufen nicht ab, und die Wochenoperation ist ein Zusatz, kein Muss. Rang-Belohnungen sind Zahnräder oder kosmetisch. Es gibt keine Glücksspiel-Mechanik.

## Tests und Qualitätssicherung

`npm test` umfasst 47 Tests, die bei jedem Deploy laufen:

| Testdatei | Prüft |
| --- | --- |
| `game.test.ts` | Regeln: Bauen, Verbessern, Verkaufen; Panzerung, Schilde und Gift; Thermoschock und Verpuffung; Untergraben; Tarnsicht; Leitstand ohne Stapeln; Boss-Unterbrechung und lahmgelegte Türme; Speichern und Fortsetzen; jeder Angriffsturm tötet Gegner |
| `maps.test.ts` | Alle 7 Karten: Bauplätze mit Abstand zur Straße und untereinander, gültige Gegner und Pfade in jeder Welle |
| `balance.test.ts` | Jede Karte mit 6 Bot-Strategien. Mindestens eine sinnvolle Strategie muss gewinnen, alle sinnvollen erreichen das späte Spiel, „nie verbessern“ darf nicht perfekt sein. |
| `economy.test.ts` | Schaden pro Gold aller Türme und Spezialisierungen innerhalb eines Korridors um den Median, damit es keinen dominanten oder nutzlosen Turm gibt |
| `career.test.ts` | Speicherstand-Migration v1 → v2, Export/Import-Roundtrip, Rangaufstieg, Aufträge und Tauschen, Wochenoperation, Bossjagd schaffbar, Rekrut deutlich leichter, Tag/Woche nie auf derselben Karte, keine widersprüchlichen Modifikatoren |

Zusätzlich wurde mit Playwright im Browser geprüft:
- alle Menüs auf Desktop (1280×720) und Smartphone quer (844×390)
- Endbildschirm mit EP und Rang
- Einstellungen mit Export und Import
- alle Modi (Bossjagd, Wochenoperation, Tagesauftrag, Rekrut) live mit Auto-Spieler, ohne Laufzeitfehler
- Offline-Start des Produktions-Builds aus dem Service-Worker-Cache
- Musik in allen Stimmungen ohne Fehler und mit stimmiger Lautstärke-Staffelung (Boss am lautesten)

**Balance-Ergebnis** (Auto-Spieler mit dem Werkstatt-Stand, den man beim Erreichen der Karte typischerweise hat; „WIN n“ = Sieg mit n verbleibender Integrität):

| Karte | Alle Türme | Moderne Mischung | Klassische 7 | Nur 3 Basistürme | Ohne Verbessern |
| --- | --- | --- | --- | --- | --- |
| Schrottfeld | WIN 17 | WIN 20 | WIN 11 | WIN 14 | verloren |
| Rostdelta | verloren @10 | WIN 10 | WIN 6 | verloren | verloren |
| Giftmoor | verloren @12 | WIN 20 | WIN 20 | WIN 20 | verloren |
| Frostpass | WIN 8 | WIN 20 | WIN 10 | WIN 20 | verloren |
| Glutwerk | WIN 10 | WIN 20 | WIN 20 | WIN 10 | verloren |
| Sturmküste | WIN 16 | WIN 20 | verloren @13 | verloren | verloren |
| Zitadelle | verloren @15 | WIN 19 | WIN 14 | verloren | verloren |

Die Zusammensetzung entscheidet: Wer stur alle Türme gleich verteilt, verliert auf manchen Karten. Wer auf Karte und Gegner reagiert, gewinnt.

Weitere Ergebnisse:
- Endlos-Läufe enden je nach Lauf zwischen Welle 25 und 40.
- Albtraum ist mit voll ausgebauter Werkstatt auf fünf von sieben Karten für den Bot schaffbar.

## Leistung

Gemessen in Headless-Chromium mit Software-Rendering (ohne GPU). Echte Geräte rendern deutlich schneller.

| Szenario | Ergebnis |
| --- | --- |
| Spätes Spiel, 14 Türme, 20–35 Gegner (1280×720) | 60 FPS; Rendering ≈ 1 ms und Simulation ≈ 0,03 ms JS-Zeit pro Frame |
| Stresstest, 250 Gegner (1280×720) | Simulation 0,1 ms pro Schritt; Bildrate durch Software-Raster begrenzt (≈ 33 FPS) |
| Stresstest, 250 Gegner, Tablet-Auflösung mit DPR 2 | ohne dynamische Auflösung 12 FPS, mit dynamischer Auflösung 34 FPS |
| Smartphone quer 844×390 (Messung aus v1) | 61 FPS |

## Bekannte Grenzen
- Gemessen wurde nur mit Software-Rendering und Viewport-Emulation. Ein Test auf echter iOS- oder Android-Hardware steht noch aus.
- Die Musik wird synthetisiert. Sie klingt bewusst nach Werkstatt und Synthesizer, nicht nach Orchester.
- Den Albtraum auf Sturmküste und Zitadelle gewinnt der Auto-Spieler nicht, weil er Tarnung nicht gezielt mit dem Leitstand kontert. Für Menschen ist das die härteste Stufe des Spiels.
- Das Spiel ist auf Querformat ausgelegt. Im Hochformat bittet es, das Gerät zu drehen.
- Spielstände liegen nur lokal. Zum Gerätewechsel gibt es Export und Import, aber bewusst keine Cloud-Synchronisation.
- Git-Tags werden über den Proxy der Entwicklungsumgebung nicht übertragen. Die Sicherung von v1 liegt deshalb im Branch `release/v1.0`.

## Entwicklung

```bash
npm install
npm run dev      # Entwicklungsserver
npm test         # Regeln, Karten, Balance, Wirtschaft, Karriere
npm run build    # Produktions-Build nach dist/
npm run icons    # App-Icons neu rendern (benötigt laufenden Dev-Server + Playwright)
```

Einzelne Karten lassen sich wellenweise analysieren, zum Beispiel mit `MAP=4 MIX=c npx vitest run tests/debug.test.ts`. Der Test zeigt pro Welle durchgebrochene Gegner und die verbleibenden Boss-Lebenspunkte.

### GitHub Pages
Der Workflow `.github/workflows/deploy.yml` veröffentlicht über GitHub Pages (Actions-Artefakt) und zusätzlich in den Branch `gh-pages`.

## Lizenzen
Schriften: Bungee (David Jonathan Ross) und Chakra Petch (Cadson Demak), beide unter der SIL Open Font License 1.1.
