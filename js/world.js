import * as THREE from '../lib/three.module.js';
import { buildCity, canStand, groundY, lineOfSight } from './city.js';
import { Person, LOOKS, citizen } from './people.js';

const WALK = 4.6, SNEAK = 2.1, REACH = 3.2;
const VIEW = { far: 26, sneak: 13, half: 38 * Math.PI / 180 };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Трое на постах и трое в обходе. Обход ведёт мимо часовни и мимо перил с плащом. */
const GUARDS = [
  { look: 'senior', path: [[-15, -66]], face: 0 },
  { look: 'grey', path: [[16, -66]], face: 0 },
  { look: 'grey', path: [[88, 4]], face: -Math.PI / 2 },
  { look: 'grey', path: [[-70, 34], [-88, 8], [-72, -40], [-88, 8]] },
  { look: 'grey', path: [[-20, 86], [-62, 62], [-20, 86], [36, 88]] },
  { look: 'grey', path: [[84, -14], [72, -36], [44, -72], [72, -36]] },
];
const PEOPLE = { onorina: 'onorina', aerinn: 'aerinn', noll: 'noll', krion: 'krion', pyaty: 'pyaty' };

export class World {
  constructor(canvas, cityData, points) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#d9a98a', 130, 1250);
    this.camera = new THREE.PerspectiveCamera(50, 1, .3, 2600);
    this.#sky();
    this.city = buildCity(this.scene, cityData);
    this.yaw = 0; this.pitch = .3; this.zoom = 9;
    this.focus = new THREE.Vector3(0, 1.4, 60);
    this.keys = new Set();
    this.target = null;
    this.onArrive = null;
    this.enabled = false;
    this.seen = false;
    this.stage = 'free';
    this.pointers = new Map();
    this.onTapPoint = () => {};

    this.people = {};
    for (const p of points) if (PEOPLE[p.id]) this.people[p.id] = this.#person(LOOKS[PEOPLE[p.id]], p.x, p.z);
    this.people.onorina.lookAt(0, -100);
    this.people.aerinn.lookAt(0, 0);
    for (const k of ['noll', 'krion', 'pyaty']) this.people[k].lookAt(0, -40);
    this.guards = GUARDS.map(g => {
      const [x, z] = g.path[0], person = this.#person(LOOKS[g.look], x, z, g.face || 0);
      const cone = new THREE.Mesh(new THREE.CircleGeometry(1, 20, Math.PI / 2 - VIEW.half, VIEW.half * 2).rotateX(Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: '#ff8a3c', transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide }));
      cone.position.y = .09;
      person.object.add(cone);
      return { ...g, person, cone, step: 0, wait: 0 };
    });
    this.crowd = [];
    for (let i = 0; i < 44; i++) {
      const group = i < 20, a = i * 2.4, d = group ? 1.5 + (i % 5) * 1.3 : 0;
      const home = group ? [-60 + Math.cos(a) * d, -37 + Math.sin(a) * d] : [Math.cos(a) * (20 + i * 1.6), 12 + Math.sin(a) * (14 + i * 1.3)];
      const p = this.#person(citizen(i), ...home, a);
      this.crowd.push({ p, home, goal: home, wait: i % 9, roams: !group });
    }
    this.hero = this.#person(LOOKS.own, 0, 70, Math.PI);
    this.ally = null;
    this.markers = points.map(p => this.#marker(p));
    this.ring = new THREE.Mesh(new THREE.RingGeometry(.35, .5, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff3d6', transparent: true, opacity: .9 }));
    this.ring.visible = false;
    this.scene.add(this.ring);
    this.#controls(canvas);
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  #sky() {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 p;
        float h(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5);}
        float n(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        void main(){float y=max(p.y,0.);vec3 sun=normalize(vec3(-.86,.3,.32));float s=max(dot(p,sun),0.);
        vec3 c=mix(vec3(.93,.62,.42),vec3(.52,.55,.6),smoothstep(0.,.22,y));c=mix(c,vec3(.16,.27,.38),smoothstep(.15,.8,y));
        c+=vec3(.75,.38,.12)*pow(s,7.)*.55+vec3(1.,.8,.5)*pow(s,240.);
        vec2 q=p.xz/(y+.12)*1.4;float k=n(q)*.55+n(q*2.3)*.3+n(q*5.)*.15;
        c=mix(c,vec3(.98,.72,.55)*(.72+.5*s),smoothstep(.52,.8,k)*.65*smoothstep(.02,.2,y));gl_FragColor=vec4(c,1.);}`,
    }));
    this.scene.add(sky, new THREE.HemisphereLight('#bfd2e0', '#9a7f63', 1.25));
    const sun = this.sun = new THREE.DirectionalLight('#ffc184', 3.3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera;
    c.left = c.bottom = -75; c.right = c.top = 75; c.near = 10; c.far = 420;
    sun.shadow.bias = -.0006; sun.shadow.normalBias = .06;
    this.scene.add(sun, sun.target);
  }
  #person(look, x, z, facing) {
    const p = new Person(look, x, z, facing);
    p.object.position.y = groundY(x, z);
    this.scene.add(p.object);
    return p;
  }
  #marker(p) {
    const g = new THREE.Group(), color = p.illicit ? '#ff6a3a' : p.kind === 'person' ? '#fff0c9' : '#8fd3e0';
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.2).scale(1, 1.5, 1), new THREE.MeshBasicMaterial({ color, fog: false }));
    gem.position.y = p.kind === 'person' ? 2.35 : 1.7;
    const base = new THREE.Mesh(new THREE.RingGeometry(.7, .82, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .75 }));
    base.position.y = .1;
    g.add(gem, base);
    g.position.set(p.x, groundY(p.x, p.z), p.z);
    this.scene.add(g);
    return { id: p.id, point: p, group: g, gem };
  }

  resize() {
    const c = this.renderer.domElement, w = c.clientWidth || 1, h = c.clientHeight || 1;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, w < 800 ? 1.75 : 1.5));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 62 : 48;
    this.camera.updateProjectionMatrix();
  }

  #controls(canvas) {
    const pts = this.pointers;
    let moved = 0, pinch = 0;
    canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) moved = 0; else { moved = 99; pinch = 0; } });
    canvas.addEventListener('pointermove', e => {
      const last = pts.get(e.pointerId);
      if (!last) return;
      const dx = e.clientX - last[0], dy = e.clientY - last[1];
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) this.zoomBy(pinch / d);
        pinch = d;
        return;
      }
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 8) { this.yaw -= dx * .0055; this.pitch = Math.min(1.15, Math.max(.06, this.pitch + dy * .004)); }
    });
    const up = e => { const tap = pts.size === 1 && moved <= 8 && e.type === 'pointerup'; pts.delete(e.pointerId); if (tap && this.enabled) this.#tap(e, canvas); };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', e => { e.preventDefault(); this.zoomBy(Math.exp(e.deltaY * .001)); }, { passive: false });
    addEventListener('keydown', e => { if (!/INPUT|TEXTAREA/.test(e.target.tagName)) this.keys.add(e.code); });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }
  zoomBy(k) { this.zoom = Math.min(24, Math.max(4, this.zoom * k)); }
  #tap(e, canvas) {
    const r = canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    // сначала ищем метку рядом с пальцем, потом точку на земле
    let best = null, near = 46;
    for (const m of this.markers) {
      if (!m.group.visible) continue;
      for (const h of [.4, m.gem.position.y]) {
        const v = new THREE.Vector3(m.point.x, m.group.position.y + h, m.point.z).project(this.camera);
        const d = Math.hypot((v.x + 1) / 2 * r.width - px, (1 - v.y) / 2 * r.height - py);
        if (v.z < 1 && d < near) { near = d; best = m; }
      }
    }
    if (best) { this.goTo(best.id); return; }
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(px / r.width * 2 - 1, 1 - py / r.height * 2), this.camera);
    const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (p && p.distanceTo(this.hero.object.position) < 220) { this.target = [p.x, p.z]; this.onArrive = null; this.stuck = 0; }
  }
  /** Идёт к точке и по приходу сообщает об этом. */
  goTo(id) {
    const m = this.markers.find(x => x.id === id);
    this.target = [m.point.x, m.point.z];
    this.onArrive = id;
    this.stuck = 0;
  }

  setHero(id, allyId) {
    this.scene.remove(this.hero.object);
    this.hero = this.#person(LOOKS[id], this.hero.x, this.hero.z, this.hero.facing);
    for (const k of ['krion', 'pyaty']) this.people[k].object.visible = k !== id && k !== allyId;
    if (this.ally) this.scene.remove(this.ally.object);
    this.ally = null;
    if (allyId) {
      const from = this.people[allyId];
      this.ally = this.#person(LOOKS[allyId], from.x, from.z, from.facing);
    }
    this.pair = `${id}/${allyId || ''}`;
  }
  place(x, z, facing = Math.PI) {
    const o = this.hero.object;
    o.position.set(x, groundY(x, z), z);
    this.hero.facing = o.rotation.y = facing;
    this.hero.speed = 0;
    this.target = this.onArrive = null;
  }
  setPoints(points) {
    for (const m of this.markers) m.group.visible = this.enabled && points.some(p => p.id === m.id && p.available);
  }
  /** Подписи меток на экране, от ближних к дальним. */
  labels() {
    const c = this.renderer.domElement, w = c.clientWidth, h = c.clientHeight, out = [];
    for (const m of this.markers) {
      if (!m.group.visible) continue;
      const d = this.camera.position.distanceTo(m.group.position), v = new THREE.Vector3(m.point.x, m.group.position.y + m.gem.position.y + .3 * m.gem.scale.y, m.point.z).project(this.camera);
      if (v.z < 1 && Math.abs(v.x) < .95 && Math.abs(v.y) < .9) out.push({ id: m.id, name: m.point.name, d, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h });
    }
    return out.sort((a, b) => a.d - b.d);
  }
  /** Ближайшая доступная точка в пределах руки. */
  nearest() {
    let best = null, d = REACH;
    for (const m of this.markers) {
      if (!m.group.visible) continue;
      const q = Math.hypot(m.point.x - this.hero.x, m.point.z - this.hero.z);
      if (q < d) { d = q; best = m.id; }
    }
    return best;
  }
  setSneak(on) { this.hero.crouch = on; }

  /** Расставляет людей для сцены чтения и того, что идёт после неё. */
  setStage(stage) {
    if (stage === this.stage) return;
    this.stage = stage;
    const { onorina } = this.people, put = (p, x, z, f) => { p.object.position.set(x, groundY(x, z), z); if (f !== undefined) p.facing = p.object.rotation.y = f; p.speed = 0; };
    onorina.object.visible = true;
    this.city.cart.rotation.z = stage === 'cart' ? .5 : 0;
    const calm = stage === 'free';
    if (calm) {
      put(onorina, -9, -58, Math.PI);
      for (const g of this.guards) { put(g.person, ...g.path[0], g.face || 0); g.step = 0; g.wait = 0; }
      this.crowd.forEach((c, i) => { put(c.p, ...c.home); c.goal = c.home; c.roams = i >= 20; });
      return;
    }
    const alley = u => [u * .848, u * .53];
    if (stage === 'reading') {
      put(onorina, 0, -72, 0);
      this.place(6, -57, Math.PI);
      this.yaw = .32; this.pitch = .16; this.zoom = 9;
      this.crowd.forEach((c, i) => { const row = i / 11 | 0, a = (i % 11 - 5) * .23; c.goal = [Math.sin(a) * (15 + row * 2.4) + (i % 3) * .4 - 2, -66 + Math.cos(a) * (12 + row * 2.3)]; c.roams = false; put(c.p, ...c.goal); c.p.lookAt(0, -74); });
    } else if (stage === 'temple') {
      onorina.object.visible = false; // она уже внутри, двери закрыты
      this.place(1.5, -78.4, Math.PI);
      this.yaw = .5; this.pitch = .2; this.zoom = 8;
    } else {
      const [x, z] = alley(stage === 'alley' ? 116 : 112), [gx, gz] = alley(122);
      put(onorina, gx, gz, -2.13);
      this.place(x, z, 1.01);
      this.yaw = 1.01 + Math.PI; this.pitch = .32; this.zoom = 7;
      this.guards.slice(0, 3).forEach((g, i) => { const [a, b] = alley(124 + i * 1.6); put(g.person, a + (i - 1) * .9, b - (i - 1) * .9, -2.13); });
    }
    if (this.ally) { const p = this.hero; put(this.ally, p.x + 1.4, p.z + .8, p.facing); }
  }
  /** Камера и герой поворачиваются к собеседнику. */
  faceTo(id) {
    const m = this.markers.find(x => x.id === id);
    if (!m) return;
    this.hero.lookAt(m.point.x, m.point.z);
    if (Math.hypot(m.point.x - this.hero.x, m.point.z - this.hero.z) > .5) { this.yaw = this.hero.facing + Math.PI + .55; this.pitch = .16; this.zoom = Math.min(this.zoom, 7); }
    this.people[id]?.lookAt(this.hero.x, this.hero.z);
  }
  setGuardCount(fewer) { this.guards.forEach((g, i) => { g.person.object.visible = !(fewer && (i === 3 || i === 4)); }); }

  update(dt, playing) {
    const hero = this.hero, col = this.city.colliders;
    if (playing) this.#move(dt); else hero.speed = 0;
    for (const p of [hero, this.ally, ...Object.values(this.people)]) p?.update(dt, groundY(p.x, p.z), still);
    if (this.ally && this.stage === 'free') {
      const d = Math.hypot(this.ally.x - hero.x, this.ally.z - hero.z);
      if (d > 2.6) this.ally.walkTo(hero.x, hero.z, Math.min(6.5, 1.5 + d), dt); else this.ally.speed = 0;
    }
    this.seen = false;
    for (const g of this.guards) {
      const p = g.person;
      if (this.stage === 'free' && g.path.length > 1 && playing) {
        if (g.wait > 0) { g.wait -= dt; p.speed = 0; } else if (p.walkTo(...g.path[g.step], 1.5, dt)) { g.step = (g.step + 1) % g.path.length; g.wait = 2.5; }
      }
      p.update(dt, groundY(p.x, p.z), still);
      const far = hero.crouch ? VIEW.sneak : VIEW.far;
      g.cone.scale.setScalar(far);
      g.cone.visible = this.enabled && this.stage === 'free';
      if (!p.object.visible) continue;
      const dx = hero.x - p.x, dz = hero.z - p.z, d = Math.hypot(dx, dz);
      const angle = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - p.object.rotation.y), Math.cos(Math.atan2(dx, dz) - p.object.rotation.y)));
      const sees = d < far && angle < VIEW.half && lineOfSight(col, p.x, p.z, hero.x, hero.z);
      g.cone.material.opacity = sees ? .5 : .28;
      this.seen ||= sees;
    }
    this.crowd.forEach((c, i) => {
      if (c.wait > 0) { c.wait -= dt; c.p.speed = 0; } else if (c.p.walkTo(...c.goal, c.roams ? 1.2 : 2.6, dt)) {
        if (c.roams && playing) { const a = (i * 13 + c.p.phase) % 6.28, d = 14 + (c.p.phase * 7 + i * 5) % 60; c.goal = [Math.cos(a) * d, Math.sin(a) * d + 8]; c.wait = 3 + i % 6; } else {
          c.wait = .5;
          c.p.lookAt(...(this.stage === 'free' ? [-60, -37] : [0, -74]));
        }
      }
      c.p.update(dt, groundY(c.p.x, c.p.z), still);
    });
    for (const b of this.city.pigeons) {
      const d = Math.hypot(b.position.x - hero.x, b.position.z - hero.z);
      if (d < 4) { b.position.x += (b.position.x - hero.x) / d * dt * 5; b.position.z += (b.position.z - hero.z) / d * dt * 5; b.position.y = .5; } else b.position.y += (.04 - b.position.y) * dt * 4;
    }
    const t = this.time = (this.time || 0) + dt;
    for (const m of this.markers) {
      m.gem.rotation.y = still ? 0 : t * 1.6;
      m.gem.scale.setScalar(Math.max(1, this.camera.position.distanceTo(m.group.position) / 22));
    }
    this.#camera(dt);
    this.renderer.render(this.scene, this.camera);
  }
  #move(dt) {
    const k = this.keys, h = this.hero, speed = h.crouch ? SNEAK : WALK;
    let f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    let r = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    if (k.has('KeyQ')) this.yaw += dt * 1.8;
    if (k.has('KeyR')) this.yaw -= dt * 1.8;
    let dx, dz;
    if (f || r) {
      this.target = this.onArrive = null;
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), l = Math.hypot(f, r);
      dx = (-s * f + c * r) / l; dz = (-c * f - s * r) / l;
    } else if (this.target) {
      dx = this.target[0] - h.x; dz = this.target[1] - h.z;
      const d = Math.hypot(dx, dz);
      if (d < (this.onArrive ? 2 : .3)) { const id = this.onArrive; this.target = this.onArrive = null; h.speed = 0; if (id) this.onTapPoint(id); return; }
      dx /= d; dz /= d;
    } else { h.speed = 0; return; }
    const step = Math.min(speed * dt, .5), at = Math.atan2(dx, dz);
    // у стены герой обходит её по самому прямому свободному направлению
    for (const turn of [0, .4, -.4, .8, -.8, 1.2, -1.2, 1.55, -1.55]) {
      const a = at + turn, x = h.x + Math.sin(a) * step, z = h.z + Math.cos(a) * step;
      if (!canStand(this.city.colliders, x, z)) continue;
      h.object.position.x = x; h.object.position.z = z;
      h.facing = a; h.speed = speed;
      if (Math.abs(turn) > 1 && this.target && (this.stuck += dt) > 3) this.target = this.onArrive = null;
      return;
    }
    h.speed = 0;
    this.target = this.onArrive = null;
  }
  #camera(dt) {
    const h = this.hero.object.position, k = Math.min(1, dt * 7);
    this.focus.lerp(new THREE.Vector3(h.x, h.y + 1.45, h.z), this.snap ? 1 : k);
    this.snap = false;
    let d = this.zoom;
    const cy = Math.cos(this.pitch), dir = [Math.sin(this.yaw) * cy, Math.sin(this.pitch), Math.cos(this.yaw) * cy];
    // камера не заходит в стены
    for (let q = 1; q < d; q += .5) {
      const x = this.focus.x + dir[0] * q, z = this.focus.z + dir[2] * q, y = this.focus.y + dir[1] * q;
      if (y < 9 && this.city.colliders.some(o => o.hw > 2.5 && Math.abs((x - o.x) * o.c + (z - o.z) * o.s) < o.hw + .4 && Math.abs(-(x - o.x) * o.s + (z - o.z) * o.c) < o.hd + .4)) { d = Math.max(1.6, q - .6); break; }
    }
    this.camera.position.set(this.focus.x + dir[0] * d, this.focus.y + dir[1] * d + .2, this.focus.z + dir[2] * d);
    this.camera.lookAt(this.focus);
    // сцену видно над окном разговора
    const c = this.renderer.domElement, w = c.clientWidth || 1, hh = c.clientHeight || 1;
    this.camera.setViewOffset(w, hh, 0, (this.lift || 0) * hh, w, hh);
    this.sun.target.position.copy(h);
    this.sun.position.set(h.x - 172, 78, h.z + 64);
    this.city.glow.color.setHSL(.07, 1, .6 + (still ? 0 : Math.sin(this.time * 5) * .03));
  }
}
