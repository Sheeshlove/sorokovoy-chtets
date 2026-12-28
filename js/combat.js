import { Dice, edgeOf } from './dice.js';

const TRICKS = {
  trick_disarm: 'Обезоружить', trick_push: 'Оттолкнуть', trick_trip: 'Сбить с ног', trick_daze: 'Оглушить',
  trick_menace: 'Запугать', trick_pierce: 'Пробить двоих', trick_violent: 'Усилить урон',
};

function fromHero(h) {
  const dex = h.mod('dex'), gun = h.classId === 'fighter';
  return {
    name: h.name, enemy: false, hp: Math.max(1, h.hp), maxHp: h.maxHp, ac: h.armor,
    attack: h.proficiency + dex + (h.has('style_archery') ? 2 : 0), dice: 1, sides: gun ? 10 : 6, bonus: dex,
    attacks: gun && h.level >= 5 ? 2 : 1, dex, con: h.mod('con'), wis: h.mod('wis'), dexSave: dex + (gun ? 0 : h.proficiency),
    misfire: gun ? 1 : 0, grit: gun ? Math.max(1, h.mod('wis')) : 0, trickDc: 8 + h.proficiency + dex,
    tricks: gun ? [...Object.keys(TRICKS), 'trick_aim'].filter(t => h.has(t)) : [],
    secondWind: gun, surge: gun, cunning: !gun, stealth: h.skillBonus('stealth'),
    sneak: gun ? 0 : Math.floor((h.level + 1) / 2), uncanny: !gun && h.level >= 5,
  };
}

/** Пошаговый бой: действие и бонусное действие на ход. Игрок управляет героем и спутником. */
export class Combat {
  constructor(encounter, enemies, party, { surprise = false, fewer = 0, seed = 1 } = {}) {
    this.dice = new Dice(seed);
    this.surprise = surprise;
    /** Щадить побеждённых: последний удар оглушает. */
    this.mercy = true;
    this.log = [encounter.intro];
    this.result = 'going';
    const foes = encounter.enemies.slice(0, Math.max(1, encounter.enemies.length - fewer));
    const total = {}, n = {};
    for (const id of foes) total[id] = (total[id] || 0) + 1;
    this.units = [...party.map(fromHero), ...foes.map(id => {
      const e = enemies[id];
      n[id] = (n[id] || 0) + 1;
      return { attacks: 1, ...e, enemy: true, maxHp: e.hp, name: total[id] > 1 ? `${e.name} ${n[id]}` : e.name, grit: 0, misfire: 0, tricks: [] };
    })];
    this.order = this.units.map((u, i) => [this.dice.roll(20) + u.dex, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(x => x[1]);
    this.turn = 0;
    this.round = 1;
    if (surprise) this.log.push('Враги застигнуты врасплох и пропускают первый круг.');
    this.#begin();
    this.#runEnemies();
  }
  get activeIndex() { return this.order[this.turn]; }
  get active() { return this.units[this.activeIndex]; }
  get anyKilled() { return this.units.some(u => u.killed); }
  #standing(enemy, except = null) { return this.units.filter(u => u.enemy === enemy && !u.down && u !== except); }

  actions() {
    const f = this.active, t = this.used, out = [];
    if (this.result !== 'going' || f.enemy) return out;
    const add = (id, label, target = -1, bonus = false) => out.push({ id, label, target, bonus });
    if (!f.jammed && (!t.action || t.left > 0)) {
      this.units.forEach((u, i) => {
        if (!u.enemy || u.down) return;
        add('attack', `Атаковать: ${u.name}`, i);
        if (f.grit > 0) for (const k of f.tricks) if (TRICKS[k]) add(k, `${TRICKS[k]}: ${u.name}`, i);
      });
    }
    if (!t.action) {
      if (f.jammed) add('repair', 'Починить самострел');
      add('dodge', 'Уклоняться');
      add('flee', 'Бежать');
    }
    if (!t.bonus) {
      if (f.cunning && !f.hidden) add('hide', 'Спрятаться', -1, true);
      if (f.secondWind && f.hp < f.maxHp) add('wind', 'Второе дыхание', -1, true);
      if (f.grit > 0 && !f.aiming && f.tricks.includes('trick_aim')) add('trick_aim', 'Прицелиться наверняка', -1, true);
    }
    if (t.action && f.surge) add('surge', 'Всплеск действий');
    add('end', 'Закончить ход');
    return out;
  }

  /** Выполняет действие игрока. Ходы врагов проигрываются сами, до следующего хода игрока. */
  act(id, target = -1) {
    if (!this.actions().some(a => a.id === id && a.target === target)) return false;
    const f = this.active, t = this.used, say = s => this.log.push(s);
    const other = () => { t.action = true; t.left = 0; };
    if (id === 'trick_aim') { f.grit--; f.aiming = true; t.bonus = true; say(`${f.name} прицеливается.`); }
    else if (id === 'attack' || id.startsWith('trick_')) this.#attack(f, this.units[target], id);
    else if (id === 'repair') { other(); f.jammed = false; say(`${f.name} чинит самострел.`); }
    else if (id === 'dodge') { other(); f.dodging = true; say(`${f.name} уходит в оборону.`); }
    else if (id === 'flee') {
      other();
      if (this.dice.roll(20) + f.dexSave >= 13) { this.result = 'fled'; say('Герой уходит переулками.'); }
      else say('Уйти не удалось: дорогу перекрыли.');
    } else if (id === 'hide') {
      t.bonus = true;
      const eyes = Math.max(...this.#standing(true).map(u => 10 + u.perception));
      f.hidden = this.dice.roll(20) + f.stealth >= eyes;
      say(f.name + (f.hidden ? ' пропадает из виду.' : ' не находит укрытия.'));
    } else if (id === 'wind') {
      t.bonus = true;
      f.secondWind = false;
      const heal = Math.min(f.maxHp - f.hp, this.dice.roll(10) + 3);
      f.hp += heal;
      say(`${f.name} переводит дух: +${heal} хитов.`);
    } else if (id === 'surge') { f.surge = false; t.action = false; t.left = 0; say(`${f.name} действует ещё раз.`); }
    else { this.#next(); this.#runEnemies(); }
    this.#judge();
    return true;
  }

  #attack(f, u, id) {
    const t = this.used, trick = id !== 'attack', violent = id === 'trick_violent';
    if (!t.action) { t.action = true; t.left = f.attacks; }
    t.left--;
    if (trick) f.grit--;
    const hit = this.#strike(f, u, violent ? 1 : 0);
    if (!hit || !trick) return;
    const effect = {
      trick_disarm: ['con', 'disarmed', 'роняет оружие и бьёт кулаками.'], trick_push: ['con', 'stunned', 'отлетает к стене и теряет ход.'],
      trick_trip: ['con', 'prone', 'падает.'], trick_daze: ['con', 'stunned', 'не может прийти в себя и пропускает ход.'], trick_menace: ['wis', 'frightened', 'пугается и бьёт с помехой.'],
    }[id];
    if (effect && !u.down && this.dice.roll(20) + u[effect[0]] < f.trickDc) { u[effect[1]] = true; this.log.push(`${u.name} ${effect[2]}`); }
    if (id === 'trick_pierce') {
      const second = this.#standing(true, u)[0];
      if (second) { this.log.push('Болт летит дальше.'); this.#strike(f, second); }
    }
  }

  /** Удар. extra: лишний кубик урона, с ним осечка вероятнее. */
  #strike(a, u, extra = 0) {
    const edge = edgeOf(a.hidden || a.aiming || u.stunned || u.prone, u.dodging || a.frightened);
    const d = this.dice.d20(edge), total = d + a.attack;
    a.hidden = a.aiming = false;
    if (a.misfire && d <= a.misfire + extra) { a.jammed = true; this.log.push(`${a.name}: осечка, самострел заклинило.`); return false; }
    if (d === 1 || (d !== 20 && total < u.ac)) { this.log.push(`${a.name} промахивается. Цель: ${u.name}, ${total} против защиты ${u.ac}.`); return false; }
    const crit = d === 20 ? 2 : 1;
    let damage = this.dice.roll(a.disarmed ? 4 : a.sides, (a.dice + extra) * crit) + a.bonus, sneak = '';
    if (a.sneak && !this.used.sneak && edge >= 0 && (edge > 0 || this.#standing(false, a).length)) {
      this.used.sneak = true;
      damage += this.dice.roll(6, a.sneak * crit);
      sneak = ', скрытая атака';
    }
    if (u.uncanny && !u.dodged) { u.dodged = true; damage = Math.max(1, Math.floor(damage / 2)); this.log.push(`${u.name} уворачивается, урон вдвое меньше.`); }
    this.log.push(`${a.name} попадает. Цель: ${u.name}, урон ${damage}${sneak}${crit === 2 ? ', критический удар' : ''}.`);
    u.hp = Math.max(0, u.hp - damage);
    if (!u.hp) {
      u.down = true;
      u.killed = u.enemy && !this.mercy;
      this.log.push(u.enemy ? `${u.name} ${u.killed ? 'погибает.' : 'теряет сознание.'}` : `${u.name} больше не может драться.`);
    }
    return true;
  }
  #judge() {
    if (this.result === 'going') this.result = !this.#standing(true).length ? 'won' : !this.#standing(false).length ? 'lost' : 'going';
    return this.result !== 'going';
  }
  #begin() {
    this.used = { action: false, bonus: false, sneak: false, left: 0 };
    this.active.dodging = this.active.dodged = false;
  }
  #next() {
    do {
      if (++this.turn >= this.order.length) { this.turn = 0; this.round++; this.surprise = false; }
    } while (this.active.down);
    this.#begin();
  }
  #runEnemies() {
    while (this.result === 'going' && this.active.enemy) {
      this.#enemyTurn(this.active);
      if (this.#judge()) return;
      this.#next();
    }
  }
  #enemyTurn(f) {
    if (this.surprise) return;
    if (f.stunned) { f.stunned = false; return; }
    f.prone = false;
    for (let i = 0; i < f.attacks; i++) {
      const target = this.#standing(false).filter(u => !u.hidden).sort((a, b) => a.hp - b.hp)[0];
      if (!target) { if (this.#standing(false).length) this.log.push(`${f.name} ищет противника и не находит.`); break; }
      this.#strike(f, target);
    }
    f.frightened = false;
    if (f.disarmed) { f.disarmed = false; this.log.push(`${f.name} поднимает оружие.`); }
  }
}
