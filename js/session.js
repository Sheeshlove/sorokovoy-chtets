import { Dice, chancePercent, edgeOf } from './dice.js';
import { Hero, SKILLS, THRESHOLDS, levelFor } from './hero.js';
import { Combat } from './combat.js';

const LEVEL_CAP = 5;
const list = v => v == null ? [] : Array.isArray(v) ? v : [v];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const RANGE = { attention: [0, 6], fear: [0, 6], inspiration: [0, 3], gold: [0, 9999] };

/** Вся игра без картинки: герой, время, сюжет, бой, сохранение. */
export class Session {
  constructor(data) { this.rules = data.progression; this.fights = data.combat; this.story = data.story; this.started = false; }

  newGame({ hero, classId = '', job = '', seed = 1 }) {
    const h = Hero.create(this.rules, hero, classId, job);
    if (!h) return false;
    Object.assign(this, {
      started: true, hero: h, ally: null, dice: new Dice(seed), minutes: this.story.start, counters: { inspiration: 1, gold: 15 },
      flags: new Set(), items: new Set(job ? this.rules.jobs[job].items : []), reached: new Set(), fired: new Set(), used: new Set(), seen: new Set(),
      notes: [], messages: [], node: '', outcome: '', finished: false, watched: false, view: null, roll: null, combat: null, fightId: '', queued: '',
    });
    this.#enter(this.story.opening);
    return true;
  }

  /** scene, combat, levelup, explore или ended. */
  get mode() {
    if (this.combat) return 'combat';
    if (this.node) return 'scene';
    if (this.picks.length) return 'levelup';
    return this.finished ? 'ended' : 'explore';
  }
  get picks() { return this.hero.pending(this.rules); }
  get nextLevelAt() { return this.hero.level >= LEVEL_CAP ? 0 : THRESHOLDS[this.hero.level - 3]; }
  get clockText() {
    const m = Math.floor(this.minutes), p = n => String(n).padStart(2, '0');
    return `день ${Math.floor(m / 1440) + 1}, ${p(Math.floor(m / 60) % 24)}:${p(m % 60)}`;
  }
  counter(name) { return this.counters[name] || 0; }
  itemNames() { return [...this.items].map(i => this.story.items[i]); }
  takeMessages() { return this.messages.splice(0); }

  test(c) {
    if (c[0] === '!') return !this.test(c.slice(1));
    const n = c.match(/^(\w+)(>=|<=|=|<|>)(-?\d+)$/);
    if (n) {
      const v = n[1] === 'time' ? Math.floor(this.minutes) : n[1] === 'level' ? this.hero.level : this.counter(n[1]), k = +n[3];
      return { '>=': v >= k, '<=': v <= k, '=': v === k, '<': v < k, '>': v > k }[n[2]];
    }
    const [kind, what] = c.split(':');
    if (what === undefined) return c === 'watched' ? this.watched : this.flags.has(c);
    switch (kind) {
      case 'item': return this.items.has(what);
      case 'hero': return this.hero.id === what;
      case 'class': return this.hero.classId === what;
      case 'has': return this.hero.has(what);
      case 'job': return this.hero.job === what;
      case 'with': return this.ally?.id === what;
    }
    throw new Error(`Неизвестное условие: ${c}`);
  }
  #all(v) { return list(v).every(c => this.test(c)); }
  #any(v) { return list(v).some(c => this.test(c)); }

  #apply(effects) { for (const e of list(effects)) this.#effect(e); }
  #effect(e) {
    const s = this.story, n = e.match(/^(\w+)([+-]\d+)$/);
    if (n) return this.#count(n[1], +n[2]);
    if (e === 'end') { this.finished = true; return; }
    const [kind, what] = e.split(':');
    switch (kind) {
      case 'set': this.flags.add(what); return;
      case 'clear': this.flags.delete(what); return;
      case 'lose': this.items.delete(what); return;
      case 'outcome': this.outcome = what; return;
      case 'combat': this.queued = what; return;
      case 'get': if (!this.items.has(what)) { this.items.add(what); this.messages.push(`Получено: ${s.items[what]}`); } return;
      case 'note': if (!this.notes.includes(what)) { this.notes.push(what); this.messages.push('Записано в дневник'); } return;
      case 'milestone':
        if (this.reached.has(what)) return;
        this.reached.add(what);
        this.messages.push(`Веха: ${s.milestones[what]}`);
        while (this.hero.level < levelFor(this.reached.size, LEVEL_CAP)) {
          this.hero.levelUp();
          this.messages.push(`Новый уровень: ${this.hero.level}`);
          this.#raiseAlly();
        }
        return;
      case 'join':
        if (what === this.hero.id) return;
        this.ally = Hero.create(this.rules, what);
        this.ally.autoPick(this.rules);
        this.#raiseAlly();
        this.messages.push(`С вами идёт ${this.ally.name}`);
        return;
    }
    throw new Error(`Неизвестное действие: ${e}`);
  }
  #raiseAlly() { while (this.ally && this.ally.level < this.hero.level) { this.ally.levelUp(); this.ally.autoPick(this.rules); } }
  #count(name, by) {
    if (name === 'time') { this.minutes += by; return; }
    if (name === this.hero.id) return;
    const before = this.counter(name), after = clamp(before + by, ...(RANGE[name] || [-3, 3])), d = after - before;
    this.counters[name] = after;
    if (d) this.messages.push(`${this.story.counters[name]} ${d > 0 ? '+' : '−'}${Math.abs(d)}`);
  }

  points() { return this.story.points.map(p => ({ ...p, available: this.#all(p.if) })); }
  /** Начинает сцену у точки. watched: в этот момент героя видит стража. */
  visit(id, watched = false) {
    const p = this.story.points.find(x => x.id === id);
    if (this.mode !== 'explore' || !p || !this.#all(p.if)) return false;
    this.watched = watched && !!p.illicit;
    this.#enter(p.scene);
    return true;
  }
  /** Идёт время прогулки. Может сама начать сцену по расписанию. */
  advance(minutes) { if (this.mode === 'explore') { this.minutes += minutes; this.#schedule(); } }
  #schedule() {
    if (this.mode !== 'explore') return;
    const s = this.story.schedule.find(x => this.minutes >= x.at && !this.fired.has(x.scene) && this.#all(x.if));
    if (s) { this.fired.add(s.scene); this.#enter(s.scene); }
  }

  #enter(id) {
    const n = this.story.nodes[id];
    if (!n) throw new Error(`Нет сцены: ${id}`);
    this.node = id;
    this.roll = null;
    this.seen.add(id);
    this.#apply(n.do);
    if (this.queued) this.#startCombat(); else this.#refresh();
  }
  #leave() { this.node = ''; this.view = null; this.watched = false; if (!this.finished) this.#schedule(); }
  #refresh() {
    if (!this.node) { this.view = null; return; }
    const n = this.story.nodes[this.node];
    this.view = {
      speaker: n.speaker || '',
      paragraphs: list(n.text).filter(t => typeof t === 'string' || this.#all(t.if)).map(t => t.text ?? t),
      options: n.options.map((o, index) => ({ o, index })).filter(({ o, index }) => this.#all(o.if) && !(o.once && this.used.has(`${this.node}#${index}`)))
        .map(({ o, index }) => ({ index, text: o.text, roll: o.roll && this.#odds(o.roll) })),
    };
  }
  #odds(r) {
    const edge = edgeOf(this.#any(r.adv), this.#any(r.dis)), bonus = this.hero.skillBonus(r.skill);
    return { skill: SKILLS[r.skill][1], dc: r.dc, bonus, edge, chance: chancePercent(bonus, r.dc, edge) };
  }
  #throwDice(index) {
    const odds = this.#odds(this.story.nodes[this.node].options[index].roll), d = this.dice.d20(odds.edge);
    const ok = d === 20 || (d !== 1 && d + odds.bonus >= odds.dc), left = this.counter('inspiration');
    this.roll = { ...odds, index, d, ok };
    this.view = { speaker: '', paragraphs: [], roll: this.roll, options: [{ text: 'Дальше.' }] };
    if (!ok && left > 0) this.view.options.push({ text: `Перебросить за вдохновение. Осталось: ${left}.` });
  }
  choose(i) {
    if (this.mode !== 'scene' || !this.view.options[i]) return false;
    const options = this.story.nodes[this.node].options;
    if (this.roll) {
      const { index, ok } = this.roll, o = options[index];
      if (i === 1) { this.counters.inspiration--; this.#throwDice(index); return true; }
      this.roll = null;
      this.#apply(ok ? o.okDo : o.failDo);
      this.#go(ok ? o.ok : o.fail);
      return true;
    }
    const { index } = this.view.options[i], o = options[index];
    if (o.once) this.used.add(`${this.node}#${index}`);
    this.#apply(o.do);
    if (o.roll) this.#throwDice(index); else this.#go(o.to);
    return true;
  }
  #go(to) { if (this.queued) this.#startCombat(); else if (to) this.#enter(to); else this.#leave(); }

  #startCombat() {
    const id = this.queued, e = this.fights.encounters[id];
    if (!e) throw new Error(`Нет боя: ${id}`);
    this.queued = '';
    this.fightId = id;
    this.combat = new Combat(e, this.fights.enemies, [this.hero, ...(this.ally ? [this.ally] : [])], {
      surprise: this.#any(e.surpriseIf), fewer: list(e.fewerIf).filter(c => this.test(c)).length, seed: this.dice.roll(1e6),
    });
  }
  /** Игрок посмотрел итог боя и нажал «Дальше». */
  closeCombat() {
    const c = this.combat;
    if (!c || c.result === 'going') return;
    this.hero.hp = Math.max(1, c.units[0].hp);
    if (this.ally) this.ally.hp = Math.max(1, c.units[1].hp);
    this.combat = null;
    if (c.anyKilled) { this.flags.add('killed_guard'); this.#count('fear', 1); }
    this.#enter(this.fights.encounters[this.fightId][c.result]);
  }
  takePick(id) {
    if (this.mode !== 'levelup' || !this.hero.take(this.rules, id)) return false;
    this.#schedule();
    return true;
  }

  /** Сохранить можно всегда, кроме боя и показанного броска. */
  save() {
    if (!this.started || this.combat || this.roll) return '';
    const pick = k => [...this[k]];
    return JSON.stringify({
      version: 1, hero: this.hero, ally: this.ally, minutes: this.minutes, seed: this.dice.state, counters: this.counters, notes: this.notes, node: this.node,
      outcome: this.outcome, finished: this.finished, watched: this.watched,
      flags: pick('flags'), items: pick('items'), reached: pick('reached'), fired: pick('fired'), used: pick('used'), seen: pick('seen'),
    });
  }
  load(text) {
    let d;
    try { d = JSON.parse(text); } catch { return false; }
    if (d?.version !== 1 || !d.hero || (d.node && !this.story.nodes[d.node])) return false;
    Object.assign(this, {
      started: true, hero: Hero.from(d.hero), ally: d.ally && Hero.from(d.ally), minutes: d.minutes, dice: new Dice(d.seed), counters: { ...d.counters }, notes: [...d.notes],
      node: d.node, outcome: d.outcome, finished: d.finished, watched: d.watched, messages: [], roll: null, combat: null, queued: '', fightId: '',
    });
    for (const k of ['flags', 'items', 'reached', 'fired', 'used', 'seen']) this[k] = new Set(d[k]);
    this.#refresh();
    return true;
  }
}
