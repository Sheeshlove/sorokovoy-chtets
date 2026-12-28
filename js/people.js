import * as THREE from '../lib/three.module.js';

/** Человек одним объектом: плащ, руки, голова, волосы, уши эльфа. Цвета лежат в вершинах. */
function bodyGeometry({ cloth, trim = '#2b2523', skin = '#e6c3a2', hair = '#3a2a20', hood = false, ears = true, wide = 1, bundle = false, bag = false, book = false, papers = false, robe: long = hood }) {
  const parts = [], part = (g, color, x = 0, y = 0, z = 0) => { g.translate(x, y, z); parts.push([g.index ? g.toNonIndexed() : g, new THREE.Color(color)]); };
  const robe = [...(long ? [[.44, .04], [.4, .3]] : [[.36, .58]]), [.3, .8], [.25, 1.03], [.31, 1.3], [.27, 1.41], [.12, 1.49], [.06, 1.52]].map(([a, b]) => new THREE.Vector2(a * wide, b));
  part(new THREE.LatheGeometry(robe, 14), cloth);
  part(new THREE.CylinderGeometry(.262 * wide, .275 * wide, .07, 14), trim, 0, 1.03, 0);
  for (const s of [-1, 1]) {
    part(new THREE.CapsuleGeometry(.085, .44, 3, 8).rotateZ(s * .16), cloth, s * .36 * wide, 1.12, .02);
    part(new THREE.SphereGeometry(.07, 8, 6), skin, s * .43 * wide, .84, .03);
    if (!long) {
      part(new THREE.CylinderGeometry(.1, .085, .5, 8), '#4a4038', s * .12, .58, 0);
      part(new THREE.CylinderGeometry(.1, .085, .36, 8), '#33271f', s * .12, .2, 0);
    }
    part(new THREE.BoxGeometry(.15, .1, .32), '#33271f', s * .13, .05, .07);
    part(new THREE.SphereGeometry(.12, 10, 8).scale(1.1, .75, 1), cloth, s * .29 * wide, 1.35, 0);
  }
  part(new THREE.CylinderGeometry(.055, .065, .12, 8), skin, 0, 1.53, 0);
  part(new THREE.SphereGeometry(.13, 16, 12).scale(.92, 1.15, 1), skin, 0, 1.69, .01);
  part(new THREE.ConeGeometry(.022, .06, 6).rotateX(Math.PI / 2), skin, 0, 1.68, .15);
  for (const s of [-1, 1]) {
    part(new THREE.SphereGeometry(.017, 6, 6), '#20242a', s * .047, 1.71, .125);
    if (ears && !hood) part(new THREE.ConeGeometry(.03, .17, 6).rotateZ(-s * 1.05), skin, s * .175, 1.72, -.01);
  }
  if (hood) {
    part(new THREE.SphereGeometry(.185, 18, 12, Math.PI / 2 + .75, Math.PI * 2 - 1.5), cloth, 0, 1.71, -.03);
    part(new THREE.ConeGeometry(.12, .2, 8).rotateX(-1), cloth, 0, 1.8, -.17);
  } else {
    part(new THREE.SphereGeometry(.142, 14, 10, 0, 7, 0, 1.35).rotateX(-.35), hair, 0, 1.73, -.012);
    part(new THREE.CapsuleGeometry(.11, .16, 3, 10).scale(1, 1, .42), hair, 0, 1.6, -.085);
  }
  if (bundle) part(new THREE.CapsuleGeometry(.075, 1.15, 3, 8).rotateZ(.35), '#a98d62', .2, 1.3, -.22);
  if (bag) part(new THREE.BoxGeometry(.3, .28, .14), '#7a5532', -.33, .82, 0);
  if (book) part(new THREE.BoxGeometry(.26, .34, .07).rotateY(.3), '#6b3b26', .3, 1.05, .16);
  if (papers) part(new THREE.BoxGeometry(.24, .32, .02).rotateX(-.7), '#fff8e6', 0, 1.18, .32);
  // голова чуть крупнее настоящей: лица читаются и на телефоне
  for (const [g] of parts) {
    const a = g.attributes.position;
    for (let i = 0; i < a.count; i++) if (a.getY(i) > 1.5) a.setXYZ(i, a.getX(i) * 1.32, 1.5 + (a.getY(i) - 1.5) * 1.22, a.getZ(i) * 1.32);
  }
  let count = 0;
  for (const [g] of parts) count += g.attributes.position.count;
  const out = { position: new Float32Array(count * 3), normal: new Float32Array(count * 3), color: new Float32Array(count * 3) };
  let at = 0;
  for (const [g, c] of parts) {
    out.position.set(g.attributes.position.array, at * 3);
    out.normal.set(g.attributes.normal.array, at * 3);
    for (let i = 0; i < g.attributes.position.count; i++) out.color.set([c.r, c.g, c.b], (at + i) * 3);
    at += g.attributes.position.count;
  }
  const geometry = new THREE.BufferGeometry();
  for (const k of Object.keys(out)) geometry.setAttribute(k, new THREE.BufferAttribute(out[k], 3));
  return geometry;
}

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide });

/** Ходячая фигура: покачивается на ходу и плавно поворачивается. */
export class Person {
  constructor(look, x = 0, z = 0, facing = 0) {
    this.object = new THREE.Group();
    this.body = new THREE.Mesh(bodyGeometry(look), material);
    this.body.castShadow = this.body.receiveShadow = true;
    this.object.add(this.body);
    this.object.position.set(x, 0, z);
    this.facing = facing;
    this.object.rotation.y = facing;
    this.phase = (x * 7 + z * 3) % 6;
    this.speed = 0;
    this.crouch = false;
  }
  get x() { return this.object.position.x; }
  get z() { return this.object.position.z; }
  lookAt(x, z) { this.facing = Math.atan2(x - this.x, z - this.z); }
  /** Идёт к точке по прямой. true, когда дошёл. */
  walkTo(x, z, speed, dt) {
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz), step = speed * dt;
    if (d <= Math.max(step, .05)) { this.object.position.x = x; this.object.position.z = z; this.speed = 0; return true; }
    this.object.position.x += dx / d * step; this.object.position.z += dz / d * step;
    this.facing = Math.atan2(dx, dz);
    this.speed = speed;
    return false;
  }
  update(dt, height, still) {
    this.object.position.y += (height - this.object.position.y) * Math.min(1, dt * 12);
    let turn = (this.facing - this.object.rotation.y) % (Math.PI * 2);
    if (turn > Math.PI) turn -= Math.PI * 2;
    if (turn < -Math.PI) turn += Math.PI * 2;
    this.object.rotation.y += turn * Math.min(1, dt * 9);
    this.phase += dt * (this.speed ? this.speed * 2.3 : 1.4);
    const go = this.speed ? 1 : 0;
    this.body.position.y = still ? 0 : Math.abs(Math.sin(this.phase)) * .05 * go;
    this.body.rotation.z = still ? 0 : Math.sin(this.phase) * (.045 * go + .008);
    const s = this.crouch ? .72 : 1;
    this.body.scale.y += (s - this.body.scale.y) * Math.min(1, dt * 10);
  }
}

const CLOTHES = ['#7b5b43', '#4f5e63', '#8a6d4a', '#5d4a55', '#6f7a5a', '#94613f', '#435460', '#a08a68'];
const HAIR = ['#3a2a20', '#7a5230', '#c9a45c', '#d8d2c8', '#51382a'];
export const citizen = i => ({ cloth: CLOTHES[i % CLOTHES.length], hair: HAIR[(i * 3 + 1) % HAIR.length], hood: i % 5 === 0, wide: .92 + (i % 4) * .06, bag: i % 7 === 2 });
export const LOOKS = {
  grey: { cloth: '#7d8288', trim: '#33363a', hood: true },
  senior: { cloth: '#6a6f76', trim: '#b8452a', hood: false, hair: '#b9b4aa' },
  onorina: { cloth: '#1b181c', trim: '#6d6470', hair: '#e6dcc3', skin: '#f0d6bf', papers: true, robe: true },
  aerinn: { cloth: '#f2ead8', trim: '#c98a35', hair: '#8f8273', robe: true },
  noll: { cloth: '#2f4c66', trim: '#c7a24b', hair: '#b7b2a8', book: true, wide: 1.1 },
  krion: { cloth: '#2f6a55', trim: '#c7a24b', hair: '#d9b45e', bag: true },
  pyaty: { cloth: '#9a5a34', trim: '#2b2523', hair: '#c4502a', ears: false, bundle: true },
  own: { cloth: '#46606b', trim: '#d98a33', hair: '#51382a' },
};
