/** Навык: характеристика и название. */
export const SKILLS = {
  athletics: ['str', 'Атлетика'], acrobatics: ['dex', 'Акробатика'], stealth: ['dex', 'Скрытность'], sleight: ['dex', 'Ловкость рук'],
  history: ['int', 'История'], investigation: ['int', 'Анализ'], insight: ['wis', 'Проницательность'], perception: ['wis', 'Внимательность'],
  persuasion: ['cha', 'Убеждение'], deception: ['cha', 'Обман'], intimidation: ['cha', 'Запугивание'], performance: ['cha', 'Выступление'],
};
/** Сколько вех нужно для 4, 5, 6, 7 и 8 уровня. */
export const THRESHOLDS = [3, 7, 11, 15, 20];
export const levelFor = (milestones, cap) => Math.min(cap, 3 + THRESHOLDS.filter(t => milestones >= t).length);

/** Герой или спутник: класс, характеристики, уровень и всё, что выбрано при прокачке. */
export class Hero {
  static create(rules, id, classId = '', job = '') {
    const h = rules.heroes[id], c = rules.classes[classId || h?.class], w = job && rules.jobs[job];
    if (!h || !c || (job && !w)) return null;
    const r = new Hero();
    Object.assign(r, {
      id, name: h.name, classId: classId || h.class, job, level: 3, done: {},
      abilities: { ...(h.abilities || c.abilities) },
      skills: new Set([...(h.skills || c.skills), ...(w ? w.skills : [])]),
      expertise: new Set(), features: new Set([...(h.features || []), ...(c.features || [])]),
    });
    r.hp = r.maxHp;
    return r;
  }
  static from(data) {
    const r = Object.assign(new Hero(), structuredClone(data));
    for (const k of ['skills', 'expertise', 'features']) r[k] = new Set(data[k]);
    return r;
  }
  toJSON() { return { ...this, skills: [...this.skills], expertise: [...this.expertise], features: [...this.features] }; }

  mod(ability) { return Math.floor(((this.abilities[ability] ?? 10) - 10) / 2); }
  has(feature) { return this.features.has(feature); }
  get proficiency() { return 2 + Math.floor((this.level - 1) / 4); }
  skillBonus(skill) {
    return this.mod(SKILLS[skill][0]) + (this.skills.has(skill) ? this.proficiency : 0) + (this.expertise.has(skill) ? this.proficiency : 0);
  }
  get maxHp() {
    const die = this.classId === 'fighter' ? 10 : 8, con = this.mod('con') + (this.has('tough') ? 2 : 0);
    return die + con + (this.level - 1) * (die / 2 + 1 + con);
  }
  get armor() { return (this.classId === 'fighter' ? 12 : 11) + this.mod('dex') + (this.has('style_defense') ? 1 : 0); }

  /** Несделанные выборы для текущего уровня, по порядку. */
  pending(rules) {
    const out = [];
    for (let level = 3; level <= this.level; level++) {
      for (const p of rules.classes[this.classId].levels[level] || []) {
        const id = `${level}.${p.id}`, count = (p.count || 1) - (this.done[id] || 0);
        const options = p.options.filter(o => {
          const [kind, what] = o.id.split(':');
          if (kind === 'exp') return this.skills.has(what) && !this.expertise.has(what);
          if (kind === 'asi') return this.abilities[what] < 20;
          return !this.has(o.id);
        });
        if (count > 0 && options.length) out.push({ id, level, title: p.title, count, options });
      }
    }
    return out;
  }
  /** Берёт вариант для первого несделанного выбора. */
  take(rules, optionId) {
    const p = this.pending(rules)[0];
    if (!p?.options.some(o => o.id === optionId)) return false;
    const before = this.maxHp, [kind, what] = optionId.split(':');
    if (kind === 'exp') this.expertise.add(what);
    else if (kind === 'asi') this.abilities[what] = Math.min(20, this.abilities[what] + 2);
    else this.features.add(optionId);
    this.done[p.id] = (this.done[p.id] || 0) + 1;
    this.hp += this.maxHp - before;
    return true;
  }
  levelUp() { const before = this.maxHp; this.level++; this.hp += this.maxHp - before; }
  /** Делает все выборы первыми подходящими вариантами: для спутника. */
  autoPick(rules) { for (let p; (p = this.pending(rules)[0]);) this.take(rules, p.options[0].id); }
}
