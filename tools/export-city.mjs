// Выгружает окрестности Площади Богов из геометрии карты «Тир-Крайс в 3D» (tools/geo.js) в data/city.json.
// Координаты в метрах от центра площади: x на восток, z на юг.
import { readFileSync, writeFileSync } from 'node:fs';

const geo = new Function(`${readFileSync(new URL('geo.js', import.meta.url), 'utf8')};return makeGeo()`)();
const CX = 2600, CY = 2000, R = 620;
const at = ([x, y]) => [Math.round((x - CX) * 10) / 10, Math.round((y - CY) * 10) / 10];
const near = p => Math.hypot(p[0], p[1]) < R;

const blocks = [];
for (const key of Object.keys(geo.DIST)) {
  for (const path of geo.blocks(key).split('M').slice(1)) {
    const quad = path.replace('Z', '').split(/[L ]/).map(p => at(p.split(',').map(Number)));
    const mid = [0, 1].map(k => quad.reduce((s, p) => s + p[k], 0) / 4);
    if (near(mid) && Math.hypot(...mid) > 100) blocks.push(quad);
  }
}
const clip = line => line.map(at);
const out = {
  blocks,
  roads: geo.ROADS.map(r => ({ w: r.w, p: clip(r.p) })).filter(r => r.p.some(near)),
  river: [{ w: geo.RW, p: clip(geo.RIVER) }, ...geo.BRANCHES.map(b => ({ w: b.w, p: clip(b.p) })), ...geo.CANALS.map(c => ({ w: c.w, p: clip(c.p) }))],
  walls: geo.WALLS.map(clip),
  castle: clip(geo.CASTLE),
};
writeFileSync(new URL('../data/city.json', import.meta.url), JSON.stringify(out));
console.log(`кварталов: ${blocks.length}, дорог: ${out.roads.length}`);
