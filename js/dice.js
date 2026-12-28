/** Преимущество и помеха гасят друг друга, сколько бы их ни было. 1 преимущество, -1 помеха, 0 обычный бросок. */
export const edgeOf = (advantage, disadvantage) => (advantage ? 1 : 0) - (disadvantage ? 1 : 0);

/** Кубики с зерном: одинаковое зерно даёт одинаковую игру, это нужно проверкам и сохранениям. */
export class Dice {
  constructor(seed = 1) { this.state = seed >>> 0 || 1; }
  roll(sides, count = 1) {
    let sum = 0;
    for (let i = 0; i < count; i++) {
      let s = this.state;
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      this.state = s >>> 0;
      sum += this.state % sides + 1;
    }
    return sum;
  }
  d20(edge = 0) {
    const a = this.roll(20);
    if (!edge) return a;
    const b = this.roll(20);
    return edge > 0 ? Math.max(a, b) : Math.min(a, b);
  }
}

/** Шанс проверки в процентах. 1 на кубике всегда провал, 20 всегда успех. */
export function chancePercent(bonus, dc, edge) {
  const p = (21 - Math.min(20, Math.max(2, dc - bonus))) / 20;
  return Math.round((edge > 0 ? 1 - (1 - p) ** 2 : edge < 0 ? p * p : p) * 100);
}
