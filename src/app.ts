import { ENEMIES } from './data/enemies';
import { Game, DT, PAD_RADIUS } from './game/game';
import type { FxEvent } from './game/types';
import { AutoPlayer, ALL_MIX } from './game/autoplay';
import type { GameConfig, GameMode } from './game/config';
import { MAPS, mapById } from './data/maps';
import { NO_MODS, type Modifiers } from './data/types';
import { NIGHTMARE, ENDLESS, RECRUIT, BOSSRUSH, dailyChallenge, weeklyChallenge } from './data/modifiers';
import { bossRushWaves } from './data/bossrush';
import { ensureContracts, PAINTS, paintUnlocked } from './core/career';
import { setPaint } from './render/towerArt';
import { clearIconCache } from './ui/hud';
import { metaFromWorkshop } from './data/workshop';
import { Renderer, type UiOverlay } from './render/renderer';
import { audio } from './audio/audio';
import { loadSave, writeSave, requestPersistence, type SaveData } from './core/save';
import { applyRun, resultFromGame, checkAchievements, type Reward } from './core/progress';
import { Hud } from './ui/hud';
import { Menus } from './ui/menus';
import { dist2 } from './core/math';

export interface RunOptions {
  mapIdx: number;
  mode: GameMode;
  dailyKey?: string;
  weeklyKey?: string;
}

/** Top level controller: owns save data, renderer, audio and the current game. */
export class App {
  save: SaveData;
  renderer: Renderer;
  game: Game | null = null;
  private bot: AutoPlayer | null = null;
  attract = true;
  speed = 1;
  paused = false;
  hud: Hud | null = null;
  menus: Menus;
  readonly ui: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  run: RunOptions | null = null;
  maxGold = 0;
  overlay: UiOverlay = { selectedPad: -1, hoverPad: -1, preview: null, ability: null, showRange: false };
  private acc = 0;
  private last = performance.now();
  private attractIdx = 0;
  private attractTimer = 0;
  private ended = false;
  private playTimeAcc = 0;

  constructor() {
    this.canvas = document.getElementById('game') as HTMLCanvasElement;
    this.ui = document.getElementById('ui')!;
    this.save = loadSave();
    ensureContracts(this.save);
    this.renderer = new Renderer(this.canvas);
    this.applySettings();
    this.menus = new Menus(this);
    window.addEventListener('resize', () => this.renderer.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.renderer.resize(), 200));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (this.game && !this.attract && !this.ended) this.setPaused(true);
        writeSave(this.save, true);
      }
    });
    // unlock audio on first interaction
    const unlock = () => {
      audio.unlock();
      audio.setVolumes(this.save.settings.sfx, this.save.settings.music);
      this.updateMusic(true);
      requestPersistence();
    };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
    this.bindInput();
    this.startAttract();
    this.menus.show('title');
    requestAnimationFrame((t) => this.loop(t));
  }

  applySettings() {
    const s = this.save.settings;
    const paint = PAINTS.find((p) => p.id === s.paint && paintUnlocked(this.save, p)) ?? PAINTS[0];
    if (setPaint(paint)) { this.renderer.sprites.clear(); clearIconCache(); }
    this.renderer.settings.shake = s.shake;
    this.renderer.settings.dmgNumbers = s.dmgNumbers;
    const q = this.renderer.settings.quality;
    this.renderer.settings.quality = s.quality;
    if (q !== s.quality) this.renderer.resize();
    this.overlay.showRange = s.showRanges;
    audio.setVolumes(s.sfx, s.music);
  }

  persist(immediate = false) {
    writeSave(this.save, immediate);
  }

  // ───────────────────────── attract mode (menu background) ─────────────────────────

  startAttract() {
    this.attract = true;
    this.ended = false;
    const unlocked = MAPS.filter((_, i) => i === 0 || (this.save.maps[MAPS[i - 1].id]?.stars ?? 0) > 0);
    const map = unlocked[this.attractIdx++ % unlocked.length];
    const meta = metaFromWorkshop({});
    meta.unlocked = ['bolzer', 'rattler', 'frost', 'glut', 'donner', 'funken', 'moerser'];
    meta.abilities = { airstrike: 0, emp: 0, barricade: 0 };
    const g = new Game({ map, mode: 'endless', mods: { ...NO_MODS, hpMult: 0.8 }, meta, seed: Math.floor(Math.random() * 1e6) });
    g.gold = 900;
    this.bot = new AutoPlayer(g, { upgrades: true, mix: ALL_MIX });
    // fast-forward a little so the scene is lively immediately
    for (let i = 0; i < 60 * 25; i++) {
      this.bot.step();
      g.update(DT);
      g.fx.length = 0;
    }
    this.game = g;
    this.renderer.setGame(g);
    this.speed = 1;
    this.paused = false;
    this.attractTimer = 0;
    this.hud?.destroy();
    this.hud = null;
    this.updateMusic(true);
  }

  // ───────────────────────── runs ─────────────────────────

  configFor(o: RunOptions): GameConfig {
    let mods: Modifiers = NO_MODS;
    let seed = Math.floor(Math.random() * 1e9);
    let map = MAPS[o.mapIdx];
    if (o.mode === 'nightmare') mods = NIGHTMARE;
    if (o.mode === 'endless') mods = ENDLESS;
    if (o.mode === 'recruit') mods = RECRUIT;
    if (o.mode === 'bossrush') {
      mods = BOSSRUSH;
      map = { ...map, waves: bossRushWaves(map) };
    }
    if (o.mode === 'weekly' && o.weeklyKey) {
      const d = weeklyChallenge(o.weeklyKey, MAPS.length);
      mods = d.mods;
      seed = d.seed;
      map = MAPS[d.mapIdx];
    }
    if (o.mode === 'daily' && o.dailyKey) {
      const d = dailyChallenge(o.dailyKey, MAPS.length);
      mods = d.mods;
      seed = d.seed;
      map = MAPS[d.mapIdx];
    }
    return { map, mode: o.mode, mods, meta: metaFromWorkshop(this.save.workshop), seed };
  }

  startRun(o: RunOptions) {
    const cfg = this.configFor(o);
    this.run = { ...o, mapIdx: MAPS.findIndex((m) => m.id === cfg.map.id) };
    this.beginGame(new Game(cfg, this.save.seen));
    this.save.run = null;
    this.persist();
  }

  resumeRun() {
    const snap = this.save.run;
    if (!snap) return;
    const mapIdx = MAPS.findIndex((m) => m.id === snap.mapId);
    if (mapIdx < 0) { this.save.run = null; return; }
    const o: RunOptions = { mapIdx, mode: snap.mode as GameMode, dailyKey: snap.dailyKey, weeklyKey: snap.weeklyKey };
    const cfg = this.configFor(o);
    cfg.seed = snap.seed;
    const g = new Game(cfg, this.save.seen);
    g.restore(snap);
    this.run = o;
    this.beginGame(g);
  }

  private beginGame(g: Game) {
    this.attract = false;
    this.bot = null;
    this.ended = false;
    this.game = g;
    this.maxGold = g.gold;
    this.speed = 1;
    this.paused = false;
    this.acc = 0;
    this.renderer.setGame(g);
    this.menus.hide();
    this.hud?.destroy();
    this.hud = new Hud(this, g);
    this.overlay.selectedPad = -1;
    this.overlay.preview = null;
    this.overlay.ability = null;
    audio.music?.setTheme(g.cfg.map.music.root, g.cfg.map.music.tempo, 'battle');
    this.updateMusic(true);
    this.save.stats.runs; // touched for clarity
  }

  restartRun() {
    if (!this.run) return;
    this.startRun(this.run);
  }

  quitToMenu(keepRun: boolean) {
    if (!keepRun) this.save.run = null;
    this.persist(true);
    this.run = null;
    this.startAttract();
    this.menus.show('title');
  }

  setPaused(p: boolean) {
    this.paused = p;
    if (p) this.hud?.showPause();
  }

  cycleSpeed() {
    this.speed = this.speed >= 3 ? 1 : this.speed + 1;
  }

  // ───────────────────────── frame loop ─────────────────────────

  private loop(now: number) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    if (this.game && !document.hidden) this.renderer.monitor(now - this.last);
    this.last = now;
    const g = this.game;
    if (g) {
      if (!this.paused) {
        this.acc += dt * this.speed;
        let steps = 0;
        const maxSteps = this.speed * 4;
        while (this.acc >= DT && steps < maxSteps) {
          if (this.bot) this.bot.step(DT);
          g.update(DT);
          this.acc -= DT;
          steps++;
          this.processFx(g);
        }
        if (steps >= maxSteps) this.acc = 0;
        if (!this.attract) {
          this.playTimeAcc += dt;
          if (g.gold > this.maxGold) this.maxGold = g.gold;
        }
      }
      if (this.attract) {
        this.attractTimer += dt;
        if (g.phase === 'defeat' || this.attractTimer > 150) this.startAttract();
      }
      this.renderer.frame(this.paused ? 0 : dt, this.overlay);
      this.hud?.update(dt);
      if (!this.attract) this.updateMusic(false);
      // flame loop
      let flames = 0, lasers = 0;
      if (!this.attract && !this.paused) for (const t of g.towers) {
        if (!t || !t.firing) continue;
        if (t.def.kind === 'flame') flames++;
        else if (t.def.kind === 'laser') lasers += 0.6 + (t.heat[0] ?? 0) * 0.6;
      }
      audio.setLoop('flame', Math.min(1, flames * 0.45));
      audio.setLoop('laser', Math.min(1, lasers * 0.4));
    }
    if (this.playTimeAcc > 5) {
      this.save.stats.playTime += this.playTimeAcc;
      this.playTimeAcc = 0;
    }
    requestAnimationFrame((t) => this.loop(t));
  }

  updateMusic(force: boolean) {
    const m = audio.music;
    if (!m || !audio.ctx) return;
    const g = this.game;
    if (this.attract || !g) {
      if (force || m.style !== 'menu') {
        m.setTheme(46, 84, 'menu');
        m.setMood('menu');
      }
    } else {
      if (m.style !== 'battle') m.setTheme(g.cfg.map.music.root, g.cfg.map.music.tempo, 'battle');
      const bossAlive = g.boss && g.boss.alive && !g.boss.def.miniboss;
      const over = g.phase === 'victory' || g.phase === 'defeat';
      // the calm before a boss wave builds tension instead of the usual build theme
      const bossNext = g.phase === 'build' && g.wave < g.totalWaves && g.waveDef(g.wave).groups.some((gr) => ENEMIES[gr.e].boss && !ENEMIES[gr.e].miniboss);
      m.setMood(over ? 'build' : bossAlive ? 'boss' : g.phase === 'wave' ? 'wave' : bossNext ? 'tension' : 'build');
      const threat = Math.min(1, g.enemies.length / 40) * 0.6 + (1 - g.lives / g.maxLives) * 0.4 + (bossAlive ? 0.3 : 0);
      m.setIntensity(over ? 0 : threat);
    }
    m.start();
  }

  private processFx(g: Game) {
    if (!g.fx.length) return;
    const quiet = this.attract;
    for (const ev of g.fx) {
      this.renderer.handleFx(ev);
      if (!quiet) {
        this.sound(ev);
        this.hud?.onFx(ev);
        this.gameEvent(ev, g);
      }
    }
    g.fx.length = 0;
  }

  private pan(x: number) {
    return (x / 1600 - 0.5) * 1.2;
  }

  private sound(ev: FxEvent) {
    switch (ev.t) {
      case 'shot': {
        const t = ev.tower;
        const pan = this.pan(t.x);
        if (t.def.kind === 'gun') audio.play(t.level === 3 ? (t.spec === 0 ? 'sniper' : 'twin') : 'gun', { pan, vol: 0.55 });
        else if (t.def.kind === 'minigun') audio.play('mg', { pan, vol: 0.4, pitch: t.level === 3 && t.spec === 0 ? 1.2 : 1 });
        else if (t.def.kind === 'tesla') audio.play('zap', { pan, vol: 0.5, pitch: t.level === 3 && t.spec === 1 ? 0.8 : 1 });
        else if (t.def.kind === 'drone') audio.play('drone', { pan: this.pan(ev.x), vol: 0.3, pitch: 0.9 + Math.random() * 0.25 });
        break;
      }
      case 'telegraph':
        audio.play('warn', { vol: 0.55 });
        if (ev.tg.kind === 'charge') audio.play('charge', { pan: this.pan(ev.tg.x), vol: 0.6 });
        break;
      case 'bossability':
        if (ev.kind === 'disable') { audio.play('thunder', { pan: this.pan(ev.x), vol: 0.9 }); audio.duck(0.4, 1.2); }
        else if (ev.kind === 'quake') { audio.play('quake', { pan: this.pan(ev.x), vol: 1 }); audio.duck(0.4, 1.2); }
        else if (ev.kind === 'ward') audio.play('ward', { pan: this.pan(ev.x), vol: 0.6 });
        break;
      case 'synergy': audio.play('synergy', { pan: this.pan(ev.x), vol: 0.35, pitch: ev.name === 'Unterbrochen!' ? 0.7 : 1 }); break;
      case 'burrow': audio.play('burrow', { pan: this.pan(ev.e.x), vol: ev.e.def.boss ? 0.9 : 0.4, pitch: ev.e.def.boss ? 0.6 : 1 }); break;
      case 'splat': audio.play('splat', { pan: this.pan(ev.x), vol: 0.35 }); break;
      case 'launch':
        if (ev.kind === 'acid') { audio.play('acid', { pan: this.pan(ev.x), vol: 0.5, pitch: 0.9 + Math.random() * 0.2 }); break; }
        audio.play(ev.kind === 'mortar' ? 'mortar' : 'rocket', { pan: this.pan(ev.x), vol: ev.kind === 'heavy' ? 0.8 : 0.5, pitch: ev.kind === 'heavy' ? 0.75 : 1 });
        break;
      case 'explode':
        audio.play(ev.big ? 'bigboom' : 'boom', { pan: this.pan(ev.x), vol: Math.min(1, 0.35 + ev.r / 160) });
        break;
      case 'pulse': audio.play('frost', { pan: this.pan(ev.x), vol: 0.45, pitch: ev.freeze ? 0.8 : 1 }); break;
      case 'hit': if (ev.kind === 'bullet') audio.play('hit', { pan: this.pan(ev.x), vol: 0.35 }); break;
      case 'death': audio.play(ev.e.def.boss ? 'deathbig' : 'death', { pan: this.pan(ev.e.x), vol: ev.e.def.boss ? 1 : 0.45, pitch: 1.3 - Math.min(0.6, ev.e.def.size / 50) }); break;
      case 'gold': if (ev.n >= 5) audio.play('coin', { vol: 0.25 }); break;
      case 'build': audio.play('build', { pan: this.pan(ev.x) }); break;
      case 'upgrade': audio.play('upgrade', { pan: this.pan(ev.x) }); break;
      case 'sell': audio.play('sell'); break;
      case 'leak': audio.play('leak', { vol: 0.7 }); break;
      case 'wave': audio.play('wave', { vol: 0.6 }); break;
      case 'waveclear': audio.play('waveclear', { vol: 0.6 }); break;
      case 'boss':
        audio.play('boss', { vol: ev.e.def.miniboss ? 0.6 : 0.9, pitch: ev.e.def.miniboss ? 1.25 : 1 });
        if (!ev.e.def.miniboss) { audio.play('stinger', { vol: 0.8 }); audio.duck(0.25, 2.5); }
        break;
      case 'phase': audio.play('boss', { vol: 0.8, pitch: 1.15 }); break;
      case 'shieldbreak': audio.play('shield', { pan: this.pan(ev.e.x), vol: 0.5 }); break;
      case 'ability':
        if (ev.id === 'emp') audio.play('emp');
        else if (ev.id === 'airstrike') audio.play('whistle', { vol: 0.6 });
        else audio.play('build', { pitch: 0.7 });
        break;
      case 'rank': audio.play('rank', { vol: 0.6 }); break;
      case 'victory': audio.play('victory'); break;
      case 'defeat': audio.play('defeat'); break;
    }
  }

  private gameEvent(ev: FxEvent, g: Game) {
    if (ev.t === 'newenemy') {
      if (!this.save.seen.includes(ev.id)) {
        this.save.seen.push(ev.id);
        this.persist();
      }
    } else if (ev.t === 'waveclear') {
      if (g.phase === 'build' && this.run) {
        this.save.run = { ...g.snapshot(), dailyKey: this.run.dailyKey, weeklyKey: this.run.weeklyKey };
        this.persist();
      }
    } else if (ev.t === 'victory' || ev.t === 'defeat') {
      this.finishRun(g);
    }
  }

  private finishRun(g: Game) {
    if (this.ended || !this.run) return;
    this.ended = true;
    const r = resultFromGame(g, this.maxGold, this.run.dailyKey, this.run.weeklyKey);
    const reward: Reward = applyRun(this.save, r, g, g.cfg.map.tier);
    this.save.run = null;
    this.persist(true);
    setTimeout(() => this.hud?.showEnd(r, reward), r.won ? 1600 : 1200);
  }

  /** workshop purchases can unlock achievements too */
  afterPurchase() {
    const got = checkAchievements(this.save, null);
    for (const a of got) {
      this.save.cogs += a.reward;
      this.save.cogsEarned += a.reward;
    }
    this.persist();
    return got;
  }

  // ───────────────────────── input ─────────────────────────

  private bindInput() {
    const c = this.canvas;
    let down: { x: number; y: number; id: number } | null = null;
    c.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    c.addEventListener('pointermove', (e) => {
      if (this.attract || !this.game || !this.hud) return;
      const w = this.renderer.screenToWorld(e.clientX, e.clientY);
      if (e.pointerType === 'mouse') {
        this.overlay.hoverPad = this.padAt(w.x, w.y);
        this.hud.onPointerMove(w.x, w.y);
      }
    });
    c.addEventListener('pointerup', (e) => {
      if (!down || down.id !== e.pointerId) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 16;
      down = null;
      if (moved || this.attract || !this.hud) return;
      const w = this.renderer.screenToWorld(e.clientX, e.clientY);
      this.hud.onWorldTap(w.x, w.y, e.pointerType);
    });
    c.addEventListener('pointerleave', () => (this.overlay.hoverPad = -1));
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (this.hud && !this.attract) this.hud.onKey(e);
      else if (e.key === 'Escape') this.menus.back();
    });
  }

  padAt(x: number, y: number): number {
    const g = this.game;
    if (!g) return -1;
    let best = -1, bd = (PAD_RADIUS * 1.25) ** 2;
    g.cfg.map.pads.forEach((p, i) => {
      const d = dist2(x, y, p.x, p.y);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }

  mapIndex(id: string) {
    return MAPS.indexOf(mapById(id));
  }
}
