/* EUCF 2026 — 3D-карта комплексу Європарламенту (2.12). Дані: media/venue3d.json (src/venue_map/export_3d.py, © OpenStreetMap).
   Підключає app.js через import(), коли блок карти близько до екрана. Без WebGL — лишається 2D SVG. */
import * as THREE from './vendor/three/three.module.min.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';

const GOLD = '#f4d63c';
const BG = '#0a0f3c';

function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

function shapeOf(pts) {
  const s = new THREE.Shape();
  pts.forEach((p, i) => (i ? s.lineTo(p[0], -p[1]) : s.moveTo(p[0], -p[1])));
  return s;
}

function ribbons(lines, y) {
  const pos = [];
  for (const { w, p } of lines) {
    for (let i = 1; i < p.length; i++) {
      const [x1, z1] = p[i - 1], [x2, z2] = p[i];
      const dx = x2 - x1, dz = z2 - z1, l = Math.hypot(dx, dz) || 1;
      const nx = (-dz / l) * w / 2, nz = (dx / l) * w / 2;
      pos.push(x1 + nx, y, z1 + nz, x2 + nx, y, z2 + nz, x2 - nx, y, z2 - nz,
               x1 + nx, y, z1 + nz, x2 - nx, y, z2 - nz, x1 - nx, y, z1 - nz);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/* злити багато геометрій з однаковим матеріалом в одну (менше викликів малювання) */
function merge(geos) {
  let n = 0;
  geos.forEach(g => { n += (g.index ? g.toNonIndexed() : g).attributes.position.count; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  geos.forEach(g0 => {
    const g = g0.index ? g0.toNonIndexed() : g0;
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  });
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return m;
}

function radialAlpha() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 60, 128, 128, 128);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.78, '#fff');
  g.addColorStop(1, '#000');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

export async function init(root, opts) {
  const stage = root.querySelector('.vm__stage');
  const svg = stage.querySelector('.vm__svg');
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return null;
  const data = await (await fetch(new URL('media/venue3d.json?v=5', import.meta.url))).json();

  const touch = matchMedia('(pointer: coarse)').matches;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = stage.clientWidth, H = stage.clientHeight;

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, touch ? 1.5 : 2));
  renderer.setSize(W, H);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = touch ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  const canvas = renderer.domElement;
  canvas.className = 'vm3d__canvas';
  canvas.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.Fog(BG, 520, 1250);
  const camera = new THREE.PerspectiveCamera(32, W / H, 1, 4000);

  /* світло: тепле «сонце» з південного заходу + холодний контровий */
  scene.add(new THREE.HemisphereLight('#c9d0ff', '#0a0f3c', 0.55));
  scene.add(new THREE.AmbientLight('#ffffff', 0.1));
  const sun = new THREE.DirectionalLight('#ffe4bd', 2.1);
  sun.position.set(data.center[0] - 260, 420, data.center[1] + 300);
  sun.target.position.set(data.center[0], 0, data.center[1]);
  sun.castShadow = true;
  sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -330, right: 330, top: 330, bottom: -330, near: 50, far: 1200 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight('#6f7dff', 0.7);
  rim.position.set(data.center[0] + 320, 220, data.center[1] - 320);
  scene.add(rim);

  /* земля-«острів» з м'яким краєм */
  const disc = new THREE.Mesh(new THREE.CircleGeometry(data.radius + 45, 128),
    new THREE.MeshStandardMaterial({ color: '#0d1345', roughness: 1, transparent: true, alphaMap: radialAlpha() }));
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(data.center[0], 0, data.center[1]);
  disc.receiveShadow = true;
  scene.add(disc);
  const flat = (pts, holes, color, y) => {
    const s = shapeOf(pts);
    (holes || []).forEach(h => s.holes.push(shapeOf(h)));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshStandardMaterial({ color, roughness: 1 }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const G = data.ground;
  G.park.forEach(p => flat(p, null, '#10293d', 0.03));
  if (G.square) flat(G.square, null, '#141c58', 0.04);
  G.plaza.outer.forEach(p => flat(p, G.plaza.inner, '#19226a', 0.05));
  const inR = (x, z, pad) => Math.hypot(x - data.center[0], z - data.center[1]) < data.radius + (pad || 0);
  const clipLines = ls => ls.map(l => ({ w: l.w, p: l.p.filter(q => inR(q[0], q[1], 10)) })).filter(l => l.p.length > 1);
  const streets = new THREE.Mesh(ribbons(clipLines(G.street), 0.07), new THREE.MeshStandardMaterial({ color: '#1d286f', roughness: 1 }));
  streets.receiveShadow = true;
  scene.add(streets);
  const peds = new THREE.Mesh(ribbons(clipLines(G.ped.map(p => ({ w: 2.2, p }))), 0.06), new THREE.MeshStandardMaterial({ color: '#1a2366', roughness: 1 }));
  peds.receiveShadow = true;
  scene.add(peds);
  if (G.agora) {
    flat(G.agora, null, '#26358f', 0.09);
    const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(G.agora.map(p => new THREE.Vector3(p[0], 0.2, p[1]))),
      new THREE.LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0.65 }));
    scene.add(ring);
  }

  /* будівлі */
  const mats = {
    c: new THREE.MeshStandardMaterial({ color: '#1c2253', roughness: 0.95, metalness: 0.02 }),
    WIB: new THREE.MeshStandardMaterial({ color: '#2a3278', roughness: 0.85 }),
    key: new THREE.MeshStandardMaterial({ color: '#4557c4', roughness: 0.55, metalness: 0.1, emissive: '#121a5e', emissiveIntensity: 0.5 }),
    on: new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.42, metalness: 0.15, emissive: '#c98a00', emissiveIntensity: 0.35 }),
    glass: new THREE.MeshStandardMaterial({ color: '#7d8cff', roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.3, depthWrite: false }),
    glassOn: new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.2, transparent: true, opacity: 0.45, depthWrite: false }),
  };
  const edgeMat = new THREE.LineBasicMaterial({ color: '#cfd6ff', transparent: true, opacity: 0.5 });
  const edgeSoft = new THREE.LineBasicMaterial({ color: '#8f9cff', transparent: true, opacity: 0.22 });
  const ctxGeos = [];
  const keyMeshes = { ASP: [], PHS: [], JAN: [] };
  const pickables = [];
  for (const b of data.buildings) {
    const depth = Math.max(1, b.h - b.mh);
    const geo = new THREE.ExtrudeGeometry(shapeOf(b.p), { depth, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, b.mh, 0);
    const isKey = b.k in keyMeshes;
    if (b.k === 'c' && !b.g) { ctxGeos.push(geo); continue; }
    const mat = b.g ? mats.glass : isKey ? mats.key : (mats[b.k] || mats.c);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = !b.g;
    mesh.receiveShadow = true;
    scene.add(mesh);
    if (isKey || b.k === 'WIB' || b.k === 'KAD') {
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), isKey ? edgeMat : edgeSoft);
      scene.add(e);
    }
    if (isKey) {
      mesh.userData = { bld: b.k, glass: !!b.g };
      keyMeshes[b.k].push(mesh);
      pickables.push(mesh);
    }
  }

  const ctx = new THREE.Mesh(merge(ctxGeos), mats.c);
  ctx.castShadow = ctx.receiveShadow = true;
  scene.add(ctx);

  /* точка акредитації: шпиль + кулька + хвилі по землі */
  const pin = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: GOLD, emissive: '#e0a400', emissiveIntensity: 0.55, roughness: 0.35 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 15, 12), goldMat);
  stem.position.y = 7.5;
  const head = new THREE.Mesh(new THREE.SphereGeometry(3.1, 32, 16), goldMat);
  head.castShadow = true;
  pin.add(stem, head);
  const waves = [0, 1].map(() => {
    const w = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.6, 48), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.8, depthWrite: false }));
    w.rotation.x = -Math.PI / 2;
    w.position.y = 0.25;
    pin.add(w);
    return w;
  });
  pin.position.set(data.pin[0], 0, data.pin[1]);
  scene.add(pin);
  const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.4, 0.8), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.5 }));
  door.position.set(data.entr[0], 1.7, data.entr[1]);
  scene.add(door);

  /* маршрути */
  const routes = {};
  for (const [k, pts] of Object.entries(data.routes)) {
    const path = new THREE.CurvePath();
    for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(new THREE.Vector3(...pts[i - 1]), new THREE.Vector3(...pts[i])));
    const grp = new THREE.Group();
    // шлях іде й усередині корпусів — малюємо «рентгеном», поверх стін
    const xray = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(path, pts.length * 24, 0.75, 8, false), xray('#ffffff', 0.9));
    tube.renderOrder = 9;
    grp.add(tube);
    const dots = [0, 1, 2].map(() => {
      const d = new THREE.Mesh(new THREE.SphereGeometry(1.35, 16, 8), xray('#fff2a0', 1));
      d.renderOrder = 10;
      grp.add(d);
      return d;
    });
    const endP = new THREE.Vector3(...pts[pts.length - 1]);
    const end = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.5, 8, 32), xray(GOLD, 1));
    end.renderOrder = 10;
    end.position.copy(endP);
    grp.add(end);
    grp.visible = false;
    scene.add(grp);
    routes[k] = { grp, path, dots, end };
  }

  /* мітка зали: світловий стовп від поверху вгору (крізь дах) */
  const markGrp = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  const beamCap = new THREE.Mesh(new THREE.SphereGeometry(2.3, 20, 12), new THREE.MeshBasicMaterial({ color: '#fff3a8', depthTest: false }));
  beam.renderOrder = 11;
  beamCap.renderOrder = 12;
  markGrp.add(beam, beamCap);
  markGrp.visible = false;
  scene.add(markGrp);

  /* підписи — HTML поверх канви (тексти беремо з 2D-карти: вони вже потрібною мовою) */
  const layer = document.createElement('div');
  layer.className = 'vm3d__labels';
  const labels = [];
  const txt = sel => { const n = svg.querySelector(sel); return n ? n.textContent.trim() : ''; };
  /* pri: 0 — точка збору, 1 — корпуси (активний попереду), 2 — вхід, 3 — другорядні.
     anchor: точка прив'язки підпису (частка ширини й висоти) — як у CSS translate */
  const addLabel = (cls, html, at, pri, anchor, bld) => {
    const el = document.createElement(bld ? 'button' : 'span');
    el.className = cls;
    el.innerHTML = html;
    if (bld) { el.type = 'button'; el.dataset.bld = bld; el.tabIndex = -1; el.addEventListener('click', () => opts.onPick(bld)); }
    layer.appendChild(el);
    labels.push({ el, v: new THREE.Vector3(...at), pri, anchor, bld, minor: pri === 3, w: 0, h: 0 });
    return el;
  };
  const L = data.labels;
  const tags = {};
  for (const k of ['ASP', 'PHS', 'JAN']) {
    tags[k] = addLabel('vm3d-tag', `<b>${k}</b><small>${txt(`.vm-tag[data-bld="${k}"] .vm-tag__name`)}</small>`,
      [L[k][0], L[k][1], L[k][2]], 1, [0.5, 1], k); // [x, висота, z]
  }
  addLabel('vm3d-pin', txt('.vm-pin__lbl text').replace(/^(\d\d:\d\d)/, '<b>$1</b>'), [data.pin[0], 24, data.pin[1]], 0, [0.5, 1]);
  addLabel('vm3d-lbl vm3d-lbl--entr', txt('.vm-entr__t'), [data.entr[0], 6, data.entr[1]], 2, [-8, 0.5]);
  for (const k of ['agora', 'square', 'station', 'wib']) {
    const t = txt(`[data-l="${k}"]`);
    if (t) addLabel(`vm3d-lbl vm3d-lbl--minor${k === 'agora' ? ' vm3d-lbl--gold' : ''}`, t, [L[k][0], L[k][1], L[k][2]], 3, [0.5, 0.5]);
  }
  const markLbl = addLabel('vm3d-mark', '', [0, 0, 0], -1, [0.5, 1]); // підпис зали — найважливіший
  const markRec = labels[labels.length - 1];
  markRec.off = true;
  let activeBld = null;
  const order = () => labels.slice().sort((a, b) => (a.pri - b.pri) || ((b.bld === activeBld) - (a.bld === activeBld)));
  let ordered = order();

  stage.appendChild(canvas);
  stage.appendChild(layer);

  /* керування */
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enableDamping: true, dampingFactor: 0.08, rotateSpeed: 0.55, zoomSpeed: 0.8, panSpeed: 0.7,
    minDistance: 80, maxDistance: 950, maxPolarAngle: 1.36, minPolarAngle: 0.12, screenSpacePanning: false,
  });
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  canvas.style.touchAction = 'pan-y'; // вертикальний свайп гортає сторінку, горизонтальний — крутить

  let auto = !reduce;
  let fly = null;
  const stopAuto = () => { auto = false; opts.onInteract && opts.onInteract(); };
  /* рука користувача завжди головніша за анімацію */
  controls.addEventListener('start', () => { stopAuto(); endFly(); });

  /* коліщатко: наближає, коли карта «активна» (після кліку по ній) або з Ctrl/⌘ (і щипок на трекпаді);
     інакше гортає сторінку — карта не «ловить» прокрутку */
  let active = false;
  stage.addEventListener('pointerdown', () => { active = true; });
  stage.addEventListener('pointerleave', () => { active = false; });
  stage.addEventListener('wheel', e => {
    if (active || e.ctrlKey || e.metaKey) { stopAuto(); endFly(); return; }
    e.stopImmediatePropagation();
    opts.onWheelHint && opts.onWheelHint();
  }, { capture: true, passive: true });

  /* камера: проліт по сфері (кут, нахил, відстань) — без «зрізання» дуги при поворотах */
  const S = THREE.MathUtils;
  const tmpS = new THREE.Spherical();
  const curSph = () => new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  function goal() { // куди камера прямує зараз (кінець прольоту або поточна позиція)
    if (fly) return { t: fly.toT.clone(), r: fly.r1, p: fly.p1, th: fly.th0 + fly.dth };
    const c = curSph();
    return { t: controls.target.clone(), r: c.radius, p: c.phi, th: c.theta };
  }
  function startFly(toT, r1, p1, thGoal, ms, shortest) {
    // залишок інерції від перетягування — застосувати зараз, щоб проліт почався без ривка
    controls.autoRotate = false;
    controls.enableDamping = false;
    controls.update();
    const c = curSph();
    let dth = thGoal - c.theta;
    if (shortest) dth = Math.atan2(Math.sin(dth), Math.cos(dth));
    fly = { t0: performance.now(), ms: reduce ? 0 : ms, fromT: controls.target.clone(), toT,
      r0: c.radius, r1: S.clamp(r1, controls.minDistance, controls.maxDistance),
      p0: c.phi, p1: S.clamp(p1, controls.minPolarAngle, controls.maxPolarAngle), th0: c.theta, dth };
    controls.enableDamping = false; // скидає інерцію від попереднього перетягування
  }
  function endFly() { fly = null; controls.enableDamping = true; }
  function stepFly() {
    const k = fly.ms ? Math.min(1, (performance.now() - fly.t0) / fly.ms) : 1;
    const e = easeInOut(k);
    controls.target.lerpVectors(fly.fromT, fly.toT, e);
    tmpS.set(fly.r0 + (fly.r1 - fly.r0) * e, fly.p0 + (fly.p1 - fly.p0) * e, fly.th0 + fly.dth * e);
    camera.position.setFromSpherical(tmpS).add(controls.target);
    if (k >= 1) endFly();
  }
  function focusOf(key) {
    const f = data.focus[key] || data.focus.all;
    return { t: new THREE.Vector3(f[0], f[1], f[2]), r: f[3] * (W / H < 1 ? 1.35 : 1), // вузький екран — трохи далі
      p: S.degToRad(f[4]), th: S.degToRad(f[5] || 0) };
  }
  /* до події — завжди з продуманого ракурсу (видно точку збору, маршрут і корпус); найкоротшим поворотом */
  function flyTo(key, ms) {
    const f = focusOf(key);
    startFly(f.t, f.r, f.p, f.th, ms == null ? 1400 : ms, true);
  }
  function turn(deg) {
    stopAuto();
    const g = goal();
    startFly(g.t, g.r, g.p, g.th + S.degToRad(deg), 650, false);
  }
  function zoom(k) {
    stopAuto();
    const g = goal();
    startFly(g.t, g.r * k, g.p, g.th, 450, false);
  }
  /* зсув не відводить карту за межі «острова» */
  const C0 = new THREE.Vector3(data.center[0], 0, data.center[1]);
  const shift = new THREE.Vector3();
  function clampTarget() {
    const t = controls.target;
    const dx = t.x - C0.x, dz = t.z - C0.z, d = Math.hypot(dx, dz), lim = data.radius * 0.8;
    shift.set(0, S.clamp(t.y, 0, 40) - t.y, 0);
    if (d > lim) shift.x = C0.x + (dx * lim) / d - t.x, shift.z = C0.z + (dz * lim) / d - t.z;
    if (shift.lengthSq() > 0) { t.add(shift); camera.position.add(shift); }
  }

  /* старт: здалеку з південного заходу — проліт до точки збору */
  {
    const f = focusOf('all');
    tmpS.set(f.r * 1.5, f.p, S.degToRad(-35));
    camera.position.setFromSpherical(tmpS).add(f.t);
    controls.target.copy(f.t);
    controls.update();
  }

  /* підсвітка й маршрут */
  let activeRoute = null;
  function select(st) {
    for (const [k, list] of Object.entries(keyMeshes)) {
      const on = k === st.bld;
      list.forEach(m => { m.material = m.userData.glass ? (on ? mats.glassOn : mats.glass) : (on ? mats.on : mats.key); });
      tags[k].classList.toggle('is-on', on);
    }
    activeBld = st.bld;
    ordered = order();
    // у кожної події свій ракурс, маршрут і мітка зали (дані — events у venue3d.json)
    const ev = data.events[st.ev] || data.events.acc;
    for (const [k, r] of Object.entries(routes)) r.grp.visible = k === ev.route;
    activeRoute = ev.route ? routes[ev.route] : null;
    if (ev.mark && st.mark) {
      const [x, z, h] = ev.mark;
      beam.scale.y = h - 3;
      beam.position.y = (h - 3) / 2;
      beamCap.position.y = h - 3;
      markGrp.position.set(x, 0, z);
      markGrp.visible = true;
      markLbl.textContent = st.mark;
      markRec.v.set(x, h + 1, z);
      markRec.w = 0; // текст змінився — переміряти
      markRec.off = false;
    } else {
      markGrp.visible = false;
      markRec.off = true;
    }
    if (!st.initial) auto = false; // перший показ — проліт і повільне обертання, далі — лише за користувачем
    const narrow = W / H < 1 ? 1.35 : 1; // вузький екран — трохи далі
    startFly(new THREE.Vector3(...ev.t), ev.d * narrow, S.degToRad(ev.phi), S.degToRad(ev.th), st.initial ? 2600 : 1400, true);
  }

  /* тап по корпусу (без перетягування) */
  const ray = new THREE.Raycaster();
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    if (hit) opts.onPick(hit.object.userData.bld);
  });

  /* розмір */
  const ro = new ResizeObserver(() => {
    W = stage.clientWidth; H = stage.clientHeight;
    if (!W || !H) return;
    renderer.setSize(W, H);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    labels.forEach(l => { l.w = 0; }); // розмір шрифту міг змінитися (інша ширина екрана)
    ctrlRects = null;
  });
  ro.observe(stage);

  /* цикл: малюємо, лише коли карта на екрані й увімкнено 3D */
  let visible = true, on3d = true, raf = 0;
  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) loop(); }, { rootMargin: '100px' });
  io.observe(stage);
  const v = new THREE.Vector3();
  let frame = 0, last = performance.now();
  let ctrlRects = null; // місця кнопок; скидається при зміні розміру й режиму
  controls.autoRotateSpeed = 0.55;
  function loop() {
    cancelAnimationFrame(raf);
    if (!visible || !on3d) return;
    raf = requestAnimationFrame(loop);
    frame++;
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000); // секунди між кадрами: однакова швидкість на 60 і 120 Гц
    last = now;
    if (fly) stepFly();
    controls.autoRotate = auto && !fly;
    const changed = controls.update(dt); // інерція, автообертання, межі кутів і відстані
    clampTarget();
    if (!changed && !fly && frame % 2) return; // камера стоїть — анімації ~30 кадрів/с
    const t = now / 1000;
    if (!reduce) {
      head.position.y = 16.8 + Math.sin(t * 2.2) * 0.7;
      waves.forEach((w, i) => {
        const p = (t * 0.55 + i / 2) % 1;
        w.scale.setScalar(1 + p * 4.5);
        w.material.opacity = 0.85 * (1 - p);
      });
      mats.on.emissiveIntensity = 0.3 + 0.18 * (0.5 + 0.5 * Math.sin(t * 2.6));
    } else head.position.y = 16.8;
    if (activeRoute) {
      activeRoute.dots.forEach((d, i) => d.position.copy(activeRoute.path.getPointAt(((t * 0.32) + i / 3) % 1)));
      activeRoute.end.rotation.x = Math.PI / 2;
      activeRoute.end.rotation.z = t;
    }
    renderer.render(scene, camera);
    /* підписи: важливіші — першими; той, що наліз на вже поставлений, ховаємо */
    const dist = camera.position.distanceTo(controls.target);
    if (!ctrlRects) { // кнопки поверх карти: підпис під ними не показуємо
      const s = stage.getBoundingClientRect();
      ctrlRects = [...stage.querySelectorAll('.vm__all, .vm__north, .vm__zoom, .vm__ctrl')].map(el => el.getBoundingClientRect())
        .filter(r => r.width).map(r => [r.left - s.left, r.top - s.top, r.right - s.left, r.bottom - s.top]);
    }
    const placed = ctrlRects.slice();
    for (const l of ordered) {
      v.copy(l.v).project(camera);
      const x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H;
      let hide = l.off || v.z > 1 || (l.minor && dist > 700);
      if (!hide) {
        if (!l.w) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
        const left = l.anchor[0] < 0 ? x - l.anchor[0] : x - l.w * l.anchor[0];
        const top = y - l.h * l.anchor[1];
        const r = [left - 3, top - 3, left + l.w + 3, top + l.h + 3];
        if (r[2] < 0 || r[0] > W || r[3] < 0 || r[1] > H) hide = true; // поза кадром
        else if (placed.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) hide = true;
        else placed.push(r);
      }
      if (l.shown !== !hide) {
        l.shown = !hide;
        l.el.style.opacity = hide ? '0' : '1';
        l.el.style.pointerEvents = hide ? 'none' : '';
      }
      if (!hide) l.el.style.transform = `translate(${x}px, ${y}px)`;
    }
  }

  stage.classList.add('is-3d');
  loop();

  return {
    select,
    fly: key => { stopAuto(); flyTo(key); },
    turn, zoom,
    /* стан камери (для перевірок): відстань, кут, нахил у градусах, ціль */
    state() {
      const c = curSph();
      return { dist: +c.radius.toFixed(1), theta: +S.radToDeg(c.theta).toFixed(1), phi: +S.radToDeg(c.phi).toFixed(1),
        target: controls.target.toArray().map(n => +n.toFixed(1)), flying: !!fly, auto, min: controls.minDistance, max: controls.maxDistance,
        frames: frame }; // лічильник кадрів: у 2D не має рости (3D на паузі)
    },
    setMode(m) {
      on3d = m === '3d';
      stage.classList.toggle('is-3d', on3d);
      ctrlRects = null; // у 3D видно кнопки повороту — переміряти
      if (on3d) loop(); else cancelAnimationFrame(raf);
    },
  };
}
