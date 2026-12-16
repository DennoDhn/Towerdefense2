import type { App } from '../app';
import { MAPS } from '../data/maps';
import { ENEMIES, ENEMY_ORDER } from '../data/enemies';
import { WORKSHOP, type WorkshopItem } from '../data/workshop';
import { ACHIEVEMENTS } from '../data/achievements';
import { dailyChallenge, dailyKey, weeklyChallenge, weeklyKey } from '../data/modifiers';
import { PAINTS, contractText, levelXp, paintUnlocked, rankTitle, rerollContract, MAX_LEVEL } from '../core/career';
import { TOWERS } from '../data/towers';
import type { TowerId } from '../data/types';
import { buildMapArt } from '../render/mapArt';
import { audio } from '../audio/audio';
import { resetSave, exportSave, importSave } from '../core/save';
import { formatNum } from '../core/math';
import { h, svgEl, onTap, clear } from './dom';
import { ICONS, type IconName } from './icons';
import { tIcon, eIcon } from './hud';

export type ScreenId = 'title' | 'maps' | 'workshop' | 'archive' | 'settings' | 'daily';
type WsTab = WorkshopItem['group'] | 'paint';

const thumbCache = new Map<string, string>();
function mapThumb(idx: number): string {
  const m = MAPS[idx];
  if (!thumbCache.has(m.id)) {
    const art = buildMapArt(m, 0.25);
    // crop the playfield area (art covers an extended rect)
    const c = document.createElement('canvas');
    c.width = 400;
    c.height = 225;
    const ctx = c.getContext('2d')!;
    const s = art.scale;
    ctx.drawImage(art.canvas, 260 * s, 160 * s, 1600 * s, 900 * s, 0, 0, 400, 225);
    thumbCache.set(m.id, c.toDataURL('image/jpeg', 0.85));
  }
  return thumbCache.get(m.id)!;
}

function stars(n: number, max = 3) {
  const el = h('span', { class: 'stars' });
  for (let i = 0; i < max; i++) el.append(h('span', { class: i < n ? 'on' : '' }, '★'));
  return el;
}

function backButton(fn: () => void) {
  const b = h('button', { class: 'btn dark small' }, svgEl(ICONS.back), 'Zurück');
  onTap(b, () => { audio.play('click'); fn(); });
  return b;
}

/** Menu screens shown over the live attract-mode battle. */
export class Menus {
  private layer: HTMLElement;
  current: ScreenId | null = null;
  private selMap = 0;
  private wsTab: WsTab = 'towers';
  private arTab: 'enemies' | 'towers' | 'achievements' | 'stats' = 'enemies';

  constructor(private app: App) {
    this.layer = h('div', { class: 'layer' });
    app.ui.append(this.layer);
    // portrait hint for phones
    const rot = h('div', { class: 'rotate-hint' }, h('div', { class: 'logo', style: 'font-size:2.6rem' }, 'BOLTWERK'), h('p', null, 'Drehe dein Gerät ins Querformat für die beste Übersicht.'));
    app.ui.append(rot);
    const check = () => rot.classList.toggle('active', window.innerHeight > window.innerWidth && window.innerWidth < 600);
    window.addEventListener('resize', check);
    check();
    const unlocked = MAPS.findIndex((_, i) => !this.isUnlocked(i));
    this.selMap = Math.max(0, (unlocked < 0 ? MAPS.length : unlocked) - 1);
  }

  isUnlocked(i: number) {
    const own = this.app.save.maps[MAPS[i].id];
    // a map stays open once played, so inserting new maps never locks old progress
    const prev = i > 0 ? this.app.save.maps[MAPS[i - 1].id] : undefined;
    return i === 0 || (prev?.stars ?? 0) > 0 || (prev?.recruit ?? 0) > 0 || (own?.plays ?? 0) > 0 || (own?.stars ?? 0) > 0;
  }

  hide() {
    clear(this.layer);
    this.current = null;
  }

  back() {
    if (this.current && this.current !== 'title') this.show('title');
  }

  show(id: ScreenId) {
    clear(this.layer);
    this.current = id;
    const el = this[id]();
    this.layer.append(el);
  }

  private cogs() {
    return h('div', { class: 'hud-chip cog-count', title: 'Zahnräder' }, svgEl(ICONS.cog), formatNum(this.app.save.cogs));
  }

  private rankChip() {
    const c = this.app.save.career;
    const f = c.level >= MAX_LEVEL ? 1 : c.xp / levelXp(c.level);
    return h('div', { class: 'hud-chip rank-chip', title: `${c.xp} / ${levelXp(c.level)} EP` },
      h('span', { class: 'rk' }, String(c.level)),
      h('span', { class: 'rk-body' }, h('span', null, rankTitle(c.level)), h('span', { class: 'xpbar' }, h('span', { style: `width:${Math.round(f * 100)}%` }))));
  }

  private btn(label: string, icon: IconName | null, cls: string, fn: () => void, badge?: string) {
    const b = h('button', { class: 'btn ' + cls }, icon ? svgEl(ICONS[icon]) : null, label, badge ? h('span', { class: 'badge' }, badge) : null);
    onTap(b, () => { audio.play('click'); fn(); });
    return b;
  }

  // ───────────────────────── title ─────────────────────────
  private title() {
    const s = this.app.save;
    const today = dailyKey();
    const dailyDone = (s.daily.best[today] ?? 0) >= 99;
    const affordable = WORKSHOP.some((w) => {
      const r = s.workshop[w.id] ?? 0;
      return r < w.costs.length && w.costs[r] > 0 && w.costs[r] <= s.cogs && (!w.req || (s.workshop[w.req.id] ?? 0) >= w.req.rank);
    });
    const wk = weeklyKey();
    const opsNew = !dailyDone || !s.weekly.done[wk] || s.contracts.list.some((c) => c.prog > 0);
    const btns = h('div', { class: 'menu-buttons' });
    if (s.run) {
      const m = MAPS.find((x) => x.id === s.run!.mapId);
      btns.append(this.btn(`Fortsetzen · ${m?.name ?? ''} W${s.run.wave + 1}`, 'play', 'big wide', () => this.app.resumeRun()));
    }
    btns.append(
      this.btn('Feldzug', 'flag', s.run ? 'dark' : 'big', () => this.show('maps')),
      this.btn('Einsätze', 'calendar', 'dark', () => this.show('daily'), opsNew ? (dailyDone ? '!' : 'Neu') : undefined),
      this.btn('Werkstatt', 'cog', 'dark', () => this.show('workshop'), affordable ? '!' : undefined),
      this.btn('Archiv', 'book', 'dark', () => this.show('archive')),
    );
    const settings = h('button', { class: 'icon-btn', title: 'Einstellungen' }, svgEl(ICONS.gear));
    onTap(settings, () => { audio.play('click'); this.show('settings'); });
    return h('div', { class: 'screen' },
      h('div', { class: 'corner' }, this.rankChip(), this.cogs(), settings),
      h('div', { class: 'title-wrap' },
        h('div', { class: 'logo' }, 'BOLTWERK'),
        h('div', { class: 'logo-sub' }, 'Bastion gegen den Rostschwarm'),
        btns,
      ),
      h('div', { class: 'footer-note' }, 'Offline spielbar · Fortschritt wird lokal gespeichert · v2.0'),
    );
  }

  // ───────────────────────── map select ─────────────────────────
  private maps() {
    const s = this.app.save;
    const list = h('div', { class: 'maps' });
    const modes = h('div', { class: 'modes' });
    const info = h('div', { class: 'muted', style: 'text-align:center;font-size:0.85rem;min-height:1.2em' });
    const renderModes = () => {
      clear(modes);
      const i = this.selMap;
      const m = MAPS[i];
      const mp = s.maps[m.id];
      const won = (mp?.stars ?? 0) > 0;
      if (!this.isUnlocked(i)) {
        info.textContent = `Gewinne „${MAPS[i - 1].name}“, um diese Karte freizuschalten.`;
        return;
      }
      const rec: string[] = [];
      if (mp?.fastest) rec.push(`Bestzeit ${Math.floor(mp.fastest / 60)}:${String(mp.fastest % 60).padStart(2, '0')}`);
      if (mp?.bossrush) rec.push(`Bossjagd ${mp.bossrush}/9`);
      info.textContent = `${m.waves.length} Wellen · Startgold ${m.startGold}${won ? '' : ' · Albtraum, Endlos & Bossjagd nach dem ersten Sieg'}${rec.length ? ' · ' + rec.join(' · ') : ''}`;
      const recruit = this.btn('Rekrut', 'heart', 'dark small', () => this.app.startRun({ mapIdx: i, mode: 'recruit' }));
      recruit.title = 'Leichter Schwierigkeitsgrad: schwächere Gegner, halbe Belohnung';
      modes.append(recruit, this.btn('Feldzug', 'play', 'big', () => this.app.startRun({ mapIdx: i, mode: 'campaign' })));
      const night = this.btn('Albtraum', 'moon', 'red', () => this.app.startRun({ mapIdx: i, mode: 'nightmare' }));
      const endless = this.btn('Endlos', 'infinity', 'cyan', () => this.app.startRun({ mapIdx: i, mode: 'endless' }));
      const rush = this.btn('Bossjagd', 'skull', 'red', () => this.app.startRun({ mapIdx: i, mode: 'bossrush' }));
      for (const b of [night, endless, rush]) if (!won) { b.classList.add('disabled'); b.setAttribute('disabled', ''); }
      modes.append(night, endless, rush);
    };
    MAPS.forEach((m, i) => {
      const mp = s.maps[m.id];
      const unlocked = this.isUnlocked(i);
      const thumb = h('div', { class: 'thumb', style: `background-image:url(${mapThumb(i)})` });
      if (!unlocked) thumb.append(h('div', { class: 'lock' }, svgEl(ICONS.lock), 'Gesperrt'));
      const card = h('div', { class: 'mapcard panel' + (unlocked ? '' : ' locked') + (i === this.selMap ? ' sel' : ''), style: `animation-delay:${i * 0.06}s` },
        thumb,
        h('div', { class: 'mapmeta' }, h('h3', null, m.name), stars(mp?.stars ?? 0)),
        h('div', { class: 'mapmeta' },
          h('span', { class: 'muted' }, m.subtitle),
          h('span', null,
            mp?.nightmare ? h('span', { class: 'tag night' }, '☾ Albtraum') : null, ' ',
            mp?.endless ? h('span', { class: 'tag' }, `∞ ${mp.endless}`) : null),
        ),
      );
      onTap(card, () => {
        this.selMap = i;
        audio.play('select');
        list.querySelectorAll('.mapcard').forEach((c, k) => c.classList.toggle('sel', k === i));
        renderModes();
      });
      list.append(card);
    });
    renderModes();
    requestAnimationFrame(() => (list.children[this.selMap] as HTMLElement)?.scrollIntoView({ inline: 'center', block: 'nearest' }));
    const totalStars = MAPS.reduce((a, m) => a + (s.maps[m.id]?.stars ?? 0), 0);
    return h('div', { class: 'screen' },
      h('div', { class: 'topbar' }, backButton(() => this.show('title')), h('h2', null, 'Feldzug'), h('div', { class: 'hud-chip' }, svgEl(ICONS.star), `${totalStars}/${MAPS.length * 3}`)),
      list, info, modes,
    );
  }

  // ───────────────────────── workshop ─────────────────────────
  private workshop() {
    const s = this.app.save;
    const body = h('div', { class: 'scroll', style: 'flex:1;width:100%;display:flex;justify-content:center' });
    const tabs = h('div', { class: 'tabs' });
    const cogEl = this.cogs();
    const render = () => {
      clear(tabs);
      for (const [id, label] of [['towers', 'Türme'], ['base', 'Basis'], ['abilities', 'Fähigkeiten'], ['paint', 'Lackierung']] as [WsTab, string][]) {
        const t = h('button', { class: 'tab' + (this.wsTab === id ? ' on' : '') }, label);
        onTap(t, () => { this.wsTab = id; audio.play('click'); render(); });
        tabs.append(t);
      }
      clear(body);
      const grid = h('div', { class: 'grid' });
      if (this.wsTab === 'paint') {
        PAINTS.forEach((p, idx) => {
          const ok = paintUnlocked(s, p);
          const on = s.settings.paint === p.id || (p.id === 'werk' && !PAINTS.some((q) => q.id === s.settings.paint));
          const sw = h('div', { class: 'swatch', style: `background:linear-gradient(135deg, ${p.steel} 0 45%, ${p.dark} 45% 75%, ${p.trim} 75%)` });
          let action: HTMLElement;
          if (on) action = h('span', { class: 'tag', style: 'color:var(--gold)' }, '✔ Aktiv');
          else if (!ok) action = h('span', { class: 'tag' }, svgEl(ICONS.lock), ' ' + p.hint);
          else {
            action = h('button', { class: 'btn small' }, 'Lackieren');
            onTap(action, () => { s.settings.paint = p.id; audio.play('upgrade'); this.app.applySettings(); this.app.persist(); render(); });
          }
          grid.append(h('div', { class: 'witem panel' + (ok ? '' : ' locked'), style: `animation-delay:${idx * 0.03}s` },
            h('div', { class: 'wi-icon' }, ok ? h('img', { src: tIcon('bolzer', 3, 1) }) : sw),
            h('div', { class: 'wi-body' }, h('h4', null, p.name), h('p', null, 'Rein kosmetisch – lackiert die Panzerung aller Türme.'), h('div', null, sw.cloneNode(), action)),
          ));
        });
        body.append(grid);
        return;
      }
      const items = WORKSHOP.filter((w) => w.group === this.wsTab);
      items.forEach((w, idx) => {
        const rank = s.workshop[w.id] ?? 0;
        const max = w.costs.length;
        // ability level 1 of airstrike is free & implicit
        const effRank = w.id === 'ab_airstrike' ? Math.max(1, rank) : rank;
        const maxed = effRank >= max;
        const reqOk = !w.req || (s.workshop[w.req.id] ?? 0) >= w.req.rank;
        const cost = maxed ? 0 : w.costs[effRank];
        const icon = w.icon.startsWith('tower:') ? h('img', { src: tIcon(w.icon.slice(6) as TowerId) }) : svgEl(ICONS[w.icon as IconName], 'x');
        const pips = h('span', { class: 'pips' });
        if (max > 1) for (let i = 0; i < max; i++) pips.append(h('span', { class: 'pip' + (i < effRank ? ' on' : '') }));
        let action: HTMLElement;
        if (maxed) action = h('span', { class: 'tag', style: 'color:var(--gold)' }, w.id.startsWith('unlock_') ? '✔ Freigeschaltet' : '★ Maximal');
        else if (!reqOk) action = h('span', { class: 'tag' }, svgEl(ICONS.lock), ' Erst freischalten');
        else {
          const b = h('button', { class: 'btn small' + (s.cogs < cost ? ' disabled' : '') }, svgEl(ICONS.cog), String(cost));
          onTap(b, () => {
            if (s.cogs < cost) { audio.play('error'); return; }
            s.cogs -= cost;
            s.workshop[w.id] = effRank + 1;
            audio.play(w.id.startsWith('unlock_') ? 'unlock' : 'upgrade');
            const got = this.app.afterPurchase();
            cogEl.replaceWith(this.cogs());
            render();
            if (got.length) this.toast(`Auszeichnung: ${got.map((a) => a.name).join(', ')} (+${got.reduce((x, a) => x + a.reward, 0)})`);
          });
          action = b;
        }
        grid.append(h('div', { class: 'witem panel' + (maxed ? ' maxed' : '') + (!reqOk ? ' locked' : ''), style: `animation-delay:${idx * 0.03}s` },
          h('div', { class: 'wi-icon' }, icon),
          h('div', { class: 'wi-body' }, h('h4', null, w.name), h('p', null, w.desc(effRank)), h('div', null, pips, action)),
        ));
      });
      body.append(grid);
    };
    render();
    const screen = h('div', { class: 'screen solid' },
      h('div', { class: 'topbar' }, backButton(() => this.show('title')), h('h2', null, 'Werkstatt'), cogEl),
      tabs, body,
    );
    return screen;
  }

  private toast(text: string) {
    const t = h('div', { class: 'ability-hint panel', style: 'border-color:var(--gold);z-index:30' }, text);
    this.layer.append(t);
    setTimeout(() => t.remove(), 3000);
  }

  // ───────────────────────── archive ─────────────────────────
  private archive() {
    const s = this.app.save;
    const tabs = h('div', { class: 'tabs' });
    const body = h('div', { class: 'scroll', style: 'flex:1;width:100%;display:flex;justify-content:center' });
    const render = () => {
      clear(tabs);
      for (const [id, label] of [['enemies', 'Gegner'], ['towers', 'Türme'], ['achievements', 'Auszeichnungen'], ['stats', 'Statistik']] as [typeof this.arTab, string][]) {
        const t = h('button', { class: 'tab' + (this.arTab === id ? ' on' : '') }, label);
        onTap(t, () => { this.arTab = id; audio.play('click'); render(); });
        tabs.append(t);
      }
      clear(body);
      if (this.arTab === 'enemies') {
        const grid = h('div', { class: 'egrid' });
        for (const id of ENEMY_ORDER) {
          const d = ENEMIES[id];
          const seen = s.seen.includes(id);
          const traits: string[] = [];
          if (d.flying) traits.push('fliegt');
          if (d.armor >= 5) traits.push('schwer gepanzert');
          else if (d.armor > 0) traits.push('gepanzert');
          if (d.shield) traits.push('Energieschild');
          if (d.boss) traits.push(d.boss.title);
          grid.append(h('div', { class: 'ecard panel' + (seen ? '' : ' unseen') },
            h('img', { src: eIcon(id) }),
            h('div', null,
              h('h4', null, seen ? d.name : '???'),
              h('p', null, seen ? d.desc : 'Noch nicht gesichtet.'),
              seen && traits.length ? h('p', null, traits.join(' · ')) : null,
              seen ? h('p', { class: 'weak' }, 'Schwäche: ' + d.weakness) : null,
            ),
          ));
        }
        body.append(grid);
      } else if (this.arTab === 'towers') {
        const grid = h('div', { class: 'egrid' });
        for (const id of Object.keys(TOWERS) as TowerId[]) {
          const d = TOWERS[id];
          const specs = d.specs.map((sp) => {
            const used = s.specsUsed.includes(`${id}:${sp.id}`);
            return h('p', { class: used ? 'weak' : '' }, `${used ? '✔' : '○'} ${sp.name}: ${sp.desc}`);
          });
          grid.append(h('div', { class: 'ecard panel' },
            h('img', { src: tIcon(id, 2, -1) }),
            h('div', null, h('h4', null, `${d.name} · ${d.role}`), h('p', null, d.desc), ...specs),
          ));
        }
        grid.append(h('div', { class: 'ecard panel' }, h('div', { class: 'medal', style: 'width:3rem;height:3rem' }, '⚗'),
          h('div', null, h('h4', null, 'Synergien'),
            h('p', null, 'Thermoschock: Frost trifft brennende Gegner – die Hitze entlädt sich als Bonusschaden.'),
            h('p', null, 'Verpuffung: Feuer entzündet vergiftete Gegner – Explosion trifft alle in der Nähe.'),
            h('p', null, 'Supraleitung: Energiewaffen (Funkenturm, Lanze) richten an unterkühlten Gegnern +35% Schaden an.'),
            h('p', null, 'Säurefraß: Der Ätzer zersetzt Panzerung – davon profitieren alle kinetischen Türme.'),
            h('p', null, 'Unterbrechen: Betäube einen Boss während seiner Warnung lange genug, und sein Angriff verpufft.'))));
        body.append(grid);
      } else if (this.arTab === 'achievements') {
        const grid = h('div', { class: 'egrid' });
        for (const a of ACHIEVEMENTS) {
          const got = s.achievements.includes(a.id);
          grid.append(h('div', { class: 'ach panel' + (got ? '' : ' off') },
            h('div', { class: 'medal' }, got ? '★' : '?'),
            h('div', null, h('h4', { style: 'margin:0;font-family:Bungee;font-weight:normal;font-size:0.85rem;color:var(--brass2)' }, a.name), h('p', { style: 'margin:0.1rem 0 0;font-size:0.75rem;color:var(--muted)' }, `${a.desc} · +${a.reward} Zahnräder`)),
          ));
        }
        body.append(grid);
      } else {
        const st = s.stats;
        const hours = Math.floor(st.playTime / 3600), mins = Math.floor((st.playTime % 3600) / 60);
        const rows: [string, string][] = [
          ['Einsätze', String(st.runs)], ['Siege', String(st.wins)], ['Zerstörte Gegner', formatNum(st.kills)],
          ['Besiegte Bosse', String(st.bossKills)], ['Erbeutetes Gold', formatNum(st.gold)], ['Gebaute Türme', String(st.towers)],
          ['Verdiente Zahnräder', formatNum(s.cogsEarned)], ['Auszeichnungen', `${s.achievements.length}/${ACHIEVEMENTS.length}`],
          ['Spezialisierungen entdeckt', `${s.specsUsed.length}/${Object.keys(TOWERS).length * 2}`], ['Tagesaufträge', String(s.daily.completed)],
          ['Wochenoperationen', String(s.weekly.completed)], ['Erfüllte Aufträge', String(s.contracts.completed)],
          ['Kommandantenrang', `${s.career.level} · ${rankTitle(s.career.level)}`],
          ['Rekord: Synergien in einem Einsatz', String(s.records.synergies)], ['Rekord: Abschüsse in einem Einsatz', formatNum(s.records.maxKills)],
          ['Bester Endlos-Lauf', String(Math.max(0, ...Object.values(s.maps).map((m) => m?.endless ?? 0)))],
          ['Spielzeit', `${hours} h ${mins} min`],
        ];
        const list = h('div', { class: 'statlist panel' });
        for (const [k, v] of rows) list.append(h('span', null, k), h('b', null, v));
        body.append(list);
      }
    };
    render();
    return h('div', { class: 'screen solid' },
      h('div', { class: 'topbar' }, backButton(() => this.show('title')), h('h2', null, 'Archiv'), h('span')),
      tabs, body,
    );
  }

  // ───────────────────────── operations hub (daily · weekly · contracts) ─────────────────────────
  private daily() {
    const s = this.app.save;
    const key = dailyKey();
    const d = dailyChallenge(key, MAPS.length);
    const done = (s.daily.best[key] ?? 0) >= 99;
    const wk = weeklyKey();
    const w = weeklyChallenge(wk, MAPS.length);
    const wDone = !!s.weekly.done[wk];
    const card = (title: string, sub: string, mapIdx: number, labels: string[], reward: string, isDone: boolean, doneText: string, start: () => void) =>
      h('div', { class: 'panel op-card' },
        h('div', { class: 'thumb', style: `background-image:url(${mapThumb(mapIdx)})` }, h('span', { class: 'op-kind' }, title)),
        h('h3', null, MAPS[mapIdx].name),
        h('div', { class: 'muted' }, sub),
        h('div', { class: 'op-mods' }, ...labels.map((l) => h('div', { class: 'tag' }, l))),
        h('div', null, 'Belohnung: ', h('span', { class: 'cog-count' }, svgEl(ICONS.cog), reward)),
        isDone ? h('div', { class: 'op-done' }, '✔ ' + doneText) : null,
        this.btn(isDone ? 'Erneut spielen' : 'Annehmen', 'play', isDone ? 'dark small' : 'big', start),
      );
    const daily = card('Tagesauftrag', `Vom ${key.split('-').reverse().join('.')} · Serie ${s.daily.streak}`, d.mapIdx, d.mods.label, '40 + Serie', done,
      'Heute erledigt', () => this.app.startRun({ mapIdx: d.mapIdx, mode: 'daily', dailyKey: key }));
    const weekly = card('Wochenoperation', `Kalenderwoche ${wk.split('-W')[1]} · schwer`, w.mapIdx, w.mods.label, '120', wDone,
      'Diese Woche erledigt', () => this.app.startRun({ mapIdx: w.mapIdx, mode: 'weekly', weeklyKey: wk }));
    const cs = s.contracts;
    const list = h('div', { class: 'contracts' });
    cs.list.forEach((c, i) => {
      const f = Math.min(1, c.prog / c.goal);
      const reroll = h('button', { class: 'btn dark small icon-only', title: 'Auftrag tauschen (einmal pro Einsatz)' }, '⟳');
      if (!cs.reroll) { reroll.classList.add('disabled'); reroll.setAttribute('disabled', ''); }
      onTap(reroll, () => { if (!cs.reroll) return; rerollContract(s, i); audio.play('click'); this.app.persist(); this.show('daily'); });
      list.append(h('div', { class: 'contract' },
        h('div', { class: 'c-body' },
          h('div', null, contractText(c)),
          h('div', { class: 'xpbar' }, h('span', { style: `width:${Math.round(f * 100)}%` })),
          h('div', { class: 'muted', style: 'font-size:0.75rem' }, `${Math.min(c.prog, c.goal).toLocaleString('de-DE')} / ${c.goal.toLocaleString('de-DE')}`)),
        h('span', { class: 'cog-count' }, svgEl(ICONS.cog), String(c.reward)),
        reroll));
    });
    const contracts = h('div', { class: 'panel op-card' },
      h('h3', null, 'Aufträge'),
      h('div', { class: 'muted' }, 'Laufen über alle Modi. Fortschritt zählt am Ende jedes Einsatzes – auch bei Niederlagen.'),
      list,
      h('div', { class: 'muted', style: 'font-size:0.75rem' }, cs.reroll ? 'Du kannst einen Auftrag tauschen.' : 'Tauschen wieder möglich nach dem nächsten Einsatz.'),
      h('div', { class: 'muted', style: 'font-size:0.75rem' }, `Erfüllt insgesamt: ${cs.completed}`));
    return h('div', { class: 'screen' },
      h('div', { class: 'topbar' }, backButton(() => this.show('title')), h('h2', null, 'Einsätze'), this.cogs()),
      h('div', { class: 'scroll', style: 'flex:1;width:100%' }, h('div', { class: 'ops' }, daily, weekly, contracts)),
    );
  }

  /** export / import of the save as a text code or file — no server involved */
  private saveTools() {
    const msg = h('div', { class: 'muted', style: 'font-size:0.78rem;min-height:1em' });
    const exp = h('button', { class: 'btn dark small' }, 'Exportieren');
    onTap(exp, () => {
      this.app.persist(true);
      const code = exportSave(this.app.save);
      try {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
        a.download = `boltwerk-spielstand-${new Date().toISOString().slice(0, 10)}.txt`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      } catch { /* download unsupported – clipboard below still works */ }
      navigator.clipboard?.writeText(code).then(() => (msg.textContent = 'Datei gespeichert und Code in die Zwischenablage kopiert.'),
        () => (msg.textContent = 'Datei gespeichert.'));
      audio.play('click');
    });
    const ta = h('textarea', { class: 'import-box', rows: '2', placeholder: 'Spielstand-Code einfügen (BOLTWERK1:…)' }) as HTMLTextAreaElement;
    const file = h('input', { type: 'file', accept: '.txt,text/plain', style: 'display:none' }) as HTMLInputElement;
    const pick = h('button', { class: 'btn dark small' }, 'Datei…');
    onTap(pick, () => file.click());
    file.addEventListener('change', () => { file.files?.[0]?.text().then((t) => { ta.value = t.trim(); msg.textContent = 'Datei geladen – jetzt „Importieren“.'; }); });
    let armed = false;
    const imp = h('button', { class: 'btn small' }, 'Importieren');
    onTap(imp, () => {
      const data = importSave(ta.value);
      if (!data) { msg.textContent = 'Ungültiger Code – bitte vollständig einfügen.'; audio.play('error'); armed = false; imp.textContent = 'Importieren'; return; }
      if (!armed) { armed = true; imp.textContent = 'Überschreiben?'; msg.textContent = `Gefunden: Rang ${data.career.level}, ${data.stats.wins} Siege. Aktueller Stand wird ersetzt.`; return; }
      this.app.save = data;
      this.app.applySettings();
      this.app.persist(true);
      audio.play('upgrade');
      this.show('title');
    });
    return h('div', { class: 'save-tools' },
      h('div', { class: 'row' }, h('span', null, 'Spielstand sichern'), exp),
      h('div', { class: 'row' }, ta, h('div', { style: 'display:flex;flex-direction:column;gap:0.3rem' }, pick, imp)), file, msg);
  }

  // ───────────────────────── settings ─────────────────────────
  private settings() {
    const s = this.app.save.settings;
    const apply = () => { this.app.applySettings(); this.app.persist(); };
    const slider = (label: string, get: () => number, set: (n: number) => void) => {
      const inp = h('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(get()) }) as HTMLInputElement;
      inp.addEventListener('input', () => { set(Number(inp.value)); apply(); });
      inp.addEventListener('change', () => audio.play('click'));
      return h('div', { class: 'row' }, h('span', null, label), inp);
    };
    const toggle = (label: string, get: () => boolean, set: (b: boolean) => void) => {
      const t = h('button', { class: 'toggle' + (get() ? ' on' : '') });
      onTap(t, () => { set(!get()); t.classList.toggle('on', get()); audio.play('click'); apply(); });
      return h('div', { class: 'row' }, h('span', null, label), t);
    };
    let resetArmed = false;
    const reset = h('button', { class: 'btn red small' }, 'Fortschritt löschen');
    onTap(reset, () => {
      if (!resetArmed) { resetArmed = true; reset.textContent = 'Wirklich alles löschen?'; return; }
      this.app.save = resetSave();
      this.app.applySettings();
      this.app.persist(true);
      this.show('title');
    });
    const fs = h('button', { class: 'btn dark small' }, 'Vollbild');
    onTap(fs, () => {
      const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
      if (document.fullscreenElement) document.exitFullscreen();
      else if (el.requestFullscreen) el.requestFullscreen().catch(() => undefined);
      else el.webkitRequestFullscreen?.();
    });
    const panel = h('div', { class: 'settings panel' },
      slider('Musik', () => s.music, (n) => (s.music = n)),
      slider('Effekte', () => s.sfx, (n) => (s.sfx = n)),
      toggle('Bildschirmwackeln', () => s.shake, (b) => (s.shake = b)),
      toggle('Schadenszahlen', () => s.dmgNumbers, (b) => (s.dmgNumbers = b)),
      toggle('Hohe Grafikqualität', () => s.quality === 'high', (b) => (s.quality = b ? 'high' : 'low')),
      toggle('Alle Reichweiten anzeigen', () => s.showRanges, (b) => (s.showRanges = b)),
      toggle('Bauen per Touch bestätigen', () => s.touchConfirm, (b) => (s.touchConfirm = b)),
      h('div', { class: 'row' }, h('span', null, 'Anzeige'), fs),
      this.saveTools(),
      h('div', { class: 'row' }, h('span', { class: 'muted', style: 'font-size:0.8rem' }, 'Speicherstand liegt nur auf diesem Gerät.'), reset),
      h('div', { class: 'muted', style: 'font-size:0.75rem;line-height:1.4' },
        'Tastatur: Leertaste – Welle starten · F – Tempo · R – Reichweiten · Q/W/E – Fähigkeiten · 1–9, 0 – Turm im Baumenü · U – Verbessern · S – Verkaufen · Esc – Pause'),
      h('div', { class: 'muted', style: 'font-size:0.75rem' }, 'BOLTWERK · Grafik, Musik und Sound werden vollständig im Browser erzeugt. Schriften: Bungee & Chakra Petch (SIL OFL).'),
    );
    return h('div', { class: 'screen solid' },
      h('div', { class: 'topbar' }, backButton(() => this.show('title')), h('h2', null, 'Einstellungen'), h('span')),
      h('div', { class: 'scroll', style: 'flex:1;width:100%;display:flex;justify-content:center;align-items:flex-start' }, panel),
    );
  }
}

export { TOWERS };
