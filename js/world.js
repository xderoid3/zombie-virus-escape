'use strict';
/* =========================================================================
 * 丧尸病毒：无限逃逸 — Three.js 世界渲染层
 * 无限区块地形 / 城市建筑 / 人类·动物实例化 / 粒子 / 天空 / 玩家病毒体
 * ========================================================================= */
let renderer, scene, camera, dirLight, hemiLight;
let sky, skyMat, stars, starsMat, clouds, cloudMat;
let MAT_TERRAIN, MAT_SOLID, MAT_NEON, MAT_WATER, MAT_SRC_IDLE, MAT_SRC_INF, MAT_TOWER_IDLE, MAT_TOWER_INF, MAT_MOTE, WATER_GEO;
let softTex;
let torsoIM, headIM, legsIM, animalBodyIM, animalHeadIM;
let playerGroup, playerSpinner, playerCore, playerGlow, playerLight, playerCoreMat, playerSpikeMat, playerGlowMat;
let sparkSys, mistSys, ringPool = [], ringCursor = 0;
let droneAssets = null;
const TPL = {};
const dummy = new THREE.Object3D();
const _c = new THREE.Color();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const skySunDir = new THREE.Vector3(0, 1, 0);
const cloudBase = [];
const CLOUD_R = 280;
let cloudT = 0;

/* ---------------- 调色板（实例化颜色） ---------------- */
let H_SHIRT, H_SKIN, HZ_TORSO, HZ_HEAD, HE_TORSO, HE_HEAD, HZ_LEGS, HE_LEGS, H_LEGS;
let C_AN_BIRD, C_AN_BIRD_HEAD, C_AN_DOG, C_AN_DOG_HEAD, C_AN_RAT, C_AN_RAT_HEAD, C_AN_INF, C_AN_INF_HEAD;
let TC;

/* =========================================================================
 * 初始化
 * ========================================================================= */
function initThree() {
  const canvas = document.getElementById('game');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.setClearColor('#0a1b14', 1);

  scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#9fd8ea', 68, 208);

  camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 760);
  camera.position.set(24, 22, 34);
  camera.lookAt(0, 8, 0);

  hemiLight = new THREE.HemisphereLight('#cfe7ff', '#33422f', 0.9);
  scene.add(hemiLight);
  dirLight = new THREE.DirectionalLight('#fff2d8', 0.95);
  dirLight.target.position.set(0, 5, 0);
  scene.add(dirLight);
  scene.add(dirLight.target);

  softTex = makeSoftTexture();

  /* ---- 调色板 ---- */
  H_SHIRT = ['#3f86cf', '#4c9be0', '#62aae8', '#3a6fb5', '#5b93d6', '#4aa3b8'].map(c => new THREE.Color(c));
  H_SKIN = ['#e3c1a2', '#cfa07d', '#f0d3b9'].map(c => new THREE.Color(c));
  HZ_TORSO = ['#7c2f2b', '#6e2a30', '#5f3d2a'].map(c => new THREE.Color(c));
  HZ_HEAD = new THREE.Color('#8dff3a');
  HE_TORSO = new THREE.Color('#ff9a2e');
  HE_HEAD = new THREE.Color('#ffd28a');
  HZ_LEGS = new THREE.Color('#2b2626');
  HE_LEGS = new THREE.Color('#4a4a55');
  H_LEGS = new THREE.Color('#26364d');
  C_AN_BIRD = new THREE.Color('#d5dde6'); C_AN_BIRD_HEAD = new THREE.Color('#ffd24a');
  C_AN_DOG = new THREE.Color('#9a7650'); C_AN_DOG_HEAD = new THREE.Color('#7c5a3c');
  C_AN_RAT = new THREE.Color('#7a756e'); C_AN_RAT_HEAD = new THREE.Color('#8f8880');
  C_AN_INF = new THREE.Color('#ff5a3c'); C_AN_INF_HEAD = new THREE.Color('#9dff3a');
  TC = {
    bed: new THREE.Color('#2a5a58'), sand: new THREE.Color('#b6a36a'), grassA: new THREE.Color('#397a45'),
    grassB: new THREE.Color('#4f8b4a'), rock: new THREE.Color('#707b73'), snow: new THREE.Color('#c9d6d2'),
    road: new THREE.Color('#3f4850'), dust: new THREE.Color('#667a55')
  };

  initSky();
  initClouds();
  initMaterialsAndTemplates();
  initInstanced();
  initPlayerVisual();
  initParticles();
  initRings();
  initDomMarkers();

  window.addEventListener('resize', onResize);
}

function makeSoftTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.32, 'rgba(255,255,255,0.72)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

function initSky() {
  skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color('#14589e') },
      uHorizon: { value: new THREE.Color('#a9dcec') },
      uSunDir: { value: skySunDir },
      uSunColor: { value: new THREE.Color('#fff2cc') }
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSunDir; uniform vec3 uSunColor; varying vec3 vDir;',
      'void main(){',
      '  vec3 d = normalize(vDir);',
      '  float h = clamp(d.y, -1.0, 1.0);',
      '  float t = pow(clamp(h, 0.0, 1.0), 0.55);',
      '  vec3 col = mix(uHorizon, uTop, t);',
      '  if (h < 0.0) col = mix(uHorizon, uHorizon * 0.3, clamp(-h * 3.0, 0.0, 1.0));',
      '  float s = max(dot(d, normalize(uSunDir)), 0.0);',
      '  col += uSunColor * (pow(s, 1600.0) * 2.6 + pow(s, 24.0) * 0.22);',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  });
  sky = new THREE.Mesh(new THREE.SphereGeometry(450, 24, 16), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);

  // 星空（挂在天空球上跟随相机）
  const n = 420;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = hash2i(i * 3 + 1, i * 7 - 4, 991) * Math.PI * 2;
    const y = 0.06 + hash2i(i * 5 - 2, i * 11 + 3, 313) * 0.94;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    pos[i * 3] = Math.cos(a) * r * 425;
    pos[i * 3 + 1] = y * 425;
    pos[i * 3 + 2] = Math.sin(a) * r * 425;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  starsMat = new THREE.PointsMaterial({ color: '#eaf4ff', size: 1.9, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
  stars = new THREE.Points(sg, starsMat);
  stars.frustumCulled = false;
  sky.add(stars);
}

function initClouds() {
  const N = 84;
  cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.62, depthWrite: false, fog: false });
  clouds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), cloudMat, N);
  clouds.frustumCulled = false;
  clouds.renderOrder = 2;
  const dummyC = new THREE.Object3D();
  for (let i = 0; i < N; i++) {
    const a = hash2i(i * 3 + 11, i * 5 + 7, 71), b = hash2i(i * 7 - 3, i * 2 + 19, 133), c = hash2i(i * 11 + 5, i * 13 - 7, 257), d = hash2i(i * 2 - 9, i * 17 + 1, 389);
    cloudBase.push({
      x: a * CLOUD_R, z: b * CLOUD_R, y: 62 + c * CLOUD_R,
      sx: 11 + d * 10, sy: 2.4 + a * 2.4, sz: 7 + b * 6, rot: c * 6.283
    });
    dummyC.position.set(0, -999, 0); dummyC.updateMatrix(); clouds.setMatrixAt(i, dummyC.matrix);
  }
  clouds.instanceMatrix.needsUpdate = true;
  scene.add(clouds);
}

function makeTpl(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  return { p: g.attributes.position.array, n: g.attributes.normal.array };
}
function newBuilder() { return { pos: [], nor: [], col: [] }; }
function addTpl(B, tpl, x, y, z, sx, sy, sz, color, rotY) {
  const p = tpl.p, n = tpl.n, len = p.length;
  const c = (color && color.isColor) ? color : _c.set(color);
  const cr = Math.cos(rotY || 0), sr = Math.sin(rotY || 0);
  for (let i = 0; i < len; i += 3) {
    const px = p[i] * sx, py = p[i + 1] * sy, pz = p[i + 2] * sz;
    B.pos.push(px * cr + pz * sr + x, py + y, -px * sr + pz * cr + z);
    const nx = n[i], nz = n[i + 2];
    B.nor.push(nx * cr + nz * sr, n[i + 1], -nx * sr + nz * cr);
    B.col.push(c.r, c.g, c.b);
  }
}
function finalizeBuilder(B) {
  if (!B.pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(B.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
  g.computeBoundingSphere();
  return g;
}

function initMaterialsAndTemplates() {
  TPL.box = makeTpl(new THREE.BoxGeometry(1, 1, 1));
  TPL.cyl = makeTpl(new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1));
  TPL.cone = makeTpl(new THREE.ConeGeometry(0.5, 1, 7, 1));
  TPL.ico = makeTpl(new THREE.IcosahedronGeometry(0.5, 0));

  MAT_TERRAIN = new THREE.MeshLambertMaterial({ vertexColors: true });
  MAT_SOLID = new THREE.MeshLambertMaterial({ vertexColors: true });
  MAT_NEON = new THREE.MeshBasicMaterial({ vertexColors: true });
  MAT_WATER = new THREE.MeshLambertMaterial({ color: '#1f86b4', transparent: true, opacity: 0.72, depthWrite: false });
  WATER_GEO = new THREE.PlaneGeometry(CHUNK, CHUNK, 1, 1);
  WATER_GEO.rotateX(-Math.PI / 2);

  MAT_SRC_IDLE = new THREE.SpriteMaterial({ map: softTex, color: '#5fe4ff', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
  MAT_SRC_INF = new THREE.SpriteMaterial({ map: softTex, color: '#9dff3a', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  MAT_TOWER_IDLE = new THREE.SpriteMaterial({ map: softTex, color: '#58c8ff', transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false });
  MAT_TOWER_INF = new THREE.SpriteMaterial({ map: softTex, color: '#b4ff4a', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  MAT_MOTE = new THREE.SpriteMaterial({ map: softTex, color: '#c6ff6e', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
}

function initInstanced() {
  const matH = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  torsoIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.52, 0.7, 0.32), matH, MAX_HUMANS);
  headIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 8, 6), matH, MAX_HUMANS);
  legsIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.6, 0.26), matH, MAX_HUMANS);
  [torsoIM, headIM, legsIM].forEach(im => {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // 关键：预先分配足量的 instanceColor 缓冲。r128 的 setColorAt 会用 im.count（渲染数量）来分配，
    // 若先把它设成 0，颜色缓冲长度为 0，所有人都会变成黑色。
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_HUMANS * 3), 3);
    im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    im.count = 0;
    scene.add(im);
  });
  const matA = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  animalBodyIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 8, 6), matA, MAX_ANIMALS);
  animalHeadIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 8, 6), matA, MAX_ANIMALS);
  [animalBodyIM, animalHeadIM].forEach(im => {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_ANIMALS * 3), 3);
    im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    im.count = 0;
    scene.add(im);
  });
}

function initPlayerVisual() {
  playerGroup = new THREE.Group();
  playerCoreMat = new THREE.MeshBasicMaterial({ color: '#ff4d8d' });
  playerSpikeMat = new THREE.MeshBasicMaterial({ color: '#9dff3a' });
  playerGlowMat = new THREE.SpriteMaterial({ map: softTex, color: '#9dff3a', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  playerCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), playerCoreMat);
  playerGroup.add(playerCore);
  const shell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.76, 1),
    new THREE.MeshBasicMaterial({ color: '#ffffff', wireframe: true, transparent: true, opacity: 0.5 })
  );
  shell.userData.isShell = true;
  playerSpinner = new THREE.Group();
  playerSpinner.add(shell);
  const spikeGeo = new THREE.OctahedronGeometry(0.17, 0);
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(spikeGeo, playerSpikeMat);
    const a = (i / 9) * Math.PI * 2;
    m.position.set(Math.cos(a) * (0.72 + (i % 3) * 0.12), Math.sin(a * 2.3) * 0.28, Math.sin(a) * (0.72 + (i % 3) * 0.12));
    m.scale.setScalar(0.8 + (i % 3) * 0.22);
    playerSpinner.add(m);
  }
  playerGroup.add(playerSpinner);
  playerGlow = new THREE.Sprite(playerGlowMat);
  playerGlow.scale.set(5.2, 5.2, 1);
  playerGroup.add(playerGlow);
  playerLight = new THREE.PointLight('#9dff3a', 1.5, 24, 2);
  playerLight.position.set(0, 0.5, 0);
  playerGroup.add(playerLight);
  scene.add(playerGroup);
  setPlayerVisualColors('#ff4d8d', '#9dff3a');
}
const _playerCols = { core: '#ff4d8d', accent: '#9dff3a' };
function setPlayerVisualColors(core, accent) {
  if (_playerCols.core === core && _playerCols.accent === accent) return;
  _playerCols.core = core; _playerCols.accent = accent;
  if (!playerGroup) return;
  playerCoreMat.color.set(core);
  playerSpikeMat.color.set(accent);
  playerGlowMat.color.set(accent);
  playerLight.color.set(accent);
  playerSpinner.children.forEach(ch => { if (ch.userData.isShell) ch.material.color.set(core); });
}

/* =========================================================================
 * 粒子 / 光环
 * ========================================================================= */
function makePoints(cap, size, opacity, blending) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(cap * 3), col = new Float32Array(cap * 3);
  for (let i = 0; i < cap; i++) { pos[i * 3 + 1] = -9999; }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.PointsMaterial({
    size, map: softTex, transparent: true, opacity, depthWrite: false, vertexColors: true, blending, sizeAttenuation: true
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  const data = [];
  for (let i = 0; i < cap; i++) data.push({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, r: 1, g: 1, b: 1, grav: 0 });
  return { geo, pos, col, cap, data, cursor: 0 };
}
function initParticles() {
  sparkSys = makePoints(200, 0.55, 1.0, THREE.AdditiveBlending);
  mistSys = makePoints(170, 3.6, 0.6, THREE.AdditiveBlending);
}
function spawnIn(sys, x, y, z, vx, vy, vz, life, r, g, b, grav) {
  const i = sys.cursor; sys.cursor = (sys.cursor + 1) % sys.cap;
  const d = sys.data[i];
  d.life = life; d.max = life; d.vx = vx; d.vy = vy; d.vz = vz; d.r = r; d.g = g; d.b = b; d.grav = grav || 0;
  sys.pos[i * 3] = x; sys.pos[i * 3 + 1] = y; sys.pos[i * 3 + 2] = z;
  sys.col[i * 3] = r; sys.col[i * 3 + 1] = g; sys.col[i * 3 + 2] = b;
}
function spawnSpark(x, y, z, vx, vy, vz, life, r, g, b, grav) { spawnIn(sparkSys, x, y, z, vx, vy, vz, life, r, g, b, grav || 0); }
function spawnMist(x, y, z, vx, vy, vz, life, r, g, b, grav) { spawnIn(mistSys, x, y, z, vx, vy, vz, life, r, g, b, grav || 0); }

function burstSparks(x, y, z, color, count, speed, life, grav) {
  _c.set(color);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * 6.283, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u);
    const sp = speed * (0.35 + Math.random() * 0.75);
    spawnSpark(x, y, z, Math.cos(a) * s * sp, u * sp * 0.8 + 0.6, Math.sin(a) * s * sp, life * (0.6 + Math.random() * 0.6), _c.r, _c.g, _c.b, grav || 0);
  }
}
function burstMist(x, y, z, color, count, speed, life) {
  _c.set(color);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * 6.283, u = Math.random() * 1.4 - 0.4, s = Math.sqrt(Math.max(0, 1 - Math.min(1, u * u)));
    const sp = speed * (0.3 + Math.random() * 0.7);
    spawnMist(x, y, z, Math.cos(a) * s * sp, u * sp * 0.5 + 0.4, Math.sin(a) * s * sp, life * (0.65 + Math.random() * 0.5), _c.r, _c.g, _c.b, 0.15);
  }
}
function updateParticles(dt) {
  for (const sys of [sparkSys, mistSys]) {
    if (!sys) continue;
    const pos = sys.pos, col = sys.col, data = sys.data;
    for (let i = 0; i < sys.cap; i++) {
      const d = data[i];
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) {
        pos[i * 3 + 1] = -9999; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue;
      }
      d.vy += d.grav * dt;
      pos[i * 3] += d.vx * dt; pos[i * 3 + 1] += d.vy * dt; pos[i * 3 + 2] += d.vz * dt;
      const f = d.life / d.max;
      const fade = sys === mistSys ? Math.min(1, f * 1.6) * Math.min(1, (1 - f) * 9 + 0.25) : f;
      col[i * 3] = d.r * fade; col[i * 3 + 1] = d.g * fade; col[i * 3 + 2] = d.b * fade;
    }
    sys.geo.attributes.position.needsUpdate = true;
    sys.geo.attributes.color.needsUpdate = true;
  }
}

function initRings() {
  const geo = new THREE.RingGeometry(0.84, 1, 56);
  geo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 3;
    scene.add(mesh);
    ringPool.push({ mesh, mat, age: 0, life: 0, radius: 1 });
  }
}
function spawnRing(x, y, z, color, radius, life) {
  if (!ringPool.length) return;
  const r = ringPool[ringCursor++ % ringPool.length];
  r.mesh.position.set(x, y, z);
  r.mat.color.set(color);
  r.age = 0; r.life = Math.max(0.05, life); r.radius = radius;
  r.mesh.scale.setScalar(radius * 0.12);
  r.mesh.visible = true;
}
function updateRings(dt) {
  for (const r of ringPool) {
    if (!r.mesh.visible) continue;
    r.age += dt;
    const t = r.age / r.life;
    if (t >= 1) { r.mesh.visible = false; r.mat.opacity = 0; continue; }
    const e = 1 - Math.pow(1 - t, 3);
    const s = r.radius * (0.12 + 0.88 * e);
    r.mesh.scale.set(s, 1, s);
    r.mat.opacity = (1 - t) * 0.85;
  }
}

/* ESP 屏幕外目标指示（仅用于提示最近的可互动对象，可选） */
function initDomMarkers() { /* 预留 */ }

/* =========================================================================
 * 区块构建
 * ========================================================================= */
function keyFor(x, z) { return Math.floor((x + CHUNK / 2) / CHUNK) + ',' + Math.floor((z + CHUNK / 2) / CHUNK); }

function terrainColor(h, lx, lz, city, out) {
  if (h < 0.12) out.copy(TC.bed);
  else if (h < 1.25) out.copy(TC.sand).lerp(TC.grassA, smooth((h - 0.12) / 1.13));
  else if (h < 5.8) out.copy(TC.grassA).lerp(TC.grassB, smooth((h - 1.25) / 4.55));
  else if (h < 7.8) out.copy(TC.grassB).lerp(TC.rock, smooth((h - 5.8) / 2.0));
  else out.copy(TC.rock).lerp(TC.snow, smooth((h - 7.8) / 2.6));
  if (city && h > 0.1) {
    out.lerp(TC.dust, 0.32);
    const rx = (((lx + 11) % 22) + 22) % 22, rz = (((lz + 11) % 22) + 22) % 22;
    if (rx < 2.6 || rx > 19.4 || rz < 2.6 || rz > 19.4) out.copy(TC.road);
  }
  const n = (hash2i(Math.round(lx * 2.7) + 1000, Math.round(lz * 2.7) - 500, 91) - 0.5) * 0.13;
  out.r = clamp(out.r * (1 + n), 0, 1);
  out.g = clamp(out.g * (1 + n), 0, 1);
  out.b = clamp(out.b * (1 + n), 0, 1);
}

function buildChunk(cx, cz) {
  const key = cx + ',' + cz;
  if (W.chunks.has(key)) return W.chunks.get(key);
  const info = chunkInfo(cx, cz);
  const mem = ensureChunkMem(cx, cz);
  const ox = info.ox, oz = info.oz;
  const group = new THREE.Group();
  group.position.set(ox, 0, oz);
  group.name = 'chunk_' + key;

  /* ---- 地形网格 ---- */
  const N = TERRAIN_SEG, V = N + 1;
  const pos = new Float32Array(V * V * 3), col = new Float32Array(V * V * 3);
  let minH = 999;
  for (let j = 0; j < V; j++) {
    for (let i = 0; i < V; i++) {
      const lx = -CHUNK / 2 + (i / N) * CHUNK, lz = -CHUNK / 2 + (j / N) * CHUNK;
      const h = terrainHeight(ox + lx, oz + lz);
      if (h < minH) minH = h;
      const k = (j * V + i) * 3;
      pos[k] = lx; pos[k + 1] = h; pos[k + 2] = lz;
      terrainColor(h, lx, lz, info.city, _c);
      col[k] = _c.r; col[k + 1] = _c.g; col[k + 2] = _c.b;
    }
  }
  const idx = new Uint16Array(N * N * 6);
  let ii = 0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * V + i, b = a + 1, c2 = a + V, d = c2 + 1;
      idx[ii++] = a; idx[ii++] = c2; idx[ii++] = b;
      idx[ii++] = b; idx[ii++] = c2; idx[ii++] = d;
    }
  }
  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  terrainGeo.setIndex(new THREE.BufferAttribute(idx, 1));
  terrainGeo.computeVertexNormals();
  terrainGeo.computeBoundingSphere();
  const terrainMesh = new THREE.Mesh(terrainGeo, MAT_TERRAIN);
  group.add(terrainMesh);
  const disposables = [terrainGeo];

  if (minH < 0.42) {
    const wm = new THREE.Mesh(WATER_GEO, MAT_WATER);
    wm.position.set(0, 0.02, 0);
    wm.renderOrder = 1;
    group.add(wm);
  }

  /* ---- 静态合并网格：建筑 / 树 / 石头 / 喷泉 / 信号塔 ---- */
  const Bs = newBuilder(), Bn = newBuilder();
  for (const b of info.buildings) {
    const lx = b.x - ox, lz = b.z - oz;
    addTpl(Bs, TPL.box, lx, b.y + b.h / 2, lz, b.w, b.h, b.d, b.color, 0);
    addTpl(Bs, TPL.box, lx, b.y + b.h + 0.35, lz, b.w + 0.9, 0.7, b.d + 0.9, '#1b252e', 0);
    addTpl(Bn, TPL.box, lx, b.y + 3.0, lz, b.w + 0.24, 0.34, b.d + 0.24, b.accent, 0);
    const floors = Math.floor((b.h - 4.5) / 3.1);
    const seedF = Math.floor(b.lit * 17);
    for (let f = 0; f < floors; f++) {
      const yy = b.y + 4.9 + f * 3.1;
      if (yy > b.y + b.h - 1.0) break;
      if (((f * 7 + seedF) % 6) === 0) continue; // 部分楼层熄灯
      addTpl(Bn, TPL.box, lx, yy, lz + b.d / 2 + 0.07, b.w * 0.78, 0.34, 0.08, b.accent, 0);
      addTpl(Bn, TPL.box, lx, yy, lz - b.d / 2 - 0.07, b.w * 0.78, 0.34, 0.08, b.accent, 0);
      addTpl(Bn, TPL.box, lx + b.w / 2 + 0.07, yy, lz, 0.08, 0.34, b.d * 0.78, b.accent, 0);
      addTpl(Bn, TPL.box, lx - b.w / 2 - 0.07, yy, lz, 0.08, 0.34, b.d * 0.78, b.accent, 0);
    }
    if (b.h > 26) {
      addTpl(Bs, TPL.box, lx, b.y + b.h + 2.4, lz, 0.24, 3.6, 0.24, '#151e26', 0);
      addTpl(Bn, TPL.box, lx, b.y + b.h + 4.3, lz, 0.36, 0.36, 0.36, '#ff5f5f', 0);
    }
  }
  for (const t of info.trees) {
    const lx = t.x - ox, lz = t.z - oz, gy = terrainHeight(t.x, t.z), s = t.s;
    addTpl(Bs, TPL.cyl, lx, gy + 1.25 * s, lz, 0.72 * s, 2.5 * s, 0.72 * s, '#5a3d2a', 0);
    addTpl(Bs, TPL.cone, lx, gy + 3.35 * s, lz, 4.3 * s, 3.6 * s, 4.3 * s, TREE_COLORS[t.c % TREE_COLORS.length], 0);
    addTpl(Bs, TPL.cone, lx, gy + 5.2 * s, lz, 3.1 * s, 2.8 * s, 3.1 * s, TREE_COLORS[(t.c + 1) % TREE_COLORS.length], 0);
  }
  for (const r of info.rocks) {
    const lx = r.x - ox, lz = r.z - oz, gy = terrainHeight(r.x, r.z), s = r.s;
    addTpl(Bs, TPL.ico, lx, gy + 0.35 * s, lz, 1.6 * s, 0.95 * s, 1.35 * s, ROCK_COLORS[r.c % ROCK_COLORS.length], r.x * 0.13);
  }
  // 喷泉（城市中心）
  const fSrc = info.sources.find(s => s.type === 'fountain');
  if (fSrc) {
    const fy = fSrc.gy;
    addTpl(Bs, TPL.cyl, 0, fy + 0.3, 0, 4.8, 0.62, 4.8, '#7d8a91', 0);
    addTpl(Bs, TPL.cyl, 0, fy + 0.65, 0, 3.5, 0.16, 3.5, '#35b9e8', 0);
    addTpl(Bs, TPL.cyl, 0, fy + 1.15, 0, 0.72, 1.8, 0.72, '#93a1a8', 0);
    addTpl(Bs, TPL.ico, 0, fy + 2.25, 0, 1.05, 0.95, 1.05, '#b8f0ff', 0.6);
    addTpl(Bn, TPL.cyl, 0, fy + 0.72, 0, 3.0, 0.08, 3.0, '#7fe8ff', 0);
  }
  // 信号塔
  if (info.tower) {
    const tx = info.tower.x - ox, tz = info.tower.z - oz, ty = info.tower.y;
    addTpl(Bs, TPL.box, tx, ty + 0.35, tz, 2.3, 0.7, 2.3, '#5b6872', 0);
    addTpl(Bs, TPL.cyl, tx, ty + 7.5, tz, 0.46, 15, 0.46, '#65727d', 0);
    addTpl(Bs, TPL.box, tx, ty + 10.4, tz, 4.8, 0.24, 0.24, '#75838e', 0.3);
    addTpl(Bs, TPL.box, tx, ty + 12.7, tz, 3.8, 0.24, 0.24, '#75838e', 0.9);
    addTpl(Bn, TPL.box, tx, ty + 15.25, tz, 0.55, 0.55, 0.55, '#67e8ff', 0);
  }

  const solidGeo = finalizeBuilder(Bs);
  if (solidGeo) { const m = new THREE.Mesh(solidGeo, MAT_SOLID); group.add(m); disposables.push(solidGeo); }
  const neonGeo = finalizeBuilder(Bn);
  if (neonGeo) { const m = new THREE.Mesh(neonGeo, MAT_NEON); group.add(m); disposables.push(neonGeo); }

  const ch = {
    cx, cz, key, ox, oz, info, mem, group, footprints: info.footprints,
    humans: [], animals: [], sources: [], tower: null, motes: [], disposables
  };

  /* ---- 人类实体 ---- */
  const total = info.humans.length;
  const zN = Math.min(mem.zombies, total);
  const eN = Math.min(mem.exposed, total - zN);
  for (let i = 0; i < total; i++) {
    const hp = info.humans[i];
    const state = i < zN ? 'zombie' : i < zN + eN ? 'exp' : 'sus';
    const h = {
      id: W.nextId++, chunk: ch, x: hp.x, z: hp.z, y: terrainHeight(hp.x, hp.z), yaw: rand(0, 6.283),
      state, alive: true, homeX: hp.x, homeZ: hp.z, tx: hp.x, tz: hp.z, wanderTimer: rand(0.2, 2.5),
      phase: rand(0, 6.283), timer: state === 'exp' ? rand(3, 8) : 0,
      target: null, retarget: rand(0, 0.5), cooldown: 0, attached: false, attachX: 0, attachZ: 0, cIdx: i % 6
    };
    ch.humans.push(h); W.humans.push(h);
  }

  /* ---- 动物实体 ---- */
  const aTotal = info.animals.length;
  const aInf = Math.min(mem.animalsInf, aTotal);
  for (let i = 0; i < aTotal; i++) {
    const ap = info.animals[i];
    const bird = ap.type === 'bird';
    const isInf = i < aInf;
    const a = {
      id: W.nextId++, chunk: ch, type: ap.type, infected: isInf, alive: true,
      x: ap.x, z: ap.z, y: bird ? terrainHeight(ap.x, ap.z) + ap.alt : terrainHeight(ap.x, ap.z),
      homeX: ap.x, homeZ: ap.z, alt: ap.alt || 0, orbitR: ap.orbitR || 0, angSpd: ap.angSpd || 0,
      phase: ap.phase !== undefined ? ap.phase : rand(0, 6.283), yaw: rand(0, 6.283),
      tx: ap.x, tz: ap.z, wanderTimer: rand(0.5, 3), travelTimer: isInf && bird ? rand(3, 7) : 0,
      trip: null, retarget: 0, target: null, cd: 0, stride: rand(0, 6.283)
    };
    ch.animals.push(a); W.animals.push(a);
  }

  /* ---- 水源 ---- */
  for (let i = 0; i < info.sources.length; i++) {
    const sp = info.sources[i];
    const inf = !!mem.waterInf[i];
    const baseY = sp.type === 'lake' ? 1.15 : sp.gy + 3.05;
    const spr = new THREE.Sprite(inf ? MAT_SRC_INF : MAT_SRC_IDLE);
    spr.position.set(sp.x - ox, baseY, sp.z - oz);
    spr.scale.set(2.1, 2.1, 1);
    group.add(spr);
    const src = {
      id: W.nextId++, chunk: ch, idx: i, x: sp.x, z: sp.z, y: sp.y, type: sp.type, infected: inf,
      marker: spr, baseY, markY: baseY, phase: i * 2.1, timer: rand(0.8, 2.2), pulse: 0, alive: true
    };
    ch.sources.push(src); W.sources.push(src);
  }

  /* ---- 信号塔对象 ---- */
  if (info.tower) {
    const ty = info.tower.y;
    const spr = new THREE.Sprite(mem.towerInf ? MAT_TOWER_INF : MAT_TOWER_IDLE);
    spr.position.set(info.tower.x - ox, ty + 16.3, info.tower.z - oz);
    spr.scale.set(2.8, 2.8, 1);
    group.add(spr);
    const t = {
      id: W.nextId++, chunk: ch, x: info.tower.x, z: info.tower.z, y: ty, infected: !!mem.towerInf,
      marker: spr, markY: ty + 16.3, timer: rand(1.0, 2.4), pulse: 0, alive: true
    };
    ch.tower = t; W.towers.push(t);
  }

  /* ---- 生物质光点 ---- */
  for (let i = 0; i < info.motes.length; i++) {
    const mp = info.motes[i];
    const gy = terrainHeight(mp.x, mp.z);
    const spr = new THREE.Sprite(MAT_MOTE);
    const baseY = gy + 1.45;
    spr.position.set(mp.x - ox, baseY, mp.z - oz);
    spr.scale.set(1.15, 1.15, 1);
    group.add(spr);
    const m = {
      id: W.nextId++, chunk: ch, x: mp.x, z: mp.z, y: gy + 1.2, baseY, phase: mp.phase,
      sprite: spr, collected: false, respawn: 0
    };
    ch.motes.push(m); W.motes.push(m);
  }

  scene.add(group);
  W.chunks.set(key, ch);
  W.chunkBuilds++;
  return ch;
}

function disposeChunkGeo(ch) {
  if (ch.disposables) for (const g of ch.disposables) { try { g.dispose(); } catch (e) { /* ignore */ } }
}
function unloadChunk(ch) {
  if (!ch || !W.chunks.has(ch.key)) return;
  if (W.attachHost && W.attachHost.chunk === ch) return; // 宿主所在区块暂不卸载
  W.humans = W.humans.filter(h => h.chunk !== ch);
  W.animals = W.animals.filter(a => a.chunk !== ch);
  W.sources = W.sources.filter(s => s.chunk !== ch);
  W.towers = W.towers.filter(t => t.chunk !== ch);
  W.motes = W.motes.filter(m => m.chunk !== ch);
  if (ch.tower) ch.tower.alive = false;
  scene.remove(ch.group);
  disposeChunkGeo(ch);
  W.chunks.delete(ch.key);
}

function refreshChunks(px, pz, force) {
  const pcx = Math.floor((px + CHUNK / 2) / CHUNK), pcz = Math.floor((pz + CHUNK / 2) / CHUNK);
  if (!force && pcx === W.pcx && pcz === W.pcz && W.genQueue.length === 0) return false;
  W.pcx = pcx; W.pcz = pcz;
  for (const ch of Array.from(W.chunks.values())) {
    if (Math.abs(ch.cx - pcx) > KEEP_R || Math.abs(ch.cz - pcz) > KEEP_R) unloadChunk(ch);
  }
  const need = [];
  for (let dz = -VIEW_R; dz <= VIEW_R; dz++) {
    for (let dx = -VIEW_R; dx <= VIEW_R; dx++) {
      const cx = pcx + dx, cz = pcz + dz, key = cx + ',' + cz;
      if (W.chunks.has(key)) continue;
      need.push({ cx, cz, d: dx * dx + dz * dz });
    }
  }
  need.sort((a, b) => a.d - b.d);
  W.genQueue = need;
  return true;
}
function processChunkQueue(budget) {
  let n = budget || 2;
  while (n > 0 && W.genQueue.length) {
    const it = W.genQueue.shift();
    if (!W.chunks.has(it.cx + ',' + it.cz)) { buildChunk(it.cx, it.cz); n--; }
  }
}
function loadAreaNow(px, pz, radius) {
  const pcx = Math.floor((px + CHUNK / 2) / CHUNK), pcz = Math.floor((pz + CHUNK / 2) / CHUNK);
  const r = radius === undefined ? 2 : radius;
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) buildChunk(pcx + dx, pcz + dz);
  W.pcx = pcx; W.pcz = pcz;
}

function resetWorldData() {
  for (const ch of W.chunks.values()) { scene.remove(ch.group); disposeChunkGeo(ch); }
  W.chunks.clear(); W.genQueue = [];
  if (W.drones) for (const d of W.drones) { if (d.group && d.group.parent) scene.remove(d.group); }
  W.humans = []; W.animals = []; W.sources = []; W.towers = []; W.motes = []; W.drones = [];
  W.nextId = 1; W.pcx = null; W.pcz = null; W.attachHost = null; W.camSnap = true; W.forceQueue = false;
  W.chunkBuilds = 0;
  for (const r of ringPool) { r.mesh.visible = false; r.mat.opacity = 0; }
  if (sparkSys) { for (let i = 0; i < sparkSys.cap; i++) { sparkSys.data[i].life = 0; sparkSys.pos[i * 3 + 1] = -9999; sparkSys.col[i * 3] = sparkSys.col[i * 3 + 1] = sparkSys.col[i * 3 + 2] = 0; } sparkSys.geo.attributes.position.needsUpdate = true; sparkSys.geo.attributes.color.needsUpdate = true; }
  if (mistSys) { for (let i = 0; i < mistSys.cap; i++) { mistSys.data[i].life = 0; mistSys.pos[i * 3 + 1] = -9999; mistSys.col[i * 3] = mistSys.col[i * 3 + 1] = mistSys.col[i * 3 + 2] = 0; } mistSys.geo.attributes.position.needsUpdate = true; mistSys.geo.attributes.color.needsUpdate = true; }
}

function pointBlocked(x, z, pad) {
  const ch = W.chunks.get(keyFor(x, z));
  if (!ch) return false;
  return insideFootprint(x, z, ch.footprints, pad === undefined ? 0.4 : pad);
}

/* =========================================================================
 * 玩家病毒体视觉
 * ========================================================================= */
function updatePlayerVisual(t) {
  if (!playerGroup) return;
  const attached = S.mode === 'parasitic' && S.sporeState === 'attached';
  playerGroup.position.set(S.player.x, S.player.y + Math.sin(t * 3.2) * 0.16, S.player.z);
  const sc = attached ? 0.6 : 1.0;
  playerGroup.scale.setScalar(sc);
  playerSpinner.rotation.y = t * 1.7;
  playerSpinner.rotation.x = Math.sin(t * 1.25) * 0.45;
  playerCore.rotation.y = -t * 2.1;
  playerCore.rotation.z = t * 0.8;
  const pulse = 1 + Math.sin(t * 5.0) * 0.08;
  const gs = (attached ? 3.3 : 5.2) * pulse;
  playerGlow.scale.set(gs, gs, 1);
  playerGlowMat.opacity = attached ? 0.65 : 0.82 + Math.sin(t * 4) * 0.08;
  playerLight.intensity = attached ? 0.9 : 1.4 + Math.sin(t * 4.5) * 0.2;
}

/* =========================================================================
 * 天空 / 光照 / 云
 * ========================================================================= */
const SKY_COLS = {
  nightTop: new THREE.Color('#040a1c'), dayTop: new THREE.Color('#14589e'), duskTop: new THREE.Color('#4b2c6e'),
  nightHor: new THREE.Color('#182747'), dayHor: new THREE.Color('#a9dcec'), duskHor: new THREE.Color('#ff8c4d'),
  nightCloud: new THREE.Color('#3a4868'), dayCloud: new THREE.Color('#ffffff'),
  nightFog: new THREE.Color('#182747'), dayFog: new THREE.Color('#a9dcec'), duskFog: new THREE.Color('#ff9a5e'),
  daySun: new THREE.Color('#fff2d6'), duskSun: new THREE.Color('#ffab66'), nightSun: new THREE.Color('#7f98d8'),
  dayHemi: new THREE.Color('#cfe7ff'), nightHemi: new THREE.Color('#3f5d93'),
  dayGnd: new THREE.Color('#3a4c3a'), nightGnd: new THREE.Color('#0c1420')
};
const _fogCol = new THREE.Color();
const _c2 = new THREE.Color();

function updateSky(dt) {
  const a = S.dayTime * Math.PI * 2;
  const el = -Math.cos(a);
  const az = a + 0.65;
  const elevAngle = el * Math.PI * 0.5;
  const ce = Math.cos(elevAngle), se = Math.sin(elevAngle);
  skySunDir.set(ce * Math.cos(az), se, ce * Math.sin(az)).normalize();
  ENV.el = el;
  ENV.dayF = smooth((el + 0.12) / 0.38);
  ENV.night = el < -0.06;
  const twi = Math.exp(-Math.pow(el / 0.2, 2)) * (1 - Math.abs(el) * 0.25);

  _c.copy(SKY_COLS.nightTop).lerp(SKY_COLS.dayTop, ENV.dayF).lerp(SKY_COLS.duskTop, twi * 0.5);
  _c2.copy(SKY_COLS.nightHor).lerp(SKY_COLS.dayHor, ENV.dayF).lerp(SKY_COLS.duskHor, twi * 0.7);
  skyMat.uniforms.uTop.value.copy(_c);
  skyMat.uniforms.uHorizon.value.copy(_c2);
  skyMat.uniforms.uSunColor.value.copy(SKY_COLS.duskSun).lerp(SKY_COLS.daySun, clamp(el * 2.2, 0, 1));

  _fogCol.copy(SKY_COLS.nightFog).lerp(SKY_COLS.dayFog, ENV.dayF).lerp(SKY_COLS.duskFog, twi * 0.6);
  scene.fog.color.copy(_fogCol).multiplyScalar(0.86);
  if (clouds) {
    cloudMat.color.copy(SKY_COLS.nightCloud).lerp(SKY_COLS.dayCloud, ENV.dayF);
    cloudMat.color.lerp(SKY_COLS.duskHor, twi * 0.35);
    cloudMat.opacity = 0.5 + 0.18 * ENV.dayF;
  }
  starsMat.opacity = clamp((-el - 0.02) * 2.2, 0, 0.95);

  hemiLight.intensity = lerp(0.46, 0.98, ENV.dayF);
  hemiLight.color.copy(SKY_COLS.nightHemi).lerp(SKY_COLS.dayHemi, ENV.dayF);
  hemiLight.groundColor.copy(SKY_COLS.nightGnd).lerp(SKY_COLS.dayGnd, ENV.dayF);

  const sunUp = el > -0.06;
  const ld = sunUp ? skySunDir : _v2.copy(skySunDir).multiplyScalar(-1);
  const px = S.player.x, py = S.player.y, pz = S.player.z;
  dirLight.position.set(px + ld.x * 150, py + ld.y * 150 + 10, pz + ld.z * 150);
  dirLight.target.position.set(px, py, pz);
  dirLight.intensity = sunUp ? (0.22 + 0.78 * ENV.dayF) : 0.24;
  if (sunUp) dirLight.color.copy(SKY_COLS.duskSun).lerp(SKY_COLS.daySun, clamp(el * 2.4, 0, 1));
  else dirLight.color.copy(SKY_COLS.nightSun);

  sky.position.copy(camera.position);
}

function updateClouds(t) {
  if (!clouds) return;
  const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
  let changed = false;
  for (let i = 0; i < cloudBase.length; i++) {
    const b = cloudBase[i];
    const bx = b.x + t * 1.6;
    const px = bx + Math.round((cx - bx) / CLOUD_R) * CLOUD_R;
    const pz = b.z + Math.round((cz - b.z) / CLOUD_R) * CLOUD_R;
    const py = b.y + Math.round((cy - b.y) / CLOUD_R) * CLOUD_R;
    if (py < 56 || py > cy + 210) {
      dummy.position.set(px, -999, pz); dummy.scale.set(0.001, 0.001, 0.001); dummy.rotation.set(0, 0, 0);
    } else {
      dummy.position.set(px, py, pz);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.rotation.set(0, b.rot, 0);
    }
    dummy.updateMatrix();
    clouds.setMatrixAt(i, dummy.matrix);
    changed = true;
  }
  if (changed) clouds.instanceMatrix.needsUpdate = true;
}

/* =========================================================================
 * 人类 / 动物 实例化渲染
 * ========================================================================= */
function renderHumans() {
  const n = Math.min(W.humans.length, MAX_HUMANS);
  for (let i = 0; i < n; i++) {
    const h = W.humans[i];
    const zombie = h.state === 'zombie', exp = h.state === 'exp';
    const moving = zombie || exp ? (Math.abs(h.tx - h.x) + Math.abs(h.tz - h.z) > 0.25) : (Math.abs(h.tx - h.x) + Math.abs(h.tz - h.z) > 0.25);
    const bob = moving ? Math.abs(Math.sin(h.phase)) * 0.045 : 0;
    const baseY = h.y + bob;
    const lean = zombie ? 0.14 : 0;
    const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
    // 腿
    dummy.position.set(h.x, baseY + 0.31, h.z);
    dummy.rotation.set(0, h.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    legsIM.setMatrixAt(i, dummy.matrix);
    legsIM.setColorAt(i, zombie ? HZ_LEGS : exp ? HE_LEGS : H_LEGS);
    // 躯干
    dummy.position.set(h.x + fx * lean * 0.55, baseY + 1.02, h.z + fz * lean * 0.55);
    dummy.rotation.set(lean, h.yaw, Math.sin(h.phase * 0.5) * 0.03);
    dummy.updateMatrix();
    torsoIM.setMatrixAt(i, dummy.matrix);
    torsoIM.setColorAt(i, zombie ? HZ_TORSO[h.cIdx % 3] : exp ? HE_TORSO : H_SHIRT[h.cIdx % H_SHIRT.length]);
    // 头
    dummy.position.set(h.x + fx * (0.48 + lean), baseY + 1.62, h.z + fz * (0.48 + lean));
    dummy.rotation.set(zombie ? 0.18 : 0, h.yaw, 0);
    dummy.updateMatrix();
    headIM.setMatrixAt(i, dummy.matrix);
    headIM.setColorAt(i, zombie ? HZ_HEAD : exp ? HE_HEAD : H_SKIN[h.cIdx % H_SKIN.length]);
  }
  legsIM.count = torsoIM.count = headIM.count = n;
  legsIM.instanceMatrix.needsUpdate = true; torsoIM.instanceMatrix.needsUpdate = true; headIM.instanceMatrix.needsUpdate = true;
  if (legsIM.instanceColor) legsIM.instanceColor.needsUpdate = true;
  if (torsoIM.instanceColor) torsoIM.instanceColor.needsUpdate = true;
  if (headIM.instanceColor) headIM.instanceColor.needsUpdate = true;
}

function renderAnimals(t) {
  const n = Math.min(W.animals.length, MAX_ANIMALS);
  for (let i = 0; i < n; i++) {
    const a = W.animals[i];
    let sx, sy, sz, lift, hLift, fwd;
    if (a.type === 'dog') { sx = 0.6; sy = 0.58; sz = 1.12; lift = 0.5; hLift = 0.3; fwd = 0.64; }
    else if (a.type === 'bird') { sx = 0.44; sy = 0.3; sz = 0.76; lift = 0; hLift = 0.04; fwd = 0.42; }
    else { sx = 0.36; sy = 0.3; sz = 0.62; lift = 0.27; hLift = 0.12; fwd = 0.36; }
    const bodyY = a.y + lift;
    const roll = a.type === 'bird' ? Math.sin(t * 13 + a.stride) * 0.32 : 0;
    const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
    dummy.position.set(a.x, bodyY, a.z);
    dummy.rotation.set(0, a.yaw, roll);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    animalBodyIM.setMatrixAt(i, dummy.matrix);
    animalBodyIM.setColorAt(i, a.infected ? C_AN_INF : (a.type === 'dog' ? C_AN_DOG : a.type === 'bird' ? C_AN_BIRD : C_AN_RAT));
    dummy.position.set(a.x + fx * fwd, bodyY + hLift, a.z + fz * fwd);
    dummy.rotation.set(0, a.yaw, 0);
    dummy.scale.set(sx * 0.55, sy * 0.68, sz * 0.42);
    dummy.updateMatrix();
    animalHeadIM.setMatrixAt(i, dummy.matrix);
    animalHeadIM.setColorAt(i, a.infected ? C_AN_INF_HEAD : (a.type === 'dog' ? C_AN_DOG_HEAD : a.type === 'bird' ? C_AN_BIRD_HEAD : C_AN_RAT_HEAD));
  }
  animalBodyIM.count = animalHeadIM.count = n;
  animalBodyIM.instanceMatrix.needsUpdate = true; animalHeadIM.instanceMatrix.needsUpdate = true;
  if (animalBodyIM.instanceColor) animalBodyIM.instanceColor.needsUpdate = true;
  if (animalHeadIM.instanceColor) animalHeadIM.instanceColor.needsUpdate = true;
}

/* =========================================================================
 * 每帧视觉更新（暂停时也调用，让光点、云、粒子继续动）
 * ========================================================================= */
function updateWorldVisuals(dt, t) {
  updatePlayerVisual(t);
  updateClouds(t);
  updateParticles(dt);
  updateRings(dt);
  renderHumans();
  renderAnimals(t);
  updateSky(dt);
  // 水源 / 信号塔 / 生物质 光点浮动
  for (let i = 0; i < W.sources.length; i++) {
    const s = W.sources[i];
    s.marker.position.y = s.markY + Math.sin(t * 2.1 + s.phase) * 0.24;
    const sc = s.infected ? 2.7 + Math.sin(t * 5 + s.phase) * 0.55 : 2.1 + Math.sin(t * 2.3 + s.phase) * 0.22;
    s.marker.scale.set(sc, sc, 1);
  }
  for (let i = 0; i < W.towers.length; i++) {
    const tw = W.towers[i];
    tw.marker.position.y = tw.markY + Math.sin(t * 2 + i) * 0.3;
    const sc = tw.infected ? 3.6 + Math.sin(t * 6) * 0.8 : 2.8 + Math.sin(t * 2.2 + i) * 0.3;
    tw.marker.scale.set(sc, sc, 1);
  }
  for (let i = 0; i < W.motes.length; i++) {
    const m = W.motes[i];
    if (m.collected) { m.sprite.visible = false; continue; }
    m.sprite.visible = true;
    m.sprite.position.y = m.baseY + Math.sin(t * 2.6 + m.phase) * 0.22;
    const sc = 1.15 + Math.sin(t * 3.4 + m.phase) * 0.16;
    m.sprite.scale.set(sc, sc, 1);
  }
}

/* =========================================================================
 * 无人机外观
 * ========================================================================= */
function makeDroneGroup() {
  if (!droneAssets) {
    droneAssets = {
      bodyGeo: new THREE.OctahedronGeometry(1.25, 0), bodyMat: new THREE.MeshLambertMaterial({ color: '#28323b' }),
      tankGeo: new THREE.SphereGeometry(0.72, 10, 8), tankMat: new THREE.MeshBasicMaterial({ color: '#e8ff8a' }),
      armGeo: new THREE.BoxGeometry(2.9, 0.18, 0.22), armMat: new THREE.MeshLambertMaterial({ color: '#4d5a66' }),
      rotorGeo: new THREE.CylinderGeometry(0.66, 0.66, 0.1, 10), rotorMat: new THREE.MeshBasicMaterial({ color: '#b9c6d2', transparent: true, opacity: 0.7 }),
      glowMat: new THREE.SpriteMaterial({ map: softTex, color: '#d4ff7a', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
    };
  }
  const A = droneAssets;
  const g = new THREE.Group();
  const body = new THREE.Mesh(A.bodyGeo, A.bodyMat); body.scale.set(1.1, 0.72, 1.1); g.add(body);
  const tank = new THREE.Mesh(A.tankGeo, A.tankMat); tank.position.y = -0.95; tank.scale.set(1, 0.82, 1); g.add(tank);
  const rotors = [];
  for (let i = 0; i < 4; i++) {
    const ang = i * Math.PI / 2 + Math.PI / 4;
    const arm = new THREE.Mesh(A.armGeo, A.armMat);
    arm.position.set(Math.cos(ang) * 0.95, 0.22, Math.sin(ang) * 0.95);
    arm.rotation.y = -ang;
    g.add(arm);
    const rot = new THREE.Mesh(A.rotorGeo, A.rotorMat);
    rot.position.set(Math.cos(ang) * 2.25, 0.42, Math.sin(ang) * 2.25);
    g.add(rot); rotors.push(rot);
  }
  const glow = new THREE.Sprite(A.glowMat); glow.scale.set(7, 7, 1); glow.position.y = -0.4; g.add(glow);
  g.userData.rotors = rotors;
  scene.add(g);
  return g;
}

/* ---------------- 窗口尺寸 ---------------- */
function onResize() {
  if (!renderer) return;
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
