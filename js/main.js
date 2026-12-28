import { Session } from './session.js';
import { SKILLS } from './hero.js';
import { World } from './world.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null && k !== '')); return e; };
const SAVE = 'sorokovoy-chtets-1', MINUTES_PER_SECOND = 1 / 30;
const ABILITIES = { str: 'Сила', dex: 'Ловкость', con: 'Телосложение', int: 'Интеллект', wis: 'Мудрость', cha: 'Харизма' };
/** Где стоят люди в каждой сцене после пяти часов. */
const STAGES = {
  reading: 'reading', reading_names: 'reading', reading_order: 'reading', plan: 'reading', plan_blocked: 'reading', cover: 'reading', cover_no: 'reading', taken: 'reading', read_together: 'reading',
  alley_wait: 'alley', alley_seen: 'alley', alley_won: 'cart', rescued: 'cart', end_rescued: 'cart', alley_fled: 'alley', temple: 'temple', end_temple: 'temple',
};

let session, world, sheetOpen = false, drawn = '', lastSave = '', shownLog = 0, aim = -1;

const store = { get() { try { return localStorage.getItem(SAVE) || ''; } catch { return ''; } }, set(v) { try { localStorage.setItem(SAVE, v); } catch { /* память браузера закрыта: играем без сохранения */ } } };
const button = (text, onclick, extra = {}) => el('button', { textContent: text, onclick, ...extra });

function toast(text) {
  const p = el('p', { textContent: text });
  $('toasts').append(p);
  while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  setTimeout(() => p.remove(), 3600);
}

// ---------- начало игры
function menu() {
  const m = $('menu'), save = store.get();
  m.replaceChildren();
  if (save) {
    const probe = new Session({ progression: session.rules, combat: session.fights, story: session.story });
    if (probe.load(save) && probe.mode !== 'ended') m.append(el('div', { className: 'row', style: 'margin:0 0 16px' }, button(`Продолжить: ${probe.hero.name}, ${probe.clockText}`, () => { session.load(save); begin(true); }, { className: 'main' })));
  }
  const card = (name, about, go) => el('button', { onclick: go }, el('b', { textContent: name }), el('small', { textContent: about }));
  const h = session.rules.heroes;
  m.append(el('h2', { textContent: 'За кого играть' }), el('div', { className: 'two' },
    card(h.krion.name, h.krion.about, () => begin(false, { hero: 'krion' })), card(h.pyaty.name, h.pyaty.about, () => begin(false, { hero: 'pyaty' })),
    card('Свой герой', 'Высший эльф из Тир-Крайса. Вы выбираете класс и работу.', own)));
}
function own() {
  const m = $('menu'), { classes, jobs } = session.rules;
  let classId = 'rogue', job = 'washer';
  const draw = () => {
    const pick = (list, value, set) => el('div', { className: 'two' }, ...Object.entries(list).map(([id, x]) => {
      const b = el('button', { onclick: () => { set(id); draw(); } }, el('b', { textContent: x.name }), el('small', { textContent: x.about || (id === 'rogue' ? 'Скрытность, разговоры, скрытая атака.' : 'Самострел, трюковые выстрелы, крепкое здоровье.') }));
      b.setAttribute('aria-pressed', id === value);
      return b;
    }));
    m.replaceChildren(el('h2', { textContent: 'Класс' }), pick(classes, classId, v => { classId = v; }), el('h2', { textContent: 'Работа', style: 'margin-top:16px' }), pick(jobs, job, v => { job = v; }),
      el('div', { className: 'row' }, button('Начать', () => begin(false, { hero: 'own', classId, job }), { className: 'main' }), button('Назад', menu)));
  };
  draw();
}
function begin(loaded, who) {
  if (!loaded) session.newGame({ ...who, seed: crypto.getRandomValues(new Uint32Array(1))[0] });
  $('title').hidden = true;
  $('hud').hidden = false;
  shownLog = 0; drawn = '';
  world.stage = '';
  world.setStage('free');
  world.setHero(session.hero.id, session.ally?.id);
  let spot = [0, 62, Math.PI];
  if (loaded) try { spot = JSON.parse(localStorage.getItem(`${SAVE}-place`)) || spot; } catch { /* место не сохранилось: встаём у входа */ }
  world.place(...spot);
  world.yaw = 0; world.pitch = .2; world.zoom = 9; world.snap = true;
  sheetOpen = false;
  refresh();
}

// ---------- окна
function refresh() {
  const s = session, mode = s.mode;
  s.takeMessages().forEach(toast);
  const pair = `${s.hero.id}/${s.ally?.id || ''}`;
  if (world.pair !== pair) world.setHero(s.hero.id, s.ally?.id);
  if (mode === 'scene' || mode === 'combat') world.setStage(mode === 'combat' ? 'alley' : STAGES[s.node] || (s.fired.has('reading') ? world.stage : 'free'));
  world.setGuardCount(s.flags.has('greys_distracted'));
  const shut = world.stage === 'temple';
  world.city.doors[0].rotation.y = !shut && s.flags.has('doors_open') ? -1.15 : 0;
  world.city.doors[1].rotation.y = shut ? 0 : 1.15;
  world.city.cloak.visible = !s.items.has('grey_cloak');
  world.enabled = mode === 'explore' && !sheetOpen;
  world.setPoints(s.points());
  const panel = $('panel');
  panel.hidden = mode === 'explore' && !sheetOpen;
  $('bar').hidden = !world.enabled;
  world.lift = panel.hidden ? 0 : innerWidth < 700 ? .26 : .2;
  if (!panel.hidden) {
    panel.className = sheetOpen || mode === 'levelup' ? 'tall' : '';
    panel.replaceChildren(...(sheetOpen ? sheet() : { scene, combat, levelup, ended }[mode]()));
    panel.scrollTop = 0;
  }
  stats();
  const save = s.save();
  if (save && save !== lastSave) {
    store.set(lastSave = save);
    try { localStorage.setItem(`${SAVE}-place`, JSON.stringify([world.hero.x, world.hero.z, world.hero.facing])); } catch { /* без сохранения места */ }
  }
}
function stats() {
  const s = session;
  const key = [s.clockText, s.hero.hp, s.hero.level, s.counter('attention'), s.counter('fear'), s.counter('inspiration'), s.hero.maxHp].join();
  if (key === drawn) return;
  drawn = key;
  const item = (label, v, hot) => el('span', { textContent: `${label} ${v}`, className: hot ? 'hot' : '' });
  $('stats').replaceChildren(el('b', { textContent: s.clockText }), item('Хиты', `${s.hero.hp}/${s.hero.maxHp}`), item('Внимание', s.counter('attention'), s.counter('attention') >= 2), item('Страх', s.counter('fear')), item('Вдохновение', s.counter('inspiration')));
}
const choices = (items) => el('div', { className: 'list' }, ...items.map(({ text, note, tone, go, main }, i) => {
  const b = el('button', { onclick: go, className: main ? 'main' : '' }, `${items.length > 1 ? `${i + 1}. ` : ''}${text}`);
  if (note) b.append(el('small', { textContent: note, className: tone || '' }));
  return b;
}));

function die(d, ok) {
  const box = el('div');
  box.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 3 92 27v46L50 97 8 73V27Z" fill="${ok ? '#8fd6a8' : '#ff8468'}"/><path d="M50 3 26 66h48ZM8 27l18 39L50 97l24-31 18-39M8 73l18-7m48 0 18 7" fill="none" stroke="#231104" stroke-opacity=".35" stroke-width="1.5"/><text x="50" y="58">${Number(d)}</text></svg>`;
  return box.firstChild;
}
function scene() {
  const v = session.view, r = v.roll, act = i => { session.choose(i); refresh(); };
  const head = r ? el('div', { className: 'dice' }, die(r.d, r.ok), el('div', {}, el('h2', { textContent: r.ok ? 'Успех' : 'Провал' }), el('p', { textContent: `${r.skill}: ${r.d} на кубике, бонус ${r.bonus < 0 ? '−' : '+'}${Math.abs(r.bonus)}, всего ${r.d + r.bonus}. Нужно ${r.dc}.` }))) : v.speaker && el('h2', { textContent: v.speaker });
  return [head, ...v.paragraphs.map(textContent => el('p', { textContent })), choices(v.options.map((o, i) => ({
    text: o.text, go: () => act(i), main: v.options.length === 1,
    note: o.roll && `${o.roll.skill}, сложность ${o.roll.dc}, шанс ${o.roll.chance}%${o.roll.edge > 0 ? ', преимущество' : o.roll.edge < 0 ? ', помеха' : ''}`,
    tone: o.roll?.edge > 0 ? 'good' : o.roll?.edge < 0 ? 'bad' : '',
  })))].filter(Boolean);
}
function combat() {
  const c = session.combat, over = c.result !== 'going', news = c.log.slice(shownLog).slice(-7);
  if (!c.units[aim]?.enemy || c.units[aim].down) aim = c.units.findIndex(u => u.enemy && !u.down);
  const units = el('div', { className: 'units' }, ...c.units.map((u, i) => {
    const state = u.down ? (u.enemy ? (u.killed ? 'убит' : 'без сознания') : 'не может драться') : [`защита ${u.ac}`, u.jammed && 'осечка', u.hidden && 'спрятался', u.dodging && 'в обороне', u.stunned && 'пропустит ход', u.prone && 'лежит', u.frightened && 'напуган', u.disarmed && 'без оружия', u.grit > 0 && `выдержка ${u.grit}`].filter(Boolean).join(', ');
    const pick = u.enemy && !u.down && !over;
    const e = el(pick ? 'button' : 'div', { onclick: pick ? () => { aim = i; refresh(); } : null, className: `unit${pick && i === aim ? ' aim' : ''}${u.enemy ? ' foe' : ''}${u.down ? ' down' : ''}${!over && i === c.activeIndex ? ' now' : ''}` }, el('b', { textContent: u.name }), el('div', { className: 'hp' }, el('i', { style: `width:${u.hp / u.maxHp * 100}%` })), `${u.hp}/${u.maxHp}, ${state}`);
    return e;
  }));
  const log = el('div', { className: 'log' }, ...news.map(textContent => el('p', { textContent })));
  if (over) return [el('h2', { textContent: { won: 'Бой выигран', lost: 'Вы проиграли', fled: 'Вы ушли' }[c.result] }), units, log, choices([{ text: 'Дальше.', main: true, go: () => { shownLog = 0; session.closeCombat(); refresh(); } }])];
  const mercy = button(c.mercy ? 'Побеждённых щадить' : 'Побеждённых убивать', () => { c.mercy = !c.mercy; refresh(); });
  mercy.setAttribute('aria-pressed', c.mercy);
  return [el('h2', { textContent: `Круг ${c.round}. Ходит ${c.active.name}` }), units, el('p', { className: 'hint', textContent: 'Коснитесь врага, чтобы выбрать цель.' }), log,
    el('div', { className: 'list two' }, ...c.actions().filter(a => a.target < 0 || a.target === aim).map(a => el('button', { onclick: () => { shownLog = c.log.length; c.act(a.id, a.target); refresh(); } }, a.label.split(':')[0], a.bonus ? el('small', { textContent: 'бонусное действие' }) : ''))), el('div', { className: 'row' }, mercy)];
}
function levelup() {
  const p = session.picks[0];
  return [el('h2', { textContent: p.title }), el('p', { textContent: `Уровень ${p.level}. ${p.count > 1 ? `Выберите ещё ${p.count}.` : 'Выберите одно.'}` }),
    choices(p.options.map(o => ({ text: o.name, note: o.desc, go: () => { session.takePick(o.id); refresh(); } })))];
}
function ended() {
  const s = session, name = { temple: 'Онорина в храме', rescued: 'Онорина на свободе', taken: 'Онорину увезли', arrested: 'Вы арестованы' }[s.outcome];
  return [el('h2', { textContent: `Пролог пройден: ${name}` }), el('p', { textContent: `Уровень ${s.hero.level}, вех ${s.reached.size}, Внимание ${s.counter('attention')}, Страх ${s.counter('fear')}. Следующий заход, Канцелярия Тайных Дел, ещё не построен.` }),
    choices([{ text: 'Сыграть пролог заново', main: true, go: () => { store.set(''); $('hud').hidden = $('panel').hidden = true; $('title').hidden = false; world.lift = 0; menu(); } }, { text: 'Посмотреть героя и дневник', go: openSheet }])];
}
function sheet() {
  const s = session, h = s.hero, sign = n => `${n < 0 ? '−' : '+'}${Math.abs(n)}`, item = (a, b) => el('li', {}, el('span', { textContent: a }), el('b', { textContent: b }));
  const taken = Object.values(s.rules.classes[h.classId].levels).flat().flatMap(p => p.options).filter(o => h.has(o.id)).map(o => o.name);
  const next = s.nextLevelAt ? `Вех ${s.reached.size}, до ${h.level + 1} уровня нужно ${s.nextLevelAt}.` : `Вех ${s.reached.size}. Это предел для пролога.`;
  return [el('h2', { textContent: h.name }), el('p', { textContent: `${s.rules.classes[h.classId].name}, ${h.level} уровень. Защита ${h.armor}. ${next}${s.ally ? ` С вами ${s.ally.name}, одобрение ${sign(s.counter(s.ally.id))}.` : ''}` }),
    choices([{ text: 'Закрыть', main: true, go: () => { sheetOpen = false; refresh(); } }]),
    el('h3', { textContent: 'Дневник' }), s.notes.length ? el('ul', { className: 'notes' }, ...s.notes.map(n => el('li', { textContent: s.story.notes[n] }))) : el('p', { textContent: 'Пока пусто: поговорите с людьми на площади.' }),
    el('h3', { textContent: 'Вещи' }), el('p', { textContent: [`${s.counter('gold')} зм`, ...s.itemNames()].join(', ') }),
    taken.length ? el('h3', { textContent: 'Умения' }) : '', taken.length ? el('p', { textContent: taken.join(', ') }) : '',
    el('h3', { textContent: 'Характеристики' }), el('ul', { className: 'facts' }, ...Object.entries(ABILITIES).map(([k, n]) => item(n, `${h.abilities[k]} (${sign(h.mod(k))})`))),
    el('h3', { textContent: 'Навыки' }), el('ul', { className: 'facts' }, ...Object.entries(SKILLS).map(([k, v]) => item(v[1], sign(h.skillBonus(k))))),
    el('h3', { textContent: 'Управление' }), el('p', { textContent: 'Коснитесь земли, чтобы идти, или метки, чтобы подойти к человеку. Проведите пальцем, чтобы повернуть камеру. На клавиатуре: WASD, E для действия, C чтобы красться, цифры для ответов. Оранжевые секторы показывают, куда смотрят серые. Красная метка — дело, которое лучше делать, пока вас не видят.' })].filter(Boolean);
}
function openSheet() { sheetOpen = true; refresh(); }

function visit(id) {
  if (!session.visit(id, world.seen)) return;
  world.faceTo(id);
  sneak(false);
  refresh();
}
function sneak(on) { world.setSneak(on); $('sneak').setAttribute('aria-pressed', on); }

/** Имена над метками. Дальние подписи прячутся, если налезают на ближние. */
function drawLabels(show) {
  const box = $('labels'), placed = [];
  const list = show ? world.labels() : [];
  for (const l of list) {
    const half = l.name.length * 4 + 6;
    if (placed.some(p => Math.abs(p.x - l.x) < p.half + half && Math.abs(p.y - l.y) < 20)) continue;
    placed.push({ ...l, half });
  }
  while (box.children.length < placed.length) box.append(el('span'));
  [...box.children].forEach((e, i) => {
    const p = placed[i];
    e.hidden = !p;
    if (!p) return;
    if (e.textContent !== p.name) e.textContent = p.name;
    e.style.transform = `translate(${p.x}px,${p.y - 24}px) translateX(-50%)`;
  });
}

// ---------- запуск
async function boot() {
  const load = async name => { const r = await fetch(`data/${name}.json`); if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.json(); };
  const [progression, fights, story, city] = await Promise.all(['progression', 'combat', 'prologue', 'city'].map(load));
  session = new Session({ progression, combat: fights, story });
  world = new World($('view'), city, story.points);
  world.onTapPoint = visit;
  world.setPoints([]);
  // заставка: вид на храм через площадь
  world.place(-14, -24); world.yaw = .5; world.pitch = .13; world.zoom = 17; world.snap = true;
  menu();
  $('sneak').onclick = () => sneak(!world.hero.crouch);
  $('sheet').onclick = () => { sheetOpen = !sheetOpen; refresh(); };
  $('wait').onclick = () => { session.advance(Math.max(0, 1020 - session.minutes)); refresh(); };
  $('use').onclick = () => visit($('use').dataset.id);
  addEventListener('keydown', e => {
    if (e.repeat || !$('title').hidden) return;
    if (e.code === 'KeyE' && !$('use').hidden && world.enabled) visit($('use').dataset.id);
    if (e.code === 'KeyC' && world.enabled) sneak(!world.hero.crouch);
    if (e.code === 'Escape' && sheetOpen) { sheetOpen = false; refresh(); }
    const n = +e.key;
    if (n && !$('panel').hidden) $('panel').querySelectorAll('.list button')[n - 1]?.click();
  });
  let last = performance.now(), near = '';
  const names = Object.fromEntries(story.points.map(p => [p.id, p.name]));
  const frame = now => {
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    const playing = world.enabled && $('title').hidden;
    world.update(dt, playing);
    if (playing) {
      session.advance(dt * MINUTES_PER_SECOND);
      if (session.mode !== 'explore') { sneak(false); refresh(); } else stats();
      const id = world.enabled ? world.nearest() || '' : '';
      if (id !== near) { near = id; $('use').hidden = !id; if (id) { $('use').dataset.id = id; $('use').textContent = names[id]; } }
    } else if (near) { near = ''; $('use').hidden = true; }
    drawLabels(playing && world.enabled);
    $('watch').hidden = !(playing && world.seen);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  window.game = { get session() { return session; }, world, refresh };
}
boot().catch(e => { console.error(e); $('loading').textContent = `Не получилось запустить игру: ${e.message}. Нужен браузер с поддержкой WebGL. Попробуйте обновить страницу.`; });
