import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Dice, chancePercent, edgeOf } from '../js/dice.js';
import { Hero, SKILLS, levelFor } from '../js/hero.js';
import { Combat } from '../js/combat.js';
import { Session } from '../js/session.js';

const read = f => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url)));
const data = { progression: read('progression'), combat: read('combat'), story: read('prologue') };
const rules = data.progression, list = v => v == null ? [] : [].concat(v);
const start = (who, seed = 5) => {
  const s = new Session(data);
  assert.ok(s.newGame({ ...who, seed }));
  while (s.mode === 'scene') s.choose(0);
  while (s.mode === 'levelup') s.takePick(s.picks[0].options[0].id);
  return s;
};
const washer = { hero: 'own', classId: 'rogue', job: 'washer' };

test('кубики и шансы', () => {
  assert.equal(chancePercent(5, 15, 0), 55);
  assert.equal(chancePercent(20, 5, 0), 95);
  assert.equal(chancePercent(-5, 30, 0), 5);
  assert.equal(chancePercent(5, 15, 1), 80);
  assert.equal(edgeOf(true, true), 0);
  const d = new Dice(7), mean = e => { let s = 0; for (let i = 0; i < 40000; i++) s += d.d20(e); return s / 40000; };
  assert.ok(Math.abs(mean(0) - 10.5) < .2 && Math.abs(mean(1) - 13.82) < .2 && Math.abs(mean(-1) - 7.18) < .2);
});

test('прокачка героя', () => {
  assert.deepEqual([2, 3, 7, 20].map(n => levelFor(n, 5)), [3, 4, 5, 5]);
  assert.equal(levelFor(20, 8), 8);
  const k = Hero.create(rules, 'krion');
  assert.equal(k.skillBonus('persuasion'), 5);
  assert.equal(k.take(rules, 'asi:dex'), false);
  assert.ok(k.take(rules, 'thief') && k.take(rules, 'exp:persuasion') && !k.take(rules, 'exp:persuasion') && k.take(rules, 'exp:stealth'));
  assert.equal(k.skillBonus('persuasion'), 7);
  assert.equal(k.pending(rules).length, 0);
  const hp = k.maxHp;
  k.levelUp();
  assert.equal(k.maxHp, hp + 6);
  assert.ok(k.take(rules, 'tough'));
  assert.equal(k.hp, hp + 14);
  const copy = Hero.from(JSON.parse(JSON.stringify(k)));
  assert.deepEqual(copy, k);
  assert.equal(Hero.create(rules, 'nobody'), null);
  assert.equal(Hero.create(rules, 'own'), null);
});

test('бой: подготовка и спутник помогают, пощада никого не убивает', t => {
  const p = Hero.create(rules, 'pyaty'), k = Hero.create(rules, 'krion');
  p.autoPick(rules); k.autoPick(rules);
  const e = data.combat.encounters.alley, wins = {};
  for (const [name, party, opt] of [['один', [p], {}], ['один, с подготовкой', [p], { surprise: true, fewer: 1 }], ['вдвоём', [p, k], {}], ['вдвоём, с подготовкой', [p, k], { surprise: true, fewer: 1 }]]) {
    let won = 0;
    for (let seed = 1; seed <= 1000; seed++) {
      const c = new Combat(e, data.combat.enemies, party, { ...opt, seed });
      let steps = 0;
      while (c.result === 'going') {
        assert.ok(++steps < 2000);
        const a = c.actions(), get = id => a.find(x => x.id === id);
        const best = (c.active.hp < 12 && get('wind')) || get('repair') || get('surge') || get('hide') || get('trick_daze') || get('attack') || get('end');
        assert.ok(c.act(best.id, best.target));
      }
      assert.equal(c.anyKilled, false);
      if (c.result === 'won') won++;
    }
    wins[name] = won / 10;
  }
  t.diagnostic(`победы, %: ${JSON.stringify(wins)}`);
  assert.ok(wins['один'] > 2 && wins['один'] < wins['вдвоём'] && wins['вдвоём'] < wins['вдвоём, с подготовкой'] && wins['один, с подготовкой'] > 50);
  const c = new Combat(e, data.combat.enemies, [p], { seed: 3 });
  assert.equal(c.act('attack', 0), false);
});

test('если стоять без дела, чтение начинается само', () => {
  const s = start({ hero: 'krion' });
  s.advance(29);
  assert.equal(s.mode, 'explore');
  assert.equal(s.clockText, 'день 1, 16:59');
  s.advance(1);
  assert.equal(s.node, 'reading');
});

test('если время вышло посреди разговора, чтение начинается после него', () => {
  const s = start(washer);
  s.advance(29.5);
  s.visit('step');
  s.choose(0);
  assert.equal(s.node, 'reading');
});

test('взгляд стражи даёт помеху', () => {
  const s = start(washer);
  s.visit('chapel');
  const calm = s.view.options[0].roll.chance;
  s.choose(1);
  s.visit('chapel', true);
  assert.equal(s.view.options[0].roll.edge, -1);
  assert.ok(s.view.options[0].roll.chance < calm);
});

test('сохранение возвращает ту же игру', () => {
  const s = start({ hero: 'own', classId: 'fighter', job: 'ferryman' }, 11);
  s.advance(4);
  s.visit('alley');
  const t = new Session(data);
  assert.equal(t.save(), '');
  assert.equal(t.load('мусор'), false);
  assert.equal(t.load('{}'), false);
  assert.ok(t.load(s.save()));
  assert.equal(t.save(), s.save());
  for (let i = 0; i < 6 && s.mode === 'scene'; i++) { s.choose(0); t.choose(0); }
  assert.equal(t.save(), s.save());
});

test('все ссылки, условия и записи в сюжете существуют', () => {
  const { story, combat } = data, made = new Set(['killed_guard', 'watched']), asked = new Set();
  const effects = v => list(v).forEach(e => {
    const [kind, what] = e.split(':');
    if (kind === 'set') made.add(what);
    if (kind === 'note') assert.ok(story.notes[what], e);
    if (kind === 'milestone') assert.ok(story.milestones[what], e);
    if (kind === 'get' || kind === 'lose') assert.ok(story.items[what], e);
    if (kind === 'combat') assert.ok(combat.encounters[what], e);
  });
  const conditions = v => list(v).forEach(c => { c = c.replace('!', ''); if (/^\w+$/.test(c)) asked.add(c); });
  for (const [id, n] of Object.entries(story.nodes)) {
    effects(n.do);
    list(n.text).forEach(t => conditions(t.if));
    const alone = n.options.filter(o => !o.once && list(o.if).length < 2).map(o => list(o.if)[0]);
    assert.ok(alone.some(c => !c || alone.includes(`!${c}`)), `в сцене ${id} может не остаться вариантов`);
    for (const o of n.options) {
      [o.do, o.okDo, o.failDo].forEach(effects);
      [o.if, o.roll?.adv, o.roll?.dis].forEach(conditions);
      for (const k of ['to', 'ok', 'fail']) if (o[k]) assert.ok(story.nodes[o[k]], `${id} → ${o[k]}`);
      if (o.roll) assert.ok(SKILLS[o.roll.skill] && o.ok && o.fail, id);
    }
  }
  for (const p of story.points) { assert.ok(story.nodes[p.scene]); conditions(p.if); }
  for (const e of Object.values(combat.encounters)) {
    [e.surpriseIf, e.fewerIf].forEach(conditions);
    for (const k of ['won', 'lost', 'fled']) assert.ok(story.nodes[e[k]]);
  }
  assert.deepEqual([...asked].filter(a => !made.has(a)), []);
});

test('20 000 случайных прохождений: тупиков нет, все сцены и исходы встречаются', t => {
  const outcomes = {}, seen = new Set(), s = new Session(data), runs = 20000;
  let longest = 0;
  for (let i = 1; i <= runs; i++) {
    const d = new Dice(Math.imul(i, 2654435761)), pick = a => a[d.roll(a.length) - 1];
    s.newGame({ ...pick([{ hero: 'krion' }, { hero: 'pyaty' }, { hero: 'own', classId: pick(['rogue', 'fighter']), job: pick(['washer', 'ferryman']) }]), seed: i });
    let steps = 0;
    while (s.mode !== 'ended') {
      assert.ok(++steps < 3000, `застряло: ${s.node}`);
      if (s.mode === 'scene') s.choose(d.roll(s.view.options.length) - 1);
      else if (s.mode === 'levelup') assert.ok(s.takePick(pick(s.picks[0].options).id));
      else if (s.mode === 'combat') {
        if (s.combat.result !== 'going') { s.closeCombat(); continue; }
        s.combat.mercy = d.roll(2) === 1;
        const a = pick(s.combat.actions());
        assert.ok(s.combat.act(a.id, a.target));
      } else {
        const open = s.points().filter(p => p.available);
        s.advance(open.length && d.roll(8) > 1 ? .7 : 5);
        if (s.mode === 'explore' && open.length) s.visit(pick(open).id, d.roll(3) === 1);
      }
    }
    longest = Math.max(longest, steps);
    outcomes[s.outcome] = (outcomes[s.outcome] || 0) + 1;
    s.seen.forEach(n => seen.add(n));
  }
  assert.deepEqual(Object.keys(data.story.nodes).filter(n => !seen.has(n)), []);
  assert.deepEqual(Object.keys(outcomes).sort(), ['arrested', 'rescued', 'taken', 'temple']);
  t.diagnostic(`исходы: ${JSON.stringify(outcomes)}, самое длинное прохождение: ${longest} шагов`);
});
