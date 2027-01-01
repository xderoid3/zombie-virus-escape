'use strict';
/* =========================================================================
 * 丧尸病毒：无限逃逸 — 配置 / 状态 / 噪声地形 / 升级表 / 区块数据
 * ========================================================================= */
const VERSION = '2.5';
const SAVE_KEY = 'zombie-virus-infinite.save.v1';
const ENDLESS_KEY = 'zombie-virus-infinite.endless.best.v1';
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
const TELEPORT_CD = 120;       // 瞬移冷却（游戏秒）
const TELEPORT_DIST = 1300;    // 一次瞬移的距离（米，约 20 个区块）
const OCEAN_T = 0.44;          // 大陆噪声低于此值 = 大海
const COUNTRY_CELL = 2432;     // 国家 Voronoi 格边长（米，约 38 区块）
const MEDIC_POOL0 = 22;        // 全球医护人员基数（决定解药研发速度）
const HOUSE_DOOR_HW = 0.75;    // 房门半宽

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
/* =====================================================================
   跨国地理：大陆/大海宏噪声 + 国家（Voronoi 分区 + 国名 + 配色）
   ===================================================================== */
let _landCache = new Map(), _landCacheSeed = -1;
function macroLandValue(x, z) {
  const sd = (S.seed | 0) + 911;
  if (_landCacheSeed !== sd) { _landCache.clear(); _landCacheSeed = sd; }
  const kx = Math.round(x / 4), kz = Math.round(z / 4);
  const key = kx * 1000003 + kz;
  let v = _landCache.get(key);
  if (v !== undefined) return v;
  const qx = kx * 4, qz = kz * 4;
  v = fbm(qx * 0.00052 + 13.7, qz * 0.00052 - 7.9, sd, 3);
  v += 0.42 * Math.exp(-(qx * qx + qz * qz) / (820 * 820)); // 出生点附近强制陆地
  if (_landCache.size > 90000) { _landCache.clear(); _landCacheSeed = sd; }
  _landCache.set(key, v);
  return v;
}
const COUNTRY_NAMES = ['青岚国','赤砂国','霜原国','雾港国','金穗国','翠岭国','星湾国','雪松国','炎丘国','碧湖国','风铃国','银沙国','苍梧国','白鹭国','墨河国','云栖国','石楠国','潮汐国'];
const COUNTRY_PALETTES = [
  { bld: ['#2b3a47','#33414f','#3f4c5a','#253744','#4a3f3a'], acc: ['#7ef2ff','#ffd166','#8dff3a'] },
  { bld: ['#4a3434','#5a3d3a','#6b4a3a','#523c33','#3f2f2f'], acc: ['#ff9f4a','#ff6f61','#ffd166'] },
  { bld: ['#3c4a5a','#4a5a6e','#586a80','#2f3d4f','#6a7a8c'], acc: ['#bfe9ff','#e8f6ff','#8fd3ff'] },
  { bld: ['#2f3f3c','#3a4f4a','#465c56','#2a3835','#526a63'], acc: ['#9ff5d0','#ffe08a','#7ef2ff'] },
  { bld: ['#5a4a2c','#6b5a34','#7a6a3e','#4f4026','#8a7648'], acc: ['#ffe066','#ffb347','#fff2b0'] },
  { bld: ['#2f4436','#3a5544','#456650','#28402f','#54785e'], acc: ['#a8ff8a','#ffe08a','#7ef2ff'] },
  { bld: ['#2f354a','#3a425c','#47506e','#262c40','#59648a'], acc: ['#a8b8ff','#ffd166','#7ef2ff'] },
  { bld: ['#3f4a4a','#4c5a58','#5a6a66','#333e3e','#6a7a76'], acc: ['#d8ffe8','#c8a2ff','#ffd166'] }
];
const OCEAN_REGION = { ocean: true, id: 'ocean', ci: 0, cj: 0, name: '公海', pal: 0, country: null };
function countrySite(i, j, sd) {
  const h1 = hash2i(i * 31 + 5, j * 17 - 3, sd + 4242), h2 = hash2i(i * 13 - 9, j * 29 + 7, sd + 8484);
  return { x: (i + 0.5 + (h1 - 0.5) * 0.72) * COUNTRY_CELL - 1300, z: (j + 0.5 + (h2 - 0.5) * 0.72) * COUNTRY_CELL - 900 };
}
let _regionCache = new Map(), _regionCacheSeed = -1;
function regionAt(x, z) {
  const sd = S.seed | 0;
  if (macroLandValue(x, z) < OCEAN_T) return OCEAN_REGION;
  if (_regionCacheSeed !== sd) { _regionCache.clear(); _regionCacheSeed = sd; }
  const qx = Math.round(x / 8), qz = Math.round(z / 8);
  const key = qx * 100003 + qz;
  let r = _regionCache.get(key);
  if (r) return r;
  const sx = qx * 8, sz = qz * 8;
  const ci = Math.floor((sx + 1300) / COUNTRY_CELL), cj = Math.floor((sz + 900) / COUNTRY_CELL);
  let bi = ci, bj = cj, bd = 1e30;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const i = ci + di, j = cj + dj, st = countrySite(i, j, sd);
    const d = (st.x - sx) * (st.x - sx) + (st.z - sz) * (st.z - sz);
    if (d < bd) { bd = d; bi = i; bj = j; }
  }
  const idx = Math.floor(hash2i(bi * 7 + 1, bj * 11 + 3, sd + 777) * COUNTRY_NAMES.length) % COUNTRY_NAMES.length;
  r = { ocean: false, ci: bi, cj: bj, id: 'c' + bi + '_' + bj, name: COUNTRY_NAMES[idx], pal: idx % COUNTRY_PALETTES.length, country: null };
  r.country = r;
  if (_regionCache.size > 12000) { _regionCache.clear(); _regionCacheSeed = sd; }
  _regionCache.set(key, r);
  return r;
}
function findOceanDir(x, z) {
  if (regionAt(x, z).ocean) return { x: 0, z: 0, d: 0 };
  for (let r = 160; r <= 1440; r += 160) {
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      if (regionAt(x + Math.cos(a) * r, z + Math.sin(a) * r).ocean) return { x: Math.cos(a), z: Math.sin(a), d: r };
    }
  }
  return { x: 0, z: 0, d: 0 };
}
const HOUSE_THEMES = ['客厅', '卧室', '厨房', '儿童房', '书房'];
const HOUSE_WALL_COLS = ['#e9dcc3','#d9b38c','#c96f5a','#7fb7a4','#e7c96b','#a58fc4','#c7d3da','#e8a0a8'];
const HOUSE_ROOF_COLS = ['#8f3d3a','#3f5b78','#5d4636','#3c4a3f','#7a4f8f','#4d4d55','#a85a32'];
const HOUSE_DOOR_COLS = ['#7a4a2a','#b33a3a','#2f7f8f','#d19a2f','#4f7f3f'];

function terrainHeight(x, z) {
  const s = S.seed | 0;
  const base = 3.6 + (fbm(x * 0.008, z * 0.008, s + 11, 3) - 0.5) * 9.0 + (fbm(x * 0.035, z * 0.035, s + 23, 2) - 0.5) * 1.8;
  const lm = fbm(x * 0.006 + 100, z * 0.006 - 70, s + 37, 2);
  let basin = Math.max(0, lm - 0.56) / 0.44;
  basin = smooth(basin);
  let h = base - basin * 12.0;
  h += 3.2 * Math.exp(-(x * x + z * z) / 5200); // 出生地（原点）附近抬高，保证城市在陆地上
  // 大海：大陆噪声低于阈值处平滑沉入海床
  const lv = macroLandValue(x, z);
  if (lv < OCEAN_T) {
    const k = smooth(clamp((OCEAN_T - lv) / 0.085, 0, 1));
    const deep = -5.0 - Math.min(4.2, (OCEAN_T - lv) * 16);
    h = lerp(h, deep, k);
  }
  return h;
}

/* ---------------- 全局状态 ---------------- */
function makeStats() {
  return {
    routes: { contact: 0, airborne: 0, water: 0, animal: 0, network: 0, secondary: 0 },
    waters: 0, towers: 0, animalsInfected: 0, dnaEarned: 0, dnaSpent: 0, maxAlt: 0, escapedAt: null,
    fled: 0, cured: 0, medicsInf: 0, countries: 1, teleports: 0, maxWave: 1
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
  seedId: 0,
  // ---- v2.0 ----
  cure: 0, cureStage: 0, curePhase: 'none', lastCureToast: -99,
  // ---- v2.1：特征锁定 / 医院发现链 / 解药研究默认关闭 ----
  features: {}, virusDiscovered: false, researchUnlocked: false, discoveredAt: null, discoveredBy: '',
  // ---- v2.4：手动症状升级（6 个症状节点，默认全部未解锁）----
  symptoms: {},
  // ---- v2.2 自由模式（沙盒 / 双视角控制，局内切换不重置世界）----
  gameMode: 'standard',        // 'standard' | 'free'
  playerControl: 'parasite',   // 'human' | 'parasite' | 'none'
  playerView: 'parasite',      // 'human' | 'parasite'
  freeCfg: { timeScale: 1, god: false, infRes: false, autoAI: true, forceRule: false },
  medicsPool: MEDIC_POOL0,
  teleportCooldown: 0, speed: 1,
  countryInf: {}, visited: {}, curCountry: null, curCountryId: null, curOcean: false,
  endless: false, indoors: null, wave: 1
};
const W = {
  chunks: new Map(),
  humans: [], animals: [], sources: [], towers: [], motes: [], drones: [],
  genQueue: [], pcx: null, pcz: null, nextId: 1,
  camSnap: true, forceQueue: false, attachHost: null,
  chunkBuilds: 0, lastUnload: 0,
  ctlHuman: null, spores: [], aiAng: 0, lastFreeToast: -99
};
const FREE_CFG0 = () => ({ timeScale: 1, god: false, infRes: false, autoAI: true, forceRule: false });
const ENV = { el: 0.5, dayF: 1, inWater: false, uvDrain: 0, night: false };
const UI = { evolveOpen: false, helpOpen: false, endOpen: false, symptOpen: false, selMode: 'parasitic', lastActionKey: '', lastGuide: '', touch: false };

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
    desc: '解锁特征「丧尸化」：暴露者潜伏到点死亡并变成丧尸（丧尸外观 + 主动追咬）；并强化丧尸追击与撕咬。',
    next: [
      '解锁特征「丧尸化」：所有暴露者到点死亡 → 化身丧尸；丧尸移速 +35%，追击范围 70m。',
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

/* ---------------- 特征节点（v2.1） ----------------
 * 所有特征默认 unlocked=false：未解锁的特征不参与任何判定（属性 / 外观 / 能力全部不挂载）。
 *   evolve 类 = UPGRADES 的 10 个节点：在「进化」里花 DNA 解锁，解锁后 up(id) 才会返回等级；
 *   rule 类   = 事件链解锁：zombieForm（暴露者到点死亡 → 丧尸化外观 + 追咬）、
 *               aerosolShield（病毒被发现后医护人员戴面罩 → 气溶胶免疫）。 */
const FEATURE_INFO = {
  eye: { name: '黏膜渗透', kind: 'evolve' }, water: { name: '水源传播', kind: 'evolve' },
  air: { name: '空气传播', kind: 'evolve' }, animal: { name: '动物宿主', kind: 'evolve' },
  net: { name: '网络传播', kind: 'evolve' }, horde: { name: '尸群本能', kind: 'evolve' },
  uv: { name: '抗紫外外壳', kind: 'evolve' }, membrane: { name: '厚壁休眠', kind: 'evolve' },
  stealth: { name: '伪装蛋白', kind: 'evolve' }, resist: { name: '消毒抗性', kind: 'evolve' },
  zombieForm: { name: '丧尸化（死亡判定 + 丧尸外观）', kind: 'rule' },
  aerosolShield: { name: '气溶胶免疫（医护面罩）', kind: 'rule' }
};
const FEATURE_IDS = Object.keys(FEATURE_INFO);
function makeFeatures() { const o = {}; for (let i = 0; i < FEATURE_IDS.length; i++) o[FEATURE_IDS[i]] = false; return o; }
// v2.2：forced=true（自由模式显式打开「无视特征锁定」开关）时，所有特征按已解锁处理（覆盖规则）
function featureUnlocked(id) { return !!((S && S.features && S.features[id]) || (S && S.freeCfg && S.freeCfg.forceRule)); }
function unlockFeature(id) {
  if (!FEATURE_INFO[id]) return false;
  if (!S.features) S.features = makeFeatures();
  if (S.features[id]) return false;
  S.features[id] = true; return true;
}
// 读档 / 初始化时对齐特征：evolve 特征跟随已买等级；horde>0 ⇒ 丧尸化；已发现 ⇒ 医护面罩
function syncFeaturesFromEvolutions() {
  if (!S.features || typeof S.features !== 'object') S.features = makeFeatures();
  for (let i = 0; i < FEATURE_IDS.length; i++) { const id = FEATURE_IDS[i]; if (typeof S.features[id] !== 'boolean') S.features[id] = false; }
  for (const id in UPGRADE_MAP) if ((S.evolutions[id] | 0) > 0) S.features[id] = true;
  if ((S.evolutions.horde | 0) > 0) S.features.zombieForm = true;
  if (S.virusDiscovered) S.features.aerosolShield = true;
  return S.features;
}
// 未解锁的特征一律视为 Lv.0：不挂载活性上限 / 紫外线抗性 / 暴露系数 / 尸群加成等任何属性
function up(id) { if (UPGRADE_MAP[id] && !featureUnlocked(id)) return 0; const lv = S.evolutions[id] | 0; const def = UPGRADE_MAP[id]; return def ? Math.min(lv, def.max) : 0; }
function upgradeCost(id) { const def = UPGRADE_MAP[id]; const lv = up(id); return lv < def.max ? def.costs[lv] : null; }
function totalUpgradeLevels() { let n = 0; for (const id in UPGRADE_MAP) n += up(id); return n; }
function maxActivity() { return 100 + 25 * up('membrane'); }
function outbreakLevel() { const n = S.infectedTotal; return n >= 100 ? 5 : n >= 60 ? 4 : n >= 30 ? 3 : n >= 20 ? 2 : n >= 10 ? 1 : 0; }
function outbreakNextNeed() { const n = S.infectedTotal; return n < 10 ? 10 : n < 20 ? 20 : n < 30 ? 30 : n < 60 ? 60 : n < 100 ? 100 : 200; }
function touchCost() { return up('eye') >= 1 ? 1 : 2; }
function touchRange() { return (S.mode === 'free' ? 2.9 : 2.5) + (up('eye') >= 1 ? 0.2 : 0); }
function latencyMult() { return [1, 0.75, 0.55][Math.min(2, up('eye'))]; }

/* ---------------- v2.4：症状升级（手动解锁 —— 花 DNA 在「症状」面板点症状树，像瘟疫公司那样）---------------- */
// 0 无症状（潜伏期） / 1 轻症（咳嗽低热，不去医院） / 2 发病（高烧咳血，部分人去医院门诊） / 3 重症（抽搐昏迷，必去医院）
const SYMPTOM_NAMES = ['无症状（潜伏期）', '轻症期 · 咳嗽低热', '发病期 · 高烧咳血', '重症期 · 抽搐衰竭'];
const SYMPTOM_TREE = [
  { id: 'cough', tier: 1, icon: '😷', name: '咳嗽', cost: 8, req: [],
    desc: '进入轻症期：偶尔咳嗽（白色飞沫粒子），每 6.5s 尝试传染 8m 内 1 名未感染者（14%）。小病，不会去医院。' },
  { id: 'fever', tier: 1, icon: '🌡️', name: '低热乏力', cost: 12, req: ['cough'],
    desc: '飞沫传播间隔 6.5s→5s、概率 14%→24%；范围扩大到 9m。仍是小病，不会去医院。' },
  { id: 'hemo', tier: 2, icon: '🩸', name: '高烧咳血', cost: 20, req: ['fever'],
    desc: '进入发病期：外观发红、咳血粒子；每 1.6s 有 34% 概率决定去医院门诊（可能在医院被检测出病毒）。' },
  { id: 'rash', tier: 2, icon: '🔴', name: '全身皮疹', cost: 18, req: ['fever'],
    desc: '飞沫传播概率 +8%、传染距离 +1m；去医院概率 34%→50%（更容易暴露，但传得更快）。' },
  { id: 'seizure', tier: 3, icon: '⚡', name: '抽搐', cost: 30, req: ['hemo'],
    desc: '进入重症期：外观青灰弓背、走得慢、必去医院就诊 → 极高暴露风险（到达医院即被检测出）。' },
  { id: 'coma', tier: 3, icon: '💀', name: '昏迷衰竭', cost: 36, req: ['seizure'],
    desc: '丧尸化计时加快 30%；昏迷的重症患者就医必被检测到（医院检测门槛仍为 ≥2 期）。' }
];
const SYMPTOM_MAP = {}; for (const d of SYMPTOM_TREE) SYMPTOM_MAP[d.id] = d;
const SYMPTOM_IDS = SYMPTOM_TREE.map(d => d.id);
const SYMPTOM_HOSP_RANGE = 150;                 // 有明显症状的人最多走多远去医院（米）
function emptySymptoms() { const o = {}; for (let i = 0; i < SYMPTOM_IDS.length; i++) o[SYMPTOM_IDS[i]] = false; return o; }
function symptomName(st) { return SYMPTOM_NAMES[Math.max(0, Math.min(3, st | 0))]; }
function symptomTierOf(sym) { let t = 0; if (!sym) return 0; for (let i = 0; i < SYMPTOM_TREE.length; i++) { const d = SYMPTOM_TREE[i]; if (sym[d.id] && d.tier > t) t = d.tier; } return t; }
function symptomHas(id) { return !!(S.symptoms && S.symptoms[id]); }
function symptomTier() { return symptomTierOf(S.symptoms); }
function symptomSeekProb() { return symptomHas('rash') ? 0.50 : 0.34; }
function symptomCoughInt() { return symptomHas('fever') ? 5.0 : 6.5; }
function symptomCoughProb() { return Math.min(0.6, 0.14 + (symptomHas('fever') ? 0.10 : 0) + (symptomHas('rash') ? 0.08 : 0) + (symptomHas('hemo') ? 0.08 : 0)); }
function symptomCoughRange() { return 8 + (symptomHas('fever') ? 1 : 0) + (symptomHas('rash') ? 1 : 0); }
/* ---------------- v2.5：解药两阶段（研究 → 开发） ---------------- */
// 总进度 S.cure 0~100：0~50 为「研究阶段」（阶段内 0→100%），50~100 为「开发阶段」（阶段内 0→100%，临床试验/量产），100 = 人类胜利
const CURE_RESEARCH_END = 50;
const CURE_PHASES = { none: '未发现', research: '研究阶段', development: '开发阶段', done: '已量产' };
function curePhaseOf(cure, discovered, research) {
  if (!discovered || !research) return 'none';
  const cv = clamp(cure || 0, 0, 100);
  if (cv >= 100) return 'done';
  return cv >= CURE_RESEARCH_END ? 'development' : 'research';
}
function curePhasePct(cure) {   // 当前阶段内部进度 0~100
  const cv = clamp(cure || 0, 0, 100);
  if (cv <= CURE_RESEARCH_END) return cv / CURE_RESEARCH_END * 100;
  return (cv - CURE_RESEARCH_END) / (100 - CURE_RESEARCH_END) * 100;
}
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
function makeHouseSpec(ox, oz, lx, lz, rng, reg) {
  const bx = ox + lx + (rng() - 0.5) * 1.6, bz = oz + lz + (rng() - 0.5) * 1.6;
  const w = 6.6 + rng() * 1.3, d = 5.6 + rng() * 1.1;
  const hw = w / 2, hd = d / 2;
  const c = [terrainHeight(bx - hw * 0.85, bz - hd * 0.85), terrainHeight(bx + hw * 0.85, bz - hd * 0.85), terrainHeight(bx - hw * 0.85, bz + hd * 0.85), terrainHeight(bx + hw * 0.85, bz + hd * 0.85)];
  let mn = 9999, mx = -9999;
  for (let i = 0; i < 4; i++) { const v = c[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
  if (mn < 0.5 || mx - mn > 2.0) return null;
  const y = mx + 0.04;
  const side = Math.abs(lx) >= Math.abs(lz) ? (lx > 0 ? 'x-' : 'x+') : (lz > 0 ? 'z-' : 'z+');
  const x0 = bx - hw, x1 = bx + hw, z0 = bz - hd, z1 = bz + hd;
  const T = 0.13, top = y + 3.05, walls = [];
  const addX = (x, za, zb) => walls.push({ minX: x - T, maxX: x + T, minZ: za, maxZ: zb, top });
  const addZ = (z, xa, xb) => walls.push({ minX: xa, maxX: xb, minZ: z - T, maxZ: z + T, top });
  if (side === 'x-') { addX(x0, z0, bz - HOUSE_DOOR_HW); addX(x0, bz + HOUSE_DOOR_HW, z1); } else addX(x0, z0, z1);
  if (side === 'x+') { addX(x1, z0, bz - HOUSE_DOOR_HW); addX(x1, bz + HOUSE_DOOR_HW, z1); } else addX(x1, z0, z1);
  if (side === 'z-') { addZ(z0, x0, bx - HOUSE_DOOR_HW); addZ(z0, bx + HOUSE_DOOR_HW, x1); } else addZ(z0, x0, x1);
  if (side === 'z+') { addZ(z1, x0, bx - HOUSE_DOOR_HW); addZ(z1, bx + HOUSE_DOOR_HW, x1); } else addZ(z1, x0, x1);
  const door = side === 'x-' ? { x: x0, z: bz, ox: -1, oz: 0 } : side === 'x+' ? { x: x1, z: bz, ox: 1, oz: 0 } : side === 'z-' ? { x: bx, z: z0, ox: 0, oz: -1 } : { x: bx, z: z1, ox: 0, oz: 1 };
  const pal = COUNTRY_PALETTES[reg.pal % COUNTRY_PALETTES.length];
  return {
    x: bx, z: bz, w, d, h: 3.0, y, side, door, walls,
    ix0: x0 + 0.32, ix1: x1 - 0.32, iz0: z0 + 0.32, iz1: z1 - 0.32,
    theme: Math.floor(rng() * HOUSE_THEMES.length) % HOUSE_THEMES.length,
    wallC: HOUSE_WALL_COLS[Math.floor(rng() * HOUSE_WALL_COLS.length)],
    roofC: HOUSE_ROOF_COLS[Math.floor(rng() * HOUSE_ROOF_COLS.length)],
    doorC: HOUSE_DOOR_COLS[Math.floor(rng() * HOUSE_DOOR_COLS.length)],
    trimC: pal.acc[Math.floor(rng() * pal.acc.length)],
    bidx: 0
  };
}
/* ---------------- 医院（v2.1 发现病毒的触发区域） ----------------
 * 白墙 + 红色腰带 + 屋顶红十字；医院区域 = 楼体占地外扩 zone(=5m) 的矩形。
 * 触发：病毒本体 / 暴露者 / 丧尸进入医院区域，或区域内发生感染、死亡(转化)、异常被检测到 → 人类发现病毒。 */
function makeHospitalSpec(ox, oz, lx, lz, force) {
  const bx = ox + lx, bz = oz + lz;
  const baseH = terrainHeight(bx, bz);
  const w = 15, d = 11;
  // v2.2 修复：主城医院必出——force 时跳过地形高度剔除（原先某些种子主城四个街区地形偏低 → 整城无医院）
  if (!force) {
    if (baseH < 0.55) return null;
    if (terrainHeight(bx - w / 2, bz - d / 2) < 0.3 || terrainHeight(bx + w / 2, bz + d / 2) < 0.3) return null;
    if (terrainHeight(bx - w / 2, bz + d / 2) < 0.3 || terrainHeight(bx + w / 2, bz - d / 2) < 0.3) return null;
  }
  const y = Math.min(baseH, terrainHeight(bx + w * 0.3, bz + d * 0.3)) - 0.8;
  return { x: bx, z: bz, w, d, h: 8.5, y, zone: 5, name: '医院' };
}
function hospitalAt(x, z) {
  const cx = Math.floor((x + CHUNK / 2) / CHUNK), cz = Math.floor((z + CHUNK / 2) / CHUNK);
  const info = chunkInfo(cx, cz);
  if (!info.hospitals || !info.hospitals.length) return null;
  for (let i = 0; i < info.hospitals.length; i++) {
    const hp = info.hospitals[i], zr = hp.zone || 5;
    if (x > hp.x - hp.w / 2 - zr && x < hp.x + hp.w / 2 + zr && z > hp.z - hp.d / 2 - zr && z < hp.z + hp.d / 2 + zr) return hp;
  }
  return null;
}
function chunkInfo(cx, cz) {
  const ck = (S.seed | 0) + ':' + cx + ',' + cz;
  const cached = _infoCache.get(ck);
  if (cached) return cached;
  const ox = cx * CHUNK, oz = cz * CHUNK;
  const reg = regionAt(ox, oz);
  const r0 = (Math.floor(hash2i(cx * 13 + 7, cz * 17 - 3, ((S.seed | 0) ^ 0x51f15e)) * 4294967296)) >>> 0;
  const rng = mulberry32(r0);
  const buildings = [], footprints = [], houseWalls = [], houses = [], trees = [], rocks = [], humans = [], animals = [], sources = [], motes = [], hospitals = [];
  let tower = null;

  // ---- 公海区块：只有海床、海水与漂浮生物质 ----
  if (reg.ocean) {
    for (let i = 0; i < 2; i++) motes.push({ x: ox + (rng() * 2 - 1) * 26, z: oz + (rng() * 2 - 1) * 26, phase: rng() * 6.283 });
    const info = { cx, cz, ox, oz, city: false, ocean: true, country: null, buildings, footprints, houseWalls, houses, trees, rocks, humans, animals, sources, tower, motes, hospitals: [] };
    if (_infoCache.size > 1400) _infoCache.clear();
    _infoCache.set(ck, info);
    return info;
  }
  const pal = COUNTRY_PALETTES[reg.pal % COUNTRY_PALETTES.length];
  const city = isCityChunk(cx, cz);

  if (city) {
    // ---- 建筑 + 可进入的民宅 + 医院：围绕中心广场的 8 个街区 ----
    const mainCity = (cx === 0 && cz === 0);   // 出生城市必有一所医院
    for (const lz of [-22, 0, 22]) {
      for (const lx of [-22, 0, 22]) {
        if (lx === 0 && lz === 0) continue;
        // v2.1 医院（发现病毒的触发区域）：主城必出，其余城市每所街区 34% 概率尝试
        if (hospitals.length === 0 && (mainCity || rng() < 0.34)) {
          const hp = makeHospitalSpec(ox, oz, lx, lz, mainCity);
          if (hp) {
            hospitals.push(hp);
            footprints.push({ minX: hp.x - hp.w / 2, maxX: hp.x + hp.w / 2, minZ: hp.z - hp.d / 2, maxZ: hp.z + hp.d / 2, hospital: true, top: hp.y + hp.h + 2.6 });
            continue;
          }
        }
        const wantHouse = houses.length < 2 ? rng() < 0.92 : (houses.length < 3 && rng() < 0.22);
        if (wantHouse) {
          const hs = makeHouseSpec(ox, oz, lx, lz, rng, reg);
          if (hs) {
            hs.bidx = houses.length;
            houses.push(hs);
            for (const wl of hs.walls) houseWalls.push(wl);
            footprints.push({ minX: hs.x - hs.w / 2, maxX: hs.x + hs.w / 2, minZ: hs.z - hs.d / 2, maxZ: hs.z + hs.d / 2, house: true, top: hs.y + 3.3 });
            continue;
          }
        }
        if (rng() > 0.84) continue;
        const bx = ox + lx + (rng() - 0.5) * 2.0, bz = oz + lz + (rng() - 0.5) * 2.0;
        const baseH = terrainHeight(bx, bz);
        if (baseH < 0.55) continue;
        const w = 10 + rng() * 4.6, d = 10 + rng() * 4.6;
        if (terrainHeight(bx - w / 2, bz - d / 2) < 0.3 || terrainHeight(bx + w / 2, bz + d / 2) < 0.3) continue;
        let H = 10 + rng() * 12;
        if (rng() < 0.28) H += 9 + rng() * 14;
        const by = Math.min(baseH, terrainHeight(bx + w * 0.3, bz + d * 0.3)) - 1.2;
        buildings.push({
          x: bx, z: bz, w, d, h: H, y: by,
          color: pal.bld[Math.floor(rng() * pal.bld.length)],
          accent: pal.acc[Math.floor(rng() * pal.acc.length)],
          lit: rng()
        });
        footprints.push({ minX: bx - w / 2, maxX: bx + w / 2, minZ: bz - d / 2, maxZ: bz + d / 2, top: by + H + 0.5 });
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
    // ---- 医护人员：1~2 个（白大褂 + 红十字） ----
    const nMed = 1 + (rng() < 0.5 ? 1 : 0);
    for (let i = 0; i < nMed; i++) {
      for (let a = 0; a < 16; a++) {
        const p = pickOpen(ox, oz, rng, footprints, 5, 25, 0.55);
        if (!p) continue;
        if (humans.some(h => dist2D(h.x, h.z, p.x, p.z) < 2.8)) continue;
        if (dist2D(p.x, p.z, tx, tz) < 3.4) continue;
        humans.push({ x: p.x, z: p.z, kind: 'medic' });
        break;
      }
    }
    // ---- 每户民宅 1 名住户（躲在屋里，进房子才能接触感染） ----
    for (const hs of houses) {
      const rx = hs.ix0 + 0.7 + rng() * Math.max(0.2, hs.ix1 - hs.ix0 - 1.4);
      const rz = hs.iz0 + 0.7 + rng() * Math.max(0.2, hs.iz1 - hs.iz0 - 1.4);
      humans.push({ x: rx, z: rz, home: hs.bidx });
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
    // 野外偶尔有 1 名巡回医护人员
    if (rng() < 0.3) {
      const p = pickOpen(ox, oz, rng, footprints, 6, 26, 0.5);
      if (p) humans.push({ x: p.x, z: p.z, kind: 'medic' });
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

  const info = { cx, cz, ox, oz, city, ocean: false, country: reg, buildings, footprints, houseWalls, houses, trees, rocks, humans, animals, sources, tower, motes, hospitals };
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
      humansTotal: info.humans.filter(hp => hp && !hp.removed).length, exposed: 0, zombies: 0,
      waterInf: info.sources.map(() => false), towerInf: false,
      animalsInf: 0, animalsTotal: info.animals.length, medicsDown: 0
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
  if (typeof m.medicsDown !== 'number' || m.medicsDown < 0) m.medicsDown = 0;
  return m;
}
