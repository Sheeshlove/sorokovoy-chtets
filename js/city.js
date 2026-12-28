import * as THREE from '../lib/three.module.js';

/** Площадь Богов и кварталы вокруг неё. Метры от центра площади: x на восток, z на юг. */
export const TEMPLE = { front: -79, stepTop: 1.8, stepStart: -70, half: 22 };
export const ALLEY = { angle: 32 * Math.PI / 180, from: 98, to: 134, half: 3 };
const SQUARE = 108;

/** Высота земли: ступени и крыльцо храма. */
export function groundY(x, z) {
  if (Math.abs(x) > TEMPLE.half || z > TEMPLE.stepStart) return 0;
  const t = (TEMPLE.stepStart - z) / (TEMPLE.stepStart - TEMPLE.front);
  return Math.min(6, Math.ceil(t * 6)) * TEMPLE.stepTop / 6;
}
export const inAlley = (x, z) => {
  const c = Math.cos(ALLEY.angle), s = Math.sin(ALLEY.angle), u = x * c + z * s, v = -x * s + z * c;
  return u > ALLEY.from - 6 && u < ALLEY.to && Math.abs(v) < ALLEY.half - .5;
};

const random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;

function canvasTexture(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const stoneTexture = () => canvasTexture(256, 256, (g, w, h) => {
  const r = random(11);
  g.fillStyle = '#a79d8d'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 5; x++) {
    const v = 188 + r() * 34 | 0, o = y % 2 * 26;
    g.fillStyle = `rgb(${v},${v - 8},${v - 22})`;
    for (const dx of [0, -w]) g.fillRect(x * 51.2 + o + 1.5 + dx, y * 32 + 1.5, 48, 29);
  }
});
/** Стена дома: 4 окна по ширине, 1 этаж по высоте. */
const wallTexture = lit => canvasTexture(256, 96, (g, w, h) => {
  const r = random(5);
  g.fillStyle = lit ? '#000' : '#fff'; g.fillRect(0, 0, w, h);
  if (!lit) {
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(90,70,50,${r() * .09})`; g.fillRect(r() * w, r() * h, 14, 5); }
    g.fillStyle = 'rgba(80,62,48,.55)'; g.fillRect(0, h - 5, w, 5);
  }
  for (let i = 0; i < 4; i++) {
    const x = i * 64 + 21;
    if (lit) { if (i === 1) { g.fillStyle = '#ffb14d'; g.fillRect(x + 2, 24, 18, 38); } continue; }
    g.fillStyle = '#cfc4ae'; g.fillRect(x - 3, 18, 28, 48);
    g.fillStyle = '#39434a'; g.beginPath(); g.roundRect(x, 22, 22, 42, [11, 11, 0, 0]); g.fill();
    g.fillStyle = '#cfc4ae'; g.fillRect(x + 10, 22, 2, 42);
  }
});
const roofTexture = () => canvasTexture(128, 128, (g, w, h) => {
  const r = random(3);
  g.fillStyle = '#8b8b8b'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 8; y++) for (let x = -1; x < 9; x++) {
    const v = 190 + r() * 60 | 0;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath(); g.roundRect(x * 16 + y % 2 * 8, y * 16, 15, 14.5, [0, 0, 7, 7]); g.fill();
  }
});

/** Копилка треугольников: много домов одним объектом. */
class Mesher {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  quad(a, b, c, d, color, uv = [0, 0, 1, 1]) { this.tri(a, b, c, color, [uv[0], uv[1], uv[2], uv[1], uv[2], uv[3]]); this.tri(a, c, d, color, [uv[0], uv[1], uv[2], uv[3], uv[0], uv[3]]); }
  tri(a, b, c, color, uv) {
    const e = [0, 1, 2].map(i => b[i] - a[i]), f = [0, 1, 2].map(i => c[i] - a[i]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1;
    this.p.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) { this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(color.r, color.g, color.b); }
    this.u.push(...uv);
  }
  mesh(material) {
    const g = new THREE.BufferGeometry();
    for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
    return new THREE.Mesh(g, material);
  }
}

const PLASTER = ['#e8dcc4', '#dccdb0', '#efe6d4', '#d6c3a8', '#e3d2bd', '#cdbfae'].map(c => new THREE.Color(c));
const ROOFS = ['#8c4a35', '#7a4434', '#9a5a3c', '#4d6068', '#5b6e72', '#6e4a3f'].map(c => new THREE.Color(c));

export function buildCity(scene, data) {
  const colliders = [], stone = stoneTexture(), r = random(77);
  const mat = o => new THREE.MeshStandardMaterial({ roughness: .9, ...o });
  const add = (geometry, material, x = 0, y = 0, z = 0, parent = scene, shadow = true) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const box = (x, z, hw, hd, angle) => colliders.push({ x, z, hw, hd, c: Math.cos(angle), s: Math.sin(angle) });

  // земля, площадь, дороги, вода
  const flat = (points, color, y, tex) => {
    const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)))), mat({ color, map: tex || null }));
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true;
    scene.add(m);
  };
  const ribbon = (line, w, color, y, extra = {}) => {
    const m = new Mesher(), c = new THREE.Color(color);
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l * w / 2, nz = dx / l * w / 2, k = w / 8;
      m.quad([a[0] + nx, y, a[1] + nz], [b[0] + nx, y, b[1] + nz], [b[0] - nx, y, b[1] - nz], [a[0] - nx, y, a[1] - nz], c, [0, 0, l / 8, k]);
    }
    for (const p of line.slice(1, -1)) for (let i = 0; i < 12; i++) {
      const a = i / 6 * Math.PI, b = (i + 1) / 6 * Math.PI, q = w / 2;
      m.tri([p[0], y, p[1]], [p[0] + Math.cos(b) * q, y, p[1] + Math.sin(b) * q], [p[0] + Math.cos(a) * q, y, p[1] + Math.sin(a) * q], c, [0, 0, 1, 0, 1, 1]);
    }
    const o = m.mesh(mat({ vertexColors: true, ...extra }));
    o.receiveShadow = true;
    scene.add(o);
  };
  add(new THREE.CircleGeometry(1500, 48).rotateX(-Math.PI / 2), mat({ color: '#8d8069' }), 0, -.12, 0, scene, false);
  for (const w of data.river) ribbon(w.p, w.w, '#35606b', -.05, { roughness: .18, metalness: .35 });
  for (const q of data.roads) ribbon(q.p, q.w, '#c3b7a2', .01, { map: stone });
  const plaza = new THREE.CircleGeometry(SQUARE + 4, 64).rotateX(-Math.PI / 2), pu = plaza.attributes.uv;
  for (let i = 0; i < pu.count; i++) pu.setXY(i, pu.getX(i) * 50, pu.getY(i) * 50);
  add(plaza, mat({ color: '#efe8da', map: stone }), 0, .03, 0, scene, false);
  for (const [a, b] of [[34, 35.2], [70, 71.4]]) add(new THREE.RingGeometry(a, b, 96).rotateX(-Math.PI / 2), mat({ color: '#a8977d' }), 0, .05, 0, scene, false);

  // храмы
  const white = mat({ color: '#f0eadd' }), shade = mat({ color: '#d5cab6' }), dark = mat({ color: '#211d1c' }), gold = mat({ color: '#d19a3e', metalness: .5, roughness: .4 });
  const steps = TEMPLE.stepStart - TEMPLE.front;
  for (let i = 0; i < 6; i++) {
    const z0 = TEMPLE.stepStart - i * steps / 6, z1 = TEMPLE.front - 6;
    add(new THREE.BoxGeometry(TEMPLE.half * 2, .3, z0 - z1), i % 2 ? shade : white, 0, .15 + i * .3, (z0 + z1) / 2);
  }
  add(new THREE.CircleGeometry(.55, 24).rotateX(-Math.PI / 2), mat({ color: '#fffaf0', roughness: .15 }), 0, groundY(0, -72) + .02, -72.1, scene, false);
  add(new THREE.BoxGeometry(46, 19, 44), white, 0, 9.5 + .3, -107);
  add(new THREE.BoxGeometry(49, 1.6, 47), shade, 0, 20, -107);
  const pediment = new THREE.ExtrudeGeometry(new THREE.Shape([[-24.5, 0], [24.5, 0], [0, 9]].map(p => new THREE.Vector2(...p))), { depth: 47, bevelEnabled: false });
  add(pediment, mat({ color: '#5f7479' }), 0, 20.8, -130.5);
  for (let i = -3; i <= 3; i++) {
    if (!i) continue;
    const x = i * 6.4 - Math.sign(i) * .6;
    add(new THREE.CylinderGeometry(1.05, 1.25, 17, 14), white, x, 10.3, -82.2);
    add(new THREE.BoxGeometry(3, .9, 3), shade, x, 19, -82.2);
    box(x, -82.2, 1.4, 1.4, 0);
  }
  add(new THREE.BoxGeometry(46, 1.4, 6), shade, 0, 20, -82);
  const doorway = add(new THREE.BoxGeometry(6.4, 9.4, .5), dark, 0, 6.5, -84.8);
  doorway.castShadow = false;
  const doors = [-1, 1].map(side => {
    const hinge = new THREE.Group();
    hinge.position.set(side * 3.1, 1.8, -84.3);
    add(new THREE.BoxGeometry(3.05, 9, .25), mat({ color: '#6d4a2f' }), -side * 1.52, 4.5, 0, hinge);
    add(new THREE.TorusGeometry(.28, .06, 8, 18), gold, -side * 2.6, 4, .2, hinge);
    scene.add(hinge);
    return hinge;
  });
  doors[0].rotation.y = 0; doors[1].rotation.y = 1.15;
  // три головы дракона над входом
  for (const i of [-1, 0, 1]) {
    const head = new THREE.Group(), s = i ? 1 : 1.3;
    add(new THREE.CylinderGeometry(.9, 1.5, 4, 10).rotateX(1.15), white, 0, 0, 0, head);
    add(new THREE.SphereGeometry(1.35, 14, 10).scale(1, .85, 1.25), white, 0, .7, 2.3, head);
    add(new THREE.ConeGeometry(.95, 2.8, 10).rotateX(Math.PI / 2 + .12).scale(1, .7, 1), white, 0, .3, 4, head);
    for (const e of [-1, 1]) {
      add(new THREE.ConeGeometry(.3, 2.2, 8).rotateX(-1), shade, e * .75, 1.9, 1.2, head);
      add(new THREE.SphereGeometry(.17, 8, 8), gold, e * .78, 1.05, 3.1, head);
    }
    head.position.set(i * 6, 15 + (i ? 0 : 1.4), -83.5);
    head.rotation.y = i * .35;
    head.scale.setScalar(s);
    scene.add(head);
  }
  box(0, -107, 23, 22, 0);

  const taken = [{ x: 0, z: -105, hw: 27, hd: 28, c: 1, s: 0 }];
  const shrine = (degrees, dist, w, d, h, roof, kind, wall = white) => {
    const a = degrees * Math.PI / 180, g = new THREE.Group(), x = Math.cos(a) * dist, z = Math.sin(a) * dist, turn = Math.atan2(-x, -z);
    g.position.set(x, 0, z); g.rotation.y = turn;
    const top = mat({ color: roof, roughness: .7 });
    add(new THREE.BoxGeometry(w + 2, .5, d + 3), shade, 0, .25, .8, g);
    add(new THREE.BoxGeometry(w, h, d), wall, 0, h / 2, 0, g);
    add(new THREE.BoxGeometry(w + 1, .7, d + 1), shade, 0, h, 0, g);
    if (kind === 'dome') { add(new THREE.CylinderGeometry(w * .34, w * .36, 2.4, 20), wall, 0, h + 1.4, 0, g); add(new THREE.SphereGeometry(w * .34, 22, 12, 0, 7, 0, 1.6), top, 0, h + 2.6, 0, g); }
    else if (kind === 'spire') add(new THREE.ConeGeometry(w * .62, h * 1.1, 4).rotateY(Math.PI / 4).scale(1, 1, d / w), top, 0, h * 1.55, 0, g);
    else {
      const s = new THREE.Shape([[-w / 2 - .7, 0], [w / 2 + .7, 0], [0, w * .28]].map(p => new THREE.Vector2(...p)));
      add(new THREE.ExtrudeGeometry(s, { depth: d + 1.4, bevelEnabled: false }), top, 0, h + .3, -d / 2 - .7, g);
    }
    add(new THREE.BoxGeometry(w * .22, h * .5, .3), dark, 0, h * .25 + .5, d / 2 + .05, g);
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(.5, .6, h - .5, 10), wall, s * w * .32, h / 2, d / 2 + 1.1, g);
      add(new THREE.SphereGeometry(.24, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffb35c' }), s * w * .18, h * .5, d / 2 + .5, g, false);
    }
    scene.add(g);
    const c = { x, z, hw: w / 2 + .3, hd: d / 2 + .3, c: Math.cos(turn), s: -Math.sin(turn) };
    colliders.push(c);
    taken.push({ ...c, hw: w / 2 + 3, hd: d / 2 + 3 });
    return g;
  };
  shrine(180, 122, 26, 18, 13, '#4f7f8c', 'dome');
  shrine(210, 122, 24, 18, 12, '#7d6b55', 'gable');
  shrine(108, 122, 22, 18, 12, '#a5522f', 'spire');
  shrine(70, 122, 20, 18, 11, '#8fa3a8', 'dome');
  shrine(332, 118, 18, 14, 7, '#7a4434', 'gable', mat({ color: '#e0cfae' }));
  const chapel = shrine(151, 116, 14, 14, 8, '#54616a', 'spire');
  // печати Тайных Дел на двери часовни
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(4.4, .35, .1), mat({ color: '#b8452a' }), 0, 2.6, 7.4, chapel).rotation.z = s * .6;

  // проход за святилищами: две длинные стены, фонарь, телега
  const ca = Math.cos(ALLEY.angle), sa = Math.sin(ALLEY.angle), along = (u, v) => [u * ca - v * sa, u * sa + v * ca];
  for (const s of [-1, 1]) {
    const [x, z] = along(118, s * (ALLEY.half + 7));
    const m = add(new THREE.BoxGeometry(34, 9, 14), mat({ color: s > 0 ? '#d9c9ab' : '#cbbca6' }), x, 4.5, z);
    m.rotation.y = -ALLEY.angle;
    const roof = add(new THREE.CylinderGeometry(.01, 8.6, 5, 4, 1).rotateY(Math.PI / 4).scale(2.9, 1, 1.25), mat({ color: '#6e4a3f' }), x, 11.5, z);
    roof.rotation.y = -ALLEY.angle;
    const c = { x, z, hw: 17, hd: 7, c: ca, s: sa };
    colliders.push(c);
    taken.push({ ...c, hw: 20, hd: 9 });
  }
  const cart = new THREE.Group(), wood = mat({ color: '#7d5a38' });
  const [kx, kz] = along(121, 1.6);
  cart.position.set(kx, 0, kz); cart.rotation.y = -ALLEY.angle;
  add(new THREE.BoxGeometry(3.4, .25, 1.6), wood, 0, 1, 0, cart);
  for (const x of [-1, 1]) for (const z of [-.9, .9]) add(new THREE.CylinderGeometry(.62, .62, .12, 14).rotateX(Math.PI / 2), wood, x, .62, z, cart);
  for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(.42, .42, 1, 12), mat({ color: '#94683c' }), -1.2 + i % 3 * 1.05, 1.62 + (i > 2 ? .95 : 0), i > 2 ? 0 : (i - 1) * .12, cart);
  scene.add(cart);
  const [lx, lz] = along(108, -2.4);
  const glow = new THREE.MeshBasicMaterial({ color: '#ff9a4a' });
  const lamp = (x, z) => {
    add(new THREE.CylinderGeometry(.07, .1, 3.6, 8), mat({ color: '#2c2a2a' }), x, 1.8, z);
    add(new THREE.OctahedronGeometry(.3), glow, x, 3.8, z, scene, false);
  };
  lamp(lx, lz);
  for (let i = 0; i < 10; i++) { const a = (i * 36 + 14) * Math.PI / 180; lamp(Math.cos(a) * 71, Math.sin(a) * 71); }

  // перила у харчевни с забытым плащом
  const rail = new THREE.Group();
  rail.position.set(77, 0, -44.5); rail.rotation.y = -Math.atan2(-44.5, 77) + Math.PI / 2;
  for (let i = -2; i <= 2; i++) add(new THREE.CylinderGeometry(.06, .06, 1.1, 6), wood, i, .55, 0, rail);
  add(new THREE.BoxGeometry(4.4, .1, .12), wood, 0, 1.1, 0, rail);
  const cloak = add(new THREE.BoxGeometry(.8, .9, .28), mat({ color: '#777b80' }), .4, .72, 0, rail);
  scene.add(rail);

  // деревья в кадках и голуби
  for (const deg of [60, 95, 125, 165, 195, 225, 318, 345]) {
    const a = deg * Math.PI / 180, x = Math.cos(a) * 96, z = Math.sin(a) * 96, h = 3 + r() * 1.4;
    add(new THREE.CylinderGeometry(1, .85, .9, 12), shade, x, .45, z);
    add(new THREE.CylinderGeometry(.14, .22, h, 7), wood, x, h / 2 + .6, z);
    for (let i = 0; i < 5; i++) add(new THREE.IcosahedronGeometry(1.1 + r() * .7, 1), mat({ color: ['#c9632a', '#d98a33', '#b44a26'][i % 3], flatShading: true }), x + (r() - .5) * 1.8, h + 1 + r() * 1.5, z + (r() - .5) * 1.8);
    box(x, z, 1, 1, 0);
  }
  const pigeons = [];
  for (let i = 0; i < 26; i++) {
    const g = new THREE.Group(), a = r() * 7, d = 12 + r() * 40, tone = mat({ color: r() < .3 ? '#e9e6e0' : '#87919b' });
    add(new THREE.SphereGeometry(.15, 8, 6).scale(1, .85, 1.7), tone, 0, .2, 0, g);
    add(new THREE.SphereGeometry(.08, 8, 6), tone, 0, .36, .2, g);
    g.position.set(Math.cos(a) * d, .04, Math.sin(a) * d); g.rotation.y = r() * 7;
    scene.add(g);
    pigeons.push(g);
  }

  // дома: квартал делится на два ряда домов с двускатными крышами
  const walls = new Mesher(), roofs = new Mesher(), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const inside = (o, [x, z]) => { const dx = x - o.x, dz = z - o.z; return Math.abs(dx * o.c + dz * o.s) < o.hw && Math.abs(-dx * o.s + dz * o.c) < o.hd; };
  for (let q of data.blocks) {
    const samples = [];
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) samples.push(mix(mix(q[0], q[1], i / 4), mix(q[3], q[2], i / 4), j / 4));
    if (samples.some(p => taken.some(t => inside(t, p)) || Math.hypot(...p) < SQUARE + 1)) continue;
    const area = q.reduce((s, p, i) => { const n = q[(i + 1) % 4]; return s + p[0] * n[1] - n[0] * p[1]; }, 0);
    if (area < 0) q = [q[0], q[3], q[2], q[1]];
    if (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) < Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1])) q = [q[1], q[2], q[3], q[0]];
    const long = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), deep = Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]);
    const n = Math.max(1, Math.round(long / 11)), rows = deep > 17 ? 2 : 1;
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
      const gap = .02, t0 = i / n, t1 = (i + 1) / n, s0 = j / rows + (j ? .1 : 0), s1 = (j + 1) / rows - (j || rows === 1 ? 0 : .1);
      const c = [[t0, s0], [t1 - gap, s0], [t1 - gap, s1], [t0, s1]].map(([t, s]) => mix(mix(q[0], q[1], t), mix(q[3], q[2], t), s));
      const floors = 2 + (r() * 2.4 | 0), h = floors * 3.1, rise = 2.4 + r() * 1.8, color = PLASTER[r() * PLASTER.length | 0], tile = ROOFS[r() * ROOFS.length | 0];
      const up = (p, y) => [p[0], y, p[1]];
      for (let k = 0; k < 4; k++) {
        const a = c[k], b = c[(k + 1) % 4], w = Math.hypot(b[0] - a[0], b[1] - a[1]), shift = (r() * 4 | 0) / 4;
        walls.quad(up(b, 0), up(a, 0), up(a, h), up(b, h), color, [shift, 0, shift + Math.max(1, Math.round(w / 3)) / 4, floors]);
      }
      const e = .5, grow = (p, o) => { const dx = p[0] - o[0], dz = p[1] - o[1], l = Math.hypot(dx, dz) || 1; return [p[0] + dx / l * e, p[1] + dz / l * e]; };
      const o = [grow(c[0], c[3]), grow(c[1], c[2]), grow(c[2], c[1]), grow(c[3], c[0])], m1 = mix(c[0], c[3], .5), m2 = mix(c[1], c[2], .5), top = h + rise;
      const lw = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]) / 3, lh = Math.hypot(rise, Math.hypot(c[3][0] - c[0][0], c[3][1] - c[0][1]) / 2) / 3;
      roofs.quad(up(o[1], h - .25), up(o[0], h - .25), up(m1, top), up(m2, top), tile, [0, 0, lw, lh]);
      roofs.quad(up(o[3], h - .25), up(o[2], h - .25), up(m2, top), up(m1, top), tile, [0, 0, lw, lh]);
      const plain = [.02, .02, .03, .02, .03, .03];
      walls.tri(up(c[0], h), up(c[3], h), up(m1, top), color, plain);
      walls.tri(up(c[2], h), up(c[1], h), up(m2, top), color, plain);
      if (r() < .45) {
        const p = mix(m1, m2, .2 + r() * .6), s = .45;
        for (const [x0, z0, x1, z1] of [[-s, s, s, s], [s, s, s, -s], [s, -s, -s, -s], [-s, -s, -s, s]])
          walls.quad([p[0] + x0, top - 1.2, p[1] + z0], [p[0] + x1, top - 1.2, p[1] + z1], [p[0] + x1, top + 1.2, p[1] + z1], [p[0] + x0, top + 1.2, p[1] + z0], ROOFS[5], [.02, .02, .03, .03]);
      }
    }
  }
  const wm = walls.mesh(mat({ vertexColors: true, map: wallTexture(false), emissiveMap: wallTexture(true), emissive: '#ffffff', emissiveIntensity: .9 }));
  const rm = roofs.mesh(mat({ vertexColors: true, map: roofTexture(), side: THREE.DoubleSide }));
  for (const m of [wm, rm]) { m.castShadow = m.receiveShadow = true; scene.add(m); }

  // Белое Сердце на горизонте: четыре башни на мысу
  const far = mat({ color: '#f4efe4' }), cap = mat({ color: '#6b8790' }), corners = data.castle;
  const mid = [0, 1].map(k => corners.reduce((s, p) => s + p[k], 0) / corners.length);
  add(new THREE.CylinderGeometry(190, 260, 45, 24), mat({ color: '#77705a' }), mid[0], 10, mid[1], scene, false);
  add(new THREE.BoxGeometry(190, 60, 210), far, mid[0], 60, mid[1], scene, false);
  for (const [x, z, h] of [[-110, -120, 150], [110, -120, 170], [-110, 120, 160], [110, 120, 145]]) {
    add(new THREE.CylinderGeometry(22, 26, h, 14), far, mid[0] + x, 30 + h / 2, mid[1] + z, scene, false);
    add(new THREE.ConeGeometry(29, 62, 14), cap, mid[0] + x, 30 + h + 30, mid[1] + z, scene, false);
  }
  return { colliders, doors, cart, cloak, chapel, pigeons, glow };
}

/** Можно ли стоять в этой точке. */
export function canStand(colliders, x, z, radius = .5) {
  if (Math.hypot(x, z) > SQUARE - 2 && !inAlley(x, z)) return false;
  return !colliders.some(o => {
    const dx = x - o.x, dz = z - o.z;
    return Math.abs(dx * o.c + dz * o.s) < o.hw + radius && Math.abs(-dx * o.s + dz * o.c) < o.hd + radius;
  });
}
/** Видна ли точка b из точки a: здания закрывают обзор. */
export function lineOfSight(colliders, ax, az, bx, bz) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az));
  for (let i = 1; i < n; i++) {
    const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
    if (colliders.some(o => { const dx = x - o.x, dz = z - o.z; return Math.abs(dx * o.c + dz * o.s) < o.hw - .3 && Math.abs(-dx * o.s + dz * o.c) < o.hd - .3; })) return false;
  }
  return true;
}
