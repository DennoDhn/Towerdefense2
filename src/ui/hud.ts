import type { App } from '../app';
import type { Game } from '../game/game';
import type { AbilityId, FxEvent, Tower } from '../game/types';
import { ABILITIES } from '../game/config';
import { TOWERS, TOWER_ORDER } from '../data/towers';
import { ENEMIES } from '../data/enemies';
import type { TargetMode, TowerId, TowerStats } from '../data/types';
import type { Reward, RunResult } from '../core/progress';
import { MAPS } from '../data/maps';
import { towerIcon, enemyIcon } from '../render/renderer';
import { audio } from '../audio/audio';
import { h, svgEl, onTap, clear } from './dom';
import { ICONS } from './icons';
import { formatNum } from '../core/math';
import { MAX_LEVEL, levelXp, rankTitle } from '../core/career';

const iconCache = new Map<string, string>();
export function tIcon(type: TowerId, level = 0, spec = -1): string {
  const k = `${type}:${level}:${spec}`;
  if (!iconCache.has(k)) iconCache.set(k, towerIcon(type, level, spec));
  return iconCache.get(k)!;
}
export function clearIconCache() {
  for (const k of [...iconCache.keys()]) if (!k.startsWith('e:')) iconCache.delete(k);
}
export function eIcon(type: keyof typeof ENEMIES): string {
  const k = 'e:' + type;
  if (!iconCache.has(k)) iconCache.set(k, enemyIcon(type as never));
  return iconCache.get(k)!;
}

const MODE_LABEL: Record<TargetMode, string> = { first: 'Erster', last: 'Letzter', strong: 'Stärkster', close: 'Nächster' };
const ABILITY_KEYS: Record<AbilityId, string> = { airstrike: 'Q', emp: 'W', barricade: 'E' };
const ABILITY_RADIUS: Record<AbilityId, number> = { airstrike: 95, emp: 150, barricade: 36 };

function statLine(s: TowerStats, prev?: TowerStats, air?: boolean): HTMLElement {
  const row = h('div', { class: 'stat-row' });
  const add = (label: string, v: number, pv: number | undefined, fmt = (n: number) => String(Math.round(n * 10) / 10)) => {
    const up = pv !== undefined && v > pv + 1e-6;
    const down = pv !== undefined && v < pv - 1e-6;
    row.append(h('span', null, label + ' ', h('b', { class: up ? 'up' : down ? 'down' : '' }, fmt(v) + (up ? ' ▲' : down ? ' ▼' : ''))));
  };
  const pct = (n: number) => `+${Math.round(n * 100)}%`;
  if (s.auraDmg !== undefined) {
    add('Radius', s.range, prev?.range, (n) => String(Math.round(n)));
    add('Schaden', s.auraDmg, prev?.auraDmg, pct);
    if (s.auraRate) add('Feuerrate', s.auraRate, prev?.auraRate, pct);
    if (s.auraRange) add('Reichweite', s.auraRange, prev?.auraRange, pct);
    if (s.mark) add('Markierung', s.mark, prev?.mark, pct);
    row.append(h('span', null, 'Deckt ', h('b', null, 'Tarnung auf')));
    return row;
  }
  if (s.ramp) {
    add('Strahl', s.dmg, prev?.dmg, (n) => `${Math.round(n)}/s`);
    add('Aufheizen', s.ramp, prev?.ramp, (n) => `×${Math.round(n * 10) / 10}`);
    if (s.beams) add('Strahlen', s.beams, prev?.beams);
  } else if (s.drones) {
    add('Drohnen', s.drones, prev?.drones);
    add('Schaden', s.dmg, prev?.dmg);
    add('Rate', s.rate, prev?.rate, (n) => `${Math.round(n * 10) / 10}/s`);
  } else {
    add('Schaden', s.dmg, prev?.dmg);
    add('Rate', s.rate, prev?.rate, (n) => `${Math.round(n * 10) / 10}/s`);
  }
  add('Reichweite', s.range, prev?.range, (n) => String(Math.round(n)));
  if (s.poisonDps) add('Gift', s.poisonDps, prev?.poisonDps, (n) => `${Math.round(n)}/s`);
  if (s.corrodeMax) add('Zersetzung', s.corrodeMax, prev?.corrodeMax, (n) => `−${Math.round(n * 10) / 10}`);
  if (s.splash) add('Fläche', s.splash, prev?.splash, (n) => String(Math.round(n)));
  if (s.chains) add('Sprünge', s.chains, prev?.chains);
  if (s.slow) add('Bremse', s.slow * 100, prev?.slow !== undefined ? prev.slow * 100 : undefined, (n) => `${Math.round(n)}%`);
  if (s.burnDps) add('Brand', s.burnDps, prev?.burnDps, (n) => `${Math.round(n)}/s`);
  if (air !== undefined) row.append(h('span', null, 'Ziele ', h('b', null, air ? 'Boden + Luft' : 'nur Boden')));
  return row;
}

/** In-game interface: HUD, build menu, tower panel, banners, pause and end screens. */
export class Hud {
  private root: HTMLElement;
  private goldEl!: HTMLElement;
  private livesEl!: HTMLElement;
  private waveEl!: HTMLElement;
  private previewEl!: HTMLElement;
  private bossEl!: HTMLElement;
  private waveBtn!: HTMLButtonElement;
  private speedBtn!: HTMLElement;
  private abilityEls = new Map<AbilityId, HTMLElement>();
  private radial: HTMLElement | null = null;
  private tip: HTMLElement | null = null;
  private panel: HTMLElement | null = null;
  private panelTower: Tower | null = null;
  private pendingBuild: TowerId | null = null;
  private pendingSpec = -1;
  private sellArmed = false;
  private armed: AbilityId | null = null;
  private abilityHint: HTMLElement | null = null;
  private last = { gold: -1, lives: -1, wave: -1, phase: '', spawning: false, boss: '', bossHp: -1, prev: '', count: -1 };
  private hintEl: HTMLElement | null = null;
  private tutorialStep = -1;
  private modal: HTMLElement | null = null;
  private toastQueue: HTMLElement[] = [];
  private toastActive = false;

  constructor(private app: App, private g: Game) {
    this.root = h('div', { id: 'hud' });
    app.ui.append(this.root);
    this.build();
    if (!app.save.tutorial && g.cfg.map.id === 'scrap' && g.cfg.mode === 'campaign' && g.wave === 0) this.tutorialStep = 0;
    const MODE_LABEL: Partial<Record<string, string>> = { nightmare: 'Albtraum', endless: 'Endlos-Modus', daily: 'Tagesauftrag', weekly: 'Wochenoperation', recruit: 'Rekrut', bossrush: 'Bossjagd' };
    this.banner(g.cfg.map.name, MODE_LABEL[g.cfg.mode] ?? g.cfg.map.subtitle);
    if (g.cfg.mods.label.length && g.cfg.mode !== 'campaign') {
      setTimeout(() => this.toast(h('div', null, h('h4', null, g.cfg.mode === 'daily' || g.cfg.mode === 'weekly' ? 'Bedingungen' : MODE_LABEL[g.cfg.mode] ?? ''), ...g.cfg.mods.label.map((l) => h('p', null, '• ' + l))), 8000), 1500);
    }
  }

  destroy() {
    this.root.remove();
  }

  private build() {
    const g = this.g;
    const top = h('div', { class: 'hud-top' });
    this.livesEl = h('span', null, '20');
    this.goldEl = h('span', null, '0');
    const lives = h('div', { class: 'hud-chip chip-lives', title: 'Basis-Integrität' }, svgEl(ICONS.heart), this.livesEl);
    const gold = h('div', { class: 'hud-chip chip-gold', title: 'Gold' }, svgEl(ICONS.gold), this.goldEl);
    const left = h('div', { class: 'hud-left' }, lives, gold);
    this.waveEl = h('div', { class: 'hud-chip wave-chip' }, 'Welle');
    this.previewEl = h('div', { class: 'preview' });
    this.bossEl = h('div', { class: 'bossbar', style: 'display:none' });
    const center = h('div', { class: 'hud-center' }, this.waveEl, this.previewEl, this.bossEl);
    this.speedBtn = h('button', { class: 'icon-btn', title: 'Geschwindigkeit (F)' }, '1×');
    onTap(this.speedBtn, () => { this.app.cycleSpeed(); this.speedBtn.textContent = this.app.speed + '×'; this.speedBtn.classList.toggle('on', this.app.speed > 1); audio.play('click'); });
    const rangeBtn = h('button', { class: 'icon-btn' + (this.app.overlay.showRange ? ' on' : ''), title: 'Alle Reichweiten (R)' }, svgEl(ICONS.range));
    onTap(rangeBtn, () => { this.toggleRanges(); rangeBtn.classList.toggle('on', this.app.overlay.showRange); });
    const pauseBtn = h('button', { class: 'icon-btn', title: 'Pause (Esc)' }, svgEl(ICONS.pause));
    onTap(pauseBtn, () => { audio.play('click'); this.app.setPaused(true); });
    const right = h('div', { class: 'hud-right' }, rangeBtn, this.speedBtn, pauseBtn);
    top.append(left, center, right);

    // wave button
    this.waveBtn = h('button', { class: 'btn wavebtn' }) as HTMLButtonElement;
    onTap(this.waveBtn, () => this.callWave());
    const br = h('div', { class: 'hud-bottom-right' }, this.waveBtn);

    // abilities
    const bl = h('div', { class: 'hud-bottom-left' });
    for (const id of ['airstrike', 'emp', 'barricade'] as AbilityId[]) {
      if (g.abilityLevel(id) <= 0) continue;
      const el = h('button', { class: 'ability', title: `${ABILITIES[id].name} (${ABILITY_KEYS[id]}) – ${ABILITIES[id].desc}` },
        svgEl(ICONS[id]), h('div', { class: 'cd' }), h('div', { class: 'cdt' }), h('span', { class: 'key' }, ABILITY_KEYS[id]));
      onTap(el, () => this.armAbility(id));
      this.abilityEls.set(id, el);
      bl.append(el);
    }
    this.root.append(top, br, bl);
  }

  // ───────────────────────── per-frame updates ─────────────────────────

  update(_dt: number) {
    const g = this.g, L = this.last;
    if (g.gold !== L.gold) {
      if (g.gold > L.gold && L.gold >= 0) { this.goldEl.parentElement!.classList.remove('gain'); void this.goldEl.offsetWidth; this.goldEl.parentElement!.classList.add('gain'); }
      L.gold = g.gold;
      this.goldEl.textContent = formatNum(g.gold);
      this.refreshAffordability();
    }
    if (g.lives !== L.lives) {
      if (g.lives < L.lives) { this.livesEl.parentElement!.classList.remove('hurt'); void this.livesEl.offsetWidth; this.livesEl.parentElement!.classList.add('hurt'); }
      L.lives = g.lives;
      this.livesEl.textContent = `${Math.max(0, g.lives)}`;
    }
    const spawning = g.spawning;
    if (g.wave !== L.wave || g.phase !== L.phase || spawning !== L.spawning) {
      L.wave = g.wave; L.phase = g.phase; L.spawning = spawning;
      const total = g.totalWaves === Infinity ? '∞' : g.totalWaves;
      this.waveEl.textContent = `Welle ${Math.max(1, g.wave)}/${total}`;
      this.updateWaveButton();
      this.updatePreview();
    } else if (g.phase === 'wave' && (!spawning || g.enemies.length !== L.count)) { L.count = g.enemies.length; this.updateWaveButton(); }
    // abilities
    for (const [id, el] of this.abilityEls) {
      const cd = g.cds[id];
      const total = g.abilityCooldown(id);
      const ready = g.canUseAbility(id);
      el.classList.toggle('ready', ready && this.armed !== id);
      el.classList.toggle('armed', this.armed === id);
      const p = cd > 0 ? (cd / total) * 100 : g.phase === 'wave' ? 0 : 100;
      (el.querySelector('.cd') as HTMLElement).style.setProperty('--p', `${p}%`);
      (el.querySelector('.cdt') as HTMLElement).textContent = cd > 0 ? String(Math.ceil(cd)) : '';
    }
    // boss bar
    const b = g.boss;
    if (b && b.alive) {
      if (L.boss !== String(b.uid)) {
        L.boss = String(b.uid);
        this.bossEl.style.display = '';
        clear(this.bossEl);
        this.bossEl.append(
          h('div', { class: 'bn' }, h('span', null, b.def.name), h('span', null, b.def.boss?.title ?? '')),
          h('div', { class: 'bb' }, h('div', { class: 'bh' }), h('div', { class: 'bs' })),
        );
      }
      const hp = b.hp / b.maxHp;
      if (Math.abs(hp - L.bossHp) > 0.002) {
        L.bossHp = hp;
        (this.bossEl.querySelector('.bh') as HTMLElement).style.transform = `scaleX(${Math.max(0, hp)})`;
      }
      (this.bossEl.querySelector('.bs') as HTMLElement).style.width = `${b.maxShield ? (b.shield / b.maxShield) * 100 : 0}%`;
    } else if (L.boss) {
      L.boss = '';
      this.bossEl.style.display = 'none';
    }
    // keep tower panel live
    if (this.panelTower && this.panelTower !== g.towers[this.panelTower.pad]) this.closePanels();
    this.positionRadial();
    this.tutorial();
  }

  private updateWaveButton() {
    const g = this.g, b = this.waveBtn;
    clear(b);
    b.classList.remove('pulse');
    if (g.phase === 'victory' || g.phase === 'defeat') { b.style.display = 'none'; return; }
    b.style.display = '';
    if (!g.hasNextWave) { b.style.display = 'none'; return; }
    if (g.phase === 'build') {
      b.append(h('span', null, g.wave === 0 ? 'Angriff starten' : `Welle ${g.wave + 1} starten`), h('small', null, 'Leertaste'));
      b.disabled = false;
      b.classList.add('pulse');
    } else if (!g.spawning) {
      b.append(h('span', null, 'Nächste Welle'), h('small', null, `vorzeitig: +${g.earlyBonus} Gold`));
      b.disabled = false;
    } else {
      b.append(h('span', null, 'Welle läuft…'), h('small', null, `${this.g.enemies.length} Gegner`));
      b.disabled = true;
    }
  }

  private updatePreview() {
    const g = this.g;
    clear(this.previewEl);
    const next = g.wavePreview(g.phase === 'build' ? g.wave : g.wave);
    if (!next.length) { this.previewEl.style.display = 'none'; return; }
    this.previewEl.style.display = '';
    this.previewEl.append(h('span', { class: 'muted' }, g.phase === 'build' ? 'Nächste:' : 'Danach:'));
    for (const p of next) {
      const d = ENEMIES[p.e];
      this.previewEl.append(h('span', { class: 'pe' + (d.flying ? ' flying' : '') + (d.boss ? ' bossy' : ''), title: d.name }, h('img', { src: eIcon(p.e), alt: d.name }), `${p.n}`));
    }
  }

  private refreshAffordability() {
    if (this.radial) {
      for (const el of this.radial.querySelectorAll<HTMLElement>('.rbtn')) {
        const t = el.dataset.t as TowerId;
        el.classList.toggle('poor', this.g.gold < this.g.towerCost(t));
      }
    }
    if (this.panelTower) this.renderPanel();
  }

  // ───────────────────────── actions ─────────────────────────

  private callWave() {
    const g = this.g;
    if (!g.canCallWave()) { audio.play('error'); return; }
    this.closePanels();
    g.callWave();
    if (this.tutorialStep === 1) this.tutorialStep = 2;
  }

  toggleRanges() {
    const s = this.app.save.settings;
    s.showRanges = !s.showRanges;
    this.app.overlay.showRange = s.showRanges;
    this.app.persist();
    audio.play('click');
  }

  private armAbility(id: AbilityId) {
    const g = this.g;
    if (this.armed === id) { this.disarm(); return; }
    if (!g.canUseAbility(id)) {
      audio.play('error');
      if (g.phase !== 'wave') this.flashHint('Fähigkeiten sind nur während einer Welle einsetzbar.');
      return;
    }
    this.closePanels();
    this.armed = id;
    audio.play('select');
    this.abilityHint?.remove();
    this.abilityHint = h('div', { class: 'ability-hint panel' }, `${ABILITIES[id].name}: Tippe auf das Ziel – erneut auf das Symbol zum Abbrechen`);
    this.root.append(this.abilityHint);
    this.app.overlay.ability = { id, x: -999, y: -999, r: ABILITY_RADIUS[id], valid: true };
  }

  private disarm() {
    this.armed = null;
    this.app.overlay.ability = null;
    this.abilityHint?.remove();
    this.abilityHint = null;
  }

  onPointerMove(x: number, y: number) {
    if (this.armed && this.app.overlay.ability) {
      this.app.overlay.ability.x = x;
      this.app.overlay.ability.y = y;
    }
  }

  onWorldTap(x: number, y: number, pointerType: string) {
    const g = this.g;
    if (g.phase === 'victory' || g.phase === 'defeat') return;
    if (this.armed) {
      const id = this.armed;
      if (g.useAbility(id, x, y)) {
        this.disarm();
      } else {
        audio.play('error');
        if (id === 'barricade') this.flashHint('Die Stahlsperre muss auf dem Weg platziert werden.');
      }
      return;
    }
    const pad = this.app.padAt(x, y);
    if (pad < 0) { this.closePanels(); return; }
    const t = g.towers[pad];
    audio.play('select');
    if (t) this.openTower(t);
    else this.openBuild(pad, pointerType);
  }

  onKey(e: KeyboardEvent) {
    if (this.modal) {
      if (e.key === 'Escape' && this.modal.dataset.kind === 'pause') this.resume();
      return;
    }
    const g = this.g;
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'enter') { e.preventDefault(); this.callWave(); }
    else if (k === 'escape') { if (this.armed) this.disarm(); else if (this.radial || this.panel) this.closePanels(); else this.app.setPaused(true); }
    else if (k === 'f') { this.app.cycleSpeed(); this.speedBtn.textContent = this.app.speed + '×'; this.speedBtn.classList.toggle('on', this.app.speed > 1); }
    else if (k === 'r') this.toggleRanges();
    else if (k === 'q') this.armAbility('airstrike');
    else if (k === 'w') this.armAbility('emp');
    else if (k === 'e') this.armAbility('barricade');
    else if (k === 'p') this.app.setPaused(true);
    else if (/^[0-9]$/.test(k) && this.radial) {
      const avail = this.availableTowers();
      const t = avail[k === '0' ? 9 : Number(k) - 1];
      if (t) this.tryBuild(t);
    } else if (k === 'u' && this.panelTower && this.panelTower.level < 2) this.doUpgrade(this.panelTower, 0);
    else if (k === 's' && this.panelTower) this.doSell(this.panelTower, true);
    void g;
  }

  // ───────────────────────── build menu ─────────────────────────

  private availableTowers(): TowerId[] {
    return TOWER_ORDER.filter((t) => this.g.cfg.meta.unlocked.includes(t));
  }

  private openBuild(pad: number, pointerType: string) {
    this.closePanels();
    const g = this.g;
    this.app.overlay.selectedPad = pad;
    const towers = this.availableTowers();
    const radial = h('div', { class: 'radial' });
    radial.dataset.pad = String(pad);
    radial.dataset.pointer = pointerType;
    const n = towers.length;
    // up to 8 towers: one ring; more: inner ring of 5 + outer ring
    const inner = n <= 8 ? n : 5;
    towers.forEach((t, i) => {
      const ring = i < inner ? 0 : 1;
      const cnt = ring ? n - inner : inner;
      const k = ring ? i - inner : i;
      const R = ring ? 124 : n <= 4 ? 64 : n <= 6 ? 74 : n <= 8 ? 82 : 70;
      const a = -Math.PI / 2 + (k / cnt) * Math.PI * 2 + (ring ? Math.PI / cnt : 0);
      const banned = g.cfg.mods.bannedTowers.includes(t);
      const cost = g.towerCost(t);
      const el = h('button', {
        class: 'rbtn' + (g.gold < cost ? ' poor' : '') + (banned ? ' banned' : ''),
        style: `left:${Math.cos(a) * R / 14}rem;top:${Math.sin(a) * R / 14}rem;animation-delay:${i * 0.02}s`,
      }, h('img', { src: tIcon(t), alt: TOWERS[t].name }), h('span', { class: 'price' }, banned ? 'gesperrt' : String(cost)));
      el.dataset.t = t;
      el.addEventListener('pointerenter', (e) => { if ((e as PointerEvent).pointerType === 'mouse') this.showBuildTip(t); });
      el.addEventListener('pointerleave', (e) => { if ((e as PointerEvent).pointerType === 'mouse' && this.pendingBuild !== t) { this.hideTip(); this.app.overlay.preview = null; } });
      onTap(el, (e) => {
        if (banned) { audio.play('error'); return; }
        if (e.pointerType === 'mouse' || this.pendingBuild === t || !this.app.save.settings.touchConfirm) this.tryBuild(t);
        else {
          this.pendingBuild = t;
          for (const b of radial.querySelectorAll('.rbtn')) b.classList.remove('sel', 'confirm');
          el.classList.add('sel', 'confirm');
          this.showBuildTip(t);
          audio.play('click');
        }
      });
      radial.append(el);
    });
    this.radial = radial;
    this.root.append(radial);
    this.positionRadial();
    if (this.tutorialStep === 0) this.setHint(null);
  }

  private positionRadial() {
    if (!this.radial) return;
    const pad = Number(this.radial.dataset.pad);
    const p = this.g.cfg.map.pads[pad];
    const s = this.app.renderer.worldToScreen(p.x, p.y);
    const fs = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const R = (this.availableTowers().length > 8 ? 10.2 : 6.4) * fs;
    const x = Math.max(R, Math.min(window.innerWidth - R, s.x));
    const y = Math.max(R + fs * 3, Math.min(window.innerHeight - R, s.y));
    this.radial.style.left = `${x}px`;
    this.radial.style.top = `${y}px`;
    if (this.tip) this.placeTip(x, y, R);
  }

  private placeTip(x: number, y: number, R: number) {
    const tip = this.tip!;
    const w = tip.offsetWidth || 270, hgt = tip.offsetHeight || 150;
    let tx = x + R + 12;
    if (tx + w > window.innerWidth - 8) tx = x - R - 12 - w;
    if (tx < 8) tx = Math.max(8, x - w / 2);
    let ty = y - hgt / 2;
    ty = Math.max(8, Math.min(window.innerHeight - hgt - 8, ty));
    tip.style.left = `${tx}px`;
    tip.style.top = `${ty}px`;
  }

  private showBuildTip(t: TowerId) {
    const def = TOWERS[t];
    this.hideTip();
    const pad = Number(this.radial?.dataset.pad ?? -1);
    if (pad >= 0) this.app.overlay.preview = { type: t, pad };
    const touch = this.radial?.dataset.pointer !== 'mouse';
    this.tip = h('div', { class: 'tip panel' },
      h('div', { class: 'role' }, def.role),
      h('h4', null, def.name),
      h('p', null, def.desc),
      statLine(def.levels[0], undefined, def.air),
      touch ? h('p', { class: 'muted', style: 'margin-top:0.35rem' }, 'Erneut tippen zum Bauen') : null,
    );
    this.root.append(this.tip);
    this.positionRadial();
  }

  private hideTip() {
    this.tip?.remove();
    this.tip = null;
  }

  private tryBuild(t: TowerId) {
    const pad = Number(this.radial?.dataset.pad ?? -1);
    if (pad < 0) return;
    const g = this.g;
    if (g.gold < g.towerCost(t)) {
      audio.play('error');
      this.flashHint(`Nicht genug Gold – ${TOWERS[t].name} kostet ${g.towerCost(t)}.`);
      return;
    }
    const tw = g.build(pad, t);
    this.closePanels();
    if (tw && this.tutorialStep === 0) this.tutorialStep = 1;
  }

  // ───────────────────────── tower panel ─────────────────────────

  private openTower(t: Tower) {
    this.closePanels();
    this.app.overlay.selectedPad = t.pad;
    this.panelTower = t;
    this.renderPanel();
    if (this.tutorialStep === 3) this.setHint(null);
  }

  private renderPanel() {
    const t = this.panelTower;
    if (!t) return;
    const g = this.g;
    const scrollTop = this.panel?.scrollTop ?? 0;
    this.panel?.remove();
    const side = t.x < 800 ? 'right' : 'left';
    const name = t.level === 3 ? t.def.specs[t.spec].name : t.def.name;
    const close = h('button', { class: 'close' }, '✕');
    onTap(close, () => this.closePanels());
    const p = h('div', { class: `tpanel panel ${side}` },
      close,
      h('div', { class: 'th' },
        h('img', { src: tIcon(t.type, t.level, t.spec) }),
        h('div', null,
          h('h3', null, name),
          h('div', { class: 'sub' }, `${t.def.role} · ${t.level === 3 ? 'Spezialisiert' : `Stufe ${t.level + 1}/3`}${t.rank ? ` · Veteran ${'I'.repeat(t.rank)}` : ''}`),
          h('div', { class: 'sub' }, `${t.kills} Abschüsse · ${formatNum(t.dmgDealt)} Schaden`),
        ),
      ),
      statLine(t.stats, undefined, t.def.air),
    );
    if (t.level < 2) {
      const next = t.def.levels[t.level + 1];
      const cost = g.upgradeCost(t);
      p.append(h('div', { class: 'label' }, `Verbesserung auf Stufe ${t.level + 2}`), statLine(next, t.stats));
      const b = h('button', { class: 'btn green' + (g.gold < cost ? ' disabled' : '') }, svgEl(ICONS.gold), `Verbessern · ${cost}`);
      onTap(b, () => this.doUpgrade(t, 0));
      p.append(b);
    } else if (t.level === 2) {
      p.append(h('div', { class: 'label' }, 'Spezialisierung wählen'));
      const specs = h('div', { class: 'specs' });
      t.def.specs.forEach((s, i) => {
        const cost = g.upgradeCost(t, i);
        const el = h('button', { class: 'spec' + (g.gold < cost ? ' poor' : '') + (this.pendingSpec === i ? ' sel' : '') },
          h('img', { src: tIcon(t.type, 3, i) }), h('b', null, s.name), h('span', null, s.desc), statLine(s, t.stats), h('div', { class: 'cost' }, this.pendingSpec === i ? `Bestätigen · ${cost}` : String(cost)));
        onTap(el, (e) => {
          if (e.pointerType === 'mouse' || this.pendingSpec === i) this.doUpgrade(t, i);
          else { this.pendingSpec = i; audio.play('click'); this.renderPanel(); }
        });
        specs.append(el);
      });
      p.append(specs);
    } else {
      p.append(h('div', { class: 'label', style: 'text-align:center;color:var(--gold)' }, '★ Maximal ausgebaut ★'), h('p', { class: 'muted', style: 'margin:0;font-size:0.75rem' }, t.def.specs[t.spec].desc));
    }
    if (t.def.kind === 'support') {
      let n = 0;
      for (const o of g.towers) if (o && o !== t && o.def.kind !== 'support' && (o.x - t.x) ** 2 + (o.y - t.y) ** 2 <= t.stats.range ** 2) n++;
      p.append(h('p', { class: 'muted', style: 'margin:0;font-size:0.78rem' }, n ? `Verstärkt ${n} ${n === 1 ? 'Turm' : 'Türme'} im Umkreis.` : 'Noch keine Türme im Umkreis – baue in der Nähe!'));
    }
    if (t.disabled > 0) p.append(h('p', { class: 'warnline' }, `⚡ Lahmgelegt – noch ${Math.ceil(t.disabled)}s`));
    if (t.def.kind !== 'frost' && t.def.kind !== 'support') {
      const seg = h('div', { class: 'seg' });
      for (const m of ['first', 'last', 'strong', 'close'] as TargetMode[]) {
        const b = h('button', { class: t.mode === m ? 'on' : '' }, MODE_LABEL[m]);
        onTap(b, () => { t.mode = m; t.retarget = 0; audio.play('click'); this.renderPanel(); });
        seg.append(b);
      }
      p.append(h('div', { class: 'label' }, 'Zielwahl'), seg);
    }
    const acts = h('div', { class: 'tactions' });
    if (!g.cfg.mods.noSell) {
      const sv = g.sellValue(t);
      const sell = h('button', { class: 'btn red small' }, this.sellArmed ? `Sicher? +${sv}` : `Verkaufen · ${sv}`);
      onTap(sell, (e) => this.doSell(t, e.pointerType === 'mouse' || this.sellArmed));
      acts.append(sell);
    }
    p.append(acts);
    this.panel = p;
    this.root.append(p);
    p.scrollTop = scrollTop;
  }

  private doUpgrade(t: Tower, spec: number) {
    const g = this.g;
    if (g.gold < g.upgradeCost(t, spec)) {
      audio.play('error');
      this.flashHint('Nicht genug Gold.');
      return;
    }
    g.upgrade(t, spec);
    this.pendingSpec = -1;
    this.sellArmed = false;
    if (this.tutorialStep === 3) { this.tutorialStep = 4; this.finishTutorial(); }
    this.renderPanel();
  }

  private doSell(t: Tower, confirmed: boolean) {
    if (!confirmed) {
      this.sellArmed = true;
      audio.play('click');
      this.renderPanel();
      return;
    }
    this.g.sell(t);
    this.closePanels();
  }

  closePanels() {
    this.radial?.remove();
    this.radial = null;
    this.hideTip();
    this.panel?.remove();
    this.panel = null;
    this.panelTower = null;
    this.pendingBuild = null;
    this.pendingSpec = -1;
    this.sellArmed = false;
    this.app.overlay.selectedPad = -1;
    this.app.overlay.preview = null;
  }

  // ───────────────────────── feedback ─────────────────────────

  onFx(ev: FxEvent) {
    switch (ev.t) {
      case 'wave':
        this.banner(`Welle ${ev.n}`, this.g.totalWaves !== Infinity && ev.n === this.g.totalWaves ? 'Letzte Welle!' : '');
        break;
      case 'waveclear':
        if (this.g.phase !== 'victory') this.banner('Welle abgewehrt', `+${ev.bonus} Gold`);
        if (this.tutorialStep === 2) this.tutorialStep = 3;
        break;
      case 'boss':
        this.banner(ev.e.def.name, ev.e.def.miniboss ? 'Zwischenboss nähert sich' : 'Endboss nähert sich!', true);
        break;
      case 'phase':
        if (ev.text) this.banner(ev.text, '', true);
        break;
      case 'newenemy':
        if (!this.app.save.seen.includes(ev.id)) {
          const d = ENEMIES[ev.id];
          this.toast(h('div', { style: 'display:flex;gap:0.6rem' },
            h('img', { src: eIcon(ev.id) }),
            h('div', null, h('h4', null, 'Neuer Gegner'), h('h3', null, d.name), h('p', null, d.desc), h('p', { class: 'weak' }, 'Schwäche: ' + d.weakness)),
          ), 7000);
        }
        break;
      case 'telegraph':
        this.mechTip('telegraph', 'Bossangriff angekündigt', 'Der rote Kreis zeigt, wo der Angriff einschlägt. Betäube den Boss während der Warnung lange genug (Funkenturm, Überlader, EMP), dann verpufft der Angriff.');
        break;
      case 'synergy':
        this.mechTip('synergy', 'Synergie!', 'Schadensarten reagieren miteinander: Frost auf Brennende = Thermoschock, Feuer auf Vergiftete = Verpuffung, Energie auf Unterkühlte = Supraleitung. Kombiniere deine Türme!');
        break;
      case 'disabled':
        this.mechTip('disabled', 'Türme lahmgelegt', 'Bosse können Türme kurzzeitig ausschalten – meist dort, wo deine Abwehr am dichtesten steht. Verteile wertvolle Türme auf mehrere Stellungen.');
        break;
      case 'rank':
        break;
    }
  }

  /** one-time contextual explanation of a mechanic, the first time it happens */
  private mechTip(id: string, title: string, text: string) {
    const tips = this.app.save.tips;
    if (tips.includes(id)) return;
    tips.push(id);
    this.app.persist();
    this.toast(h('div', null, h('h4', null, 'Neue Mechanik'), h('h3', null, title), h('p', null, text)), 9000);
  }

  banner(title: string, sub: string, boss = false) {
    this.root.querySelectorAll('.banner').forEach((b) => b.remove());
    const b = h('div', { class: 'banner' + (boss ? ' boss' : '') }, h('div', { class: 'bt' }, title), sub ? h('div', { class: 'bs' }, sub) : null);
    this.root.append(b);
    setTimeout(() => b.remove(), 2300);
  }

  private toast(content: HTMLElement, ms: number) {
    const el = h('div', { class: 'toast panel' }, content);
    el.dataset.ms = String(ms);
    this.toastQueue.push(el);
    this.pumpToasts();
  }

  private pumpToasts() {
    if (this.toastActive || !this.toastQueue.length) return;
    const el = this.toastQueue.shift()!;
    this.toastActive = true;
    this.root.append(el);
    const done = () => {
      el.classList.add('out');
      setTimeout(() => { el.remove(); this.toastActive = false; this.pumpToasts(); }, 400);
    };
    const timer = setTimeout(done, Number(el.dataset.ms));
    onTap(el, () => { clearTimeout(timer); done(); });
  }

  private flashTimer = 0;
  flashHint(text: string) {
    this.root.querySelector('.flashhint')?.remove();
    const el = h('div', { class: 'ability-hint panel flashhint', style: 'border-color:var(--red)' }, text);
    this.root.append(el);
    clearTimeout(this.flashTimer);
    this.flashTimer = window.setTimeout(() => el.remove(), 2200);
  }

  // ───────────────────────── tutorial ─────────────────────────

  private setHint(text: string | null, x = 0, y = 0) {
    if (!text) { this.hintEl?.remove(); this.hintEl = null; return; }
    if (!this.hintEl) { this.hintEl = h('div', { class: 'hint' }); this.root.append(this.hintEl); }
    this.hintEl.textContent = text;
    this.hintEl.style.left = `${x}px`;
    this.hintEl.style.top = `${y}px`;
  }

  private tutorial() {
    const s = this.tutorialStep;
    if (s < 0) return;
    const g = this.g;
    if (s === 0 && !this.radial) {
      const p = this.app.renderer.worldToScreen(g.cfg.map.pads[1].x, g.cfg.map.pads[1].y);
      this.setHint('Tippe auf einen Bauplatz und errichte einen Turm. Der Bolzer ist ein guter Anfang!', p.x + 40, p.y - 20);
    } else if (s === 1) {
      const r = this.waveBtn.getBoundingClientRect();
      this.setHint(this.g.towers.filter(Boolean).length < 2 ? 'Baue noch einen Turm – oder starte direkt den Angriff!' : 'Bereit? Starte die erste Welle!', Math.max(8, r.left - 200), r.top - 90);
    } else if (s === 2) {
      this.setHint(null);
    } else if (s === 3 && g.phase === 'build' && !this.panel) {
      const t = g.towers.find(Boolean);
      if (t) {
        const p = this.app.renderer.worldToScreen(t.x, t.y);
        this.setHint('Gut gemacht! Tippe auf einen Turm, um ihn zu verbessern. Ab Stufe 3 wählst du eine Spezialisierung.', p.x + 40, p.y - 30);
      }
    }
  }

  private finishTutorial() {
    this.tutorialStep = -1;
    this.setHint(null);
    this.app.save.tutorial = true;
    this.app.persist();
    setTimeout(() => this.toast(h('div', null, h('h4', null, 'Tipp'), h('h3', null, 'Gegner-Vorschau'), h('p', null, 'Oben siehst du, welche Gegner als Nächstes kommen. Fliegende Gegner (blau) treffen nur Bolzer, Rattler, Frostkessel, Donnerkeil, Funkenturm, Lanze und Hangar – Flammen, Säure und Mörser nicht.')), 9000), 600);
  }

  // ───────────────────────── modals ─────────────────────────

  private openModal(kind: string, content: HTMLElement): HTMLElement {
    this.modal?.remove();
    const back = h('div', { class: 'modal-back' }, content);
    back.dataset.kind = kind;
    this.modal = back;
    this.root.append(back);
    return back;
  }

  private closeModal() {
    this.modal?.remove();
    this.modal = null;
  }

  showPause() {
    this.closePanels();
    this.disarm();
    const s = this.app.save.settings;
    const slider = (label: string, v: number, on: (n: number) => void) => {
      const inp = h('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(v) }) as HTMLInputElement;
      inp.addEventListener('input', () => on(Number(inp.value)));
      return h('div', { class: 'row' }, h('span', null, label), inp);
    };
    const resume = h('button', { class: 'btn big' }, svgEl(ICONS.play), 'Weiter');
    onTap(resume, () => this.resume());
    const restart = h('button', { class: 'btn dark' }, 'Neustart');
    let restartArmed = false;
    onTap(restart, () => {
      if (!restartArmed) { restartArmed = true; restart.textContent = 'Wirklich neu starten?'; return; }
      this.closeModal();
      this.app.restartRun();
    });
    const quit = h('button', { class: 'btn dark' }, 'Zum Hauptmenü');
    onTap(quit, () => { this.closeModal(); this.app.quitToMenu(true); });
    const m = h('div', { class: 'modal panel' },
      h('h2', null, 'Pause'),
      h('div', { class: 'muted' }, `${this.g.cfg.map.name} · Welle ${this.g.wave}${this.g.totalWaves !== Infinity ? '/' + this.g.totalWaves : ''}`),
      slider('Musik', s.music, (n) => { s.music = n; this.app.applySettings(); this.app.persist(); }),
      slider('Effekte', s.sfx, (n) => { s.sfx = n; this.app.applySettings(); this.app.persist(); }),
      resume,
      h('div', { class: 'btns' }, restart, quit),
      h('div', { class: 'muted', style: 'font-size:0.72rem' }, 'Der Einsatz wird zu Beginn jeder Bauphase automatisch gespeichert.'),
    );
    this.openModal('pause', m);
  }

  private resume() {
    this.closeModal();
    this.app.paused = false;
    audio.play('click');
  }

  showEnd(r: RunResult, reward: Reward) {
    this.closePanels();
    const g = this.g;
    const won = r.won;
    let title = won ? 'Sieg!' : 'Niederlage';
    if (r.mode === 'endless') title = `Welle ${r.wave} erreicht`;
    if (r.mode === 'bossrush') title = won ? 'Alle Bosse besiegt!' : `${r.cleared}/9 Bosse`;
    const stars = h('div', { class: 'bigstars' });
    if (won && r.mode !== 'endless' && r.mode !== 'recruit') for (let i = 0; i < 3; i++) stars.append(h('span', { class: i < r.stars ? 'on' : '', style: `animation-delay:${0.2 + i * 0.25}s` }, '★'));
    const rewards = h('div', { class: 'rewards' });
    reward.lines.forEach((l, i) => rewards.append(h('div', { style: `animation-delay:${0.4 + i * 0.12}s` }, h('span', null, l.label), h('b', null, `+${l.n}`))));
    const total = h('b', null, '0');
    rewards.append(h('div', { class: 'total', style: `animation-delay:${0.4 + reward.lines.length * 0.12}s` }, h('span', null, 'Zahnräder'), h('span', { class: 'cog-count' }, svgEl(ICONS.cog), total)));
    // count-up
    const t0 = performance.now();
    const tick = () => {
      const f = Math.min(1, (performance.now() - t0) / 1200);
      total.textContent = `+${Math.round(reward.cogs * f)}`;
      if (f < 1) requestAnimationFrame(tick);
    };
    setTimeout(() => requestAnimationFrame(tick), 500);
    // commander XP, level-ups and contracts
    const c = this.app.save.career;
    const career = h('div', { class: 'career-gain' },
      h('div', { class: 'cg-head' }, h('span', { class: 'rk' }, String(c.level)), h('span', null, rankTitle(c.level)), h('b', null, `+${reward.xp} EP`)),
      h('div', { class: 'xpbar' }, h('span', { style: `width:${c.level >= MAX_LEVEL ? 100 : Math.round((c.xp / levelXp(c.level)) * 100)}%` })),
      ...reward.levelUps.map((u) => h('div', { class: 'cg-up' }, `▲ Rang ${u.level}! +${u.cogs} Zahnräder${u.unlocks.length ? ' · ' + u.unlocks.join(' · ') : ''}`)),
      ...reward.contracts.map((t) => h('div', { class: 'cg-contract' }, '✔ Auftrag erfüllt: ' + t)));
    if (reward.levelUps.length) setTimeout(() => audio.play('rank'), 1400);
    const btns = h('div', { class: 'btns' });
    const mapIdx = MAPS.indexOf(g.cfg.map);
    if (won && r.mode === 'campaign' && mapIdx < MAPS.length - 1) {
      const next = h('button', { class: 'btn big' }, 'Nächste Karte');
      onTap(next, () => this.app.startRun({ mapIdx: mapIdx + 1, mode: 'campaign' }));
      btns.append(next);
    }
    const again = h('button', { class: 'btn ' + (won ? 'dark' : 'big') }, won ? 'Nochmal' : 'Erneut versuchen');
    onTap(again, () => this.app.restartRun());
    const shop = h('button', { class: 'btn dark' }, svgEl(ICONS.cog), 'Werkstatt');
    onTap(shop, () => { this.app.quitToMenu(false); this.app.menus.show('workshop'); });
    const menu = h('button', { class: 'btn dark' }, 'Menü');
    onTap(menu, () => this.app.quitToMenu(false));
    btns.append(again, shop, menu);
    const tip = !won ? h('p', { class: 'muted', style: 'margin:0;font-size:0.8rem' }, defeatTip(g)) : null;
    const m = h('div', { class: 'modal panel' + (won ? '' : ' defeat') },
      h('h2', null, title),
      stars,
      h('div', { class: 'endstats' },
        h('div', null, h('b', null, String(r.cleared)), 'Wellen'),
        h('div', null, h('b', null, formatNum(g.stats.kills)), 'Abschüsse'),
        h('div', null, h('b', null, `${Math.max(0, r.lives)}/${r.maxLives}`), 'Integrität'),
        h('div', null, h('b', null, `${Math.floor(g.time / 60)}:${String(Math.floor(g.time % 60)).padStart(2, '0')}`), 'Zeit'),
      ),
      rewards,
      career,
      tip,
      btns,
    );
    this.openModal('end', m);
    if (reward.achievements.length) setTimeout(() => audio.play('unlock'), 900);
  }
}

function defeatTip(g: Game): string {
  const flying = g.enemies.some((e) => e.def.flying);
  const tips = [
    'Tipp: Ein Frostkessel an einer Kurve verlangsamt Gegner genau dort, wo viele Türme sie erreichen.',
    'Tipp: Gepanzerte Gegner ignorieren schwache Treffer – Feuer und Explosionen durchdringen Panzerung.',
    'Tipp: Zahnräder aus jedem Einsatz kannst du in der Werkstatt in dauerhafte Verbesserungen investieren.',
    'Tipp: Spezialisierungen ab Stufe 3 verändern Türme grundlegend – probiere beide Varianten aus.',
    'Tipp: Der Funkenturm verursacht doppelten Schaden an Energieschilden.',
    'Tipp: Kombiniere Schadensarten – Frost auf brennende Gegner löst einen Thermoschock aus, Feuer auf vergiftete eine Verpuffung.',
    'Tipp: Der Ätzer zersetzt Panzerung. Danach treffen auch einfache kinetische Türme schwere Ziele hart.',
    'Tipp: Ein Leitstand verstärkt alle Türme in seiner Nähe – platziere ihn im Zentrum deiner Abwehr.',
    'Tipp: Bosse kündigen Spezialangriffe an. Betäube sie während der Warnung (Funkenturm, Donner, EMP), um sie zu unterbrechen.',
  ];
  if (g.enemies.some((e) => e.def.stealth)) return 'Tipp: Schleicher sind getarnt und nur aus der Nähe sichtbar. Ein Leitstand mit Radar enttarnt sie für alle Türme.';
  if (g.enemies.some((e) => e.def.jammer)) return 'Tipp: Störer bremsen die Feuerrate naher Türme – schalte sie mit Reichweite (Lanze, Mörser) zuerst aus.';
  if (flying) return 'Tipp: Fliegende Gegner überwinden Flammenwerfer und Mörser – sorge für genug Flugabwehr (Bolzer, Rattler, Raketen, Funkenturm).';
  return tips[Math.floor(Math.random() * tips.length)];
}
