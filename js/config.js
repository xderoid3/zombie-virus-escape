'use strict';
/* =========================================================================
 * 丧尸病毒：无限逃逸 — 配置 / 状态 / 噪声地形 / 升级表 / 区块数据
 * ========================================================================= */
const VERSION = '1.0';
const SAVE_KEY = 'zombie-virus-infinite.save.v1';
const ATTRACT_SEED = 20261230;
const SPAWN_X = -2.5, SPAWN_Z = -3.5; // 开局/吸引画面出生点：中心广场喷泉旁
const CHUNK = 64;
const VIEW_R = 3;            // 加载半径（区块）
const KEEP_R = 4;            // 超过该半径才卸载（带回差）
const WATER_LEVEL = 0;
const DAY_LEN = 240;         // 一个昼夜（秒）
const MAX_HUMANS = 420;
const MAX_ANIMALS = 220;
const ESC_INF = 30;          // 逃逸所需累计感染
const ESC_ALT = 120;         // 逃逸所需高度（米）
const TERRAIN_SEG = 20;

/* ---------------- 数学工具 ---------------- */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function angleLerp(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * clamp(t, 0, 1);
}
function dist2D(ax, az, bx, bz) { const dx = ax - bx, dz = az - bz; return Math.sqrt(dx * dx + dz * dz); }
function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return m + ':' + (s < 10 ? '0' : '') + s;
}

/* ---------------- 确定性哈希 / 噪声 / 地形 ---------------- */
function hash2i(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function valueNoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = smooth(xf), v = smooth(yf);
  const a = hash2i(xi, yi, seed), b = hash2i(xi + 1, yi, seed);
  const c = hash2i(xi, yi + 1, seed), d = hash2i(xi + 1, yi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
function fbm(x, y, seed, oct) {
  let sum = 0, amp = 0.5, f = 1, tot = 0;
  for (let i = 0; i < (oct || 3); i++) {
    sum += valueNoise(x * f, y * f, seed + i * 101) * amp;
    tot += amp; amp *= 0.5; f *= 2;
  }
  return sum / tot;
}
function terrainHeight(x, z) {
  const s = S.seed | 0;
  const base = 3.6 + (fbm(x * 0.008, z * 0.008, s + 11, 3) - 0.5) * 9.0 + (fbm(x * 0.035, z * 0.035, s + 23, 2) - 0.5) * 1.8;
  const lm = fbm(x * 0.006 + 100, z * 0.006 - 70, s + 37, 2);
  let basin = Math.max(0, lm - 0.56) / 0.44;
  basin = smooth(basin);
  let h = base - basin * 12.0;
  h += 3.2 * Math.exp(-(x * x + z * z) / 5200); // 出生地（原点）附近抬高，保证城市在陆地上
  return h;
}

/* ---------------- 全局状态 ---------------- */
function makeStats() {
  return {
    routes: { contact: 0, airborne: 0, water: 0, animal: 0, network: 0, secondary: 0 },
    waters: 0, towers: 0, animalsInfected: 0, dnaEarned: 0, dnaSpent: 0, maxAlt: 0, escapedAt: null
  };
}
const S = {
  screen: 'start',            // start | playing | dead | victory
  paused: false,
  mode: null,                 // parasitic | free
  seed: ATTRACT_SEED,
  time: 0,
  dayTime: 0.36,
  activity: 100,
  energy: 10,
  exposure: 0,
  exposureDelay: 0,
  infectedTotal: 0,
  zombiesTotal: 0,
  evolutions: {},
  sporeState: 'seeking',      // parasitic: seeking | attached | invaded
  attachedPos: null,
  player: { x: 2, y: 6, z: 11 },
  camYaw: 0, camPitch: 0.34, camDist: 12.5,
  chunkMem: {},
  stats: makeStats(),
  droneCooldown: 0,
  hasEscaped: false,
  savedAt: 0,
  actionCooldown: 0,
  airCooldown: 0,
  attachWait: 0,
  rubEvent: null,
  rubCount: 0,
  noDnaWarnAt: -99,
  seedId: 0
};
const W = {
  chunks: new Map(),
  humans: [], animals: [], sources: [], towers: [], motes: [], drones: [],
  genQueue: [], pcx: null, pcz: null, nextId: 1,
  camSnap: true, forceQueue: false, attachHost: null,
  chunkBuilds: 0, lastUnload: 0
};
const ENV = { el: 0.5, dayF: 1, inWater: false, uvDrain: 0, night: false };
const UI = { evolveOpen: false, helpOpen: false, endOpen: false, selMode: 'parasitic', lastActionKey: '', lastGuide: '', touch: false };

/* ---------------- 升级表 ---------------- */
const UPGRADES = [
  {
    id: 'eye', cat: 'trans', icon: '👁', name: '黏膜渗透', max: 2, costs: [10, 18],
    desc: '接触与黏膜入侵更高效：降低感染潜伏期；寄生时揉眼事件更频繁、侵入窗口更长。',
    next: [
      '潜伏期 -25%；揉眼事件间隔 -30%、侵入窗口 +0.9s；接触感染只耗 1 DNA。',
      '潜伏期 -45%；揉眼事件间隔 -45%、侵入窗口再 +1.2s；0 号宿主转化更快。'
    ]
  },
  {
    id: 'water', cat: 'trans', icon: '💧', name: '水源传播', max: 2, costs: [14, 24],
    desc: '解锁：靠近城市喷泉或野外湖泊按 E 污染水源，饮水居民会陆续感染。',
    next: [
      '解锁污染水源（8 DNA/次）。被污染水源每 3.5s 尝试感染 1 名附近居民。',
      '水源扩散间隔缩短至 2.2s、每次最多 2 人；水源感染额外 +1 DNA。'
    ]
  },
  {
    id: 'air', cat: 'trans', icon: '☁️', name: '空气传播', max: 2, costs: [22, 30],
    desc: '解锁：按 R 释放气溶胶，范围内未感染人类直接暴露；高等级还能顺带感染动物。',
    next: [
      '解锁气溶胶：半径 14m，消耗 10 DNA，冷却 7s。',
      '气溶胶半径 22m，消耗 8 DNA，冷却 5s；同时感染范围内未感染动物（需动物宿主）。'
    ]
  },
  {
    id: 'animal', cat: 'trans', icon: '🐦', name: '动物宿主', max: 2, costs: [16, 24],
    desc: '解锁：靠近飞鸟/老鼠/狗按 E 感染。感染动物会追咬人类，飞鸟还能把病毒带到远方街区。',
    next: [
      '解锁感染动物（6 DNA/次）。感染飞鸟每 10.5s 向 3 个区块内随机街区播毒。',
      '感染动物追击更快更远；飞鸟每 6.5s 向 4 个区块内播毒并远航。'
    ]
  },
  {
    id: 'net', cat: 'trans', icon: '📡', name: '网络传播', max: 2, costs: [26, 36],
    desc: '解锁：靠近城市信号塔按 E 入侵，信号塔会通过手机网络"同步"感染同街区居民。',
    next: [
      '解锁入侵信号塔（12 DNA/次）。信号塔每 3.6s 感染 1 名同街区居民。',
      '信号塔每 2.4s 同步最多 2 名同街区居民。'
    ]
  },
  {
    id: 'horde', cat: 'trans', icon: '🧟', name: '尸群本能', max: 2, costs: [18, 26],
    desc: '强化已转化丧尸的追击与撕咬，让尸群自己滚雪球。',
    next: [
      '丧尸移速 +35%，追击范围 70m。',
      '丧尸移速 +70%，追击范围 100m，感染冷却 -45%。'
    ]
  },
  {
    id: 'uv', cat: 'surv', icon: '🕶️', name: '抗紫外外壳', max: 2, costs: [16, 26],
    desc: '白天日晒会灼烧活性，强化外壳可显著降低紫外线伤害。',
    next: ['紫外线伤害 -50%。', '紫外线伤害 -85%。']
  },
  {
    id: 'membrane', cat: 'surv', icon: '🛡️', name: '厚壁休眠', max: 2, costs: [18, 28],
    desc: '提高活性上限，每次升级立即回复 25 点活性。',
    next: ['活性上限 +25，并立即回复 25 活性。', '活性上限再 +25，并立即回复 25 活性。']
  },
  {
    id: 'stealth', cat: 'surv', icon: '🎭', name: '伪装蛋白', max: 2, costs: [18, 28],
    desc: '降低传播带来的暴露度增长，并推迟消杀无人机出动。',
    next: ['暴露度增长 -35%，无人机触发阈值 +10。', '暴露度增长 -60%，无人机触发阈值 +20。']
  },
  {
    id: 'resist', cat: 'surv', icon: '🧪', name: '消毒抗性', max: 2, costs: [22, 32],
    desc: '降低消杀无人机消毒雾对活性的灼烧伤害。',
    next: ['无人机伤害 -50%。', '无人机伤害 -80%。']
  }
];
const UPGRADE_MAP = {};
UPGRADES.forEach(u => { UPGRADE_MAP[u.id] = u; });

function up(id) { const lv = S.evolutions[id] | 0; const def = UPGRADE_MAP[id]; return def ? Math.min(lv, def.max) : 0; }
function upgradeCost(id) { const def = UPGRADE_MAP[id]; const lv = up(id); return lv < def.max ? def.costs[lv] : null; }
function totalUpgradeLevels() { let n = 0; for (const id in UPGRADE_MAP) n += up(id); return n; }
function maxActivity() { return 100 + 25 * up('membrane'); }
function outbreakLevel() { const n = S.infectedTotal; return n >= 100 ? 5 : n >= 60 ? 4 : n >= 30 ? 3 : n >= 20 ? 2 : n >= 10 ? 1 : 0; }
function outbreakNextNeed() { const n = S.infectedTotal; return n < 10 ? 10 : n < 20 ? 20 : n < 30 ? 30 : n < 60 ? 60 : n < 100 ? 100 : 200; }
function touchCost() { return up('eye') >= 1 ? 1 : 2; }
function touchRange() { return (S.mode === 'free' ? 2.9 : 2.5) + (up('eye') >= 1 ? 0.2 : 0); }
function latencyMult() { return [1, 0.75, 0.55][Math.min(2, up('eye'))]; }
function airCost() { return up('air') >= 2 ? 8 : 10; }
function airCdMax() { return up('air') >= 2 ? 5 : 7; }
function airRadius() { return up('air') >= 2 ? 22 : 14; }
function waterInterval() { return up('water') >= 2 ? 2.2 : 3.5; }
function netInterval() { return up('net') >= 2 ? 2.4 : 3.6; }
function animalChaseRange() { return up('animal') >= 2 ? 30 : 22; }
function animalSpeed() { return up('animal') >= 2 ? 4.2 : 3.1; }
function birdInterval() { return up('animal') >= 2 ? 6.5 : 10.5; }
function birdRange() { return up('animal') >= 2 ? 4 : 3; }
function hordeSpeed() { return 2.15 + 0.75 * Math.min(2, up('horde')); }
function hordeRange() { return [45, 70, 100][Math.min(2, up('horde'))]; }
function hordeCooldown() { return up('horde') >= 2 ? 0.65 : 1.15; }
function rubIntervalMult() { return [1, 0.7, 0.55][Math.min(2, up('eye'))]; }
function rubWindow() { return 4.8 + [0, 0.9, 2.1][Math.min(2, up('eye'))]; }
function exposureThreshold() { return 60 + 10 * up('stealth'); }
function droneDamagePerSec() { return 6.5 * [1, 0.5, 0.2][Math.min(2, up('resist'))]; }

/* ---------------- 区块布局生成（纯数据，可缓存） ---------------- */
const BLD_COLORS = ['#2b3a47', '#33414f', '#3b3849', '#253744', '#403a36', '#2f4640', '#3a4452', '#463d3d'];
const ACCENT_COLORS = ['#7ef2ff', '#ffd166', '#ff7ab8', '#8dff3a', '#ff9f4a', '#6fb8ff', '#ff6f61', '#b58cff'];
const TREE_COLORS = ['#2f6e3e', '#377a42', '#2a6345', '#417f3c', '#356f4b'];
const ROCK_COLORS = ['#6b756f', '#59635e', '#778079'];
const _infoCache = new Map();

function isCityChunk(cx, cz) {
  if (cx === 0 && cz === 0) return true;
  const r = hash2i(cx * 7 + 3, cz * 13 - 5, (S.seed | 0) + 77);
  if (r >= 0.245) return false;
  const ox = cx * CHUNK, oz = cz * CHUNK;
  if (terrainHeight(ox, oz) < 1.7) return false;
  if (terrainHeight(ox - 21, oz - 21) < 0.55) return false;
  if (terrainHeight(ox + 21, oz - 21) < 0.55) return false;
  if (terrainHeight(ox - 21, oz + 21) < 0.55) return false;
  if (terrainHeight(ox + 21, oz + 21) < 0.55) return false;
  return true;
}
function insideFootprint(x, z, fps, pad) {
  for (let i = 0; i < fps.length; i++) {
    const f = fps[i];
    if (x > f.minX - pad && x < f.maxX + pad && z > f.minZ - pad && z < f.maxZ + pad) return true;
  }
  return false;
}
function pickOpen(ox, oz, rng, fps, minR, maxR, minH) {
  for (let a = 0; a < 30; a++) {
    const ang = rng() * Math.PI * 2;
    const rr = minR + rng() * (maxR - minR);
    const x = ox + Math.cos(ang) * rr, z = oz + Math.sin(ang) * rr;
    if (Math.abs(x - ox) > 28.5 || Math.abs(z - oz) > 28.5) continue;
    if (terrainHeight(x, z) < minH) continue;
    if (insideFootprint(x, z, fps, 1.3)) continue;
    return { x, z };
  }
  return null;
}
function chunkInfo(cx, cz) {
  const ck = (S.seed | 0) + ':' + cx + ',' + cz;
  const cached = _infoCache.get(ck);
  if (cached) return cached;
  const ox = cx * CHUNK, oz = cz * CHUNK;
  const city = isCityChunk(cx, cz);
  const r0 = (Math.floor(hash2i(cx * 13 + 7, cz * 17 - 3, ((S.seed | 0) ^ 0x51f15e)) * 4294967296)) >>> 0;
  const rng = mulberry32(r0);
  const buildings = [], footprints = [], trees = [], rocks = [], humans = [], animals = [], sources = [], motes = [];
  let tower = null;

  if (city) {
    // ---- 建筑：围绕中心广场的 8 个街区 ----
    for (const lz of [-22, 0, 22]) {
      for (const lx of [-22, 0, 22]) {
        if (lx === 0 && lz === 0) continue;
        if (rng() > 0.84) continue;
        const bx = ox + lx + (rng() - 0.5) * 2.0, bz = oz + lz + (rng() - 0.5) * 2.0;
        const baseH = terrainHeight(bx, bz);
        if (baseH < 0.55) continue;
        const w = 10 + rng() * 4.6, d = 10 + rng() * 4.6;
        if (terrainHeight(bx - w / 2, bz - d / 2) < 0.3 || terrainHeight(bx + w / 2, bz + d / 2) < 0.3) continue;
        let H = 10 + rng() * 12;
        if (rng() < 0.28) H += 9 + rng() * 14;
        buildings.push({
          x: bx, z: bz, w, d, h: H, y: Math.min(baseH, terrainHeight(bx + w * 0.3, bz + d * 0.3)) - 1.2,
          color: BLD_COLORS[Math.floor(rng() * BLD_COLORS.length)],
          accent: ACCENT_COLORS[Math.floor(rng() * ACCENT_COLORS.length)],
          lit: rng()
        });
        footprints.push({ minX: bx - w / 2, maxX: bx + w / 2, minZ: bz - d / 2, maxZ: bz + d / 2 });
      }
    }
    // ---- 中心广场：喷泉水源 + 信号塔 ----
    const fy = terrainHeight(ox, oz);
    sources.push({ x: ox, z: oz, y: fy + 0.85, type: 'fountain', gy: fy });
    const tx = ox + (terrainHeight(ox + 8, oz + 8) > 0.7 ? 8 : -8), tz = oz + 8;
    tower = { x: tx, z: tz, y: terrainHeight(tx, tz) };
    // ---- 人类：8~9 个 ----
    const nH = 8 + (rng() < 0.5 ? 1 : 0);
    for (let i = 0; i < nH; i++) {
      let placed = false;
      for (let a = 0; a < 18 && !placed; a++) {
        let x, z;
        if (i < 3) {
          const ang = rng() * Math.PI * 2, rr = 4.8 + rng() * 5.2;
          x = ox + Math.cos(ang) * rr; z = oz + Math.sin(ang) * rr;
        } else {
          const p = pickOpen(ox, oz, rng, footprints, 2, 27, 0.5);
          if (!p) continue;
          x = p.x; z = p.z;
        }
        if (terrainHeight(x, z) < 0.5) continue;
        if (dist2D(x, z, ox, oz) < 4.3) continue;
        if (insideFootprint(x, z, footprints, 1.2)) continue;
        if (dist2D(x, z, tx, tz) < 3.0) continue;
        humans.push({ x, z });
        placed = true;
      }
    }
    // ---- 动物：1 狗 + 2 鸟 ----
    const dp = pickOpen(ox, oz, rng, footprints, 7, 25, 0.55);
    if (dp) animals.push({ type: 'dog', x: dp.x, z: dp.z });
    for (let b = 0; b < 2; b++) {
      const ang = rng() * Math.PI * 2, rr = 7 + rng() * 15;
      animals.push({
        type: 'bird', x: ox + Math.cos(ang) * rr, z: oz + Math.sin(ang) * rr,
        alt: 9 + rng() * 11, orbitR: 7 + rng() * 9,
        angSpd: (0.16 + rng() * 0.2) * (rng() < 0.5 ? -1 : 1), phase: rng() * 6.283
      });
    }
    // ---- 树：广场周围 + 外围 ----
    for (let i = 0; i < 9; i++) {
      let p;
      if (i < 4) {
        const ang = (i / 4) * Math.PI * 2 + 0.6 + rng() * 0.4, rr = 6.2 + rng() * 3.0;
        const x = ox + Math.cos(ang) * rr, z = oz + Math.sin(ang) * rr;
        if (terrainHeight(x, z) > 0.5 && !insideFootprint(x, z, footprints, 1.5) && dist2D(x, z, tx, tz) > 2.6) p = { x, z };
      } else p = pickOpen(ox, oz, rng, footprints, 23, 29, 0.5);
      if (p) trees.push({ x: p.x, z: p.z, s: (i < 4 ? 0.5 + rng() * 0.26 : 0.78 + rng() * 0.5), c: Math.floor(rng() * TREE_COLORS.length) });
    }
  } else {
    // ---- 野外：湖、树、石头、散居人类与动物 ----
    let low = { h: 999, x: ox, z: oz };
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
      const x = ox - 28 + i * 7, z = oz - 28 + j * 7, h = terrainHeight(x, z);
      if (h < low.h) low = { h, x, z };
    }
    if (low.h < -0.28) sources.push({ x: low.x, z: low.z, y: 0.25, type: 'lake', gy: 0 });

    const nT = 12 + Math.floor(rng() * 6);
    for (let i = 0; i < nT; i++) {
      const p = pickOpen(ox, oz, rng, footprints, 3, 29, 0.45);
      if (p) trees.push({ x: p.x, z: p.z, s: 0.75 + rng() * 0.75, c: Math.floor(rng() * TREE_COLORS.length) });
    }
    for (let i = 0; i < 5; i++) {
      const x = ox + (rng() * 2 - 1) * 29, z = oz + (rng() * 2 - 1) * 29;
      if (terrainHeight(x, z) > 0.2) rocks.push({ x, z, s: 0.6 + rng() * 1.35, c: Math.floor(rng() * ROCK_COLORS.length) });
    }
    const nH = 1 + (rng() < 0.55 ? 1 : 0) + (sources.length && rng() < 0.35 ? 1 : 0);
    for (let i = 0; i < nH; i++) {
      const p = pickOpen(ox, oz, rng, footprints, 3, 27, 0.5);
      if (p) humans.push({ x: p.x, z: p.z });
    }
    const gp = pickOpen(ox, oz, rng, footprints, 4, 26, 0.5);
    if (gp) animals.push({ type: rng() < 0.5 ? 'rat' : 'dog', x: gp.x, z: gp.z });
    if (rng() < 0.62) {
      animals.push({
        type: 'bird', x: ox + (rng() * 2 - 1) * 20, z: oz + (rng() * 2 - 1) * 20,
        alt: 11 + rng() * 12, orbitR: 9 + rng() * 10,
        angSpd: (0.16 + rng() * 0.22) * (rng() < 0.5 ? -1 : 1), phase: rng() * 6.283
      });
    }
  }

  // ---- 生物质（回血光点）：每个区块 4 个 ----
  for (let i = 0; i < 4; i++) {
    const p = pickOpen(ox, oz, rng, footprints, 4, 27, 0.45);
    if (p) motes.push({ x: p.x, z: p.z, phase: rng() * 6.283 });
  }

  const info = { cx, cz, ox, oz, city, buildings, footprints, trees, rocks, humans, animals, sources, tower, motes };
  if (_infoCache.size > 1400) _infoCache.clear();
  _infoCache.set(ck, info);
  return info;
}

/* ---------------- 区块持久记忆（感染状态） ---------------- */
function ensureChunkMem(cx, cz) {
  const key = cx + ',' + cz;
  let m = S.chunkMem[key];
  const info = chunkInfo(cx, cz);
  if (!m) {
    m = {
      humansTotal: info.humans.length, exposed: 0, zombies: 0,
      waterInf: info.sources.map(() => false), towerInf: false,
      animalsInf: 0, animalsTotal: info.animals.length
    };
    S.chunkMem[key] = m;
    return m;
  }
  if (typeof m.humansTotal !== 'number' || m.humansTotal < 0) m.humansTotal = info.humans.length;
  if (typeof m.exposed !== 'number' || m.exposed < 0) m.exposed = 0;
  if (typeof m.zombies !== 'number' || m.zombies < 0) m.zombies = 0;
  if (!Array.isArray(m.waterInf)) m.waterInf = [];
  while (m.waterInf.length < info.sources.length) m.waterInf.push(false);
  if (m.waterInf.length > info.sources.length) m.waterInf.length = info.sources.length;
  if (typeof m.towerInf !== 'boolean') m.towerInf = false;
  if (typeof m.animalsInf !== 'number' || m.animalsInf < 0) m.animalsInf = 0;
  if (typeof m.animalsTotal !== 'number' || m.animalsTotal < 0) m.animalsTotal = info.animals.length;
  if (m.exposed + m.zombies > m.humansTotal) m.exposed = Math.max(0, m.humansTotal - m.zombies);
  if (m.animalsInf > m.animalsTotal) m.animalsInf = m.animalsTotal;
  return m;
}
