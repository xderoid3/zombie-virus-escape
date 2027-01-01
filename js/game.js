'use strict';
/* =========================================================================
 * 丧尸病毒：无限逃逸 — 玩法 / 输入 / UI / 存档 / 主循环
 * ========================================================================= */
const $ = (id) => document.getElementById(id);
let dom = {};
const keys = {};
const input = { up: false, down: false, joyX: 0, joyY: 0, joySprint: false, joyId: null };
const drag = { pointers: new Map(), lastX: 0, lastY: 0, pinchD: 0, pinchCam: 12.5 };
let lastTime = 0, realT = 0, uiAccum = 0, saveAccum = 0, trailAccum = 0;
let bannerTimeout = null;
const toastLast = {};
let memSave = null;
let storageOK = true;
let perfAccum = 0, perfFrames = 0;
let saveAccumUnpaused = 0;

/* =========================================================================
 * DOM 缓存 / 启动
 * ========================================================================= */
function cacheDOM() {
  const ids = ['hud', 'hpText', 'hpFill', 'dnaText', 'altText', 'coordText', 'saveLine', 'expFill', 'expText', 'obj1', 'obj2', 'obj3',
    'cureFill', 'cureText', 'countryText', 'btnTeleport', 'teleLabel', 'btnSpeed', 'speedLabel', 'modeEndless', 'endlessBest',
    'escapeBtn', 'escapeBtnSub', 'infText', 'zomText', 'srcText', 'btnEvolve', 'evolveDot', 'btnHelp', 'toasts', 'banner', 'bannerTitle', 'bannerSub',
    'envTag', 'guideText', 'actionText', 'btnAct', 'btnActMain', 'btnActSub', 'btnAerosol', 'btnDetach', 'btnUp', 'btnDown', 'joyBase', 'joyKnob', 'joyZone',
    'fxHurt', 'screenStart', 'btnStart', 'btnStartLabel', 'btnContinue', 'savePreview', 'modeParasitic', 'modeFree', 'btnHelpStart',
    'evolvePanel', 'upgradeList', 'evoDna', 'evoInf', 'evoCount', 'btnCloseEvolve', 'helpModal', 'btnCloseHelp',
    'endModal', 'endIco', 'endKicker', 'endTitle', 'endSub', 'endStats', 'btnLoadSave', 'btnContinueEndless', 'btnRestart', 'loadingMask',
    'freeChip', 'btnFree', 'freeLabel', 'freePanel', 'freeBody', 'btnCloseFree',
    'btnSympt', 'symptLabel', 'symptomPanel', 'symptList', 'btnCloseSympt', 'sympDna', 'sympTier'];
  dom = {};
  ids.forEach(id => { dom[id] = $(id); });
  dom.hudMode = $('hudMode');
  dom.endCard = document.querySelector('#endModal .end-card');
  dom.btnAirSmall = dom.btnAerosol ? dom.btnAerosol.querySelector('small') : null;
  dom.hpHolder = dom.hpFill ? dom.hpFill.parentElement : null;
  dom.expHolder = dom.expFill ? dom.expFill.parentElement : null;
  dom.cureHolder = dom.cureFill ? dom.cureFill.parentElement : null;
  dom.cureRow = dom.cureHolder ? dom.cureHolder.parentElement : null;
  dom.cureIco = dom.cureRow ? dom.cureRow.querySelector('.cure-ico') : null;
  dom.dnaChip = dom.dnaText ? dom.dnaText.closest('.chip') : null;
}

function boot() {
  cacheDOM();
  detectTouch();
  initThree();
  bindEvents();

  // 吸引画面：用固定种子生成一座城市作为开始页背景
  enterAttract();
  refreshStartUI();
  if (dom.loadingMask) dom.loadingMask.classList.add('hidden');
  lastTime = performance.now();
  requestAnimationFrame(loop);

  window.__ZV__ = {
    S, W, ENV, UI, UPGRADES, VERSION,
    start: newGame, load: loadGame, save: saveGame, saveObj: makeSaveObject,
    grant(n) { S.energy += n | 0; updateHUD(true); return S.energy; },
    buy(id) { const ok = buyUpgrade(id); updateHUD(true); return ok; },
    act: triggerAction, air: tryAerosol, escape: doEscape, detach: detachHost,
    forceRub() { if (S.mode === 'parasitic' && S.sporeState === 'attached') { startRubEvent(); return true; } return false; },
    sim: simStep, context: getContext,
    teleport(x, y, z) {
      S.player.x = x; S.player.z = z;
      S.player.y = (y === undefined || y === null) ? Math.max(terrainHeight(x, z) + 2.6, 1.5) : y;
      if (W.vel) { W.vel.x = W.vel.y = W.vel.z = 0; }
      W.camSnap = true; W.camHit = 1;
      refreshChunks(x, z, true); loadAreaNow(x, z, 2); processChunkQueue(30);
    },
    doTeleport, cycleSpeed, setSpeed(v) { S.speed = v; updateHUD(true); return S.speed; },
    endlessWave, cureRate: cureRatePerSec, curePhaseLabel, curePhasePct: () => curePhasePct(S.cure), CURE_RESEARCH_END, regionAt, chunkInfo, playerBlockedAt, roofClampY,
    triggerDiscovery: triggerVirusDiscovery, hospitalAt, featureUnlocked, unlockFeature,
    // v2.2 自由模式 API
    inFree, setGameMode, toggleFreeMode, setControl, cycleControl, setView, toggleView, freeCfg: () => Object.assign({}, freeCfg()),
    openFreePanel, closeFreePanel, toggleFreePanel, setTimeScale, toggleFreePause,
    freeSpawn, freeDeleteNearest, clearAllSpores, spawnSpore, removeHumanEntity, setFeatureNode, demoteZombies,
    setDiscoveryState, setCureProgress, performAction, performAerosol, humanInteract, hospitalTest, getActiveContext, camAnchorPos,
    updateSymptom, symptomName, symptomTier, symptomHas, sympCanUnlock, buySymptom, setSympNode, resetSymptoms, unlockNextSymptomTier,
    openSymptomPanel, closeSymptomPanel, toggleSymptomPanel, renderSymptomPanel, nearestHospitalTo, updateHospSeek,
    hospitalsInChunk(cx, cz) { return (chunkInfo(cx, cz).hospitals || []).map(h => ({ x: h.x, z: h.z, w: h.w, d: h.d, h: h.h, zone: h.zone })); },
    attachNearest() { const r = findNearestHuman(9999, 'sus'); if (!r) return false; this.teleport(r.h.x + 0.6, Math.max(r.h.y + 1.3, 1.2), r.h.z + 0.6); return attachHost(r.h); },
    attackZombieTest() { /* 仅测试用：把一个暴露者立刻转丧尸 */ },
    state() {
      return {
        screen: S.screen, mode: S.mode, spore: S.sporeState, inf: S.infectedTotal, zom: S.zombiesTotal, dna: S.energy,
        hp: +S.activity.toFixed(1), alt: +S.player.y.toFixed(1), x: +S.player.x.toFixed(1), z: +S.player.z.toFixed(1),
        exp: +S.exposure.toFixed(1), loaded: W.chunks.size, humans: W.humans.length, animals: W.animals.length,
        sources: W.sources.length, towers: W.towers.length, drones: W.drones.length, up: Object.assign({}, S.evolutions),
        escaped: S.hasEscaped, time: +S.time.toFixed(1), paused: S.paused, evolveOpen: UI.evolveOpen, symptOpen: !!UI.symptOpen, endOpen: UI.endOpen,
        symptoms: Object.assign({}, S.symptoms || {}), symptTier: symptomTier(),
        rub: S.rubEvent ? +S.rubEvent.timer.toFixed(2) : null, attached: !!(W.attachHost && W.attachHost.alive),
        cure: +(S.cure || 0).toFixed(1), curePhase: (S.virusDiscovered && S.researchUnlocked) ? (S.cure >= 100 ? 'done' : (S.cure >= CURE_RESEARCH_END ? 'development' : 'research')) : 'none',
        cureResearch: +(clamp(S.cure || 0, 0, CURE_RESEARCH_END) / CURE_RESEARCH_END * 100).toFixed(1), cureDev: +(clamp((S.cure || 0) - CURE_RESEARCH_END, 0, 50) * 2).toFixed(1),
        cureLabel: curePhaseLabel(), medicsPool: S.medicsPool, country: S.curOcean ? '公海' : (S.curCountry || null),
        curCountryId: S.curCountryId, ocean: !!S.curOcean, teleCD: +(S.teleportCooldown || 0).toFixed(1), speed: S.speed,
        endless: !!S.endless, indoor: !!(S.indoors && S.indoors.house), wave: endlessWave(),
        fled: S.stats.fled || 0, cured: S.stats.cured || 0, visited: Object.keys(S.visited || {}).length, stats: Object.assign({}, S.stats),
        discovered: !!S.virusDiscovered, research: !!S.researchUnlocked, discoveredBy: S.discoveredBy || '',
        features: Object.assign({}, S.features), inHospital: !!hospitalAt(S.player.x, S.player.z),
        gameMode: S.gameMode, control: S.playerControl, view: S.playerView,
        free: Object.assign({}, freeCfg()), freePanelOpen: !!UI.freeOpen, freePaused: !!UI.freePaused,
        timeScale: (inFree() ? (freeCfg().timeScale || 1) : 1),
        ctl: (() => { const h = activeCtlHuman(); return h ? { x: +h.x.toFixed(1), z: +h.z.toFixed(1), state: h.state, kind: h.kind || '', id: h.id } : null; })(),
        ctlInList: !!(W.ctlHuman && W.humans.indexOf(W.ctlHuman) >= 0),
        symp: (() => { const c = [0, 0, 0, 0]; for (const h of W.humans) if (h.alive && h.state === 'exp') c[Math.max(0, Math.min(3, h.symp | 0))]++; return c; })(),
        hospSeekers: W.humans.filter(h => h.alive && h.hospSeek).length,
        ctlSymp: (() => { const h = activeCtlHuman(); return h ? { state: h.state, symp: h.symp | 0, name: h.state === 'exp' ? symptomName(h.symp | 0) : '', seeking: !!h.hospSeek } : null; })(),
        anchor: (function(a){ a = camAnchorPos() || {}; return { x: +a.x || 0, y: +a.y || 0, z: +a.z || 0 }; })(), spores: W.spores.length, freePausedFlag: !!UI.freePaused, pausedFlag: !!S.paused,
        zombiesForm: W.humans.filter(h => h.alive && h.state === 'zombie').length,
        medicsHere: W.humans.filter(h => h.alive && h.state === 'sus' && h.kind === 'medic').length,
        indoorHumans: W.humans.filter(h => h.alive && h.indoor).length,
        housesLoaded: (() => { let n = 0; for (const ch of W.chunks.values()) n += ch.info.houses.length; return n; })()
      };
    }
  };
}

function detectTouch() {
  const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints && navigator.maxTouchPoints > 0) || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  UI.touch = !!isTouch;
  if (UI.touch) document.body.classList.add('touch');
  window.addEventListener('touchstart', function once() {
    if (!document.body.classList.contains('touch')) { document.body.classList.add('touch'); UI.touch = true; }
    window.removeEventListener('touchstart', once);
  }, { passive: true });
}

/* =========================================================================
 * 本地存档
 * ========================================================================= */
function storageProbe() {
  try { const k = '__zv_probe__'; window.localStorage.setItem(k, '1'); window.localStorage.removeItem(k); return true; } catch (e) { return false; }
}
function readSave() {
  let raw = null;
  try { raw = window.localStorage.getItem(SAVE_KEY); } catch (e) { raw = null; }
  if (!raw && memSave) raw = memSave;
  if (!raw) return null;
  try {
    const o = JSON.parse(raw);
    if (!o || o.v !== 1 || (o.mode !== 'parasitic' && o.mode !== 'free') || typeof o.seed !== 'number' || !Array.isArray(o.player)) return null;
    return o;
  } catch (e) { return null; }
}
function makeSaveObject() {
  const P = S.player;
  return {
    v: 1, savedAt: Date.now(), mode: S.mode, seed: S.seed | 0, time: +S.time.toFixed(1), dayTime: +S.dayTime.toFixed(4),
    activity: +S.activity.toFixed(1), energy: S.energy | 0, exposure: +S.exposure.toFixed(1),
    infectedTotal: S.infectedTotal | 0, zombiesTotal: S.zombiesTotal | 0, evolutions: Object.assign({}, S.evolutions),
    sporeState: S.sporeState,
    attachedPos: (S.mode === 'parasitic' && S.sporeState === 'attached' && W.attachHost) ? [+W.attachHost.x.toFixed(1), +W.attachHost.z.toFixed(1)] : null,
    player: [+P.x.toFixed(2), +P.y.toFixed(2), +P.z.toFixed(2)],
    camYaw: +S.camYaw.toFixed(3), camPitch: +S.camPitch.toFixed(3), camDist: +S.camDist.toFixed(2),
    stats: S.stats, droneCooldown: +S.droneCooldown.toFixed(1), hasEscaped: !!S.hasEscaped, chunkMem: S.chunkMem,
    endless: !!S.endless, cure: +S.cure.toFixed(2), medicsPool: S.medicsPool | 0, teleportCooldown: +S.teleportCooldown.toFixed(1),
    speed: S.speed || 1, countryInf: S.countryInf, visited: S.visited, curCountry: S.curCountry, curCountryId: S.curCountryId, curOcean: !!S.curOcean,
    lastCountryId: S.lastCountryId || null,
    // ---- v2.1 ----
    features: Object.assign({}, S.features), virusDiscovered: !!S.virusDiscovered, researchUnlocked: !!S.researchUnlocked, curePhase: S.curePhase || 'none',
    discoveredAt: (typeof S.discoveredAt === 'number') ? S.discoveredAt : null, discoveredBy: S.discoveredBy || '',
    // ---- v2.2 自由模式（世界状态由现有字段承载；这里只记录模式/视角/规则开关）----
    gameMode: S.gameMode === 'free' ? 'free' : 'standard', playerView: S.playerView === 'human' ? 'human' : 'parasite',
    playerControl: inFree() ? S.playerControl : 'parasite', freeCfg: Object.assign({}, freeCfg()),
    // ---- v2.4 手动症状节点 ----
    symptoms: Object.assign({}, S.symptoms || {})
  };
}
function saveGame() {
  if (!S.mode || S.screen === 'dead' || S.screen === 'start') return false;
  try {
    const raw = JSON.stringify(makeSaveObject());
    let ok = false;
    if (storageOK) {
      try { window.localStorage.setItem(SAVE_KEY, raw); ok = true; } catch (e) { storageOK = false; ok = false; }
    }
    if (!ok) memSave = raw;
    S.savedAt = Date.now();
    updateSaveLine();
    return true;
  } catch (e) {
    console.warn('[ZV] save failed', e);
    return false;
  }
}
function updateSaveLine() {
  if (!dom.saveLine) return;
  if (!S.savedAt) { dom.saveLine.textContent = '💾 自动存档已开启'; return; }
  const d = new Date(S.savedAt);
  const hh = String(d.getHours()).padStart(2, '0'), mm = String(d.getMinutes()).padStart(2, '0'), ss = String(d.getSeconds()).padStart(2, '0');
  dom.saveLine.textContent = (storageOK ? '💾 已自动存档 ' : '💾 会话内存存档 ') + hh + ':' + mm + ':' + ss;
}
let memBest = null;
function readEndlessBest() {
  try {
    const raw = window.localStorage.getItem(ENDLESS_KEY);
    if (raw) { const o = JSON.parse(raw); if (o && typeof o.time === 'number') return o; }
  } catch (e) { /* ignore */ }
  return memBest;
}
function finishEndlessBest() {
  if (!S.endless) return '';
  const best = readEndlessBest();
  const cur = { time: +S.time.toFixed(1), inf: S.infectedTotal | 0, wave: endlessWave(), countries: S.stats.countries || 1 };
  let isNew = false;
  if (!best || cur.time > best.time) {
    isNew = true; memBest = cur;
    try { window.localStorage.setItem(ENDLESS_KEY, JSON.stringify(cur)); } catch (e) { /* ignore */ }
  }
  const b = isNew ? cur : best;
  return '<div class="end-route best-line">' + (isNew ? '🏆 <b>新纪录！</b> ' : '本机最佳纪录：') + '存活 ' + fmtTime(b.time) + ' · 累计感染 ' + b.inf + ' · 警报 Lv.' + (b.wave || 1) + '</div>';
}
function refreshStartUI() {
  const sv = readSave();
  if (dom.modeParasitic) dom.modeParasitic.classList.toggle('selected', UI.selMode === 'parasitic');
  if (dom.modeFree) dom.modeFree.classList.toggle('selected', UI.selMode === 'free');
  if (dom.modeEndless) dom.modeEndless.classList.toggle('selected', UI.selMode === 'endless');
  const modeName = UI.selMode === 'parasitic' ? '寄生型' : UI.selMode === 'endless' ? '无尽模式' : '自由型';
  if (dom.btnStartLabel) dom.btnStartLabel.textContent = '以「' + modeName + '」开始';
  if (dom.endlessBest) {
    const eb = readEndlessBest();
    dom.endlessBest.textContent = eb ? ('🏆 最佳：存活 ' + fmtTime(eb.time) + ' · 感染 ' + eb.inf) : '最佳：暂无纪录';
  }
  if (dom.btnContinue) dom.btnContinue.disabled = !sv;
  if (dom.savePreview) {
    if (sv) {
      const d = new Date(sv.savedAt || Date.now());
      const ds = (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      let lv = 0; const n = sv.infectedTotal || 0;
      lv = n >= 100 ? 5 : n >= 60 ? 4 : n >= 30 ? 3 : n >= 20 ? 2 : n >= 10 ? 1 : 0;
      const svModeName = sv.mode === 'parasitic' ? '寄生型' : sv.endless ? '无尽模式' : '自由型';
      dom.savePreview.innerHTML = '💾 本地存档：<b>' + svModeName + '</b> · 累计感染 <b>' + n + '</b> 人 · 暴发 Lv.' + lv +
        ' · 存活 ' + fmtTime(sv.time || 0) + (sv.hasEscaped ? ' · 已逃逸' : '') + (sv.cure ? ' · 解药 ' + Math.round(sv.cure) + '%' : '') + ' <span style="opacity:.65">（' + ds + '）</span>';
    } else {
      dom.savePreview.innerHTML = storageOK
        ? '还没有本地存档，开始后每 4 秒自动保存。'
        : '<span class="warn">当前浏览器禁用了本地存储：存档只在本次会话内有效，建议用普通/无痕窗口重试。</span>';
    }
  }
}

/* =========================================================================
 * 开始 / 读档 / 回到开始页
 * ========================================================================= */
function enterAttract() {
  S.seed = ATTRACT_SEED; S.screen = 'start'; S.mode = null; S.paused = false; S.time = 0; S.dayTime = 0.37;
  S.evolutions = {}; S.stats = makeStats(); S.chunkMem = {}; S.savedAt = 0;
  S.infectedTotal = 0; S.zombiesTotal = 0; S.energy = 10; S.activity = 100; S.exposure = 0; S.exposureDelay = 0;
  S.sporeState = 'seeking'; S.rubEvent = null; S.hasEscaped = false; S.droneCooldown = 0;
  S.cure = 0; S.cureStage = 0; S.curePhase = 'none'; S.medicsPool = MEDIC_POOL0; S.teleportCooldown = 0; S.speed = 1;
  resetFeatureState(); resetFreeState();
  S.countryInf = {}; S.visited = {}; S.curCountry = null; S.curCountryId = null; S.curOcean = false; S.lastCountryId = null;
  S.endless = false; S.indoors = null; S.wave = 1;
  S.player = { x: SPAWN_X, y: Math.max(terrainHeight(SPAWN_X, SPAWN_Z) + 2.6, 1.5), z: SPAWN_Z };
  S.camYaw = 0; S.camPitch = 0.34; S.camDist = 12.5;
  W.vel = { x: 0, y: 0, z: 0 }; W.moving = false; W.sprintActive = false;
  W.hurtFlash = 0; W.healFlash = 0; W.droneKill = false;
  resetWorldData();
  loadAreaNow(S.player.x, S.player.z, 2);
  refreshChunks(S.player.x, S.player.z, true);
  processChunkQueue(8);
  W.camHit = 1; W.camSnap = true;
  S.seedId++;
  setPlayerVisualColors('#ff4d8d', '#9dff3a');
  UI.lastActionKey = ''; UI.lastGuide = '';
}
function releaseInputs() {
  for (const k in keys) keys[k] = false;
  input.up = false; input.down = false; input.joyX = 0; input.joyY = 0; input.joySprint = false; input.joyId = null;
  if (dom.joyBase) dom.joyBase.classList.remove('active');
  if (dom.joyKnob) dom.joyKnob.style.transform = 'translate(-50%,-50%)';
  if (dom.btnUp) dom.btnUp.classList.remove('held');
  if (dom.btnDown) dom.btnDown.classList.remove('held');
  drag.pointers.clear();
  const cv = $('game'); if (cv) cv.classList.remove('dragging');
}
function hideAllOverlays() {
  UI.evolveOpen = false; UI.helpOpen = false; UI.endOpen = false; UI.freeOpen = false; UI.freePaused = false; UI.symptOpen = false;
  if (dom.symptomPanel) dom.symptomPanel.classList.add('hidden');
  if (dom.evolvePanel) dom.evolvePanel.classList.add('hidden');
  if (dom.freePanel) dom.freePanel.classList.add('hidden');
  if (dom.evolvePanel) dom.evolvePanel.classList.add('hidden');
  if (dom.helpModal) dom.helpModal.classList.add('hidden');
  if (dom.endModal) dom.endModal.classList.add('hidden');
  hideBanner();
  if (dom.toasts) dom.toasts.innerHTML = '';
}
// v2.2：每局开始重置自由模式（清空控制绑定 / 世界重置时由 resetWorldData 清理孢子实体）
function resetFreeState() {
  S.gameMode = 'standard'; S.playerControl = 'parasite'; S.playerView = 'parasite';
  S.freeCfg = FREE_CFG0();
  W.ctlHuman = null; UI.freePaused = false; UI.freeOpen = false;
  if (dom.freePanel) dom.freePanel.classList.add('hidden');
}
// v2.1：每局开始清空特征/发现状态（所有特征默认未解锁、解药研究默认关闭）
function resetFeatureState() {
  S.evolutions = {};
  S.features = makeFeatures();
  S.symptoms = emptySymptoms();   // v2.4：手动症状节点默认全部未解锁
  S.virusDiscovered = false; S.researchUnlocked = false; S.discoveredAt = null; S.discoveredBy = '';
  S.cure = 0; S.cureStage = 0; S.curePhase = 'none';
}
function resetStateForRun(mode, seed) {
  S.mode = mode; S.seed = seed | 0; S.time = 0; S.dayTime = 0.36;
  S.activity = 100; S.energy = 10; S.exposure = 0; S.exposureDelay = 0;
  S.infectedTotal = 0; S.zombiesTotal = 0; S.evolutions = {};
  S.sporeState = mode === 'parasitic' ? 'seeking' : 'invaded';
  S.attachedPos = null; S.camYaw = 0; S.camPitch = 0.34; S.camDist = 12.5;
  S.chunkMem = {}; S.stats = makeStats();
  S.droneCooldown = 0; S.hasEscaped = false; S.savedAt = 0; S.dnaPity = 0;
  S.actionCooldown = 0; S.airCooldown = 0; S.attachWait = 0; S.rubEvent = null; S.rubCount = 0; S.noDnaWarnAt = -99;
  S.cure = 0; S.cureStage = 0; S.curePhase = 'none'; S.medicsPool = MEDIC_POOL0; S.teleportCooldown = 0; S.speed = 1;
  S.countryInf = {}; S.visited = {}; S.curCountry = null; S.curCountryId = null; S.curOcean = false; S.lastCountryId = null;
  S.endless = false; S.indoors = null; S.wave = 1; S.lastCureToast = -99;
  resetFeatureState(); resetFreeState();
  S.player = { x: SPAWN_X, y: Math.max(terrainHeight(SPAWN_X, SPAWN_Z) + 2.6, 1.5), z: SPAWN_Z }; S.seedId++;
  W.vel = { x: 0, y: 0, z: 0 }; W.moving = false; W.sprintActive = false;
  W.hurtFlash = 0; W.healFlash = 0; W.droneKill = false; W.lastZombieToastAt = -99; W.lastBirdToastAt = -99; W.lastMoteToast = -99;
  W.attachNextEvent = 2.5; W.lastWaitToast = -99; W.lastAirMiss = -99;
  W.lastMedicToast = -99; W.lastCureHumanToast = -99; W.lastHideToast = -99; W.lastFledToast = -99; W.lastDoorToast = -99; W.lastOceanToast = -99;
}
function showGameUI() {
  if (dom.screenStart) dom.screenStart.classList.remove('active');
  if (dom.hud) dom.hud.classList.remove('hidden');
  UI.lastActionKey = ''; UI.lastGuide = '';
}
function newGame(mode) {
  hideAllOverlays();
  releaseInputs();
  const seed = ((Math.floor(Math.random() * 0x7fffffff) ^ (Date.now() & 0x7fffffff)) | 0);
  const endless = mode === 'endless';
  const realMode = endless ? 'free' : (mode === 'parasitic' ? 'parasitic' : 'free');
  resetStateForRun(realMode, seed);
  S.endless = endless;
  resetWorldData();
  loadAreaNow(S.player.x, S.player.z, 2);
  refreshChunks(S.player.x, S.player.z, true);
  processChunkQueue(8);
  W.camSnap = true; W.camHit = 1;
  S.screen = 'playing'; S.paused = false;
  showGameUI();
  refreshPlayerVisualState();
  updateSaveLine();
  uiAccum = 1; saveAccum = 0; trailAccum = 0; lastTime = performance.now();
  // 开场特效与引导
  spawnRing(S.player.x, Math.max(terrainHeight(S.player.x, S.player.z) + 0.4, 0.4), S.player.z, mode === 'parasitic' ? '#ff6b9a' : '#ffb24d', 7, 0.8);
  burstSparks(S.player.x, S.player.y, S.player.z, mode === 'parasitic' ? '#ff8ab5' : '#ffb24d', 20, 4.5, 0.8, -0.3);
  if (endless) {
    showBanner('♾️ 无尽模式 · 警报 Lv.1', '不设通关结算：人类会研究解药、居民会逃跑，警报越升越高——活多久、感染多少就是分数', 'info', 5000);
  } else if (realMode === 'parasitic') {
    showBanner('🦠 寄生型 · 找到第一个宿主', '靠近蓝色人类按 E 蹭到手上（被触摸）→ 等宿主揉眼时再按 E 侵入', 'info', 4600);
  } else {
    showBanner('🌫️ 自由型 · 主动出击', '靠近蓝色人类按 E 接触感染；你更耐晒、夜间恢复更快', 'info', 4200);
  }
  saveGame();
  refreshStartUI();
  updateHUD(true);
  if (dom.btnHelp) dom.btnHelp.blur();
}
function gotoStart() {
  hideAllOverlays();
  releaseInputs();
  enterAttract();
  S.screen = 'start'; S.paused = false; S.mode = null;
  if (dom.hud) dom.hud.classList.add('hidden');
  if (dom.screenStart) dom.screenStart.classList.add('active');
  UI.selMode = UI.selMode || 'parasitic';
  refreshStartUI();
  lastTime = performance.now();
}
function loadGame() {
  const sv = readSave();
  if (!sv) { refreshStartUI(); return false; }
  hideAllOverlays();
  releaseInputs();
  // 先恢复进化，再计算活性上限
  S.evolutions = {};
  if (sv.evolutions && typeof sv.evolutions === 'object') {
    for (const id in UPGRADE_MAP) {
      const lv = parseInt(sv.evolutions[id], 10);
      if (lv > 0) S.evolutions[id] = clamp(lv, 0, UPGRADE_MAP[id].max);
    }
  }
  // v2.1：特征 / 发现状态恢复（旧存档没有这些字段 → 全部未解锁、未发现；horde>0 或已有丧尸则视为已解锁丧尸化）
  S.features = (sv.features && typeof sv.features === 'object') ? Object.assign({}, sv.features) : {};
  S.virusDiscovered = !!sv.virusDiscovered;
  S.researchUnlocked = !!sv.researchUnlocked && S.virusDiscovered;
  S.discoveredAt = (typeof sv.discoveredAt === 'number') ? sv.discoveredAt : null;
  S.discoveredBy = sv.discoveredBy || '';
  // v2.4：恢复手动症状节点（旧档没有 symptoms 字段 → 全部未解锁）
  S.symptoms = emptySymptoms();
  if (sv.symptoms && typeof sv.symptoms === 'object') { for (let i = 0; i < SYMPTOM_IDS.length; i++) S.symptoms[SYMPTOM_IDS[i]] = !!sv.symptoms[SYMPTOM_IDS[i]]; }
  // v2.2：自由模式配置恢复（控制绑定的人类实体读档后重新就近绑定，不复制实体）
  S.gameMode = sv.gameMode === 'free' ? 'free' : 'standard';
  S.playerControl = 'parasite'; S.playerView = 'parasite';
  S.freeCfg = Object.assign(FREE_CFG0(), (sv.freeCfg && typeof sv.freeCfg === 'object') ? sv.freeCfg : {});
  UI.freePaused = false; UI.freeOpen = false;
  S.mode = sv.mode; S.seed = sv.seed | 0; S.time = Math.max(0, +sv.time || 0);
  S.dayTime = ((+sv.dayTime || 0.36) % 1 + 1) % 1;
  S.activity = clamp(+sv.activity || 50, 1, maxActivity());
  S.energy = Math.max(0, sv.energy | 0); S.exposure = clamp(+sv.exposure || 0, 0, 100); S.exposureDelay = 0;
  S.infectedTotal = Math.max(0, sv.infectedTotal | 0); S.zombiesTotal = Math.max(0, sv.zombiesTotal | 0);
  S.stats = makeStats();
  if (sv.stats && typeof sv.stats === 'object') {
    for (const k in S.stats) {
      if (k === 'routes') { for (const r in S.stats.routes) if (sv.stats.routes && typeof sv.stats.routes[r] === 'number') S.stats.routes[r] = sv.stats.routes[r]; }
      else if (typeof sv.stats[k] === 'number') S.stats[k] = sv.stats[k];
      else if (k === 'escapedAt' && sv.stats[k] !== null && sv.stats[k] !== undefined) S.stats.escapedAt = +sv.stats[k];
    }
  }
  S.chunkMem = (sv.chunkMem && typeof sv.chunkMem === 'object') ? sv.chunkMem : {};
  S.hasEscaped = !!sv.hasEscaped;
  S.endless = !!sv.endless;
  // v2.1：未发现病毒 → 解药进度强制归零；已发现才恢复存档进度
  S.cure = S.virusDiscovered ? clamp(+sv.cure || 0, 0, 100) : 0;
  S.cureStage = S.cure >= 75 ? 3 : S.cure >= 50 ? 2 : S.cure >= 25 ? 1 : 0;
  S.curePhase = curePhaseOf(S.cure, S.virusDiscovered, S.researchUnlocked);
  if (S.zombiesTotal > 0) { if (!S.features) S.features = {}; S.features.zombieForm = true; }   // 旧档已有丧尸 → 已解锁丧尸化
  syncFeaturesFromEvolutions();
  S.medicsPool = Math.max(4, typeof sv.medicsPool === 'number' ? sv.medicsPool : MEDIC_POOL0);
  S.teleportCooldown = Math.max(0, +sv.teleportCooldown || 0);
  S.speed = (+sv.speed === 0.25 || +sv.speed === 2) ? +sv.speed : 1;
  S.countryInf = (sv.countryInf && typeof sv.countryInf === 'object') ? sv.countryInf : {};
  S.visited = (sv.visited && typeof sv.visited === 'object') ? sv.visited : {};
  S.curCountry = sv.curCountry || null; S.curCountryId = sv.curCountryId || null; S.curOcean = !!sv.curOcean;
  S.lastCountryId = sv.lastCountryId || S.curCountryId || null;
  S.indoors = null;
  S.droneCooldown = Math.max(0, +sv.droneCooldown || 0);
  S.actionCooldown = 0; S.airCooldown = 0; S.attachWait = 0; S.rubEvent = null; S.rubCount = 0;
  const px = +sv.player[0], py = +sv.player[1], pz = +sv.player[2];
  S.player = { x: Number.isFinite(px) ? px : SPAWN_X, y: Number.isFinite(py) ? py : 6, z: Number.isFinite(pz) ? pz : SPAWN_Z };
  if (S.player.y < Math.max(terrainHeight(S.player.x, S.player.z) + 0.8, 0.3)) S.player.y = Math.max(terrainHeight(S.player.x, S.player.z) + 2.4, 1.2);
  S.camYaw = Number.isFinite(+sv.camYaw) ? +sv.camYaw : 0;
  S.camPitch = clamp(Number.isFinite(+sv.camPitch) ? +sv.camPitch : 0.34, -0.72, 1.35);
  S.camDist = clamp(Number.isFinite(+sv.camDist) ? +sv.camDist : 12.5, 6, 26);
  S.savedAt = +sv.savedAt || Date.now();
  S.seedId++;
  W.vel = { x: 0, y: 0, z: 0 }; W.moving = false; W.sprintActive = false;
  W.hurtFlash = 0; W.healFlash = 0; W.droneKill = false;
  W.lastZombieToastAt = -99; W.lastBirdToastAt = -99; W.lastMoteToast = -99; W.lastWaitToast = -99; W.lastAirMiss = -99;
  S.sporeState = sv.mode === 'parasitic' ? (sv.sporeState === 'attached' ? 'attached' : sv.sporeState === 'invaded' ? 'invaded' : 'seeking') : 'invaded';

  resetWorldData();
  loadAreaNow(S.player.x, S.player.z, 2);
  refreshChunks(S.player.x, S.player.z, true);
  processChunkQueue(8);
  W.camSnap = true; W.camHit = 1;

  // 恢复“附着宿主”状态：找存档位置附近最近的未感染者重新附身
  if (sv.mode === 'parasitic' && S.sporeState === 'attached') {
    let host = null;
    const ap = Array.isArray(sv.attachedPos) ? sv.attachedPos : [S.player.x, S.player.z];
    let best = 90;
    for (const h of W.humans) {
      if (h.state !== 'sus') continue;
      const d = dist2D(h.x, h.z, +ap[0], +ap[1]);
      if (d < best) { best = d; host = h; }
    }
    if (host) {
      W.attachHost = host; host.attached = true; host.attachX = host.x; host.attachZ = host.z; host.tx = host.x; host.tz = host.z;
      W.attachNextEvent = rand(2.0, 3.0) * rubIntervalMult();
    } else {
      S.sporeState = 'seeking';
      S.player.y = Math.max(terrainHeight(S.player.x, S.player.z) + 2.2, 1.2);
      W.attachHost = null;
    }
  }
  S.screen = 'playing'; S.paused = false;
  showGameUI();
  refreshPlayerVisualState();
  // v2.2：自由模式视角/控制恢复（绑定最近人类，不新建实体）
  if (S.gameMode === 'free') {
    if (sv.playerControl === 'human') setControl('human');
    if (sv.playerView === 'human') { S.playerView = 'human'; W.camSnap = true; }
    renderFreePanel();
  }
  updateSaveLine();
  uiAccum = 1; saveAccum = 0; trailAccum = 0; lastTime = performance.now();
  refreshStartUI();
  updateHUD(true);
  toast('💾 已读取本地存档 · 继续扩散', 'gold');
  if (S.hasEscaped) toast('🚀 已逃逸存档 · 当前为无尽模式', 'cyan');
  if (S.endless) toast('♾ 无尽模式 · 警报 Lv.' + endlessWave(), 'cyan');
  return true;
}

/* =========================================================================
 * 输入
 * ========================================================================= */
function bindEvents() {
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', releaseInputs);
  window.addEventListener('pagehide', () => { if (S.screen === 'playing') saveGame(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.screen === 'playing' && !S.paused) saveGame(); });

  // 画布：拖动视角 / 双指缩放
  const cv = $('game');
  cv.addEventListener('pointerdown', (e) => {
    if (S.screen !== 'playing' || S.paused || UI.endOpen) return;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    drag.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (drag.pointers.size === 1) { drag.lastX = e.clientX; drag.lastY = e.clientY; cv.classList.add('dragging'); }
    else if (drag.pointers.size === 2) {
      const pts = Array.from(drag.pointers.values());
      drag.pinchD = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      drag.pinchCam = S.camDist;
      cv.classList.remove('dragging');
    }
  });
  cv.addEventListener('pointermove', (e) => {
    const p = drag.pointers.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (drag.pointers.size === 1) {
      const dx = e.clientX - drag.lastX, dy = e.clientY - drag.lastY;
      drag.lastX = e.clientX; drag.lastY = e.clientY;
      S.camYaw -= dx * 0.0042;
      S.camPitch = clamp(S.camPitch + dy * 0.0036, -0.72, 1.35);
    } else if (drag.pointers.size === 2 && drag.pinchD > 0) {
      const pts = Array.from(drag.pointers.values());
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (d > 12) S.camDist = clamp(drag.pinchCam * drag.pinchD / d, 6, 26);
    }
  });
  const endPtr = (e) => {
    if (!drag.pointers.has(e.pointerId)) return;
    drag.pointers.delete(e.pointerId);
    if (drag.pointers.size === 0) { cv.classList.remove('dragging'); drag.pinchD = 0; }
    else if (drag.pointers.size === 1) {
      const p = Array.from(drag.pointers.values())[0];
      drag.lastX = p.x; drag.lastY = p.y; drag.pinchD = 0; cv.classList.add('dragging');
    }
  };
  cv.addEventListener('pointerup', endPtr);
  cv.addEventListener('pointercancel', endPtr);
  cv.addEventListener('lostpointercapture', endPtr);
  cv.addEventListener('wheel', (e) => {
    if (S.screen !== 'playing' || S.paused) return;
    e.preventDefault();
    S.camDist = clamp(S.camDist + e.deltaY * 0.012, 6, 26);
  }, { passive: false });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());

  // 摇杆
  const jb = dom.joyBase;
  if (jb) {
    jb.addEventListener('pointerdown', (e) => {
      if (S.screen !== 'playing' || S.paused) return;
      e.preventDefault();
      input.joyId = e.pointerId;
      try { jb.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      jb.classList.add('active');
      joyUpdate(e);
    });
    jb.addEventListener('pointermove', (e) => {
      if (e.pointerId !== input.joyId) return;
      e.preventDefault();
      joyUpdate(e);
    });
    const jEnd = (e) => {
      if (e.pointerId !== input.joyId) return;
      input.joyId = null; input.joyX = 0; input.joyY = 0; input.joySprint = false;
      jb.classList.remove('active');
      if (dom.joyKnob) dom.joyKnob.style.transform = 'translate(-50%,-50%)';
    };
    jb.addEventListener('pointerup', jEnd);
    jb.addEventListener('pointercancel', jEnd);
    jb.addEventListener('lostpointercapture', jEnd);
  }
  bindHold(dom.btnUp, (v) => { input.up = v; });
  bindHold(dom.btnDown, (v) => { input.down = v; });

  // 触屏按钮 / HUD 按钮
  const clickBlur = (el, fn) => {
    if (!el) return;
    el.addEventListener('click', (e) => { fn(e); if (el.blur) el.blur(); });
  };
  clickBlur(dom.btnAct, () => performAction());
  clickBlur(dom.btnAerosol, () => performAerosol());
  clickBlur(dom.btnSympt, () => { if (S.screen === 'playing' && !UI.endOpen && !UI.helpOpen) toggleSymptomPanel(); });
  clickBlur(dom.btnCloseSympt, () => closeSymptomPanel());
  if (dom.symptList) {
    dom.symptList.addEventListener('click', (e) => {
      const b = e.target.closest('[data-symp]');
      if (!b || b.disabled) return;
      buySymptom(b.getAttribute('data-symp'));
    });
  }
  if (dom.symptomPanel) dom.symptomPanel.addEventListener('click', (e) => { if (e.target === dom.symptomPanel) closeSymptomPanel(); });
  clickBlur(dom.btnFree, () => { if (!inFree()) { setGameMode('free'); openFreePanel(); } else toggleFreePanel(); });
  clickBlur(dom.btnCloseFree, () => closeFreePanel());
  if (dom.freeBody) {
    dom.freeBody.addEventListener('click', onFreePanelClick);
    dom.freeBody.addEventListener('input', onFreeBodyInput);
  }
  clickBlur(dom.btnDetach, () => detachHost());
  clickBlur(dom.btnEvolve, () => toggleEvolve());
  clickBlur(dom.btnHelp, () => openHelp());
  clickBlur(dom.btnTeleport, () => doTeleport());
  clickBlur(dom.btnSpeed, () => cycleSpeed());
  clickBlur(dom.btnCloseEvolve, () => closeEvolve());
  clickBlur(dom.btnCloseHelp, () => closeHelp());
  clickBlur(dom.escapeBtn, () => doEscape());
  clickBlur(dom.btnHelpStart, () => openHelp());
  clickBlur(dom.btnStart, () => newGame(UI.selMode));
  clickBlur(dom.btnContinue, () => { if (!dom.btnContinue.disabled) loadGame(); });
  clickBlur(dom.btnLoadSave, () => { closeEnd(); if (!loadGame()) { toast('没有可读取的存档', 'warn'); gotoStart(); } });
  clickBlur(dom.btnContinueEndless, () => continueEndless());
  clickBlur(dom.btnRestart, () => { closeEnd(); gotoStart(); });

  [dom.modeParasitic, dom.modeFree, dom.modeEndless].forEach(card => {
    if (!card) return;
    card.addEventListener('click', () => {
      const m = card.dataset.mode;
      UI.selMode = m === 'free' ? 'free' : m === 'endless' ? 'endless' : 'parasitic';
      refreshStartUI();
    });
  });

  // 进化面板：事件委托
  if (dom.upgradeList) {
    dom.upgradeList.addEventListener('click', (e) => {
      const btn = e.target.closest ? e.target.closest('[data-buy]') : null;
      if (!btn || btn.disabled) return;
      buyUpgrade(btn.dataset.buy);
    });
  }
  // 点击弹层背景关闭（仅进化/帮助）
  if (dom.evolvePanel) dom.evolvePanel.addEventListener('click', (e) => { if (e.target === dom.evolvePanel) closeEvolve(); });
  if (dom.helpModal) dom.helpModal.addEventListener('click', (e) => { if (e.target === dom.helpModal) closeHelp(); });
}
function joyUpdate(e) {
  const jb = dom.joyBase;
  const r = jb.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = e.clientX - cx, dy = e.clientY - cy;
  const max = r.width * 0.33, d = Math.hypot(dx, dy);
  if (d > max) { dx = dx / d * max; dy = dy / d * max; }
  input.joyX = dx / max; input.joyY = -dy / max;
  input.joySprint = Math.hypot(input.joyX, input.joyY) > 0.9;
  if (dom.joyKnob) dom.joyKnob.style.transform = 'translate(calc(-50% + ' + dx.toFixed(1) + 'px), calc(-50% + ' + dy.toFixed(1) + 'px))';
}
function bindHold(el, cb) {
  if (!el) return;
  let pid = null;
  el.addEventListener('pointerdown', (e) => {
    if (S.screen !== 'playing' || S.paused) return;
    e.preventDefault();
    pid = e.pointerId;
    try { el.setPointerCapture(pid); } catch (err) { /* ignore */ }
    el.classList.add('held'); cb(true);
  });
  const end = (e) => {
    if (pid === null || e.pointerId !== pid) return;
    pid = null; el.classList.remove('held'); cb(false);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
}
function onKeyDown(e) {
  const c = e.code;
  if (c === 'Space' || c === 'ArrowUp' || c === 'ArrowDown' || c === 'ArrowLeft' || c === 'ArrowRight' || c === 'Tab') e.preventDefault();
  if (e.repeat) { keys[c] = true; return; }
  keys[c] = true;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;   // 面板输入框不触发热键
  if (c === 'Escape') {
    if (UI.freeOpen) { closeFreePanel(); return; }
    if (UI.symptOpen) { closeSymptomPanel(); return; }
    if (UI.helpOpen) { closeHelp(); return; }
    if (UI.evolveOpen) { closeEvolve(); return; }
    return;
  }
  // v2.2 自由模式热键：P 面板 / Y 模式切换 / G 控制对象 / V 视角
  if (c === 'KeyU') { if (S.screen === 'playing' && !UI.endOpen && !UI.helpOpen) toggleSymptomPanel(); return; }
  if (c === 'KeyP') { if (S.screen === 'playing' && !UI.endOpen && !UI.helpOpen) toggleFreePanel(); return; }
  if (c === 'KeyY') { if (S.screen === 'playing' && !UI.endOpen) toggleFreeMode(); return; }
  if (c === 'KeyG') { if (S.screen === 'playing' && !S.paused && !UI.endOpen) cycleControl(); return; }
  if (c === 'KeyV') { if (S.screen === 'playing' && !UI.endOpen) toggleView(); return; }
  if (c === 'Tab' || c === 'KeyB') {
    if (S.screen === 'playing' && !UI.endOpen && !UI.helpOpen) {
      if (inFree() && S.playerControl !== 'parasite') {
        if (S.time - (W.lastFreeToast || -99) > 1.5) { W.lastFreeToast = S.time; toast('🧬 当前没有控制病毒本体：进化面板不可用（G 切回病毒）', 'warn'); }
        return;
      }
      toggleEvolve();
    }
    return;
  }
  if (S.screen !== 'playing' || S.paused || UI.endOpen) return;
  // v2.2 输入隔离：E/R/F/T 只作用于当前受控实体
  if (c === 'KeyE') performAction();
  else if (c === 'KeyR') performAerosol();
  else if (c === 'KeyF') { if (!inFree() || S.playerControl === 'parasite') detachHost(); }
  else if (c === 'KeyT') { if (inFree() && S.playerControl !== 'parasite') { if (S.time - (W.lastFreeToast || -99) > 1.5) { W.lastFreeToast = S.time; toast('⚡ 只有控制病毒本体时才能瞬移（G 切回病毒）', 'warn'); } } else doTeleport(); }
  else if (c === 'KeyX') cycleSpeed();
}

/* =========================================================================
 * 游戏流程：新开、结束
 * ========================================================================= */
function refreshPlayerVisualState() {
  if (S.mode === 'parasitic' && S.sporeState !== 'invaded') setPlayerVisualColors('#ff4d8d', '#ffc0d2');
  else if (S.mode === 'free') setPlayerVisualColors('#ff8f3d', '#b9ff5c');
  else setPlayerVisualColors('#9dff3a', '#ff4d8d');
}
/* =========================================================================
 * v2.2 自由模式（沙盒 / 双视角控制）
 * gameMode: 'standard' | 'free'（菜单/按钮切换，不重置世界状态）
 * playerControl: 'human' | 'parasite' | 'none'   —— 手动输入只作用于受控实体，另一方交 AI
 * playerView: 'human' | 'parasite'               —— 相机目标同步切换
 * ========================================================================= */
function inFree() { return S.gameMode === 'free'; }
function freeCfg() { if (!S.freeCfg) S.freeCfg = FREE_CFG0(); return S.freeCfg; }
function activeCtlHuman() {
  const h = W.ctlHuman;
  if (!h || !h.alive) return null;
  if (!h.chunk || !W.chunks.has(h.chunk.key)) return null;
  return h;
}
function nearestHumanTo(x, z, range, filter) {
  let best = null, bd = range * range;
  for (let i = 0; i < W.humans.length; i++) {
    const h = W.humans[i];
    if (!h.alive || h.indoor) continue;
    if (filter && !filter(h)) continue;
    const dx = h.x - x, dz = h.z - z, d2 = dx * dx + dz * dz;
    if (d2 < bd) { bd = d2; best = h; }
  }
  return best;
}
function nearestToList(h0, range, filter) {
  let best = null, bd = range * range;
  for (let i = 0; i < W.humans.length; i++) {
    const h = W.humans[i];
    if (!h.alive || h.indoor || h === h0) continue;
    if (filter && !filter(h)) continue;
    const dx = h.x - h0.x, dz = h.z - h0.z, d2 = dx * dx + dz * dz;
    if (d2 < bd) { bd = d2; best = h; }
  }
  return best;
}
function camAnchorPos() {
  if (inFree() && S.playerView === 'human') {
    const h = activeCtlHuman() || nearestHumanTo(S.player.x, S.player.z, 1e9, null);
    if (h) return { x: h.x, y: h.y + 1.25, z: h.z, h: h };
  }
  return { x: S.player.x, y: S.player.y + 1.25, z: S.player.z, h: null };
}
function releaseCtlHuman() {
  const h = W.ctlHuman;
  if (h) {
    // 交还 AI：只复位状态机字段，不复制也不删除实体
    h.ctl = false;
    h.tx = h.x; h.tz = h.z; h.target = null; h.retarget = 0.15; h.wanderTimer = rand(0.1, 0.5);
    h.flee = false; h.fleeT = 0; h.threatT = rand(0, 0.4); h.medT = 0.2; h.medTarget = null;
  }
  W.ctlHuman = null;
}
function setGameMode(mode) {
  mode = mode === 'free' ? 'free' : 'standard';
  if (S.gameMode === mode) { renderFreePanel(); updateHUD(true); return S.gameMode; }
  S.gameMode = mode;
  // 切换模式不重置世界：只改控制/规则状态
  if (mode === 'standard') {
    releaseCtlHuman();
    S.playerControl = 'parasite'; S.playerView = 'parasite';
    S.freeCfg = FREE_CFG0(); UI.freePaused = false;
    toast('🛠 已退出自由模式：回到标准规则（世界状态保持不变）', '');
  } else {
    S.playerControl = 'parasite'; S.playerView = 'parasite';
    toast('🛠 自由模式已开启：P 面板 · G 切控制对象 · V 切视角（世界不重置，规则默认照常生效）', 'gold');
  }
  UI.freeOpen = false; if (dom.freePanel) dom.freePanel.classList.add('hidden');
  UI.lastActionKey = ''; UI.lastGuide = '';
  W.camSnap = true;
  refreshPlayerVisualState();
  renderFreePanel(); updateHUD(true);
  return S.gameMode;
}
function toggleFreeMode() { return setGameMode(inFree() ? 'standard' : 'free'); }
function setControl(ctl) {
  if (ctl !== 'human' && ctl !== 'parasite' && ctl !== 'none') ctl = 'parasite';
  if (!inFree()) {
    if (ctl !== 'parasite') { toast('🛠 只有自由模式才能切换控制对象（按 Y 或点右上「🛠」开启自由模式）', 'warn'); return S.playerControl; }
    return S.playerControl;
  }
  if (ctl === S.playerControl && (ctl !== 'human' || activeCtlHuman())) { renderFreePanel(); return S.playerControl; }
  releaseCtlHuman();
  S.playerControl = ctl;
  if (ctl === 'human') {
    // 绑定一个已存在的人类实体（不复制）：优先离病毒最近、其次全场最近的未感染人类
    let h = nearestHumanTo(S.player.x, S.player.z, 60, o => o.state === 'sus')
      || nearestHumanTo(S.player.x, S.player.z, 1e9, o => o.state === 'sus')
      || nearestHumanTo(S.player.x, S.player.z, 1e9, null);
    if (!h) { S.playerControl = 'none'; toast('👤 没有可用的人类实体：先用面板「生成人类」', 'warn'); }
    else {
      W.ctlHuman = h; h.ctl = true; h.target = null; h.flee = false; h.fleeT = 0; h.tx = h.x; h.tz = h.z;
      S.playerView = 'human'; W.camSnap = true;
      toast('🎮 已接管人类（' + (h.kind === 'medic' ? '医护人员' : h.state === 'exp' ? '感染者' : '居民') + '）：WASD/摇杆移动 · E 检测/交互 · G 换控制 · V 换视角', 'gold');
    }
  } else if (ctl === 'parasite') {
    if (S.playerView === 'human') { S.playerView = 'parasite'; W.camSnap = true; }
    toast('🦠 已切回控制病毒本体（人类交还 AI）', 'gold');
  } else {
    toast('🤖 无控制：病毒与人类都由 AI 接管（自动AI ' + (freeCfg().autoAI ? '开' : '关') + '）', 'gold');
  }
  UI.lastActionKey = ''; UI.lastGuide = '';
  renderFreePanel(); updateHUD(true);
  return S.playerControl;
}
function cycleControl() {
  if (!inFree()) { toast('🛠 先进入自由模式（Y / 右上「🛠」）才能切换控制对象', 'warn'); return S.playerControl; }
  const order = ['parasite', 'human', 'none'];
  return setControl(order[(order.indexOf(S.playerControl) + 1) % order.length]);
}
function setView(v) {
  v = v === 'human' ? 'human' : 'parasite';
  if (v === 'human' && !inFree()) { toast('👁 自由模式下才能切到人类视角（按 Y 开启）', 'warn'); return S.playerView; }
  S.playerView = v; W.camSnap = true; UI.lastActionKey = ''; UI.lastGuide = '';
  renderFreePanel(); updateHUD(true);
  return S.playerView;
}
function toggleView() { return setView(S.playerView === 'human' ? 'parasite' : 'human'); }

/* ---- 受控人类：手动移动（AI 分支被跳过，状态机照常推进）---- */
function applyHumanCtl(h, dt) {
  let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + input.joyY;
  let r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + input.joyX;
  const mag = Math.hypot(f, r);
  if (mag > 1) { f /= mag; r /= mag; }
  const yaw = S.camYaw;
  const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw), rgtX = Math.cos(yaw), rgtZ = -Math.sin(yaw);
  const sprint = (keys.ShiftLeft || keys.ShiftRight || input.joySprint) && mag > 0.15;
  if (mag > 0.08) {
    const speed = sprint ? 6.6 : 4.0;
    const mx = fwdX * f + rgtX * r, mz = fwdZ * f + rgtZ * r, ml = Math.hypot(mx, mz) || 1;
    const nx = h.x + mx / ml * speed * dt, nz = h.z + mz / ml * speed * dt;
    tryMoveEntity(h, nx, h.z, 0.3);
    tryMoveEntity(h, h.x, nz, 0.3);
    h.yaw = angleLerp(h.yaw, Math.atan2(mx, mz), 1 - Math.exp(-dt * 10));
    h.phase += speed * dt * 2.6;
  }
  h.y = terrainHeight(h.x, h.z);
  h.tx = h.x; h.tz = h.z;   // 防止 AI 游荡目标把人拉走
}

/* ---- 未受控的病毒：AI 接管（自动飞向最近未感染者、接触感染、人群多时放气溶胶）---- */
function moveVirusToward(tx, ty, tz, speed, dt) {
  const P = S.player;
  const dx = tx - P.x, dz = tz - P.z, d = Math.hypot(dx, dz) || 1;
  const step = Math.min(speed * dt, Math.max(0, d - 0.05));
  const nx = P.x + dx / d * step, nz = P.z + dz / d * step;
  if (!playerBlockedAt(nx, P.z, P.y)) P.x = nx;
  if (!playerBlockedAt(P.x, nz, P.y)) P.z = nz;
  const wantY = Math.max(ty, terrainHeight(P.x, P.z) + 1.4, WATER_LEVEL + 0.3);
  P.y = roofClampY(P.x, P.z, P.y, lerp(P.y, wantY, 1 - Math.exp(-dt * 3.5)));
  W.vel.x = dx / d * speed; W.vel.z = dz / d * speed; W.moving = step > 0.001; W.sprintActive = false;
  if (!Number.isFinite(P.x) || !Number.isFinite(P.y) || !Number.isFinite(P.z)) { P.x = SPAWN_X; P.z = SPAWN_Z; P.y = Math.max(terrainHeight(SPAWN_X, SPAWN_Z) + 2.6, 1.5); }
  return d;
}
function updateVirusAI(dt) {
  const P = S.player;
  if (S.mode === 'parasitic' && S.sporeState === 'attached') { updateAttachment(dt); return; }
  if (!freeCfg().autoAI) {
    // 自动 AI 关闭：未受控的病毒原地悬浮（不吃输入）
    const gh = Math.max(terrainHeight(P.x, P.z) + 1.4, WATER_LEVEL + 0.3);
    if (P.y < gh) P.y = Math.min(gh, P.y + (gh - P.y) * Math.min(1, dt * 8) + 0.02);
    W.vel.x = W.vel.y = W.vel.z = 0; W.moving = false; W.sprintActive = false;
    return;
  }
  const tgt = nearestHumanTo(P.x, P.z, 110, o => o.state === 'sus');
  if (tgt) {
    const d = moveVirusToward(tgt.x, tgt.y + 1.2, tgt.z, 9.5, dt);
    if (S.actionCooldown <= 0) {
      const ctx = getContext();
      if (ctx.enabled && (ctx.type === 'touch' || ctx.type === 'attach' || ctx.type === 'invade')) triggerAction();
    }
  } else {
    W.aiAng = (W.aiAng || 0) + dt * 0.35;
    moveVirusToward(P.x + Math.cos(W.aiAng) * 8, terrainHeight(P.x, P.z) + 4, P.z + Math.sin(W.aiAng) * 8, 5.5, dt);
  }
  if (up('air') > 0 && S.airCooldown <= 0 && S.energy >= airCost()) {
    let cnt = 0; const R = airRadius(), R2 = R * R;
    for (let i = 0; i < W.humans.length && cnt < 2; i++) {
      const h = W.humans[i];
      if (h.alive && h.state === 'sus' && !h.indoor) { const dx = h.x - P.x, dz = h.z - P.z; if (dx * dx + dz * dz <= R2) cnt++; }
    }
    if (cnt >= 2) tryAerosol();
  }
}

/* ---- 游离寄生孢子单位（沙盒生成，可自动寻找并感染人类）---- */
function spawnSpore(x, z) {
  if (W.spores.length >= 16) { toast('🦠 寄生孢子已达上限 16（先删除一些）', 'warn'); return null; }
  const a = camAnchorPos();
  const px = (x === undefined) ? a.x + rand(-6, 6) : x, pz = (z === undefined) ? a.z + rand(-6, 6) : z;
  const py = Math.max(terrainHeight(px, pz) + 2.2, 1.2);
  const spr = makeSporeSprite(); spr.position.set(px, py, pz);
  if (scene) scene.add(spr);
  const sp = { x: px, y: py, z: pz, life: 26, sprite: spr, t: rand(0, 6) };
  W.spores.push(sp);
  return sp;
}
function removeSpore(i) {
  const sp = W.spores[i]; if (!sp) return;
  if (sp.sprite && sp.sprite.parent) scene.remove(sp.sprite);
  W.spores.splice(i, 1);
}
function clearAllSpores() { while (W.spores.length) removeSpore(W.spores.length - 1); }
function updateSpores(dt) {
  for (let i = W.spores.length - 1; i >= 0; i--) {
    const sp = W.spores[i];
    sp.life -= dt; sp.t += dt;
    if (sp.life <= 0) { removeSpore(i); continue; }
    let tgt = null, bd = 48 * 48;
    for (let j = 0; j < W.humans.length; j++) {
      const h = W.humans[j];
      if (!h.alive || h.indoor || h.state !== 'sus') continue;
      const dx = h.x - sp.x, dz = h.z - sp.z, d2 = dx * dx + dz * dz;
      if (d2 < bd) { bd = d2; tgt = h; }
    }
    if (tgt) {
      const dx = tgt.x - sp.x, dz = tgt.z - sp.z, dy = (tgt.y + 1.1) - sp.y;
      const d = Math.hypot(dx, dz, dy) || 1;
      if (d < 1.5) {
        if (exposeHuman(tgt, 'spore')) { burstSparks(tgt.x, tgt.y + 1.2, tgt.z, '#b9ff5c', 8, 2.2, 0.5, 0); removeSpore(i); continue; }
      } else {
        const step = Math.min(d, 6.5 * dt);
        sp.x += dx / d * step; sp.y += dy / d * step; sp.z += dz / d * step;
      }
    } else {
      sp.y = lerp(sp.y, Math.max(terrainHeight(sp.x, sp.z) + 2.2, 1.2), 1 - Math.exp(-dt * 2));
    }
    sp.sprite.position.set(sp.x, sp.y + Math.sin(sp.t * 3) * 0.15, sp.z);
    sp.sprite.material.opacity = 0.65 + Math.sin(sp.t * 5) * 0.25;
  }
}

/* ---- 沙盒实体：生成 / 删除 ---- */
function freeSpawn(kind) {
  const a = camAnchorPos();
  if (kind === 'spore') {
    const sp = spawnSpore(a.x + rand(-5, 5), a.z + rand(-5, 5));
    if (sp) toast('🦠 已生成 1 个寄生孢子：它会自动飞向附近人类并尝试感染', 'gold');
    renderFreePanel(); return sp;
  }
  const ch = W.chunks.get(keyFor(a.x, a.z));
  if (!ch) { toast('⚠ 附近没有已加载区块，无法生成', 'warn'); return null; }
  const state = kind === 'zombie' ? 'zombie' : kind === 'exp' ? 'exp' : 'sus';
  if (state === 'zombie' && !featureUnlocked('zombieForm')) {
    // 规则 5：自由模式默认遵守特征锁定，只有显式打开开关才允许覆盖
    toast('🔒 特征「丧尸化」未解锁：先解锁「尸群本能」，或打开面板里的「无视特征锁定」开关', 'warn');
    return null;
  }
  let px = null, pz = null;
  for (let k = 0; k < 48; k++) {
    const ang = rand(0, 6.283), rad = 2.5 + rand(0, 8);
    const tx = a.x + Math.cos(ang) * rad, tz = a.z + Math.sin(ang) * rad;
    if (keyFor(tx, tz) !== ch.key) continue;
    if (terrainHeight(tx, tz) < 0.2) continue;
    if (pointBlocked(tx, tz, 0.6)) continue;
    px = tx; pz = tz; break;
  }
  if (px === null) { px = clamp(a.x, ch.ox - 26, ch.ox + 26); pz = clamp(a.z, ch.oz - 26, ch.oz + 26); if (terrainHeight(px, pz) < 0.2) { px = ch.ox; pz = ch.oz; } }
  const mem = ensureChunkMem(ch.cx, ch.cz);
  const idx = ch.info.humans.length;
  const hp = { x: +px.toFixed(2), z: +pz.toFixed(2) };
  if (kind === 'medic') hp.kind = 'medic';
  ch.info.humans.push(hp);
  mem.humansTotal = ch.info.humans.filter(o => o && !o.removed).length;
  if (state === 'zombie') mem.zombies = Math.min(mem.humansTotal, (mem.zombies | 0) + 1);
  else if (state === 'exp') mem.exposed = Math.min(mem.humansTotal - (mem.zombies | 0), (mem.exposed | 0) + 1);
  const h = makeHumanInChunk(ch, hp, idx, state, hp.kind || '');
  if (state === 'exp') {
    if (featureUnlocked('zombieForm')) h.timer = rand(4, 7); else { h.timer = 0; h.carrier = true; }
    h.symp = symptomTier();   // v2.4：继承当前手动解锁的症状期
  }
  toast(kind === 'zombie' ? '🧟 已生成 1 名丧尸' : kind === 'exp' ? '🦠 已生成 1 名感染者（暴露者）' : kind === 'medic' ? '🩺 已生成 1 名医护人员' : '👤 已生成 1 名人类', 'gold');
  renderFreePanel();
  return h;
}
function removeHumanEntity(h) {
  if (!h || !h.alive) return false;
  h.alive = false; h.gone = true;
  const ch = h.chunk, mem = ch && ch.mem;
  if (mem) {
    const wasZ = h.state === 'zombie', wasE = h.state === 'exp', wasMed = h.kind === 'medic';
    if (wasZ) mem.zombies = Math.max(0, (mem.zombies | 0) - 1);
    if (wasE) mem.exposed = Math.max(0, (mem.exposed | 0) - 1);
    if (wasMed) mem.medicsDown = (mem.medicsDown | 0) + 1;   // 重建区块后该医护不再出现
    mem.humansTotal = Math.max(0, (mem.humansTotal | 0) - 1);
  }
  if (ch && ch.info && ch.info.humans && typeof h.infoIdx === 'number' && ch.info.humans[h.infoIdx]) ch.info.humans[h.infoIdx].removed = true;
  if (ch && ch.humans) { const i = ch.humans.indexOf(h); if (i >= 0) ch.humans.splice(i, 1); }
  const j = W.humans.indexOf(h); if (j >= 0) W.humans.splice(j, 1);
  if (W.ctlHuman === h) W.ctlHuman = null;
  if (W.attachHost === h) W.attachHost = null;
  return true;
}
function freeDeleteNearest() {
  const a = camAnchorPos();
  let sIdx = -1, sd = 1e9;
  for (let i = 0; i < W.spores.length; i++) { const sp = W.spores[i]; const d = Math.hypot(sp.x - a.x, sp.z - a.z); if (d < sd) { sd = d; sIdx = i; } }
  let bh = null, hd = 1e9;
  for (let i = 0; i < W.humans.length; i++) {
    const h = W.humans[i];
    if (!h.alive || h === W.ctlHuman || h === W.attachHost) continue;
    const d = Math.hypot(h.x - a.x, h.z - a.z);
    if (d < hd) { hd = d; bh = h; }
  }
  if (bh && hd <= sd) {
    const label = bh.state === 'zombie' ? '丧尸' : bh.state === 'exp' ? '感染者' : bh.kind === 'medic' ? '医护人员' : '人类';
    removeHumanEntity(bh);
    toast('🗑 已删除最近的单位：' + label + '（同步区块数据，重载后不会复活）', 'gold');
    renderFreePanel(); return 'human';
  }
  if (sIdx >= 0) { removeSpore(sIdx); toast('🗑 已删除最近的 1 个寄生孢子', 'gold'); renderFreePanel(); return 'spore'; }
  toast('附近没有可删除的单位', ''); return null;
}

/* ---- 沙盒：手动解锁/锁定特征节点 ---- */
function demoteZombies() {
  let n = 0;
  for (const h of W.humans) {
    if (!h.alive || h.state !== 'zombie') continue;
    h.state = 'exp'; h.timer = 0; h.carrier = true; h.target = null; h.cooldown = 0; h.tx = h.x; h.tz = h.z;
    n++;
  }
  for (const ch of W.chunks.values()) {
    const m = ch.mem; if (!m) continue;
    m.exposed = Math.min(m.humansTotal, (m.exposed | 0) + (m.zombies | 0)); m.zombies = 0;
  }
  return n;
}
function setFeatureNode(id, on) {
  if (!FEATURE_INFO[id]) return false;
  on = !!on;
  if (UPGRADE_MAP[id]) {
    S.evolutions[id] = on ? Math.max(1, S.evolutions[id] | 0) : 0;
    S.features[id] = on;
    if (id === 'horde') {
      S.features.zombieForm = on;
      if (!on) { const n = demoteZombies(); if (n) toast('🧟→🦠 丧尸化随「尸群本能」一起锁定：' + n + ' 只丧尸退回暴露者携带状态', 'warn'); }
    }
    if (id === 'membrane') S.activity = Math.min(S.activity, maxActivity());
  } else if (id === 'zombieForm') {
    S.features.zombieForm = on;
    if (!on) { const n = demoteZombies(); if (n) toast('🧟→🦠 丧尸化已锁定：' + n + ' 只丧尸退回暴露者携带状态', 'warn'); }
  } else {
    S.features[id] = on;
  }
  toast('🔧 特征「' + FEATURE_INFO[id].name + '」已' + (on ? '解锁并挂载' : '锁定（效果立即卸载）'), 'gold');
  UI.lastActionKey = ''; UI.lastGuide = '';
  renderFreePanel(); updateHUD(true); saveGame();
  return true;
}

/* ---- 沙盒：发现/研究/进度 状态控制（规则仍以 virusDiscovered → researchUnlocked 为前提）---- */
function setDiscoveryState(disc, research) {
  if (disc) {
    if (!S.virusDiscovered) triggerVirusDiscovery('free-panel');
    S.researchUnlocked = (research !== false);
    if (research !== false) S.features.aerosolShield = true;
  } else {
    S.virusDiscovered = false; S.researchUnlocked = false; S.discoveredAt = null; S.discoveredBy = '';
    S.cure = 0; S.cureStage = 0; S.curePhase = 'none'; S.features.aerosolShield = false;
    toast('🕵 已重置发现状态：virusDiscovered=false · researchUnlocked=false · cureProgress=0', 'warn');
    UI.lastActionKey = ''; UI.lastGuide = '';
  }
  renderFreePanel(); updateHUD(true); saveGame();
  return { discovered: !!S.virusDiscovered, research: !!S.researchUnlocked, cure: S.cure };
}
function setCureProgress(v) {
  S.cure = clamp(+v || 0, 0, 100);
  S.cureStage = S.cure >= 75 ? 3 : S.cure >= 50 ? 2 : S.cure >= 25 ? 1 : 0;
  S.curePhase = curePhaseOf(S.cure, S.virusDiscovered, S.researchUnlocked);
  updateHUD(true);
  return S.cure;
}

/* ---- 沙盒：时间控制 ---- */
function setTimeScale(ts) {
  freeCfg().timeScale = clamp(+ts || 1, 0.1, 4);
  renderFreePanel();
  return freeCfg().timeScale;
}
function toggleFreePause() {
  if (!inFree()) return false;
  UI.freePaused = !UI.freePaused;
  S.paused = UI.freePaused || UI.helpOpen || UI.evolveOpen || UI.symptOpen;
  lastTime = performance.now();
  renderFreePanel(); updateHUD(true);
  return UI.freePaused;
}

/* ---- 输入隔离：当前受控实体的上下文 / 互动 ---- */
function humanContext() {
  const ctx = { type: 'none', label: '互动', prompt: '靠近目标互动', btn: '互动', subBtn: '靠近目标', enabled: false, urgent: false, target: null };
  const h = activeCtlHuman();
  if (!h) { ctx.prompt = '没有可操控的人类（G 切回病毒 / 面板生成人类）'; ctx.btn = '互动'; ctx.subBtn = '无实体'; return ctx; }
  if (h.state === 'zombie') {
    const t = nearestToList(h, 2.2, o => o.state === 'sus');
    if (t) { ctx.type = 'bite'; ctx.target = t; ctx.enabled = true; ctx.label = '撕咬'; ctx.prompt = '按 E 撕咬旁边的人类（接触感染）'; ctx.btn = '撕咬'; ctx.subBtn = '感染'; }
    else { ctx.prompt = '操控丧尸：靠近蓝色人类按 E 撕咬'; ctx.btn = '撕咬'; ctx.subBtn = '靠近人类'; }
    return ctx;
  }
  if (hospitalAt(h.x, h.z)) {
    ctx.type = 'hospital'; ctx.enabled = true; ctx.label = '进医院检测';
    ctx.prompt = '按 E 进医院做检测（区域内有感染者/丧尸 → 触发病毒发现）' + (h.state === 'exp' ? ' · 当前症状：' + symptomName(h.symp | 0) : ''); ctx.btn = '检测'; ctx.subBtn = '进医院';
    return ctx;
  }
  const ab = nearestToList(h, 3.2, o => o.state === 'exp' || o.state === 'zombie');
  if (ab) {
    ctx.type = 'sample'; ctx.target = ab; ctx.enabled = true; ctx.label = '采样检测';
    ctx.prompt = '按 E 对异常者采样检测（会触发病毒发现）'; ctx.btn = '采样'; ctx.subBtn = '检测异常';
    return ctx;
  }
  ctx.prompt = '操控人类：WASD/摇杆移动 · 去医院区域或靠近感染者按 E 检测' + (h.state === 'exp' ? ' · 当前症状：' + symptomName(h.symp | 0) : ''); ctx.btn = '检测'; ctx.subBtn = '找医院/异常者';
  return ctx;
}
function getActiveContext() {
  if (inFree()) {
    if (S.playerControl === 'human') return humanContext();
    if (S.playerControl === 'none') return { type: 'none', label: 'AI 托管', prompt: '当前「无控制」：病毒与人类均由 AI 接管（按 G 切回控制）', btn: '托管', subBtn: 'AI 接管中', enabled: false, urgent: false, target: null };
  }
  return getContext();
}
function hospitalTest(h) {
  const hp = hospitalAt(h.x, h.z);
  if (!hp) return false;
  const zr = hp.zone || 5;
  const x0 = hp.x - hp.w / 2 - zr, x1 = hp.x + hp.w / 2 + zr, z0 = hp.z - hp.d / 2 - zr, z1 = hp.z + hp.d / 2 + zr;
  let found = null;
  for (const ch of W.chunks.values()) {
    const hl = ch.humans;
    for (let i = 0; i < hl.length; i++) {
      const o = hl[i];
      if (!o || !o.alive || o === h || o.indoor) continue;
      if (o.state !== 'exp' && o.state !== 'zombie') continue;
      if (o.x > x0 && o.x < x1 && o.z > z0 && o.z < z1) { found = o; break; }
    }
    if (found) break;
  }
  const P = S.player;
  const virusIn = (P.x > x0 && P.x < x1 && P.z > z0 && P.z < z1 && P.y < hp.y + hp.h + 1.5 && P.y > hp.y - 2);
  if (found || virusIn) {
    spawnRing(hp.x, hp.y + 0.8, hp.z, '#ff5c5c', 12, 1.0);
    if (!S.virusDiscovered) {
      triggerVirusDiscovery('human-test', found ? found.x : hp.x, found ? found.z : hp.z);
      toast('🏥 检测结果：医院区域内发现丧尸病毒！', 'warn');
    } else toast('🏥 检测结果：区域内确有感染者（人类已进入防疫状态）', '');
    return true;
  }
  spawnRing(h.x, h.y + 0.7, h.z, '#7fe8ff', 4.2, 0.6);
  toast('🏥 检测结果：阴性 —— 医院区域里暂时没有感染者/异常，病毒未被发现', '');
  return false;
}
function humanInteract() {
  const h = activeCtlHuman();
  if (!h) { toast('没有可操控的人类（按 G 切回病毒 / 面板生成人类）', 'warn'); return false; }
  if (S.actionCooldown > 0) return false;
  if (h.state === 'zombie') {
    const t = nearestToList(h, 2.2, o => o.state === 'sus');
    if (t) {
      if (exposeHuman(t, 'secondary', { latency: 6.5 * latencyMult() })) {
        h.cooldown = 1.2; S.actionCooldown = 0.35;
        spawnRing(t.x, Math.max(terrainHeight(t.x, t.z) + 0.6, 0.6), t.z, '#8dff3a', 3.0, 0.5);
        return true;
      }
    }
    toast('附近没有可撕咬的未感染者', ''); return false;
  }
  if (hospitalAt(h.x, h.z)) { S.actionCooldown = 0.5; return hospitalTest(h); }
  const ab = nearestToList(h, 3.2, o => o.state === 'exp' || o.state === 'zombie');
  if (ab) {
    S.actionCooldown = 0.6;
    spawnRing(ab.x, ab.y + 0.8, ab.z, '#ffd24a', 3.6, 0.6);
    if (!S.virusDiscovered) {
      triggerVirusDiscovery('human-sample', ab.x, ab.z);
      toast('🧪 采样结果：发现未知丧尸病毒！（virusDiscovered=true）', 'warn');
    } else toast('🧪 采样结果：确认丧尸病毒存在（人类早已发现）', '');
    return true;
  }
  toast('附近没有可交互目标：去医院区域（白墙红十字）或靠近感染者按 E', '');
  return false;
}
function performAction() {
  if (S.screen !== 'playing' || S.paused) return;
  if (inFree() && S.playerControl === 'human') { humanInteract(); return; }
  if (inFree() && S.playerControl === 'none') return;
  triggerAction();
}
function performAerosol() {
  if (inFree() && S.playerControl !== 'parasite') {
    if (S.time - (W.lastFreeToast || -99) > 1.5) { W.lastFreeToast = S.time; toast('☁ 当前没有控制病毒本体：气溶胶只有控制病毒时才能放（G 切回病毒）', 'warn'); }
    return false;
  }
  return tryAerosol();
}

/* ---- 自由模式面板 ---- */
function openFreePanel() {
  if (S.screen !== 'playing' || UI.endOpen) return;
  if (!inFree()) setGameMode('free');
  UI.freeOpen = true;
  if (dom.freePanel) dom.freePanel.classList.remove('hidden');
  renderFreePanel();
}
function closeFreePanel() {
  if (!UI.freeOpen) return;
  UI.freeOpen = false;
  if (dom.freePanel) dom.freePanel.classList.add('hidden');
  saveGame();
}
function toggleFreePanel() { if (UI.freeOpen) closeFreePanel(); else openFreePanel(); }
function ctlName(c) { return c === 'human' ? '人类' : c === 'parasite' ? '病毒' : '无'; }
function renderFreePanel() {
  if (!dom.freeBody) return;
  const f = freeCfg(); const on = inFree();
  const h = activeCtlHuman();
  const activeHumans = W.humans.filter(x => x.alive).length;
  const expN = W.humans.filter(x => x.alive && x.state === 'exp').length;
  const zomN = W.humans.filter(x => x.alive && x.state === 'zombie').length;
  const tsList = [0.25, 0.5, 1, 2, 4];
  const tsBtns = tsList.map(v => `<button class="fp-btn ${Math.abs((f.timeScale || 1) - v) < 0.01 ? 'on' : ''}" data-fa="ts" data-v="${v}">${v}×</button>`).join('');
  const ctlBtn = (v, label) => `<button class="fp-btn ${on && S.playerControl === v ? 'on' : ''}" data-fa="ctl" data-v="${v}" ${on ? '' : 'disabled'}>${label}</button>`;
  const viewBtn = (v, label) => `<button class="fp-btn ${on && S.playerView === v ? 'on' : ''}" data-fa="view" data-v="${v}" ${on ? '' : 'disabled'}>${label}</button>`;
  const featRows = FEATURE_IDS.map(id => {
    const inf = FEATURE_INFO[id];
    const unlocked = featureUnlocked(id);
    const lv = UPGRADE_MAP[id] ? (S.evolutions[id] | 0) : (S.features[id] ? 1 : 0);
    return `<div class="fp-feat ${unlocked ? 'on' : ''}">
      <span class="fp-feat-name">${unlocked ? '🔓' : '🔒'} ${inf.name}${UPGRADE_MAP[id] ? ' <small>Lv.' + lv + '</small>' : ''}</span>
      <span class="fp-feat-btns">
        <button class="fp-mini" data-fa="feat" data-id="${id}" data-on="1" ${unlocked && (!UPGRADE_MAP[id] || lv >= 1) ? 'disabled' : ''}>解锁</button>
        <button class="fp-mini lock" data-fa="feat" data-id="${id}" data-on="0" ${!unlocked && !(UPGRADE_MAP[id] && lv > 0) ? 'disabled' : ''}>锁定</button>
      </span>
    </div>`;
  }).join('');
  const sw = (key, label, fa) => `<button class="fp-sw ${f[key] ? 'on' : ''}" data-fa="${fa}"><i></i><span>${label}</span><b>${f[key] ? '开' : '关'}</b></button>`;
  dom.freeBody.innerHTML = `
    <div class="fp-sec">
      <h4>🧭 模式 ${on ? '<em class="fp-tag on">自由模式 · 沙盒</em>' : '<em class="fp-tag">标准模式</em>'}</h4>
      <p class="fp-note">自由模式只是叠加控制/沙盒能力：切换不重置当前世界；默认仍遵守「特征未解锁不生效」「解药需医院发现后才启动」等规则，只有显式打开对应开关才覆盖。</p>
      <div class="fp-row">
        <button class="fp-btn wide" data-fa="mode">${on ? '⏏ 退出自由模式（回标准）' : '🛠 进入自由模式'}</button>
      </div>
    </div>
    <div class="fp-sec">
      <h4>⏱ 时间控制 <em class="fp-tag">${UI.freePaused ? '已暂停' : '运行中'} · ${f.timeScale || 1}×</em></h4>
      <div class="fp-row">
        <button class="fp-btn wide ${UI.freePaused ? 'on' : ''}" data-fa="pause" ${on ? '' : 'disabled'}>${UI.freePaused ? '▶ 继续' : '⏸ 暂停'}</button>
      </div>
      <div class="fp-row fp-wrap">${tsBtns}</div>
      <p class="fp-note">timeScale 与 ⏩ 倍速相乘；暂停时模拟步冻结，镜头与面板仍可用。</p>
    </div>
    <div class="fp-sec">
      <h4>🎮 控制对象 / 视角 <em class="fp-tag">${on ? ('控制：' + ctlName(S.playerControl) + ' · 视角：' + (S.playerView === 'human' ? '人类' : '病毒')) : '仅自由模式可用'}</em></h4>
      <div class="fp-row fp-wrap">${ctlBtn('parasite', '🦠 控制病毒')}${ctlBtn('human', '🧍 控制人类')}${ctlBtn('none', '🤖 无控制')}</div>
      <div class="fp-row fp-wrap">${viewBtn('parasite', '👁 病毒视角')}${viewBtn('human', '👁 人类视角')}</div>
      <p class="fp-note" id="fpCtlInfo">${on && S.playerControl === 'human' ? (h ? '受控人类：' + (h.kind === 'medic' ? '医护' : h.state === 'exp' ? '感染者' : h.state === 'zombie' ? '丧尸' : '居民') + ' · 位置 X ' + Math.round(h.x) + ' Z ' + Math.round(h.z) : '未绑定到人类实体') : '输入只作用于受控实体，另一方由 AI 接管（自动AI 关则原地待机）。'}</p>
    </div>
    <div class="fp-sec">
      <h4>👥 实体控制 <em class="fp-tag">人类 ${activeHumans} · 感染 ${expN} · 丧尸 ${zomN} · 孢子 ${W.spores.length}</em></h4>
      <div class="fp-row fp-wrap">
        <button class="fp-btn" data-fa="spawn" data-v="human">👤＋ 人类</button>
        <button class="fp-btn" data-fa="spawn" data-v="medic">🩺＋ 医护</button>
        <button class="fp-btn" data-fa="spawn" data-v="exp">🦠＋ 感染者</button>
        <button class="fp-btn" data-fa="spawn" data-v="zombie">🧟＋ 丧尸</button>
        <button class="fp-btn" data-fa="spawn" data-v="spore">🦠＋ 寄生孢子</button>
      </div>
      <div class="fp-row fp-wrap">
        <button class="fp-btn danger" data-fa="del">🗑 删除最近单位</button>
        <button class="fp-btn danger" data-fa="clearspores">🧹 清空孢子</button>
        <button class="fp-btn" data-fa="sympt">🧫 解锁下一期症状（手动）</button>
        <button class="fp-btn danger" data-fa="symptreset">↩ 重置症状</button>
      </div>
      <p class="fp-note">生成会写入区块数据（重载区块也保留）；删除会同步区块数据并从场景移除，不复制实体。</p>
    </div>
    <div class="fp-sec">
      <h4>🧬 进化控制 <em class="fp-tag">手动解锁 / 锁定特征节点</em></h4>
      <div class="fp-feats">${featRows}</div>
    </div>
    <div class="fp-sec">
      <h4>🏥 发现 / 解药 状态 <em class="fp-tag">${S.virusDiscovered ? (S.researchUnlocked ? '已发现 · ' + curePhaseLabel() : '已发现 · 研究已关闭') : '未发现 · 研究关闭'}</em></h4>
      <div class="fp-row fp-wrap">
        <button class="fp-btn" data-fa="disc" ${S.virusDiscovered ? 'disabled' : ''}>🏥 触发发现</button>
        <button class="fp-btn" data-fa="research" data-on="${S.researchUnlocked ? '0' : '1'}" ${S.virusDiscovered ? '' : 'disabled'}>${S.researchUnlocked ? '🔒 关闭研究' : '🔓 解锁研究'}</button>
        <button class="fp-btn danger" data-fa="redisc" ${S.virusDiscovered || S.cure > 0 ? '' : 'disabled'}>🕵 重置发现/进度</button>
      </div>
      <div class="fp-row fp-cure">
        <span>💉 cureProgress</span>
        <input id="fpCureRange" type="range" min="0" max="100" step="1" value="${Math.round(S.cure || 0)}" />
        <input id="fpCureNum" type="number" min="0" max="100" step="1" value="${Math.round(S.cure || 0)}" />
        <b>%</b>
      </div>
      <p class="fp-note">规则：virusDiscovered=true 时 researchUnlocked 才生效；未发现时解药进度不计算、不增长（设为 0 保持未知状态）。</p>
    </div>
    <div class="fp-sec">
      <h4>⚙️ 规则开关 <em class="fp-tag">显式打开才覆盖默认规则</em></h4>
      <div class="fp-row fp-wrap">
        ${sw('god', '🛡 无敌 / 不死亡', 'god')}
        ${sw('infRes', '💰 无限资源', 'infres')}
        ${sw('autoAI', '🤖 自动 AI 接管', 'autai')}
        ${sw('forceRule', '🔓 无视特征锁定', 'force')}
      </div>
      <div class="fp-row fp-wrap"><button class="fp-btn" data-fa="grant">🧬＋100 DNA</button></div>
    </div>`;
}
function updateFreeLive() {
  if (!UI.freeOpen || !dom.freeBody) return;
  // 轻量刷新：只更新会随模拟变化的数字（不重建 HTML，避免打断滑块拖动）
  const h = activeCtlHuman();
  const info = document.getElementById('fpCtlInfo');
  if (info) setText(info, inFree() && S.playerControl === 'human' ? (h ? '受控人类：' + (h.kind === 'medic' ? '医护' : h.state === 'exp' ? '感染者' : h.state === 'zombie' ? '丧尸' : '居民') + ' · 位置 X ' + Math.round(h.x) + ' Z ' + Math.round(h.z) : '未绑定到人类实体') : '输入只作用于受控实体，另一方由 AI 接管（自动AI 关则原地待机）。');
  const tags = dom.freeBody.querySelectorAll('.fp-sec h4 em.fp-tag');
  if (tags.length >= 5) {
    setText(tags[0], inFree() ? '自由模式 · 沙盒' : '标准模式');
    setText(tags[1], (UI.freePaused ? '已暂停' : '运行中') + ' · ' + (freeCfg().timeScale || 1) + '×');
    setText(tags[2], inFree() ? ('控制：' + ctlName(S.playerControl) + ' · 视角：' + (S.playerView === 'human' ? '人类' : '病毒')) : '仅自由模式可用');
    setText(tags[3], '人类 ' + W.humans.filter(x => x.alive).length + ' · 感染 ' + W.humans.filter(x => x.alive && x.state === 'exp').length + ' · 丧尸 ' + W.humans.filter(x => x.alive && x.state === 'zombie').length + ' · 孢子 ' + W.spores.length);
    setText(tags[4], S.virusDiscovered ? (S.researchUnlocked ? '已发现 · ' + curePhaseLabel() : '已发现 · 研究已关闭') : '未发现 · 研究关闭');
  }
  const rng = document.getElementById('fpCureRange');
  if (rng && document.activeElement !== rng) { const v = Math.round(S.cure || 0); if (+rng.value !== v) rng.value = v; }
  const num = document.getElementById('fpCureNum');
  if (num && document.activeElement !== num) { const v = Math.round(S.cure || 0); if (+num.value !== v) num.value = v; }
}
function onFreePanelClick(e) {
  const b = e.target.closest('[data-fa]');
  if (!b || b.disabled) return;
  const fa = b.getAttribute('data-fa');
  if (fa === 'mode') { if (inFree()) setGameMode('standard'); else setGameMode('free'); return; }
  if (!inFree()) return;
  if (fa === 'pause') { toggleFreePause(); return; }
  if (fa === 'ts') { setTimeScale(+b.getAttribute('data-v')); return; }
  if (fa === 'ctl') { setControl(b.getAttribute('data-v')); return; }
  if (fa === 'view') { setView(b.getAttribute('data-v')); return; }
  if (fa === 'spawn') { freeSpawn(b.getAttribute('data-v')); updateHUD(true); return; }
  if (fa === 'del') { freeDeleteNearest(); updateHUD(true); return; }
  if (fa === 'clearspores') { clearAllSpores(); toast('🧹 已清空所有寄生孢子', 'gold'); renderFreePanel(); return; }
  if (fa === 'sympt') { unlockNextSymptomTier(); return; }
  if (fa === 'symptreset') { resetSymptoms(); return; }
  if (fa === 'feat') { setFeatureNode(b.getAttribute('data-id'), b.getAttribute('data-on') === '1'); return; }
  if (fa === 'disc') { setDiscoveryState(true, true); return; }
  if (fa === 'redisc') { setDiscoveryState(false, false); return; }
  if (fa === 'research') { if (S.virusDiscovered) setDiscoveryState(true, b.getAttribute('data-on') === '1'); return; }
  if (fa === 'god') { freeCfg().god = !freeCfg().god; if (freeCfg().god && inFree()) S.activity = Math.max(S.activity, 70); toast('🛡 无敌/不死亡：' + (freeCfg().god ? '开' : '关'), 'gold'); renderFreePanel(); return; }
  if (fa === 'infres') { freeCfg().infRes = !freeCfg().infRes; if (freeCfg().infRes && inFree()) S.energy = Math.max(S.energy, 500); toast('💰 无限资源：' + (freeCfg().infRes ? '开' : '关'), 'gold'); renderFreePanel(); return; }
  if (fa === 'autai') { freeCfg().autoAI = !freeCfg().autoAI; toast('🤖 自动 AI 接管未受控方：' + (freeCfg().autoAI ? '开' : '关'), 'gold'); renderFreePanel(); return; }
  if (fa === 'force') {
    freeCfg().forceRule = !freeCfg().forceRule;
    if (!freeCfg().forceRule) { S.activity = Math.min(S.activity, maxActivity()); if (!S.features.zombieForm) demoteZombies(); }
    toast('🔓 无视特征锁定（强制挂载全部特征）：' + (freeCfg().forceRule ? '开' : '关'), 'gold');
    UI.lastActionKey = ''; UI.lastGuide = ''; renderFreePanel(); updateHUD(true); return;
  }
  if (fa === 'grant') { S.energy += 100; toast('🧬 DNA +100', 'gold'); updateHUD(true); return; }
}
function onFreeBodyInput(e) {
  const t = e.target;
  if (!t || !t.id) return;
  if (t.id === 'fpCureRange' || t.id === 'fpCureNum') {
    setCureProgress(t.value);
    const rng = document.getElementById('fpCureRange'), num = document.getElementById('fpCureNum');
    if (rng && t !== rng) rng.value = t.value;
    if (num && t !== num) num.value = t.value;
  }
}

function endlessWave() { return 1 + Math.floor(S.time / 45) + Math.floor(S.infectedTotal / 25); }
function continueEndless() {
  closeEnd();
  if (S.screen === 'victory' || S.screen === 'dead') S.screen = 'playing';
  S.endless = true; S.paused = false;
  lastTime = performance.now();
  toast('♾ 无尽模式 · 警报 Lv.' + endlessWave() + '：继续扩散，把病毒带向整片无限世界', 'gold');
  saveGame();
}
function closeEnd() {
  UI.endOpen = false;
  if (dom.endModal) dom.endModal.classList.add('hidden');
}
function die(reason) {
  if (S.screen !== 'playing') return;
  // v2.2 自由模式规则开关：无敌/不死亡（显式开启才覆盖）
  if (S.gameMode === 'free' && freeCfg().god) {
    S.activity = Math.max(S.activity, 70); W.droneKill = false;
    if (S.time - (W.lastGodToast || -99) > 3) { W.lastGodToast = S.time; toast('🛡 无敌模式：抵消了一次死亡（活性恢复）', 'gold'); }
    return;
  }
  S.activity = 0; S.screen = 'dead'; S.rubEvent = null;
  if (W.attachHost) { W.attachHost.attached = false; W.attachHost = null; }
  releaseInputs();
  const sv = readSave();
  if (dom.btnLoadSave) dom.btnLoadSave.classList.toggle('hidden', !sv);
  dom.btnContinueEndless.classList.add('hidden');
  dom.endCard.classList.remove('victory'); dom.endCard.classList.add('death');
  if (S.endless) {
    dom.endIco.textContent = '♾️';
    dom.endKicker.textContent = 'ENDLESS RUN OVER';
    dom.endTitle.textContent = '无尽模式 · 病毒失活';
    dom.endSub.textContent = '你在无尽模式里撑了 ' + fmtTime(S.time) + '（警报 Lv.' + endlessWave() + '），最终' + reason + '。读取自动存档可回到几秒前继续。';
  } else {
    dom.endIco.textContent = '💀';
    dom.endKicker.textContent = 'VIRUS TERMINATED';
    dom.endTitle.textContent = '病毒失活';
    dom.endSub.textContent = '你在 ' + fmtTime(S.time) + ' 的传播后失活了：' + reason + '。读取自动存档可回到几秒前继续（不会保存死亡状态）。';
  }
  dom.endStats.innerHTML = buildEndStats(false) + finishEndlessBest();
  UI.endOpen = true;
  dom.endModal.classList.remove('hidden');
  hideBanner();
}
function cureDefeat() {
  if (S.screen !== 'playing') return;
  S.cure = 100; S.curePhase = 'done'; S.cureStage = 3; S.screen = 'dead'; S.rubEvent = null;
  if (W.attachHost) { W.attachHost.attached = false; W.attachHost = null; }
  releaseInputs();
  const sv = readSave();
  if (dom.btnLoadSave) dom.btnLoadSave.classList.toggle('hidden', !sv);
  dom.btnContinueEndless.classList.add('hidden');
  dom.endCard.classList.remove('victory'); dom.endCard.classList.add('death');
  dom.endIco.textContent = '💉';
  dom.endKicker.textContent = 'CURE COMPLETED';
  dom.endTitle.textContent = S.endless ? '无尽模式 · 人类研制出解药' : '人类研制出了解药';
  dom.endSub.textContent = '医护人员完成了「研究阶段」并走完「开发阶段」（临床试验 / 量产），居民接种疫苗获得免疫，病毒被清除（存活 ' + fmtTime(S.time) + '）。下次先感染白大褂红十字的医护人员拖慢研发与开发，或者早点冲破封锁线！读取自动存档可回到几秒前。';
  dom.endStats.innerHTML = buildEndStats(false) + finishEndlessBest();
  UI.endOpen = true;
  dom.endModal.classList.remove('hidden');
  hideBanner();
}
function doEscape() {
  if (S.screen !== 'playing') return;
  if (S.mode === 'parasitic' && S.sporeState === 'attached') { toast('先脱离宿主（F）再冲上高空逃逸', 'warn'); return; }
  if (S.infectedTotal < ESC_INF || S.player.y < ESC_ALT) return;
  const P = S.player;
  burstSparks(P.x, P.y, P.z, '#ffe36a', 44, 10, 1.3, -0.4);
  burstSparks(P.x, P.y, P.z, '#9dff3a', 44, 7.5, 1.4, -0.3);
  spawnRing(P.x, Math.max(P.y - 1.2, 0.4), P.z, '#ffe36a', 42, 1.5);
  spawnRing(P.x, Math.max(P.y - 1.2, 0.4), P.z, '#9dff3a', 26, 1.1);
  if (S.endless) {
    // 无尽模式：破界冲击不发结算，只给奖励并把解药危机甩开（首次）
    if (S.hasEscaped) { toast('已经冲破过封锁线，继续扩散吧', ''); return; }
    S.hasEscaped = true;
    if (S.stats.escapedAt === null || S.stats.escapedAt === undefined) S.stats.escapedAt = S.time;
    S.energy += 15; S.stats.dnaEarned += 15; S.activity = maxActivity();
    pulseEnergy(); saveGame(); updateHUD(true);
    showBanner('🚀 破界冲击成功！+15 DNA', '无尽模式继续：世界警报还会继续升级，解药研发也没停', 'info', 3600);
    return;
  }
  const first = !S.hasEscaped;
  S.hasEscaped = true;
  if (S.stats.escapedAt === null || S.stats.escapedAt === undefined) S.stats.escapedAt = S.time;
  S.activity = maxActivity();
  S.screen = 'victory'; S.paused = false;
  releaseInputs();
  saveGame();
  dom.btnLoadSave.classList.add('hidden');
  dom.btnContinueEndless.classList.remove('hidden');
  dom.endCard.classList.remove('death'); dom.endCard.classList.add('victory');
  dom.endIco.textContent = '🚀';
  dom.endKicker.textContent = first ? 'OUTBREAK ESCAPED' : 'INFINITE OUTBREAK';
  dom.endTitle.textContent = first ? '破界逃逸成功！' : '再次冲破封锁线！';
  dom.endSub.textContent = first
    ? '你冲上 ' + Math.round(P.y) + 'm 高空，带着累计 ' + S.infectedTotal + ' 名感染者的基因库冲破封锁线。这枚丧尸病毒，从此属于无限世界。'
    : '无尽模式仍在继续：封锁线拦不住你，整片无限世界都是你的疫区。';
  dom.endStats.innerHTML = buildEndStats(true);
  UI.endOpen = true;
  dom.endModal.classList.remove('hidden');
  hideBanner();
}
function buildEndStats(victory) {
  const box = (v, l) => '<div class="estat"><b>' + v + '</b><span>' + l + '</span></div>';
  const routes = S.stats.routes;
  let html = '';
  if (victory) {
    html += box(fmtTime(S.time), '通关用时') + box(S.infectedTotal, '累计感染') + box(S.zombiesTotal, '累计丧尸');
    html += box(Math.round(S.stats.maxAlt) + 'm', '最高高度') + box('Lv.' + outbreakLevel(), '暴发等级') + box(totalUpgradeLevels() + '/' + UPGRADES.reduce((a, u) => a + u.max, 0), '已进化等级');
    html += box(S.stats.waters, '污染水源') + box(S.stats.towers, '入侵信号塔') + box(S.stats.animalsInfected, '感染动物');
  } else {
    html += box(fmtTime(S.time), '存活时间') + box(S.infectedTotal, '累计感染') + box(S.zombiesTotal, '累计丧尸');
    html += box(Math.round(S.stats.maxAlt) + 'm', '最高高度') + box('Lv.' + outbreakLevel(), '暴发等级') + box(totalUpgradeLevels(), '已进化等级');
    html += box(S.stats.waters, '污染水源') + box(S.stats.towers, '入侵信号塔') + box(S.stats.animalsInfected, '感染动物');
  }
  html += box(S.stats.countries || 1, '踏足国家') + box(S.stats.fled || 0, '居民逃亡') + box(Math.round(S.cure) + '%', '人类解药');
  let routeHtml = '';
  if (victory) {
    routeHtml = '<div class="end-route">传播贡献：接触 ' + routes.contact + ' · 空气 ' + routes.airborne + ' · 水源 ' + routes.water +
      ' · 动物 ' + routes.animal + ' · 网络 ' + routes.network + ' · 尸群 ' + routes.secondary + '</div>';
  }
  return html + routeHtml;
}

/* =========================================================================
 * 互动上下文 / 行动
 * ========================================================================= */
function animalName(t) { return t === 'bird' ? '飞鸟' : t === 'dog' ? '野狗' : '老鼠'; }
function findNearestHuman(range, state) {
  const P = S.player; let best = null, bd = range;
  for (let i = 0; i < W.humans.length; i++) {
    const h = W.humans[i];
    if (h.state !== state) continue;
    if (h.indoor) {
      // 躲在屋里的人：只有玩家也进到同一栋房子里面才能碰到
      const hs = h.chunk && h.chunk.info && h.chunk.info.houses[h.houseIdx];
      if (!hs || !(P.x > hs.ix0 - 0.3 && P.x < hs.ix1 + 0.3 && P.z > hs.iz0 - 0.3 && P.z < hs.iz1 + 0.3 && P.y < hs.y + hs.h + 0.6)) continue;
    }
    const dx = P.x - h.x, dy = P.y - (h.y + 1.05), dz = P.z - h.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < bd) { bd = d; best = h; }
  }
  return best ? { h: best, d: bd } : null;
}
function nearestSusHuman(x, z, range, maxDy) {
  let best = null, bd = range * range;
  for (let i = 0; i < W.humans.length; i++) {
    const h = W.humans[i];
    if (h.state !== 'sus' || h.indoor) continue;
    const dx = h.x - x, dz = h.z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bd) { bd = d2; best = h; }
  }
  return best;
}
function findNearestAnimal(range) {
  const P = S.player; let best = null, bd = range;
  for (let i = 0; i < W.animals.length; i++) {
    const a = W.animals[i];
    if (a.infected) continue;
    const dx = P.x - a.x, dy = P.y - (a.y + 0.4), dz = P.z - a.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < bd) { bd = d; best = a; }
  }
  return best ? { a: best, d: bd } : null;
}
function findNearestSource(range) {
  const P = S.player; let best = null, bd = range;
  for (let i = 0; i < W.sources.length; i++) {
    const s = W.sources[i];
    if (s.infected) continue;
    const dx = P.x - s.x, dz = P.z - s.z, dy = P.y - s.y;
    if (Math.abs(dy) > 7) continue;
    const d = Math.sqrt(dx * dx + dz * dz + dy * dy * 0.12);
    if (d < bd) { bd = d; best = s; }
  }
  return best ? { s: best, d: bd } : null;
}
function findNearestTower(range) {
  const P = S.player; let best = null, bd = range;
  for (let i = 0; i < W.towers.length; i++) {
    const t = W.towers[i];
    if (t.infected) continue;
    const dx = P.x - t.x, dz = P.z - t.z, dy = P.y - (t.y + 7);
    if (Math.abs(P.y - t.y) > 18) continue;
    const d = Math.sqrt(dx * dx + dz * dz + Math.max(0, Math.abs(dy) - 6) * 0.25);
    if (d < bd) { bd = d; best = t; }
  }
  return best ? { t: best, d: bd } : null;
}

function getContext() {
  const ctx = { type: 'none', label: '互动', prompt: '靠近目标互动', btn: '互动', subBtn: '靠近目标', enabled: false, urgent: false, target: null };
  if (S.mode === 'parasitic' && S.sporeState === 'attached') {
    if (S.rubEvent && S.rubEvent.active) {
      ctx.type = 'invade'; ctx.urgent = true; ctx.enabled = true;
      ctx.label = '趁揉眼侵入！';
      ctx.prompt = '趁现在侵入！（剩余 ' + S.rubEvent.timer.toFixed(1) + 's）';
      ctx.btn = '侵入！'; ctx.subBtn = '剩余 ' + S.rubEvent.timer.toFixed(1) + 's';
    } else {
      ctx.type = 'wait'; ctx.label = '等待时机';
      ctx.prompt = '等待宿主揉眼睛 / 摸口鼻 / 抓挠…';
      ctx.btn = '等待'; ctx.subBtn = '等宿主揉眼';
    }
    return ctx;
  }
  if (S.mode === 'parasitic' && S.sporeState === 'seeking') {
    const r = findNearestHuman(2.9, 'sus');
    if (r) {
      ctx.type = 'attach'; ctx.target = r.h; ctx.enabled = true;
      ctx.label = '蹭到手上（被触摸）'; ctx.prompt = '按 E 蹭到人类手上，被触摸后附着';
      ctx.btn = '附着'; ctx.subBtn = '被触摸';
    } else {
      ctx.type = 'attach'; ctx.label = '蹭到手上'; ctx.prompt = '靠近蓝色人类，按 E 蹭到手上';
      ctx.btn = '附着'; ctx.subBtn = '靠近人类';
    }
    return ctx;
  }
  // 正常传播
  const hr = findNearestHuman(touchRange(), 'sus');
  if (hr) {
    const cost = touchCost(), can = S.energy >= cost, med = hr.h.kind === 'medic';
    ctx.type = 'touch'; ctx.target = hr.h; ctx.enabled = can;
    ctx.label = can ? (med ? '感染医护人员' : '接触感染人类') : 'DNA 不足';
    ctx.prompt = (can ? (med ? '按 E 接触感染医护人员（' + cost + ' DNA · 拖慢解药研发）' : '按 E 接触感染人类（' + cost + ' DNA）') : '感染需要 ' + cost + ' DNA') + ' · ' + hr.d.toFixed(1) + 'm';
    ctx.btn = med ? '感染医护' : '感染'; ctx.subBtn = can ? ('耗 ' + cost + ' DNA') : 'DNA 不足';
    return ctx;
  }
  if (up('animal') > 0) {
    const ar = findNearestAnimal(3.6);
    if (ar) {
      const can = S.energy >= 6;
      ctx.type = 'animal'; ctx.target = ar.a; ctx.enabled = can;
      ctx.label = can ? ('感染动物 · ' + animalName(ar.a.type)) : 'DNA 不足';
      ctx.prompt = can ? ('按 E 感染' + animalName(ar.a.type) + '（6 DNA） · ' + ar.d.toFixed(1) + 'm') : '感染动物需要 6 DNA';
      ctx.btn = '感染动物'; ctx.subBtn = can ? '耗 6 DNA' : 'DNA 不足';
      return ctx;
    }
  }
  if (up('water') > 0) {
    const wr = findNearestSource(4.0);
    if (wr) {
      const can = S.energy >= 8, nm = wr.s.type === 'fountain' ? '喷泉' : '湖泊';
      ctx.type = 'water'; ctx.target = wr.s; ctx.enabled = can;
      ctx.label = can ? ('污染' + nm) : 'DNA 不足';
      ctx.prompt = can ? ('按 E 污染' + nm + '（8 DNA） · ' + wr.d.toFixed(1) + 'm') : ('污染' + nm + '需要 8 DNA');
      ctx.btn = '污染' + nm; ctx.subBtn = can ? '耗 8 DNA' : 'DNA 不足';
      return ctx;
    }
  }
  if (up('net') > 0) {
    const tr = findNearestTower(5.4);
    if (tr) {
      const can = S.energy >= 12;
      ctx.type = 'tower'; ctx.target = tr.t; ctx.enabled = can;
      ctx.label = can ? '入侵信号塔' : 'DNA 不足';
      ctx.prompt = can ? ('按 E 入侵信号塔（12 DNA） · ' + tr.d.toFixed(1) + 'm') : '入侵信号塔需要 12 DNA';
      ctx.btn = '入侵信号塔'; ctx.subBtn = can ? '耗 12 DNA' : 'DNA 不足';
      return ctx;
    }
  }
  if (up('air') > 0) {
    const cost = airCost(), cd = S.airCooldown;
    ctx.type = 'aerosol';
    if (cd > 0) {
      ctx.label = '气溶胶冷却中'; ctx.prompt = '气溶胶冷却中（' + cd.toFixed(1) + 's）';
      ctx.btn = '气溶胶'; ctx.subBtn = cd.toFixed(1) + 's'; return ctx;
    }
    const can = S.energy >= cost;
    ctx.enabled = can;
    ctx.label = can ? '释放气溶胶' : 'DNA 不足';
    ctx.prompt = can ? ('按 R 或 E 释放气溶胶（' + cost + ' DNA · 半径 ' + airRadius() + 'm）') : ('气溶胶需要 ' + cost + ' DNA');
    ctx.btn = '气溶胶'; ctx.subBtn = can ? ('耗 ' + cost + ' DNA') : 'DNA 不足';
    return ctx;
  }
  ctx.prompt = '靠近蓝色人类按 E 接触感染';
  return ctx;
}

function buildGuide(ctx) {
  if (inFree()) {
    if (S.playerControl === 'human') {
      const h = activeCtlHuman();
      if (!h) return '🧍 自由模式 · 没有受控人类（G 切回病毒 / P 面板生成人类）';
      if (h.state === 'zombie') return '🧟 操控丧尸：靠近蓝色人类按 E 撕咬（接触感染）· G 切控制 · V 切视角 · P 面板';
      if (hospitalAt(h.x, h.z)) return '🧍 操控人类 · 已在医院区域：按 E 做检测（区域内有感染者/丧尸 → 病毒被发现、解药研究启动）· G 切控制 · V 切视角';
      return '🧍 操控人类（' + (h.kind === 'medic' ? '医护' : h.state === 'exp' ? '感染者' : '居民') + '）：WASD/摇杆移动 · E 检测（靠近感染者采样 / 去医院区域）· G 切控制 · V 切视角 · P 面板';
    }
    if (S.playerControl === 'none') return '🤖 自由模式 · 无控制：病毒与人类均由 AI 接管（自动AI ' + (freeCfg().autoAI ? '开' : '关') + '）· G 切回控制 · P 面板';
  }
  if (S.mode === 'parasitic' && S.sporeState === 'seeking') return '🧬 靠近蓝色人类按 E 蹭到手上（被触摸附着）→ 等宿主揉眼时再按 E 侵入';
  if (S.mode === 'parasitic' && S.sporeState === 'attached') {
    if (S.rubEvent && S.rubEvent.active) return '👁 宿主' + S.rubEvent.type + '！马上按 E 或右下角大按钮侵入！';
    return '🕸 已附着在宿主手上：活性不会流失，耐心等他揉眼睛 / 摸口鼻（按 F 可脱离）';
  }
  const pre = [];
  if (!S.virusDiscovered) pre.push('🏥 人类还没发现病毒（解药研究未启动）：感染者或你进入医院区域才会触发发现');
  if (S.indoors) pre.push('🏠 室内：紫外线 -90% · 无人机丢失目标' + (S.indoors.chunk.humans.some(h => h.state === 'sus' && h.indoor) ? ' · 屋里有人躲着，靠近按 E 感染' : ''));
  if (S.virusDiscovered && S.researchUnlocked && !S.hasEscaped) {
    const cph = S.cure >= CURE_RESEARCH_END ? 'development' : 'research';
    if (cph === 'development') pre.push('🧪 人类解药已进入开发阶段：' + Math.floor(curePhasePct(S.cure)) + '%（开发到 100% 人类就赢了）！感染医护可拖慢开发');
    else if (S.cure >= 35) pre.push('🔬 人类解药研究 ' + Math.floor(curePhasePct(S.cure)) + '%！感染白衣红十字的医护人员可拖慢研究');
  }
  const lead = pre.length ? pre.join(' · ') + ' · ' : '';
  if (S.player.y >= ESC_ALT && S.infectedTotal >= ESC_INF) return lead + (S.endless ? '🚀 条件达成！点击上方「破界冲击」领取 +15 DNA' : '🚀 条件达成！点击上方「破界逃逸」冲破封锁线');
  if (S.infectedTotal >= ESC_INF) return lead + (S.endless ? '🚀 感染人数达标！点「破界冲击」领 +15 DNA（升空 120m 可冲）' : '🚀 感染人数已达标！按住空格 / ⬆ 冲到 120m 高空，再点「破界逃逸」');
  if (totalUpgradeLevels() === 0) {
    if (S.mode === 'free' && S.infectedTotal === 0) return lead + '🌫 靠近蓝色人类按 E 接触感染；赚到 DNA 后按 B 打开「进化」';
    return lead + '🦠 接触感染人类赚 DNA，按 B 打开「进化」解锁水源 / 空气 / 动物 / 网络传播';
  }
  const tips = [];
  if (up('water') > 0 && !W.sources.some(s => s.infected)) tips.push('💧 靠近青色光点的喷泉/湖泊按 E 污染水源');
  if (up('air') > 0) tips.push('☁ 按 R 释放气溶胶范围感染');
  if (up('animal') > 0 && !W.animals.some(a => a.infected)) tips.push('🐦 靠近飞鸟/老鼠/狗按 E 感染动物');
  if (up('net') > 0 && !W.towers.some(t => t.infected)) tips.push('📡 靠近信号塔按 E 入侵');
  if (!tips.length) tips.push(S.endless ? ('♾ 世界警报 Lv.' + endlessWave() + '：活得越久、感染越多，本机纪录越高') : '🧟 让丧尸和疫源继续扩散，累计感染 30 人后升空 120m 逃逸');
  return lead + tips.slice(0, 2).join(' · ');
}

function triggerAction() {
  if (S.screen !== 'playing' || S.paused) return;
  if (S.actionCooldown > 0) return;
  if (S.mode === 'parasitic' && S.sporeState === 'attached') {
    if (S.rubEvent && S.rubEvent.active) invadeHost(false);
    else if (S.time - W.lastWaitToast > 1.8) { W.lastWaitToast = S.time; toast('还没到时机——盯紧宿主，等他揉眼睛再按 E', ''); }
    return;
  }
  const ctx = getContext();
  if (!ctx.enabled || ctx.type === 'wait' || ctx.type === 'none') {
    if (ctx.type !== 'none' && ctx.type !== 'attach' && ctx.type !== 'wait' && S.time - S.noDnaWarnAt > 1.6) {
      S.noDnaWarnAt = S.time; toast('DNA 不足：感染人类或吃绿色生物质来赚 DNA', 'warn');
    }
    return;
  }
  switch (ctx.type) {
    case 'attach':
      attachHost(ctx.target); break;
    case 'touch': {
      const h = ctx.target; if (!h || h.state !== 'sus') return;
      const cost = touchCost(); if (S.energy < cost) return;
      S.energy -= cost; S.actionCooldown = 0.35;
      if (exposeHuman(h, 'contact')) {
        addExposure(5.5);
        burstSparks(h.x, h.y + 1.2, h.z, '#ffb15c', 10, 2.8, 0.55, 0);
        spawnRing(h.x, h.y + 0.7, h.z, '#b9ff5c', 3.6, 0.55);
      }
      break;
    }
    case 'animal': {
      const a = ctx.target; if (!a || a.infected) return;
      if (S.energy < 6) return;
      S.energy -= 6; S.actionCooldown = 0.6;
      infectAnimal(a, false);
      break;
    }
    case 'water': {
      const s = ctx.target; if (!s || s.infected) return;
      if (S.energy < 8) return;
      S.energy -= 8; S.actionCooldown = 0.8;
      infectSource(s);
      saveGame();
      break;
    }
    case 'tower': {
      const t = ctx.target; if (!t || t.infected) return;
      if (S.energy < 12) return;
      S.energy -= 12; S.actionCooldown = 0.8;
      infectTower(t);
      saveGame();
      break;
    }
    case 'aerosol':
      tryAerosol(); break;
  }
  updateHUD(true);
}

function attachHost(h) {
  if (!h || !h.alive || h.state !== 'sus' || h.attached) return false;
  S.sporeState = 'attached'; W.attachHost = h; h.attached = true;
  h.attachX = h.x; h.attachZ = h.z; h.tx = h.x; h.tz = h.z; h.wanderTimer = 1.0;
  S.rubEvent = null; S.attachWait = 0; S.rubCount = 0;
  W.attachNextEvent = rand(2.2, 3.2) * rubIntervalMult();
  W.vel.x = W.vel.y = W.vel.z = 0; W.moving = false;
  refreshPlayerVisualState();
  spawnRing(h.x, h.y + 1.1, h.z, '#ff4d8d', 4.6, 0.8);
  burstSparks(h.x, h.y + 1.2, h.z, '#ff8ab5', 14, 3.5, 0.65, 0);
  toast('🖐 已附着到人类手上！等他揉眼/摸脸，再按 E 侵入', 'gold');
  saveGame();
  return true;
}
function startRubEvent() {
  const types = ['揉了揉眼睛', '抠了抠鼻子', '抹了把嘴', '抓了抓脸颊', '揉了揉太阳穴'];
  S.rubEvent = { active: true, type: pick(types), timer: rubWindow(), duration: rubWindow(), tick: 0 };
  S.rubCount++;
  toast('👁 宿主' + S.rubEvent.type + '！快按 E 侵入！', 'gold');
  const h = W.attachHost;
  if (h) spawnRing(h.x, h.y + 1.35, h.z, '#ffd84a', 3.4, S.rubEvent.duration);
}
function invadeHost(auto) {
  const h = W.attachHost;
  let latency = 2.4 * (up('eye') >= 2 ? 0.6 : 1);
  if (h) {
    h.attached = false;
    if (h.state === 'sus') exposeHuman(h, 'host', { latency: latency });
    S.player.x = h.x + rand(-1.3, 1.3); S.player.z = h.z + rand(-1.3, 1.3);
    S.player.y = Math.max(h.y + 2.0, terrainHeight(S.player.x, S.player.z) + 1.3, 1.2);
    burstSparks(h.x, h.y + 1.3, h.z, '#ff4d8d', 22, 5, 0.7, 0);
    burstSparks(h.x, h.y + 1.3, h.z, '#9dff3a', 20, 4.2, 0.8, 0);
    spawnRing(h.x, h.y + 1.0, h.z, '#9dff3a', 6.5, 0.9);
  } else {
    S.player.y += 1.2;
  }
  W.attachHost = null; S.sporeState = 'invaded'; S.rubEvent = null; S.attachWait = 0;
  S.energy += 2; S.stats.dnaEarned += 2; S.activity = Math.min(maxActivity(), S.activity + 6);
  addExposure(5);
  refreshPlayerVisualState();
  pulseEnergy();
  if (!auto) showBanner('🧬 侵入成功！', '0 号宿主正在转化为丧尸 · 现在去感染更多人、打开「进化」', 'info', 3400);
  else showBanner('🧬 趁乱侵入成功！', '宿主被咬时你顺势钻了进去', 'info', 2400);
  W.camSnap = true;
  saveGame();
}
function detachHost() {
  if (!(S.mode === 'parasitic' && S.sporeState === 'attached')) return;
  const h = W.attachHost;
  if (h) {
    h.attached = false;
    S.player.x = h.x + rand(-1.0, 1.0); S.player.z = h.z + rand(-1.0, 1.0);
    S.player.y = Math.max(h.y + 2.1, terrainHeight(S.player.x, S.player.z) + 1.3, 1.2);
  }
  W.attachHost = null; S.sporeState = 'seeking'; S.rubEvent = null; S.attachWait = 0;
  refreshPlayerVisualState(); W.camSnap = true;
  toast('🚪 已脱离宿主，回到游离孢子状态', 'warn');
}
function updateAttachment(dt) {
  if (!(S.mode === 'parasitic' && S.sporeState === 'attached')) return;
  const h = W.attachHost;
  if (!h || !h.alive) {
    W.attachHost = null; S.sporeState = 'seeking'; S.rubEvent = null; refreshPlayerVisualState();
    toast('宿主消失了…重新找目标附着', 'warn'); return;
  }
  if (h.state !== 'sus') { invadeHost(true); return; }
  S.attachWait += dt;
  if (!S.rubEvent) {
    if (S.attachWait >= W.attachNextEvent) startRubEvent();
  } else {
    S.rubEvent.timer -= dt;
    if (S.rubEvent.timer <= 0) {
      S.rubEvent = null; S.attachWait = 0; W.attachNextEvent = rand(2.4, 3.6) * rubIntervalMult();
      toast('😵 错过了时机…等他下一次摸脸', 'warn');
    }
  }
  // 病毒挂在宿主的手上（跟随宿主移动）
  const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw), rx = Math.cos(h.yaw), rz = -Math.sin(h.yaw);
  const bob = Math.abs(Math.sin(h.phase)) * 0.05;
  S.player.x = h.x + rx * 0.38 + fx * 0.24;
  S.player.z = h.z + rz * 0.38 + fz * 0.24;
  S.player.y = h.y + 1.12 + bob + Math.sin(S.time * 6) * 0.03;
  W.vel.x = W.vel.y = W.vel.z = 0; W.moving = false;
}

/* ---------------- 暴露 / 感染 / 转化 ---------------- */
function addExposure(base) {
  if (base <= 0) return;
  const mult = [1, 0.65, 0.4][Math.min(2, up('stealth'))];
  const nm = ENV.night ? 0.55 : 1.0;
  const inMul = S.indoors ? 0.25 : 1.0;
  S.exposure = clamp(S.exposure + base * mult * nm * inMul, 0, 100);
  S.exposureDelay = 1.6;
}
function registerInfected(route, bonus) {
  const prev = S.infectedTotal;
  S.infectedTotal++;
  const r = (S.stats.routes[route] !== undefined) ? route : 'secondary';
  S.stats.routes[r]++;
  const gain = 1 + (bonus || 0);
  S.energy += gain; S.stats.dnaEarned += gain;
  pulseEnergy();
  checkMilestones(prev, S.infectedTotal);
}
function checkMilestones(prev, now) {
  const marks = [10, 20, 30, 60, 100, 200];
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i];
    if (prev < m && now >= m) {
      const bonus = m <= 30 ? 3 : 6;
      S.energy += bonus; S.stats.dnaEarned += bonus;
      if (m === 30) {
        toast('🔥 累计感染 30 人！暴发 Lv.3 · 逃逸条件 1/2 达成（+3 DNA）', 'gold');
        showBanner('🚀 感染人数达标！', '冲上 120m 高空，然后点击「破界逃逸」', 'info', 3800);
      } else if (m === 20) {
        toast('⚠ 累计感染 20 人 · 暴发 Lv.2！小心更多消杀无人机（+3 DNA）', 'gold');
      } else if (m === 10) {
        toast('🦠 累计感染 10 人 · 暴发 Lv.1！奖励 +3 DNA', 'gold');
      } else {
        toast('☣ 累计感染 ' + m + ' 人 · 暴发 Lv.' + outbreakLevel() + ' · 奖励 +' + bonus + ' DNA', 'gold');
      }
    }
  }
}
function exposeHuman(h, route, opts) {
  if (!h || !h.alive || h.state !== 'sus') return false;
  opts = opts || {};
  h.state = 'exp';
  const baseLat = opts.latency !== undefined ? opts.latency : (route === 'water' ? 9.5 : route === 'network' ? 8.0 : route === 'animal' ? 7.0 : 6.5 * latencyMult());
  h.timer = opts.latency !== undefined ? baseLat : baseLat * rand(0.85, 1.15);
  h.target = null;
  // v2.4：症状已改为手动升级 —— 新感染者直接继承当前全局症状期（由已解锁的症状节点决定），不再按时间自动升级
  h.symp = symptomTier(); h.sympT = 0; h.coughT = rand(0.8, 2.6); h.hospSeek = null; h.hospChk = 1.6; h.carrier = false; h.incub = 0;
  const mem = h.chunk && h.chunk.mem;
  if (mem) {
    mem.exposed++;
    if (mem.exposed + mem.zombies > mem.humansTotal) mem.exposed = Math.max(0, mem.humansTotal - mem.zombies);
  }
  // 医护人员被感染：全球解药研发减速
  if (h.kind === 'medic') {
    h.kind = '';
    h.medTarget = null;
    S.medicsPool = Math.max(4, (S.medicsPool || MEDIC_POOL0) - 1);
    S.stats.medicsInf = (S.stats.medicsInf || 0) + 1;
    if (mem) mem.medicsDown = (mem.medicsDown || 0) + 1;
    if (S.time - (W.lastMedicToast || -99) > 3) { W.lastMedicToast = S.time; toast('🩺 一名医护人员被感染！' + (S.virusDiscovered ? '人类解药研发减速' : '人类还没发现病毒，研究尚未启动'), 'gold'); }
  }
  // 躲在屋里的居民被感染：夺门而出
  if (h.indoor) leaveIndoor(h);
  // 国家疫情统计（用于居民逃难 / 乘船）
  const ctry = h.chunk && h.chunk.info && h.chunk.info.country;
  if (ctry) S.countryInf[ctry.id] = (S.countryInf[ctry.id] || 0) + 1;
  const sr = route === 'host' ? 'contact' : route;
  registerInfected(sr, opts.bonus || 0);
  // v2.1：医院区域内发生感染 → 被检测到 → 人类发现病毒、解锁解药研究
  if (!S.virusDiscovered && !h.indoor && hospitalAt(h.x, h.z)) triggerVirusDiscovery('infection-in-hospital', h.x, h.z);
  // 近处给反馈特效
  const pd = Math.abs(h.x - S.player.x) + Math.abs(h.z - S.player.z);
  if (pd < 80) {
    const col = route === 'water' ? '#55e6ff' : route === 'network' ? '#77d8ff' : route === 'animal' ? '#ff9a5c' : route === 'airborne' ? '#b9ff5c' : '#ff8a5c';
    spawnRing(h.x, h.y + 0.65, h.z, col, 3.0, 0.55);
    burstSparks(h.x, h.y + 1.2, h.z, '#ffb15c', 5, 2.0, 0.5, 0);
  }
  return true;
}
function leaveIndoor(h) {
  const ch = h.chunk, idx = h.houseIdx;
  const hs = (ch && ch.info && idx >= 0) ? ch.info.houses[idx] : null;
  if (ch && ch.houseOcc && idx >= 0 && ch.houseOcc[idx] > 0) ch.houseOcc[idx]--;
  if (hs) {
    h.x = hs.door.x + hs.door.ox * 1.8; h.z = hs.door.z + hs.door.oz * 1.8;
    h.y = terrainHeight(h.x, h.z);
    h.homeX = h.x; h.homeZ = h.z;
  }
  h.indoor = false; h.houseIdx = -1; h.hideIdx = -1; h.boat = false;
  h.tx = h.x; h.tz = h.z; h.flee = true; h.fleeT = 4.5; h.threatT = 0;
}
function turnZombie(h) {
  // v2.1：特征「丧尸化」未解锁 → 不触发死亡/变形判定，也不挂载丧尸外观；暴露者成为稳定携带者等解锁
  if (!featureUnlocked('zombieForm')) { h.timer = 0; h.carrier = true; return false; }
  if (h.indoor) leaveIndoor(h);
  h.state = 'zombie'; h.timer = 0; h.target = null; h.retarget = rand(0, 0.4); h.cooldown = 0.4; h.tx = h.x; h.tz = h.z; h.wanderTimer = rand(0.2, 1.0);
  const mem = h.chunk && h.chunk.mem;
  if (mem) {
    mem.exposed = Math.max(0, mem.exposed - 1);
    mem.zombies = Math.min(mem.humansTotal, mem.zombies + 1);
  }
  S.zombiesTotal++;
  S.energy += 2; S.stats.dnaEarned += 2;
  S.activity = Math.min(maxActivity(), S.activity + 1.5);
  burstSparks(h.x, h.y + 1.2, h.z, '#8dff3a', 8, 2.4, 0.55, 0);
  pulseEnergy();
  if (S.time - W.lastZombieToastAt > 7) { W.lastZombieToastAt = S.time; toast('🧟 一名暴露者转化成了丧尸！+2 DNA', 'gold'); }
  // v2.1：医院区域内发生死亡/转化 → 被检测到 → 人类发现病毒
  if (!S.virusDiscovered && !h.indoor && hospitalAt(h.x, h.z)) triggerVirusDiscovery('death-in-hospital', h.x, h.z);
  return true;
}
function oceanDirNear(x, z) {
  // 从当前位置 16 个方向由近到远找海：返回最近的海岸方向（供居民「逃到海边乘船」用）
  let best = null, bd = 1e9;
  for (let a = 0; a < 16; a++) {
    const ang = a / 16 * Math.PI * 2, dx = Math.cos(ang), dz = Math.sin(ang);
    for (let r = 24; r <= 640; r += 24) {
      if (regionAt(x + dx * r, z + dz * r).ocean) { if (r < bd) { bd = r; best = { x: dx, z: dz, d: r }; } break; }
    }
  }
  return best;
}
function updateSusFlee(h, dt) {
  // v2.5：病毒被发现前，居民完全不知道威胁存在 —— 不逃跑、不躲屋、不乘船，照常散步（防疫状态只在 virusDiscovered 后才启动）
  if (!S.virusDiscovered) {
    h.threatT = 0.3;
    if (h.flee || h.hideIdx >= 0 || h.boat) { h.flee = false; h.fleeT = 0; h.hideIdx = -1; h.boat = false; }
    wanderEntity(h, dt, h.attached ? 1.05 : 1.5, h.attached ? 7 : 12);
    return;
  }
  h.threatT -= dt;
  if (!(h.threatT > 0)) {
    h.threatT = 0.42 + Math.random() * 0.3;
    let bd = 15 * 15, tx = 0, tz = 0, found = false;
    for (let i = 0; i < W.humans.length; i++) {
      const o = W.humans[i];
      if (o === h || !o.alive || (o.state !== 'zombie' && o.state !== 'exp')) continue;
      const dx = o.x - h.x, dz = o.z - h.z, d2 = dx * dx + dz * dz;
      if (d2 < bd) { bd = d2; tx = o.x; tz = o.z; found = true; }
    }
    if (found) {
      if (!h.flee) {
        h.flee = true; h.fleeT = 4.6; h.boat = false; h.hideIdx = -1;
        const ch = h.chunk;
        const ctry = ch && ch.info.country;
        const infHere = ctry ? (S.countryInf[ctry.id] || 0) : 0;
        if (infHere >= 10 && ch && Math.random() < 0.34) {
          const od = oceanDirNear(h.x, h.z);
          if (od) { h.boat = true; h.odx = od.x; h.odz = od.z; h.fleeT = Math.max(h.fleeT, 4.4 + od.d / 5.6 + 1.6); }
        }
        if (!h.boat && ch && ch.info.houses.length && Math.random() < 0.72) {
          if (!ch.houseOcc) ch.houseOcc = ch.info.houses.map(() => 0);
          let bi = -1, bdd = 46 * 46;
          for (let k = 0; k < ch.info.houses.length; k++) {
            if ((ch.houseOcc[k] || 0) >= 2) continue;
            const hs = ch.info.houses[k]; const dx = hs.door.x - h.x, dz = hs.door.z - h.z, d2 = dx * dx + dz * dz;
            if (d2 < bdd) { bdd = d2; bi = k; }
          }
          h.hideIdx = bi;
        }
      } else h.fleeT = Math.max(h.fleeT, 2.6);
      h.threatX = tx; h.threatZ = tz;
    }
  }
  if (h.flee) {
    h.fleeT -= dt;
    const ch = h.chunk;
    if (h.boat && (h.odx || h.odz)) {
      const dir = { x: h.odx || 0, z: h.odz || 0 }, sp = 5.6;
      h.x += dir.x * sp * dt; h.z += dir.z * sp * dt;
      h.y = Math.max(0.25, terrainHeight(h.x, h.z));
      h.yaw = angleLerp(h.yaw, Math.atan2(dir.x, dir.z), 1 - Math.exp(-dt * 8));
      h.phase += sp * dt * 3.2;
      if (regionAt(h.x, h.z).ocean) { escapeByBoat(h); return; }
      if (h.fleeT <= 0) { h.flee = false; h.boat = false; }
      return;
    }
    if (h.hideIdx >= 0 && ch && ch.info.houses[h.hideIdx]) {
      const hs = ch.info.houses[h.hideIdx];
      const dx = hs.door.x - h.x, dz = hs.door.z - h.z, d = Math.hypot(dx, dz), sp = 4.9;
      if (d < 1.1) { enterHouseHide(h, ch, h.hideIdx); return; }
      const step = Math.min(d, sp * dt), nx = h.x + dx / d * step, nz = h.z + dz / d * step;
      if (!tryMoveEntity(h, nx, nz, 0.34)) {
        // 被树/路灯挡一下就分轴滑动，实在过不去再换目标
        if (!tryMoveEntity(h, nx, h.z, 0.34) && !tryMoveEntity(h, h.x, nz, 0.34)) {
          if (!tryMoveEntity(h, h.x - dz / d * 0.6, h.z + dx / d * 0.6, 0.34)) h.hideIdx = -1;
        }
      }
      h.yaw = angleLerp(h.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 9));
      h.phase += sp * dt * 3.6;
    } else {
      let dx = h.x - (h.threatX || h.x), dz = h.z - (h.threatZ || h.z), d = Math.hypot(dx, dz);
      if (d < 0.05) { dx = Math.random() - 0.5; dz = Math.random() - 0.5 + 0.1; d = Math.hypot(dx, dz) || 1; }
      const sp = h.fleeT > 1.7 ? 4.6 : 1.85;
      const step = Math.min(3, sp * dt), nx = h.x + dx / d * step, nz = h.z + dz / d * step;
      if (!tryMoveEntity(h, nx, nz, 0.32)) {
        const side = Math.random() < 0.5 ? 1 : -1;
        tryMoveEntity(h, h.x - dz / d * step * side, h.z + dx / d * step * side, 0.32);
      }
      h.yaw = angleLerp(h.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 9));
      h.phase += sp * dt * 3.8;
    }
    if (h.fleeT <= 0) { h.flee = false; h.hideIdx = -1; h.boat = false; }
  } else {
    wanderEntity(h, dt, h.attached ? 1.05 : 1.5, h.attached ? 7 : 12);
  }
}
function enterHouseHide(h, ch, idx) {
  if (!ch.houseOcc) ch.houseOcc = ch.info.houses.map(() => 0);
  if ((ch.houseOcc[idx] || 0) >= 2) { h.hideIdx = -1; h.flee = false; return; }
  const hs = ch.info.houses[idx];
  ch.houseOcc[idx]++;
  const rx = hs.ix0 + 0.7 + Math.random() * Math.max(0.2, hs.ix1 - hs.ix0 - 1.4);
  const rz = hs.iz0 + 0.7 + Math.random() * Math.max(0.2, hs.iz1 - hs.iz0 - 1.4);
  h.indoor = true; h.houseIdx = idx; h.x = rx; h.z = rz; h.y = hs.y; h.tx = rx; h.tz = rz;
  h.homeX = rx; h.homeZ = rz;
  h.flee = false; h.fleeT = 0; h.hideIdx = -1; h.boat = false;
  if (S.time - (W.lastHideToast || -99) > 10) { W.lastHideToast = S.time; toast('🏠 有居民吓得躲进了屋子——进屋去抓他！', 'cyan'); }
}
function escapeByBoat(h) {
  h.alive = false; h.gone = true;
  const ch = h.chunk;
  if (ch) {
    for (let i = ch.humans.length - 1; i >= 0; i--) if (ch.humans[i] === h) ch.humans.splice(i, 1);
    const mem = ch.mem;
    if (mem) mem.humansTotal = Math.max((mem.exposed || 0) + (mem.zombies || 0), (mem.humansTotal || 0) - 1);
  }
  for (let i = W.humans.length - 1; i >= 0; i--) if (W.humans[i] === h) W.humans.splice(i, 1);
  S.stats.fled = (S.stats.fled || 0) + 1;
  if (S.time - (W.lastFledToast || -99) > 8) { W.lastFledToast = S.time; toast('⛵ 有居民逃到海边乘船离开了！这个国家的人正在流失', 'warn'); }
}
/* ---------------- v2.4：手动症状升级 + 有症状者主动就医 ---------------- */
// 全局症状期一变（玩家在「症状」面板解锁/锁定节点），把所有场上暴露者同步到新症状期
function syncAllSymptoms(tier) {
  if (tier === undefined) tier = symptomTier();
  for (let i = 0; i < W.humans.length; i++) {
    const h = W.humans[i];
    if (h && h.alive && h.state === 'exp') {
      if ((h.symp | 0) !== tier) h.symp = tier;
      if (tier >= 2) h.hospChk = 0;
      if (tier <= 1) h.hospSeek = null;
    }
  }
}
// 每帧推进一名暴露者：症状期 = 全局 symptomTier()（手动解锁的），并驱动咳嗽粒子 + 飞沫弱传播
function updateSymptom(h, dt) {
  if (!h || h.state !== 'exp') return 0;
  const tier = symptomTier();
  if ((h.symp | 0) !== tier) h.symp = tier;
  // v2.5：没发病（0~1 期轻症/无症状）的感染者不会去医院 —— 若闲逛进了医院区域，主动走出去；也不会把医院当闲逛目标
  const ctlH = (h === W.ctlHuman && S.gameMode === 'free' && S.playerControl === 'human');
  if (tier < 2 && !h.hospSeek && !ctlH && !h.indoor) {
    const hpIn = hospitalAt(h.x, h.z);
    if (hpIn) {
      const zr = hpIn.zone || 5;
      const side = (h.z >= hpIn.z) ? 1 : -1;
      h.tx = hpIn.x; h.tz = hpIn.z + side * (hpIn.d / 2 + zr + 4); h.wanderTimer = 3.2;
    }
  }
  if (tier >= 1 && !h.indoor) {
    if (h.coughT === undefined) h.coughT = rand(0.8, 2.6);
    h.coughT -= dt;
    if (h.coughT <= 0) {
      h.coughT = symptomCoughInt() * rand(0.85, 1.15);
      if (Math.abs(h.x - S.player.x) + Math.abs(h.z - S.player.z) < 55) {
        const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
        burstSparks(h.x + fx * 0.45, h.y + 1.45, h.z + fz * 0.45, tier <= 1 ? '#eef7f0' : tier === 2 ? '#ffd0b0' : '#ff9a8a', tier >= 3 ? 3 : 2, 0.9, 0.55, 0.35);
      }
      // 飞沫弱传播：只有解锁了症状（≥1 期）才会被动传染身边的人
      if (Math.random() < symptomCoughProb()) {
        const t = nearestSusHuman(h.x, h.z, symptomCoughRange());
        if (t && t.alive && t.state === 'sus' && !t.indoor) exposeHuman(t, 'cough', { latency: 6.5 * latencyMult() });
      }
    }
  }
  return tier;
}
function nearestHospitalTo(x, z, range) {
  let best = null, bd = (range || SYMPTOM_HOSP_RANGE) * (range || SYMPTOM_HOSP_RANGE);
  for (const ch of W.chunks.values()) {
    const hs = ch.info && ch.info.hospitals; if (!hs || !hs.length) continue;
    for (let i = 0; i < hs.length; i++) {
      const hp = hs[i], dx = hp.x - x, dz = hp.z - z, d2 = dx * dx + dz * dz;
      if (d2 < bd) { bd = d2; best = hp; }
    }
  }
  return best;
}
// 返回 true 表示这名暴露者当前正在去医院的路上（由调用方驱使其走向 h.hospSeek.tx/tz）
function updateHospSeek(h, dt) {
  const st = h.symp | 0;
  if (S.virusDiscovered) { h.hospSeek = null; return false; }
  // 已到医院区域 → 就诊时被检测出异常 → 触发病毒发现
  if (h.hospSeek) {
    const hp = hospitalAt(h.x, h.z);
    if (hp) {
      h.hospSeek = null;
      triggerVirusDiscovery('symptom-hospital', h.x, h.z);
      return false;
    }
  }
  h.hospChk = (h.hospChk === undefined ? 1.6 : h.hospChk) - dt;
  if (st >= 2 && h.hospChk <= 0) {
    h.hospChk = 1.6;
    if (!h.hospSeek) {
      // 0~1 期（无症状/轻症咳嗽）绝不去医院；2 期高烧咳血每次按概率考虑去门诊（基础 34%，皮疹 50%）；3 期重症必去
      if (st >= 3 || Math.random() < symptomSeekProb()) {
        const hp = nearestHospitalTo(h.x, h.z, SYMPTOM_HOSP_RANGE);
        if (hp) {
          const zr = hp.zone || 5;
          h.hospSeek = { hp: hp, tx: hp.x, tz: hp.z + hp.d / 2 + zr - 1.6 };
          h.wanderTimer = 0;
        }
      }
    } else if (!nearestHospitalTo(h.x, h.z, SYMPTOM_HOSP_RANGE + 20)) h.hospSeek = null;
  }
  return !!(h.hospSeek && st >= 2);
}
// 症状面板：花 DNA 手动解锁一个症状节点
function sympCanUnlock(id) { const d = SYMPTOM_MAP[id]; if (!d || symptomHas(id)) return false; return d.req.every(r => symptomHas(r)); }
function buySymptom(id) {
  const d = SYMPTOM_MAP[id]; if (!d || symptomHas(id)) return false;
  if (!sympCanUnlock(id)) { toast('🔒 先解锁前置症状：' + d.req.map(r => SYMPTOM_MAP[r].name).join('、'), 'warn'); return false; }
  if (S.energy < d.cost) { toast('🧬 DNA 不足：' + d.name + ' 需要 ' + d.cost + ' DNA', 'warn'); return false; }
  S.energy -= d.cost; S.stats.dnaSpent += d.cost;
  if (!S.symptoms) S.symptoms = emptySymptoms();
  S.symptoms[id] = true;
  const tier = symptomTier(); syncAllSymptoms(tier);
  const P = S.player; const gy = Math.max(terrainHeight(P.x, P.z) + 0.4, 0.4);
  burstSparks(P.x, P.y + 0.4, P.z, '#ff8fb0', 16, 4.0, 0.8, -0.2);
  spawnRing(P.x, Math.max(gy, P.y - 0.8), P.z, '#ff8fb0', 5.5, 0.75);
  toast('🧫 症状升级：' + d.name + ' → 全体现有感染者进入「' + symptomName(tier) + '」' + (tier >= 2 ? '（会有人去医院了！）' : tier === 1 ? '（小病，不会去医院）' : ''), 'gold');
  pulseEnergy(); saveGame(); renderSymptomPanel(); updateHUD(true); UI.lastActionKey = ''; UI.lastGuide = '';
  return true;
}
// 自由模式沙盒：直接解锁/锁定症状节点（不花 DNA；解锁时自动补齐前置）
function setSympNode(id, on) {
  const d = SYMPTOM_MAP[id]; if (!d) return false;
  if (!S.symptoms) S.symptoms = emptySymptoms();
  on = !!on;
  if (on && !d.req.every(r => S.symptoms[r])) { for (const r of d.req) S.symptoms[r] = true; }
  S.symptoms[id] = on;
  const tier = symptomTier(); syncAllSymptoms(tier);
  toast('🧫 症状「' + d.name + '」已' + (on ? '解锁' : '锁定') + ' · 当前 ' + tier + ' 期 ' + symptomName(tier), 'gold');
  UI.lastActionKey = ''; UI.lastGuide = '';
  renderSymptomPanel(); renderFreePanel(); updateHUD(true); saveGame();
  return true;
}
function resetSymptoms() {
  S.symptoms = emptySymptoms(); syncAllSymptoms(0);
  toast('🧫 已重置全部症状（回到 0 期无症状潜伏）', 'gold');
  renderSymptomPanel(); renderFreePanel(); updateHUD(true); saveGame();
}
function unlockNextSymptomTier() {   // 自由面板：沿主干解锁下一期（免费）
  const chain = ['cough', 'fever', 'hemo', 'seizure'];
  for (const id of chain) if (!symptomHas(id)) return setSympNode(id, true);
  toast('🧫 主干症状已全部解锁（分支还有「全身皮疹」「昏迷衰竭」可点）', '');
  return null;
}

function updateHumans(dt) {
  const hs = W.humans, n = hs.length;
  for (let i = 0; i < n; i++) {
    const h = hs[i];
    if (!h || !h.alive) continue;
    // v2.2 自由模式：当前受控人类 —— 手动移动，跳过 AI 决策，但状态机（潜伏→丧尸化 / 解除）照常推进
    if (h === W.ctlHuman && S.gameMode === 'free' && S.playerControl === 'human') {
      applyHumanCtl(h, dt);
      h.cooldown = Math.max(0, (h.cooldown || 0) - dt);
      if (h.state === 'exp') {
        if (!featureUnlocked('zombieForm')) { if (h.timer > 0) h.timer = 0; h.carrier = true; }
        else { h.timer -= dt; if (h.timer <= 0) turnZombie(h); }
        if (h.cureT > 0 && h.cureT < 5) h.cureT = Math.max(0, h.cureT - dt * 0.12);
      }
      updateSymptom(h, dt);   // v2.3：受控人类也照常升级症状（不自动就医，自己去医院按 E 检测）
      h.target = null; h.flee = false; h.medTarget = null;
      continue;
    }
    if (h.state === 'zombie') {
      h.cooldown = Math.max(0, h.cooldown - dt);
      h.retarget -= dt;
      if (h.retarget <= 0 || (h.target && (!h.target.alive || h.target.state !== 'sus'))) {
        h.target = nearestSusHuman(h.x, h.z, hordeRange());
        h.retarget = 0.45 + Math.random() * 0.35;
      }
      const t = h.target;
      if (t && t.alive && t.state === 'sus') {
        const dx = t.x - h.x, dz = t.z - h.z, d = Math.hypot(dx, dz), sp = hordeSpeed();
        if (d < 1.35) {
          if (h.cooldown <= 0) {
            exposeHuman(t, 'secondary', { latency: 6.5 * latencyMult() });
            h.cooldown = hordeCooldown();
            if (t.state !== 'sus') h.target = null;
          }
        } else {
          const step = Math.min(d, sp * dt), nx = h.x + dx / d * step, nz = h.z + dz / d * step;
          if (!tryMoveEntity(h, nx, nz, 0.34)) {
            const sx = h.x + dx / d * step, sz = h.z, tx2 = h.x, tz2 = h.z + dz / d * step;
            if (!tryMoveEntity(h, sx, sz, 0.34)) {
              if (!tryMoveEntity(h, tx2, tz2, 0.34)) { h.target = null; h.retarget = 0.2; }
            }
          }
          h.yaw = angleLerp(h.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 8));
          h.phase += sp * dt * 3.6;
        }
      } else {
        wanderEntity(h, dt, 1.55, 15);
      }
    } else if (h.state === 'exp') {
      if (!featureUnlocked('zombieForm')) {
        // v2.1：未解锁「丧尸化」→ 不扣潜伏计时、不触发死亡/变形，暴露者只是稳定携带者（解锁「尸群本能」后立刻转化）
        if (h.timer > 0) h.timer = 0;
        h.carrier = true;
      } else {
        h.timer -= dt * (symptomHas('coma') ? 1.3 : 1);   // v2.4：昏迷衰竭 → 丧尸化计时加快 30%
        if (h.timer <= 0) { turnZombie(h); continue; }
      }
      if (h.cureT > 0 && h.cureT < 5) h.cureT = Math.max(0, h.cureT - dt * 0.12);
      // v2.4：症状期来自手动解锁的症状节点；只有发病期（≥2 期）才可能去医院，重症（3 期）必去
      updateSymptom(h, dt);
      const seeking = updateHospSeek(h, dt);
      if (seeking && h.hospSeek) {
        const hx = h.hospSeek.tx - h.x, hz = h.hospSeek.tz - h.z, hd = Math.hypot(hx, hz), hsp = (h.symp | 0) >= 3 ? 2.3 : 2.9;
        if (hd > 0.5) {
          const step = Math.min(hd, hsp * dt), nx = h.x + hx / hd * step, nz = h.z + hz / hd * step;
          if (!tryMoveEntity(h, nx, nz, 0.32)) {
            if (!tryMoveEntity(h, h.x + hx / hd * step, h.z, 0.32)) tryMoveEntity(h, h.x, h.z + hz / hd * step, 0.32);
          }
          h.yaw = angleLerp(h.yaw, Math.atan2(hx, hz), 1 - Math.exp(-dt * 8));
          h.phase += hsp * dt * 4.0;
          h.tx = h.x; h.tz = h.z;
        }
      } else if (Math.abs(h.tx - h.x) + Math.abs(h.tz - h.z) > 0.3) wanderEntity(h, dt, (h.symp | 0) >= 3 ? 0.75 : 1.2, 12);
    } else if (h.kind === 'medic') {
      // v2.5：病毒被发现前医护不知道有这回事，只正常巡诊（不追暴露者、不治疗、不参与救治）
      if (!S.virusDiscovered) { h.medTarget = null; wanderEntity(h, dt, 1.5, 12); continue; }
      // 医护人员（发现后进入防疫状态）：不逃跑，主动拿着解药去救暴露者（6m 内治疗，累计 5 秒治愈）
      h.medT -= dt;
      if (!(h.medT > 0)) {
        h.medT = 0.45;
        let best = null, bd = 30 * 30;
        for (let j = 0; j < n; j++) {
          const o = hs[j];
          if (!o || o.state !== 'exp' || o.indoor || !o.alive) continue;
          const dx = o.x - h.x, dz = o.z - h.z, d2 = dx * dx + dz * dz;
          if (d2 < bd) { bd = d2; best = o; }
        }
        if (best && bd <= 6.2 * 6.2) {
          best.cureT = (best.cureT || 0) + 0.45;
          if (Math.random() < 0.35) burstSparks(best.x, best.y + 1.3, best.z, '#9ff5d0', 2, 1.8, 0.5, 0.5);
          if (best.cureT >= 5.0 && best.state === 'exp') {
            best.state = 'sus'; best.timer = 0; best.cureT = 0; best.target = null; best.flee = true; best.fleeT = 4.0; best.threatT = 0; best.hideIdx = -1;
            best.symp = 0; best.sympT = 0; best.incub = 0; best.hospSeek = null; best.coughT = 0;   // v2.4：治愈后症状清零（再感染时重新继承全局症状期）
            const m2 = best.chunk && best.chunk.mem; if (m2) m2.exposed = Math.max(0, m2.exposed - 1);
            S.stats.cured = (S.stats.cured || 0) + 1;
            spawnRing(best.x, best.y + 0.6, best.z, '#9ff5d0', 4.2, 0.7);
            if (S.time - (W.lastCureHumanToast || -99) > 5) { W.lastCureHumanToast = S.time; toast('💊 医护人员治好了 1 名暴露者！', 'warn'); }
          }
        }
        h.medTarget = best;
      }
      const t = h.medTarget;
      if (t && t.alive && t.state === 'exp' && !t.indoor) {
        const dx = t.x - h.x, dz = t.z - h.z, d = Math.hypot(dx, dz);
        if (d > 5.2) {
          const step = Math.min(d - 4.4, 3.0 * dt), nx = h.x + dx / d * step, nz = h.z + dz / d * step;
          if (!tryMoveEntity(h, nx, nz, 0.32)) { h.tx = h.x; h.tz = h.z; }
          h.yaw = angleLerp(h.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 8));
          h.phase += 3.0 * dt * 3.2;
        }
      } else wanderEntity(h, dt, 1.5, 12);
    } else {
      // 普通居民：有威胁 → 逃（躲进屋 / 疫情严重时逃向大海乘船）；躲进屋里就安全
      if (h.indoor) continue;
      updateSusFlee(h, dt);
    }
  }
}
function tryMoveEntity(e, nx, nz, pad) {
  if (terrainHeight(nx, nz) < 0.08) return false;
  if (pointBlocked(nx, nz, pad)) return false;
  e.x = nx; e.z = nz; e.y = terrainHeight(nx, nz);
  return true;
}
function pickWanderTarget(e, radius) {
  const cx = e.attached ? e.attachX : e.homeX, cz = e.attached ? e.attachZ : e.homeZ;
  if (Math.random() < 0.2) { e.tx = e.x; e.tz = e.z; e.wanderTimer = rand(0.9, 2.4); return; }
  for (let a = 0; a < 8; a++) {
    const ang = Math.random() * 6.283, rr = 2 + Math.random() * radius;
    const tx = cx + Math.cos(ang) * rr, tz = cz + Math.sin(ang) * rr;
    if (terrainHeight(tx, tz) < 0.25) continue;
    if (pointBlocked(tx, tz, 0.55)) continue;
    // v2.5：未发病（<2 期）的感染者不会把医院区域选作闲逛目标（没点症状树就不会“去医院”）
    if (e.state === 'exp' && (e.symp | 0) < 2 && !e.hospSeek && hospitalAt(tx, tz)) continue;
    e.tx = tx; e.tz = tz; e.wanderTimer = rand(2.4, 5.8); return;
  }
  e.tx = cx; e.tz = cz; e.wanderTimer = rand(1.0, 2.0);
}
function wanderEntity(e, dt, speed, radius) {
  e.wanderTimer -= dt;
  const ddx = e.tx - e.x, ddz = e.tz - e.z;
  if (e.wanderTimer <= 0 || Math.abs(ddx) + Math.abs(ddz) < 0.4) pickWanderTarget(e, radius);
  const dx = e.tx - e.x, dz = e.tz - e.z, d = Math.hypot(dx, dz);
  if (d < 0.08) return;
  const step = Math.min(d, speed * dt);
  const nx = e.x + dx / d * step, nz = e.z + dz / d * step;
  if (!tryMoveEntity(e, nx, nz, 0.32)) { e.wanderTimer = 0; e.tx = e.x; e.tz = e.z; return; }
  e.yaw = angleLerp(e.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 7));
  e.phase += speed * dt * 4.2;
}

/* ---------------- 动物 ---------------- */
function infectAnimal(a, viaAir) {
  if (!a || !a.alive || a.infected) return false;
  a.infected = true; a.target = null; a.retarget = 0;
  const mem = a.chunk && a.chunk.mem;
  if (mem) mem.animalsInf = Math.min(mem.animalsTotal, (mem.animalsInf || 0) + 1);
  S.stats.animalsInfected++;
  if (a.type === 'bird') { a.travelTimer = 2.8 + Math.random() * 2.2; }
  else { a.cd = 0.6; }
  const gy = a.type === 'bird' ? a.y : terrainHeight(a.x, a.z) + 0.8;
  burstSparks(a.x, gy, a.z, '#ff7a5c', 10, 2.6, 0.5, 0);
  spawnRing(a.x, Math.max(0.3, terrainHeight(a.x, a.z) + 0.35), a.z, '#ff9a5c', 2.8, 0.55);
  if (!viaAir) {
    addExposure(4);
    toast('🐦 已感染' + animalName(a.type) + '！它会替你传播病毒', 'warn');
  }
  return true;
}
function updateAnimals(dt) {
  const lvAnim = up('animal');
  for (let i = 0; i < W.animals.length; i++) {
    const a = W.animals[i];
    if (a.trip) {
      a.trip.t += dt;
      const k = smooth(a.trip.t / a.trip.dur);
      a.homeX = lerp(a.trip.x0, a.trip.x1, k);
      a.homeZ = lerp(a.trip.z0, a.trip.z1, k);
      a.tripLift = Math.sin(Math.PI * clamp(a.trip.t / a.trip.dur, 0, 1)) * 7;
      if (a.trip.t >= a.trip.dur) { a.homeX = a.trip.x1; a.homeZ = a.trip.z1; a.trip = null; a.tripLift = 0; }
    }
    if (a.type === 'bird') {
      const px = a.x, pz = a.z;
      a.phase += dt * a.angSpd;
      a.x = a.homeX + Math.cos(a.phase) * a.orbitR;
      a.z = a.homeZ + Math.sin(a.phase) * a.orbitR * 0.85;
      const gy = terrainHeight(a.x, a.z);
      a.y = Math.max(gy + 6, gy + a.alt + Math.sin(a.phase * 1.7) * 1.8) + (a.tripLift || 0);
      const mdx = a.x - px, mdz = a.z - pz;
      if (Math.abs(mdx) + Math.abs(mdz) > 1e-4) a.yaw = angleLerp(a.yaw, Math.atan2(mdx, mdz), 1 - Math.exp(-dt * 6));
      if (a.infected && lvAnim > 0) {
        a.travelTimer -= dt;
        if (a.travelTimer <= 0) { a.travelTimer = birdInterval() * rand(0.9, 1.15); tryBirdSeed(a); }
      }
    } else {
      a.cd = Math.max(0, a.cd - dt);
      if (a.infected && lvAnim > 0) {
        a.retarget -= dt;
        if (a.retarget <= 0 || (a.target && (!a.target.alive || a.target.state !== 'sus'))) {
          a.target = nearestSusHuman(a.x, a.z, animalChaseRange());
          a.retarget = 0.4 + Math.random() * 0.3;
        }
        const t = a.target;
        if (t && t.alive && t.state === 'sus') {
          const dx = t.x - a.x, dz = t.z - a.z, d = Math.hypot(dx, dz), sp = animalSpeed();
          if (d < 1.55) {
            if (a.cd <= 0) { exposeHuman(t, 'animal'); a.cd = 1.35; if (t.state !== 'sus') a.target = null; }
          } else {
            const step = Math.min(d, sp * dt), nx = a.x + dx / d * step, nz = a.z + dz / d * step;
            if (!tryMoveEntity(a, nx, nz, 0.25)) { a.target = null; a.retarget = 0.25; }
            a.yaw = angleLerp(a.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 9));
            a.stride += dt * 12;
          }
        } else wanderAnimal(a, dt, 2.0, 15);
      } else wanderAnimal(a, dt, a.type === 'dog' ? 1.5 : 1.15, 11);
      a.y = terrainHeight(a.x, a.z);
    }
  }
}
function wanderAnimal(a, dt, speed, radius) {
  a.wanderTimer -= dt;
  if (a.wanderTimer <= 0 || Math.abs(a.tx - a.x) + Math.abs(a.tz - a.z) < 0.35) {
    if (Math.random() < 0.25) { a.tx = a.x; a.tz = a.z; a.wanderTimer = rand(0.6, 1.8); }
    else {
      const ang = Math.random() * 6.283, rr = 2 + Math.random() * radius;
      a.tx = a.homeX + Math.cos(ang) * rr; a.tz = a.homeZ + Math.sin(ang) * rr; a.wanderTimer = rand(2.2, 5);
    }
  }
  const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
  if (d < 0.08) return;
  const step = Math.min(d, speed * dt), nx = a.x + dx / d * step, nz = a.z + dz / d * step;
  if (!tryMoveEntity(a, nx, nz, 0.25)) { a.tx = a.x; a.tz = a.z; a.wanderTimer = 0.2; return; }
  a.yaw = angleLerp(a.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 7));
  a.stride += dt * 8;
}
function tryBirdSeed(a) {
  const cx0 = a.chunk.cx, cz0 = a.chunk.cz, R = birdRange();
  for (let tries = 0; tries < 7; tries++) {
    const cx = cx0 + randInt(-R, R), cz = cz0 + randInt(-R, R);
    if (cx === cx0 && cz === cz0) continue;
    const key = cx + ',' + cz;
    let seeded = false;
    const ch = W.chunks.get(key);
    if (ch) {
      const t = ch.humans.find(h => h.state === 'sus' && !h.indoor);
      if (t && exposeHuman(t, 'animal')) seeded = true;
    } else {
      const m = ensureChunkMem(cx, cz);
      if (m.exposed + m.zombies < m.humansTotal) { m.exposed++; registerInfected('animal', 0); seeded = true; }
    }
    if (seeded) {
      const tx = cx * CHUNK + rand(-16, 16), tz = cz * CHUNK + rand(-16, 16);
      a.trip = { t: 0, dur: 2.8, x0: a.homeX, z0: a.homeZ, x1: tx, z1: tz };
      if (S.time - W.lastBirdToastAt > 8) { W.lastBirdToastAt = S.time; toast('🕊 感染飞鸟正把病毒带向远方街区…', 'cyan'); }
      return true;
    }
  }
  return false;
}

/* ---------------- 水源 / 信号塔 / 生物质 ---------------- */
function waterRingY(s) { return s.type === 'fountain' ? s.y - 0.35 : 0.12; }
function infectSource(s) {
  if (!s || s.infected) return false;
  s.infected = true; s.chunk.mem.waterInf[s.idx] = true;
  s.marker.material = MAT_SRC_INF; s.timer = 1.2; s.pulse = 0;
  S.stats.waters++;
  addExposure(10);
  spawnRing(s.x, waterRingY(s), s.z, '#8dff3a', 10.5, 1.15);
  burstMist(s.x, s.y + 0.4, s.z, '#7fe8ff', 16, 3.6, 1.1);
  toast('💧 水源已污染！附近饮水的居民将陆续感染', 'cyan');
  return true;
}
function updateSources(dt) {
  for (let i = 0; i < W.sources.length; i++) {
    const s = W.sources[i];
    if (!s.infected) continue;
    s.pulse += dt; s.timer -= dt;
    if (s.timer > 0) continue;
    s.timer = waterInterval();
    const lv = up('water'); if (lv <= 0) continue;
    const maxN = lv >= 2 ? 2 : 1;
    const cand = [];
    for (let j = 0; j < s.chunk.humans.length; j++) {
      const h = s.chunk.humans[j];
      if (h.state !== 'sus' || h.indoor) continue;
      const d = dist2D(h.x, h.z, s.x, s.z);
      if (d < 28) cand.push({ h, d });
    }
    cand.sort((x, y) => x.d - y.d);
    let any = false;
    for (let j = 0; j < cand.length && j < maxN; j++) {
      if (Math.random() < (lv >= 2 ? 0.9 : 0.72)) {
        if (exposeHuman(cand[j].h, 'water', { bonus: lv >= 2 ? 1 : 0 })) any = true;
      }
    }
    if (any || (cand.length && Math.random() < 0.35)) spawnRing(s.x, waterRingY(s), s.z, '#55e6ff', 8.5, 0.95);
  }
}
function infectTower(t) {
  if (!t || t.infected) return false;
  t.infected = true; t.chunk.mem.towerInf = true;
  t.marker.material = MAT_TOWER_INF; t.timer = 1.0; t.pulse = 0;
  S.stats.towers++;
  addExposure(8);
  spawnRing(t.x, t.y + 0.6, t.z, '#55e6ff', 20, 1.2);
  burstSparks(t.x, t.y + 15.6, t.z, '#7fe8ff', 18, 6.5, 0.7, 0);
  toast('📡 信号塔已入侵！手机网络开始"同步"感染同街区居民', 'cyan');
  return true;
}
function updateTowers(dt) {
  for (let i = 0; i < W.towers.length; i++) {
    const t = W.towers[i];
    if (!t.infected) continue;
    t.pulse += dt; t.timer -= dt;
    if (t.timer > 0) continue;
    t.timer = netInterval();
    const lv = up('net'); if (lv <= 0) continue;
    const maxN = lv >= 2 ? 2 : 1;
    const cand = [];
    for (let j = 0; j < t.chunk.humans.length && cand.length < maxN; j++) {
      const h = t.chunk.humans[j];
      if (h.state === 'sus' && !h.indoor) cand.push(h);
    }
    if (!cand.length) continue;
    let hit = 0;
    for (let j = 0; j < cand.length; j++) if (exposeHuman(cand[j], 'network')) hit++;
    if (hit > 0) {
      spawnRing(t.x, t.y + 0.6, t.z, '#55e6ff', 21, 1.15);
      burstSparks(t.x, t.y + 15.6, t.z, '#7fe8ff', 10, 5, 0.6, 0);
      if (S.time - (W.lastNetToast || -99) > 7) { W.lastNetToast = S.time; toast('📶 信号塔同步完成：' + hit + ' 名居民被感染', 'cyan'); }
    }
  }
}
function updateMotes(dt) {
  const P = S.player;
  for (let i = 0; i < W.motes.length; i++) {
    const m = W.motes[i];
    if (m.collected) {
      m.respawn -= dt;
      if (m.respawn <= 0) m.collected = false;
      continue;
    }
    const dx = P.x - m.x, dz = P.z - m.z, dy = P.y - m.y;
    if (dx * dx + dz * dz < 3.4 && Math.abs(dy) < 3.2) {
      m.collected = true; m.respawn = 32; m.sprite.visible = false;
      S.activity = Math.min(maxActivity(), S.activity + 12);
      S.energy += 2; S.stats.dnaEarned += 2;
      burstSparks(m.x, m.y, m.z, '#c6ff6e', 12, 2.6, 0.6, 0);
      spawnRing(m.x, Math.max(0.3, terrainHeight(m.x, m.z) + 0.4), m.z, '#c6ff6e', 2.4, 0.5);
      pulseEnergy(); W.healFlash = 0.32;
      if (S.time - W.lastMoteToast > 6) { W.lastMoteToast = S.time; toast('🌿 吸收生物质：活性 +12 · DNA +2', ''); }
    }
  }
}

/* ---------------- 气溶胶 ---------------- */
function tryAerosol() {
  if (S.screen !== 'playing' || S.paused) return false;
  if (S.mode === 'parasitic' && S.sporeState === 'attached') return false;
  const lv = up('air'); if (lv <= 0) return false;
  if (S.airCooldown > 0) return false;
  const cost = airCost();
  if (S.energy < cost) {
    if (S.time - S.noDnaWarnAt > 1.6) { S.noDnaWarnAt = S.time; toast('DNA 不足：气溶胶需要 ' + cost + ' DNA', 'warn'); }
    return false;
  }
  S.energy -= cost; S.airCooldown = airCdMax(); S.actionCooldown = 0.25;
  const R = airRadius(), P = S.player;
  const ringY = Math.max(terrainHeight(P.x, P.z) + 0.4, P.y - 0.7, 0.3);
  spawnRing(P.x, ringY, P.z, '#b9ff5c', R, 0.9);
  burstMist(P.x, P.y, P.z, '#a4ff5a', 28, R * 0.52, 1.25);
  addExposure(14);
  let hCount = 0, aCount = 0;
  for (let i = 0; i < W.humans.length; i++) {
    const h = W.humans[i];
    if (h.state !== 'sus') continue;
    if (h.indoor && !(S.indoors && S.indoors.chunk === h.chunk)) continue;
    // v2.1：气溶胶免疫是特征节点「aerosolShield」—— 只有病毒被发现后（医护戴上防护面罩）才挂载；解锁前气溶胶照常感染医护
    if (h.kind === 'medic' && featureUnlocked('aerosolShield') && lv < 2) continue;
    const dx = h.x - P.x, dz = h.z - P.z, dy = (h.y + 1) - P.y;
    if (dx * dx + dz * dz + dy * dy * 0.35 <= R * R) {
      if (exposeHuman(h, 'airborne')) hCount++;
    }
  }
  if (lv >= 2 && up('animal') > 0) {
    for (let i = 0; i < W.animals.length; i++) {
      const a = W.animals[i];
      if (a.infected) continue;
      const dx = a.x - P.x, dz = a.z - P.z, dy = a.y - P.y;
      if (dx * dx + dz * dz + dy * dy <= R * R) { if (infectAnimal(a, true)) aCount++; }
    }
  }
  if (hCount || aCount) toast('☁ 气溶胶扩散：' + hCount + ' 人暴露' + (aCount ? ' · ' + aCount + ' 只动物感染' : ''), 'cyan');
  else if (S.time - W.lastAirMiss > 2.2) { W.lastAirMiss = S.time; toast('☁ 气溶胶已释放，但范围内没有未感染者', 'cyan'); }
  pulseEnergy();
  return true;
}

/* =========================================================================
 * 消杀无人机
 * ========================================================================= */
function spawnDrone() {
  const ang = Math.random() * Math.PI * 2, dist = 44;
  const x = S.player.x + Math.cos(ang) * dist, z = S.player.z + Math.sin(ang) * dist;
  const y = Math.max(S.player.y + 9, terrainHeight(x, z) + 15);
  const group = makeDroneGroup();
  const d = { group, x, y, z, state: 'chase', age: 0, lost: 0, rot: rand(0, 6.28), sprayAcc: 0, lx: 0, lz: 0, leaveT: 0 };
  group.position.set(x, y, z);
  W.drones.push(d);
  S.droneCooldown = S.endless ? Math.max(9, 24 - endlessWave() * 2) : 24;
  S.exposure = Math.max(0, Math.min(S.exposure, exposureThreshold() - 24));
  S.exposureDelay = 1.0;
  showBanner('🚁 消杀无人机出动了！', '加速逃跑、升空、潜入水中或钻进屋里甩开它；附着宿主也能隐身（按 T 还能瞬移）', 'danger', 3200);
  toast('⚠ 暴露度达到阈值，消杀无人机正在锁定你', 'warn');
  saveGame();
}
function removeDrone(i) {
  const d = W.drones[i];
  if (d.group && d.group.parent) scene.remove(d.group);
  W.drones.splice(i, 1);
}
function updateDrones(dt) {
  const attached = S.mode === 'parasitic' && S.sporeState === 'attached';
  const hidden = attached || !!S.indoors;
  const maxD = (outbreakLevel() >= 3 ? 2 : 1) + (S.endless ? Math.min(2, Math.floor(endlessWave() / 4)) : 0);
  if (!hidden && S.exposure >= exposureThreshold() && S.droneCooldown <= 0 && W.drones.length < maxD && S.activity > 0) spawnDrone();
  let hurt = false;
  for (let i = W.drones.length - 1; i >= 0; i--) {
    const d = W.drones[i];
    d.age += dt; d.rot += dt * 3.2;
    const P = S.player;
    if (d.state === 'leave') {
      d.x += d.lx * 15 * dt; d.z += d.lz * 15 * dt; d.y += 13 * dt;
      d.leaveT -= dt;
      if (d.leaveT <= 0 || d.age > 40) { removeDrone(i); continue; }
    } else {
      const dx = P.x - d.x, dz = P.z - d.z, dy = (P.y + 5) - d.y;
      const hd = Math.hypot(dx, dz), td = Math.sqrt(hd * hd + dy * dy);
      if (hd > 0.01) { const stp = Math.min(hd, 8.2 * dt); d.x += dx / hd * stp; d.z += dz / hd * stp; }
      if (Math.abs(dy) > 0.1) d.y += Math.sign(dy) * Math.min(Math.abs(dy), 5.5 * dt);
      if (hidden) d.lost += dt * (attached ? 4.5 : 2.8);
      if (td > 62) d.lost += dt;
      if (d.lost > 3.4 || d.age > 30) {
        d.state = 'leave'; d.leaveT = 3.0;
        const a = Math.random() * 6.283; d.lx = Math.cos(a); d.lz = Math.sin(a);
        toast('✅ 已甩开消杀无人机', '');
      }
      if (!hidden && hd < 14 && Math.abs(P.y - d.y) < 11.5) {
        S.activity = Math.max(0, S.activity - droneDamagePerSec() * dt);
        hurt = true; W.healFlash = 0;
        d.sprayAcc += dt;
        while (d.sprayAcc > 0.055) {
          d.sprayAcc -= 0.055;
          spawnMist(d.x + rand(-4.5, 4.5), d.y - 1.2 + rand(-1.2, 1.2), d.z + rand(-4.5, 4.5), rand(-1.4, 1.4), -3.5 - rand(0, 2), rand(-1.4, 1.4), 1.5, 0.42, 0.8, 0.42, 0.3);
        }
        if (S.activity <= 0) { d._killed = true; }
      }
    }
    d.group.position.set(d.x, d.y + Math.sin(d.age * 5) * 0.25, d.z);
    d.group.rotation.y = d.rot;
    const rots = d.group.userData.rotors;
    if (rots) for (let r = 0; r < rots.length; r++) rots[r].rotation.y = d.rot * 9 * (r % 2 ? 1 : -1);
  }
  if (hurt) W.hurtFlash = 0.28;
  ENV.droneHurting = hurt;
  if (W.drones.some(d => d._killed)) { die('被消杀无人机的消毒雾耗尽活性'); }
}

/* =========================================================================
 * 玩家移动 / 环境 / 模拟步进
 * ========================================================================= */
function updatePlayerMovement(dt) {
  const P = S.player;
  let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + input.joyY;
  let r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + input.joyX;
  const mag = Math.hypot(f, r);
  if (mag > 1) { f /= mag; r /= mag; }
  const yaw = S.camYaw;
  const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw);
  const rgtX = Math.cos(yaw), rgtZ = -Math.sin(yaw);
  const sprint = (keys.ShiftLeft || keys.ShiftRight || input.joySprint) && mag > 0.15;
  const speed = sprint ? 19.5 : 13.5;
  const tvx = (fwdX * f + rgtX * r) * speed, tvz = (fwdZ * f + rgtZ * r) * speed;
  const upIn = input.up || keys.Space;
  const dnIn = input.down || keys.KeyC || keys.ControlLeft;
  const tvy = upIn ? 11.5 : dnIn ? -12.5 : 0;
  const k = 1 - Math.exp(-dt * 9);
  W.vel.x = lerp(W.vel.x, tvx, k); W.vel.z = lerp(W.vel.z, tvz, k); W.vel.y = lerp(W.vel.y, tvy, 1 - Math.exp(-dt * 11));
  // 水平移动分轴碰撞：高楼在楼顶以下挡人，民宅只挡墙、可从门洞进屋
  const nx = P.x + W.vel.x * dt;
  if (!playerBlockedAt(nx, P.z, P.y)) P.x = nx; else W.vel.x *= 0.15;
  const nz = P.z + W.vel.z * dt;
  if (!playerBlockedAt(P.x, nz, P.y)) P.z = nz; else W.vel.z *= 0.15;
  // 垂直移动：从楼顶上方往下降会落在楼顶
  P.y = roofClampY(P.x, P.z, P.y, P.y + W.vel.y * dt);
  const g0 = terrainHeight(P.x, P.z);
  const gh = Math.max(g0 + 1.0, WATER_LEVEL + 0.25);
  if (P.y < gh) P.y = Math.min(gh, P.y + (gh - P.y) * Math.min(1, dt * 18) + 0.02);
  if (!Number.isFinite(P.x) || !Number.isFinite(P.y) || !Number.isFinite(P.z)) {
    P.x = SPAWN_X; P.z = SPAWN_Z; P.y = Math.max(terrainHeight(SPAWN_X, SPAWN_Z) + 2.6, 1.5); W.vel.x = W.vel.y = W.vel.z = 0;
  }
  W.moving = Math.hypot(W.vel.x, W.vel.z) + Math.abs(W.vel.y) > 1.2;
  W.sprintActive = sprint && W.moving;
}
function updateChunksForPlayer() {
  // v2.2：以当前视角锚点加载/卸载区块（看人类时围绕人类流式加载）
  const A = camAnchorPos();
  const changed = refreshChunks(A.x, A.z);
  if (W.genQueue.length) processChunkQueue(W.genQueue.length > 20 ? 3 : 2);
}
function updateEnvironment(dt) {
  const P = S.player;
  const g0 = terrainHeight(P.x, P.z);
  const inWater = g0 < -0.35 && P.y < 1.4;
  const attached = S.mode === 'parasitic' && S.sporeState === 'attached';
  const el = ENV.el;
  let drain = 0, regen = 0;
  if (!attached) {
    if (el > -0.05) {
      const uvRes = [1, 0.5, 0.15][Math.min(2, up('uv'))];
      const modeMul = S.mode === 'free' ? 0.5 : 1.12;
      const altMul = P.y > 35 ? 1.18 : 1.0;
      const sunMul = Math.max(0.12, ENV.dayF);
      drain = 0.34 * sunMul * altMul * uvRes * modeMul;
      if (inWater) drain *= 0.18;
    } else {
      regen = S.mode === 'free' ? 0.55 : 0.34;
    }
    if (inWater && (el > -0.05 || regen > 0)) regen += 0.05;
    if (S.indoors) { drain *= 0.1; regen += 0.08; }
    S.activity = clamp(S.activity + (regen - drain) * dt, 0, maxActivity());
  }
  ENV.inWater = inWater; ENV.uvDrain = drain; ENV.regen = regen;
  if (P.y > S.stats.maxAlt) S.stats.maxAlt = P.y;
  if (S.activity <= 0 && S.screen === 'playing') die(inWater ? '活性耗尽' : (ENV.night ? '活性耗尽' : '被日光灼烧至失活'));
}
function updateTrail(dt) {
  if (S.mode === 'parasitic' && S.sporeState === 'attached') return;
  trailAccum -= dt;
  if (trailAccum > 0) return;
  trailAccum = 0.05;
  if (!W.moving) return;
  const P = S.player;
  let col = S.mode === 'parasitic' && S.sporeState !== 'invaded' ? '#ff7aa8' : S.mode === 'free' ? '#ffb24d' : '#9dff3a';
  _c.set(col);
  spawnSpark(P.x + rand(-0.3, 0.3), P.y - 0.25 + rand(-0.3, 0.3), P.z + rand(-0.3, 0.3),
    -W.vel.x * 0.05 + rand(-0.4, 0.4), -0.25 + rand(-0.3, 0.3), -W.vel.z * 0.05 + rand(-0.4, 0.4), 0.5, _c.r, _c.g, _c.b, -0.2);
}
function updateExposure(dt) {
  if (S.exposureDelay > 0) S.exposureDelay -= dt;
  else S.exposure = Math.max(0, S.exposure - 2.0 * dt);
}

/* ---------------- v2：瞬移 / 倍速 / 室内 / 跨国 / 解药 ---------------- */
function doTeleport() {
  if (S.screen !== 'playing') return false;
  if (S.paused) return false;
  if (S.mode === 'parasitic' && S.sporeState === 'attached') { toast('附着在宿主身上时不能瞬移（先按 F 脱离）', 'warn'); return false; }
  if (S.teleportCooldown > 0) { toast('⚡ 瞬移冷却中：还要 ' + Math.ceil(S.teleportCooldown) + ' 秒', 'warn'); return false; }
  const yaw = S.camYaw;
  const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
  let tx = S.player.x + dx * TELEPORT_DIST, tz = S.player.z + dz * TELEPORT_DIST;
  // 落点尽量避开高楼
  for (let a = 0; a < 6; a++) {
    const cx = Math.floor((tx + CHUNK / 2) / CHUNK), cz = Math.floor((tz + CHUNK / 2) / CHUNK);
    const info = chunkInfo(cx, cz);
    let hit = false;
    if (info.buildings.length && !info.ocean) {
      for (let i = 0; i < info.buildings.length; i++) {
        const b = info.buildings[i];
        if (Math.abs(tx - b.x) < b.w / 2 + 2.2 && Math.abs(tz - b.z) < b.d / 2 + 2.2) { hit = true; break; }
      }
    }
    if (!hit) break;
    tx += dx * 13; tz += dz * 13;
  }
  const ox = S.player.x, oy = S.player.y, oz = S.player.z;
  spawnRing(ox, Math.max(oy - 1, terrainHeight(ox, oz) + 0.4), oz, '#55e6ff', 12, 0.8);
  burstSparks(ox, oy, oz, '#55e6ff', 30, 7, 0.8, 0);
  const ty = Math.max(terrainHeight(tx, tz) + 9, 10);
  S.player.x = tx; S.player.z = tz; S.player.y = ty;
  if (W.vel) { W.vel.x = W.vel.y = W.vel.z = 0; }
  W.camSnap = true; W.camHit = 1; W.camPos = null;
  S.teleportCooldown = TELEPORT_CD; S.stats.teleports = (S.stats.teleports || 0) + 1;
  refreshChunks(tx, tz, true);
  loadAreaNow(tx, tz, 2);
  processChunkQueue(18);
  S.indoors = null;
  spawnRing(tx, Math.max(ty - 2, terrainHeight(tx, tz) + 0.4), tz, '#55e6ff', 16, 0.9);
  burstSparks(tx, ty, tz, '#9ff5d0', 26, 6, 0.9, 0);
  toast('⚡ 瞬移！向前跨越 ' + TELEPORT_DIST + 'm（冷却 120 秒）', 'cyan');
  saveGame();
  updateHUD(true);
  return true;
}
function cycleSpeed() {
  const order = [1, 2, 0.25];
  const i = order.indexOf(S.speed || 1);
  S.speed = order[(i + 1) % order.length];
  if (S.screen === 'playing') toast('⏱ 游戏速度 ' + S.speed + '×', 'cyan');
  updateHUD(true);
  return S.speed;
}
function updateIndoor() {
  const P = S.player;
  let found = null;
  if (!(S.mode === 'parasitic' && S.sporeState === 'attached')) {
    const ch = W.chunks.get(keyFor(P.x, P.z));
    if (ch && ch.info.houses && ch.info.houses.length) {
      for (let i = 0; i < ch.info.houses.length; i++) {
        const h = ch.info.houses[i];
        if (P.x > h.ix0 && P.x < h.ix1 && P.z > h.iz0 && P.z < h.iz1 && P.y < h.y + h.h + 0.35 && P.y > h.y - 2.0) { found = { chunk: ch, house: h, idx: i }; break; }
      }
    }
  }
  const prev = S.indoors;
  if (found && (!prev || prev.house !== found.house)) {
    const th = (typeof HOUSE_THEMES !== 'undefined' && HOUSE_THEMES[found.house.theme % HOUSE_THEMES.length]) || '民宅';
    toast('🏠 进入室内（' + th + '）：紫外线 -90% · 无人机丢失目标', 'cyan');
  } else if (!found && prev) {
    if (S.time - (W.lastDoorToast || -99) > 2.5) { W.lastDoorToast = S.time; toast('🚪 离开室内', ''); }
  }
  S.indoors = found;
}
function updateCountry() {
  const P = S.player;
  const reg = regionAt(P.x, P.z);
  if (reg.ocean) {
    if (!S.curOcean && S.time - (W.lastOceanToast || -99) > 12) { W.lastOceanToast = S.time; toast('🌊 进入公海：贴着海面低飞可以浸水躲太阳，也能继续飞越去下个国家', 'cyan'); }
    S.curOcean = true; S.curCountry = null; S.curCountryId = null; ENV.ocean = true;
    return;
  }
  ENV.ocean = false;
  const prevId = S.curCountryId, prevLand = S.lastCountryId || null;
  S.curOcean = false;
  if (reg.id !== prevId) {
    S.curCountryId = reg.id; S.curCountry = reg.name;
    if (prevLand && prevLand !== reg.id && S.time - (W.lastCrossToast || -99) > 6) {
      W.lastCrossToast = S.time;
      showBanner('🌍 跨国！进入「' + reg.name + '」', '新的国家、新的城市；首次输入他国还有 DNA 奖励', 'info', 3000);
    }
    if (!S.visited[reg.id]) {
      S.visited[reg.id] = 1;
      const vc = Object.keys(S.visited).length;
      S.stats.countries = vc;
      if (prevLand && prevLand !== reg.id) {
        S.energy += 8; S.stats.dnaEarned += 8; pulseEnergy();
        toast('🌍 首次输入「' + reg.name + '」：+8 DNA（已踏足 ' + vc + ' 国）', 'gold');
      }
    }
    S.lastCountryId = reg.id;
  } else if (!S.lastCountryId) S.lastCountryId = reg.id;
}
/* ---------------- v2.1：医院发现触发链 + 解药研究开关 ---------------- */
function triggerVirusDiscovery(how, hx, hz) {
  if (S.virusDiscovered) return false;
  S.virusDiscovered = true; S.researchUnlocked = true;
  S.discoveredAt = S.time; S.discoveredBy = how || 'hospital';
  S.cure = 0; S.cureStage = 0; S.curePhase = 'research'; S.lastCureToast = -99;
  const shield = unlockFeature('aerosolShield');   // 人类进入防疫状态：医护人员戴面罩 → 解锁气溶胶免疫特征
  if (typeof hx === 'number' && typeof hz === 'number') {
    spawnRing(hx, Math.max(terrainHeight(hx, hz) + 0.6, 0.6), hz, '#ff5c5c', 9, 1.0);
    burstSparks(hx, terrainHeight(hx, hz) + 1.4, hz, '#ff6b6b', 10, 3.0, 0.6, 0);
  }
  const howLabel = ({ 'virus-enter': '病毒本体闯入医院', 'infected-enter': '有症状感染者在医院被检测到', 'zombie-enter': '丧尸闯入医院', 'infection-in-hospital': '医院内发生感染', 'death-in-hospital': '医院内出现死亡/转化', 'human-test': '医院实验室检测样本', 'human-sample': '人类采样送检', 'symptom-hospital': '有症状感染者到医院就诊被检测出', 'free-panel': '自由面板强制触发', 'test': '测试触发' })[how] || '医院检测到异常';
  showBanner('🏥 病毒被发现了！', howLabel + ' · 人类进入防疫状态：居民开始逃跑躲屋，医护人员戴面罩救人并启动「解药研究」阶段（0%→100%，感染者越多越慢）' + (shield ? '' : ''), 'danger', 4200);
  toast('🔬 解药研究阶段启动：研究到 100% 会进入「开发阶段」，开发完人类就赢了', 'warn');
  saveGame(); UI.lastActionKey = ''; UI.lastGuide = '';
  return true;
}
// 每步检测：病毒本体 / 暴露者 / 丧尸进入任意已加载区块的医院区域 → 被发现
function updateHospitalDiscovery() {
  if (S.virusDiscovered || S.screen !== 'playing') return false;
  const P = S.player;
  for (const ch of W.chunks.values()) {
    const hs = ch.info.hospitals; if (!hs || !hs.length) continue;
    for (let k = 0; k < hs.length; k++) {
      const hp = hs[k], zr = hp.zone || 5;
      const x0 = hp.x - hp.w / 2 - zr, x1 = hp.x + hp.w / 2 + zr, z0 = hp.z - hp.d / 2 - zr, z1 = hp.z + hp.d / 2 + zr;
      // ① 病毒本体闯进医院区域（监控/人群看到异常病毒体）
      if (P.x > x0 && P.x < x1 && P.z > z0 && P.z < z1 && P.y < hp.y + hp.h + 1.5 && P.y > hp.y - 2) return triggerVirusDiscovery('virus-enter', P.x, P.z);
      // ② 暴露者 / 丧尸进入医院区域 → 感染与异常行为被检测到
      const hl = ch.humans;
      for (let i = 0; i < hl.length; i++) {
        const h = hl[i];
        if (!h.alive || h.indoor) continue;
        if (h.state !== 'exp' && h.state !== 'zombie') continue;
        // v2.3：无症状/轻微咳嗽（0~1 期）的人来医院看小病/路过不会被检测成未知丧尸病毒；有明确症状（≥2 期）或丧尸才会被检测到
        if (h.state === 'exp' && (h.symp | 0) < 2) continue;
        if (h.x > x0 && h.x < x1 && h.z > z0 && h.z < z1) return triggerVirusDiscovery(h.state === 'zombie' ? 'zombie-enter' : (h.hospSeek ? 'symptom-hospital' : 'infected-enter'), h.x, h.z);
      }
    }
  }
  return false;
}
function curePhaseLabel() {
  if (!S.virusDiscovered) return '未发现';
  if (!S.researchUnlocked) return '研究已关闭';
  const cv = clamp(S.cure || 0, 0, 100);
  if (cv >= 100) return '已完成（人类已量产解药）';
  const pct = Math.floor(curePhasePct(cv));
  return cv >= CURE_RESEARCH_END ? '开发阶段 ' + pct + '%' : '研究阶段 ' + pct + '%';
}
function cureRatePerSec() {
  // v2.1/v2.5：解药默认关闭 —— 没被医院发现（virusDiscovered / researchUnlocked=false）进度恒 0，人类不能凭空发现病毒
  if (!S.virusDiscovered || !S.researchUnlocked) return 0;
  if (S.hasEscaped) return 0;   // 逃脱成功后冻结进度（自由型破界逃逸 / 无尽模式破界冲击之后都冻结）
  const dev = (S.cure || 0) >= CURE_RESEARCH_END;   // false=研究阶段，true=开发阶段
  // 感染越多越慢：研究阶段看总感染数（/160，最多拖慢 72%）；开发阶段还要看医护存亡（/200，最多拖慢 82%）
  const infF = dev ? 1 - 0.82 * Math.min(1, S.infectedTotal / 200) : 1 - 0.72 * Math.min(1, S.infectedTotal / 160);
  const pool = Math.max(4, S.medicsPool || MEDIC_POOL0);
  let r = dev ? (0.030 + 0.0075 * pool) * infF : (0.045 + 0.0105 * pool) * infF;
  let local = 0;
  for (let i = 0; i < W.humans.length && local < 6; i++) { const h = W.humans[i]; if (h.alive && h.state === 'sus' && h.kind === 'medic') local++; }
  r *= 1 + (dev ? 0.04 : 0.05) * local;
  if (S.endless) r *= 1 + 0.2 * endlessWave();
  return r;
}
function updateCure(dt) {
  // v2.1：发现前人类处于未知状态 —— 不计算、不增长，进度恒 0，阶段 none
  if (!S.virusDiscovered || !S.researchUnlocked) { S.cure = 0; S.cureStage = 0; S.curePhase = 'none'; return; }
  if (S.curePhase === 'done' || S.cure >= 100) { S.curePhase = 'done'; return; }
  if (S.hasEscaped) return;   // 逃脱成功后冻结进度（含无尽模式）
  const r = cureRatePerSec();
  if (r <= 0) return;
  const before = S.cure || 0, wasPhase = S.curePhase || curePhaseOf(before, true, true);
  S.cure = Math.min(100, S.cure + r * dt);   // 总进度 0→50 研究阶段、50→100 开发阶段（各自阶段内 0→100%）
  S.cureStage = S.cure >= 75 ? 3 : S.cure >= 50 ? 2 : S.cure >= 25 ? 1 : 0;
  const phase = S.cure >= 100 ? 'done' : (S.cure >= CURE_RESEARCH_END ? 'development' : 'research');
  if (phase !== S.curePhase) {
    S.curePhase = phase;
    if (phase === 'development') {
      // 研究 100% 完成 → 自动进入开发阶段（临床试验 / 量产），阶段进度从 0% 重新计
      showBanner('🔬 解药研究完成 → 进入「开发阶段」', '人类开始临床试验与量产开发（开发 0% → 100%）；感染越多开发越慢，感染医护 / 拖时间还能压住它', 'danger', 4200);
      toast('🧪 解药进入「开发阶段」：开发到 100% 人类就赢了，快去感染医护人员或冲破封锁线', 'warn');
      burstSparks(S.player.x, S.player.y, S.player.z, '#9ff5d0', 6, 2.0, 0.5, 0.2);
    } else if (phase === 'done') {
      cureDefeat();
      return;
    }
    saveGame();
  }
  // 阶段内节点提示
  if (S.curePhase === 'research' && before < 25 && S.cure >= 25 && S.time - (S.lastCureToast || -99) > 4) { S.lastCureToast = S.time; toast('🔬 人类解药研究 50%…感染白大褂红十字的医护人员能拖慢研发', 'warn'); }
  else if (S.curePhase === 'research' && before < 43 && S.cure >= 43 && S.time - (S.lastCureToast || -99) > 4) { S.lastCureToast = S.time; toast('🔬 人类研究快完成了（研究 85%+），之后会进入开发阶段！', 'warn'); }
  else if (S.curePhase === 'development' && before < 75 && S.cure >= 75 && S.time - (S.lastCureToast || -99) > 4) { S.lastCureToast = S.time; showBanner('🧪 人类疫苗开发过半！', '开发完成前冲破封锁线，或者去感染医护人员拖慢他们', 'danger', 3600); }
}

function simStep(dt) {
  if (S.screen !== 'playing' || S.paused) return;
  S.time += dt;
  S.dayTime = (S.dayTime + dt / DAY_LEN) % 1;
  S.actionCooldown = Math.max(0, S.actionCooldown - dt);
  S.airCooldown = Math.max(0, S.airCooldown - dt);
  S.droneCooldown = Math.max(0, S.droneCooldown - dt);
  S.teleportCooldown = Math.max(0, (S.teleportCooldown || 0) - dt);
  if (S.endless) {
    const wv = endlessWave(); S.wave = wv;
    if (wv > (S.stats.maxWave || 1)) {
      S.stats.maxWave = wv;
      if (S.time - (W.lastWaveToast || -99) > 6) { W.lastWaveToast = S.time; toast('♾ 世界警报升级：Lv.' + wv + '（无人机更多、解药更快）', 'warn'); }
    }
  }

  // v2.2 自由模式：控制对象校验（受控人类失效 → 退回无控制）
  if (inFree() && S.playerControl === 'human' && W.ctlHuman && !activeCtlHuman()) {
    releaseCtlHuman(); S.playerControl = 'none';
    toast('🎮 受控人类已不可用，已切到「无控制」（AI 接管）', 'warn');
    renderFreePanel();
  }
  // 输入只作用于受控实体：控制病毒 → 手动移动；否则病毒交 AI 接管
  if (inFree() && S.playerControl !== 'parasite') updateVirusAI(dt);
  else if (S.mode === 'parasitic' && S.sporeState === 'attached') updateAttachment(dt);
  else updatePlayerMovement(dt);
  if (S.screen !== 'playing') return;

  updateChunksForPlayer();
  updateIndoor();
  updateCountry();
  updateHospitalDiscovery();
  updateEnvironment(dt);
  if (S.screen !== 'playing') return;

  updateHumans(dt);
  updateAnimals(dt);
  updateSources(dt);
  updateTowers(dt);
  updateSpores(dt);
  updateMotes(dt);
  updateDrones(dt);
  if (S.screen !== 'playing') return;
  // v2.2 自由模式规则开关（显式打开才生效）
  if (inFree()) {
    const fcfg = freeCfg();
    if (fcfg.god && S.activity < 65) S.activity = 65;
    if (fcfg.infRes && S.energy < 500) S.energy = 500;
  }
  updateExposure(dt);
  updateTrail(dt);
  updateCure(dt);
  if (S.screen !== 'playing') return;

  // 防卡死保底：当 DNA 连一次基础接触都不够时，环境中的游离基因片段会缓慢补充（3.5 秒 +1 DNA）
  if (S.mode !== 'parasitic' || S.sporeState === 'invaded') {
    if (S.energy < touchCost()) {
      S.dnaPity = (S.dnaPity || 0) + dt;
      if (S.dnaPity >= 3.5) {
        S.dnaPity = 0; S.energy += 1; pulseEnergy();
        if (S.time - (W.lastPityToast || -99) > 12) { W.lastPityToast = S.time; toast('🧬 环境中的游离基因片段：DNA +1', ''); }
      }
    } else S.dnaPity = 0;
  }

  // 自动存档（每 4 秒）
  saveAccum += dt;
  if (saveAccum >= 4) { saveAccum = 0; saveGame(); }
}

/* =========================================================================
 * 相机
 * ========================================================================= */
function pointInBuilding(x, y, z) {
  const ch = W.chunks.get(keyFor(x, z));
  if (!ch) return false;
  const bs = ch.info.buildings;
  for (let i = 0; i < bs.length; i++) {
    const b = bs[i];
    if (x > b.x - b.w / 2 - 0.35 && x < b.x + b.w / 2 + 0.35 && z > b.z - b.d / 2 - 0.35 && z < b.z + b.d / 2 + 0.35 && y < b.y + b.h + 0.8) return true;
  }
  return false;
}
/* 从目标点向期望机位采样；若穿过建筑，返回可用的最大比例（0~1） */
function clampCameraByBuildings(tx, ty, tz, dx, dy, dz) {
  const steps = 18;
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    if (pointInBuilding(tx + (dx - tx) * k, ty + (dy - ty) * k, tz + (dz - tz) * k)) return Math.max(0.12, (i - 1) / steps - 0.02);
  }
  return 1;
}
function updateCamera(dt, t) {
  if (S.screen === 'start') {
    // 开始页镜头：从广场南侧缓慢摆动，看向喷泉、人群与远处霓虹楼群（与开局镜头同构图，更开阔）
    const gyF = terrainHeight(0, 0);
    let dx = -2.5 + Math.sin(t * 0.13) * 3.4;
    let dz = 9.2 + Math.sin(t * 0.1) * 0.9;
    let dy = gyF + 7.8 + Math.sin(t * 0.17) * 0.7;
    const lookX = 0.6, lookY = gyF + 3.8, lookZ = 0;
    const k = clampCameraByBuildings(lookX, lookY, lookZ, dx, dy, dz);
    dx = lookX + (dx - lookX) * k; dz = lookZ + (dz - lookZ) * k; dy = lookY + (dy - lookY) * k;
    camera.position.set(dx, dy, dz);
    camera.lookAt(lookX, lookY, lookZ);
    if (Math.abs(camera.fov - 58) > 0.05) { camera.fov = 58; camera.updateProjectionMatrix(); }
    return;
  }
  // v2.2：视角切换 —— 相机目标跟随 playerView（human → 受控人类 / 最近人类；parasite → 病毒本体）
  const A = camAnchorPos();
  const tx = A.x, ty = A.y, tz = A.z;
  if (W.camSnap || !W.camPos || !W.camTgt) {
    W.camTgt = { x: tx, y: ty, z: tz };
    W.camPos = {
      x: tx + Math.sin(S.camYaw) * Math.cos(S.camPitch) * S.camDist,
      y: ty + Math.sin(S.camPitch) * S.camDist,
      z: tz + Math.cos(S.camYaw) * Math.cos(S.camPitch) * S.camDist
    };
    W.camSnap = false;
  }
  const kT = 1 - Math.exp(-dt * 14), kP = 1 - Math.exp(-dt * 11);
  W.camTgt.x = lerp(W.camTgt.x, tx, kT); W.camTgt.y = lerp(W.camTgt.y, ty, kT); W.camTgt.z = lerp(W.camTgt.z, tz, kT);
  const cp = S.camPitch, cd = (S.indoors ? Math.min(S.camDist, 8.2) : S.camDist), cy = S.camYaw;
  let dx = W.camTgt.x + Math.sin(cy) * Math.cos(cp) * cd;
  let dy = W.camTgt.y + Math.sin(cp) * cd;
  let dz = W.camTgt.z + Math.cos(cy) * Math.cos(cp) * cd;
  const minY = terrainHeight(dx, dz) + 1.25;
  if (dy < minY) dy = minY;
  // 相机避让建筑：被挡住时立刻拉近，离开后再慢慢恢复
  const hit = clampCameraByBuildings(W.camTgt.x, W.camTgt.y, W.camTgt.z, dx, dy, dz);
  if (W.camHit === undefined || W.camHit > 1) W.camHit = 1;
  W.camHit = hit < W.camHit ? hit : lerp(W.camHit, hit, 1 - Math.exp(-dt * 2.2));
  if (W.camHit < 0.999) {
    dx = W.camTgt.x + (dx - W.camTgt.x) * W.camHit;
    dy = W.camTgt.y + (dy - W.camTgt.y) * W.camHit;
    dz = W.camTgt.z + (dz - W.camTgt.z) * W.camHit;
    const my2 = terrainHeight(dx, dz) + 0.9;
    if (dy < my2) dy = my2;
  }
  W.camPos.x = lerp(W.camPos.x, dx, kP); W.camPos.y = lerp(W.camPos.y, dy, kP); W.camPos.z = lerp(W.camPos.z, dz, kP);
  camera.position.set(W.camPos.x, W.camPos.y, W.camPos.z);
  camera.lookAt(W.camTgt.x, W.camTgt.y, W.camTgt.z);
  const tfov = (S.screen === 'playing' && W.sprintActive) ? 70 : 62;
  if (Math.abs(camera.fov - tfov) > 0.05) { camera.fov = lerp(camera.fov, tfov, 1 - Math.exp(-dt * 5)); camera.updateProjectionMatrix(); }
}

/* =========================================================================
 * HUD / 提示 / 进化面板
 * ========================================================================= */
function setText(el, txt) { txt = String(txt); if (el && el._t !== txt) { el._t = txt; el.textContent = txt; } }
function setHTML(el, html) { if (el && el._h !== html) { el._h = html; el.innerHTML = html; } }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function pulseEnergy() {
  if (!dom.dnaChip) return;
  dom.dnaChip.classList.remove('pop'); void dom.dnaChip.offsetWidth; dom.dnaChip.classList.add('pop');
}
function pulseHp() { if (dom.hpHolder) { dom.hpHolder.classList.remove('pop'); void dom.hpHolder.offsetWidth; dom.hpHolder.classList.add('pop'); } }

function adaptKeys(t) {
  if (!UI.touch || !t) return t;
  return String(t)
    .replace(/按 E 或右下角大按钮/g, '点右下角大按钮')
    .replace(/按 E/g, '点互动键')
    .replace(/按 R/g, '点气溶胶键')
    .replace(/按 F/g, '点脱离键')
    .replace(/按 T/g, '点瞬移键')
    .replace(/按 X/g, '点倍速键')
    .replace(/按 B\/Tab|按 B/g, '点「进化」');
}
function updatePromptAndAction() {
  if (!dom.promptBox && !dom.actionText) return;
  const ctx = getActiveContext();
  const attached = S.mode === 'parasitic' && S.sporeState === 'attached';
  const pKey = ctx.type + '|' + (ctx.enabled ? 1 : 0) + '|' + (ctx.urgent ? 1 : 0) + '|' + ctx.prompt + '|' + ctx.btn + '|' + ctx.subBtn + '|' + (attached ? 1 : 0);
  if (pKey !== UI.lastActionKey) {
    UI.lastActionKey = pKey;
    if (dom.actionText) {
      dom.actionText.innerHTML = UI.touch ? '<span>' + escapeHtml(adaptKeys(ctx.prompt)) + '</span>' : ('<b>E</b> <span>' + escapeHtml(ctx.prompt) + '</span>');
      dom.actionText.classList.toggle('disabled', !ctx.enabled);
      dom.actionText.classList.toggle('urgent', !!ctx.urgent);
    }
    if (dom.btnActMain) dom.btnActMain.textContent = ctx.btn;
    if (dom.btnActSub) dom.btnActSub.textContent = ctx.subBtn || '';
    if (dom.btnAct) {
      dom.btnAct.disabled = !ctx.enabled;
      dom.btnAct.classList.toggle('urgent', !!ctx.urgent);
    }
    if (dom.btnDetach) dom.btnDetach.classList.toggle('hidden', !attached);
  }
  const g = buildGuide(ctx);
  if (g !== UI.lastGuide) { UI.lastGuide = g; if (dom.guideText) dom.guideText.textContent = adaptKeys(g); }
}

function updateHUD() {
  if (!dom.hpText) return;
  const P = S.player, maxA = maxActivity();
  setText(dom.hpText, Math.round(S.activity) + '/' + maxA + (S.mode === 'free' ? ' · 自由' : ' · 寄生'));
  const hpPct = clamp(S.activity / maxA * 100, 0, 100);
  dom.hpFill.style.width = hpPct.toFixed(1) + '%';
  if (dom.hpHolder) dom.hpHolder.classList.toggle('low', hpPct < 30);
  setText(dom.dnaText, S.energy);
  setText(dom.altText, Math.max(0, Math.round(P.y)));
  setText(dom.coordText, 'X ' + Math.round(P.x) + ' · Z ' + Math.round(P.z));
  const hudAttached = S.mode === 'parasitic' && S.sporeState === 'attached';
  let hudTxt = S.mode === 'parasitic' ? (S.sporeState === 'invaded' ? '寄生型 · 已侵入' : hudAttached ? '寄生型 · 已附着' : '寄生型 · 游离孢子') : '自由型 · 独立存活';
  if (S.endless) hudTxt = '♾ 无尽 · 警报 Lv.' + endlessWave();
  if (S.indoors) hudTxt = '🏠 ' + hudTxt;
  setText(dom.hudMode, UI.touch ? hudTxt.replace(/ · /g, '·') : hudTxt);
  // 国家 / 公海
  setText(dom.countryText, S.curOcean ? '🌊 公海' : (S.curCountry ? '🌍 ' + S.curCountry : '🌍 …'));
  // 人类解药研发进度（v2.1：未被医院发现前显示「未发现」，进度条恒 0 且不增长）
  if (dom.cureFill) {
    if (!S.virusDiscovered || !S.researchUnlocked) {
      dom.cureFill.style.width = '0%';
      if (dom.cureHolder) dom.cureHolder.classList.remove('hot');
      if (dom.cureRow) { dom.cureRow.classList.remove('hot'); dom.cureRow.classList.add('undiscovered'); dom.cureRow.classList.remove('dev', 'done'); }
      if (dom.cureIco) dom.cureIco.textContent = '💉';
      setText(dom.cureText, S.virusDiscovered ? '已暂停' : '未发现');
    } else {
      // v2.5：解药两阶段 —— 研究 0→100%（总进度 0→50）→ 开发 0→100%（总进度 50→100）→ 完成（人类胜利）
      const cv = clamp(S.cure || 0, 0, 100);
      const ph = cv >= 100 ? 'done' : (cv >= CURE_RESEARCH_END ? 'development' : 'research');
      const pct = clamp(curePhasePct(cv), 0, 100);
      dom.cureFill.style.width = (ph === 'done' ? 100 : pct).toFixed(1) + '%';
      const hot = cv >= 70;
      if (dom.cureHolder) dom.cureHolder.classList.toggle('hot', hot);
      if (dom.cureRow) {
        dom.cureRow.classList.remove('undiscovered'); dom.cureRow.classList.toggle('hot', hot);
        dom.cureRow.classList.toggle('dev', ph === 'development'); dom.cureRow.classList.toggle('done', ph === 'done');
        dom.cureRow.title = ph === 'research' ? '解药·研究阶段：' + Math.floor(pct) + '%（研究到 100% 后自动进入开发阶段）'
          : ph === 'development' ? '解药·开发阶段（临床试验 / 量产）：' + Math.floor(pct) + '%（开发到 100% 人类获胜）'
          : '解药已量产 —— 人类胜利';
      }
      if (dom.cureIco) dom.cureIco.textContent = ph === 'research' ? '🔬' : '💉';
      setText(dom.cureText, ph === 'done' ? '完成' : (ph === 'research' ? '研究' : '开发') + Math.floor(pct) + '%' + (hot ? ' ⚠' : ''));
    }
  }
  // v2.2 自由模式芯片 / 按钮
  if (dom.freeChip) setText(dom.freeChip, inFree() ? ('🛠 自由 · 控' + (S.playerControl === 'human' ? '人类' : S.playerControl === 'none' ? '无' : '病毒') + ' · 看' + (S.playerView === 'human' ? '人类' : '病毒')) : '🛠 标准');
  if (dom.freeChip) dom.freeChip.classList.toggle('on', inFree());
  if (dom.btnFree) dom.btnFree.classList.toggle('on', inFree());
  if (UI.freeOpen) updateFreeLive();
  // 瞬移 / 倍速按钮
  if (dom.btnTeleport) {
    const cd = S.teleportCooldown || 0, cool = cd > 0;
    const canTp = !cool && !hudAttached;
    if (dom.btnTeleport._cool !== canTp) { dom.btnTeleport._cool = canTp; dom.btnTeleport.classList.toggle('cooling', !canTp); }
    setText(dom.teleLabel, cool ? '⏳ ' + Math.ceil(cd) + 's' : (UI.touch ? '瞬移' : '⚡ 瞬移 T'));
  }
  if (dom.speedLabel) setText(dom.speedLabel, (S.speed || 1) + '×');
  if (dom.btnSpeed && dom.btnSpeed._sp !== S.speed) { dom.btnSpeed._sp = S.speed; dom.btnSpeed.classList.toggle('fast', (S.speed || 1) > 1); dom.btnSpeed.classList.toggle('slow', (S.speed || 1) < 1); }

  // 暴露度
  const exp = Math.round(S.exposure), thr = exposureThreshold();
  dom.expFill.style.width = clamp(exp, 0, 100) + '%';
  if (dom.expHolder) dom.expHolder.classList.toggle('hot', S.exposure >= thr - 15);
  setText(dom.expText, exp + '%');

  // 目标
  const infOk = S.infectedTotal >= ESC_INF, altOk = P.y >= ESC_ALT, lvl = outbreakLevel();
  setHTML(dom.obj1, '🦠 累计感染 <b>' + Math.min(S.infectedTotal, ESC_INF) + '/' + ESC_INF + '</b>');
  dom.obj1.classList.toggle('done', infOk);
  setHTML(dom.obj2, '☁ 升空 <b>' + Math.min(Math.round(P.y), ESC_ALT) + '/' + ESC_ALT + 'm</b>');
  dom.obj2.classList.toggle('done', altOk);
  if (S.endless) setHTML(dom.obj3, '♾ 警报 Lv.' + endlessWave() + ' · 🧟 ' + S.zombiesTotal);
  else setHTML(dom.obj3, '☣ Lv.' + lvl + ' · 🧟 ' + S.zombiesTotal);
  dom.obj3.classList.toggle('done', lvl >= 3);
  setText(dom.infText, S.infectedTotal);
  setText(dom.zomText, S.zombiesTotal);
  let srcN = 0;
  for (let i = 0; i < W.sources.length; i++) if (W.sources[i].infected) srcN++;
  for (let i = 0; i < W.towers.length; i++) if (W.towers[i].infected) srcN++;
  for (let i = 0; i < W.animals.length; i++) if (W.animals[i].infected) srcN++;
  setText(dom.srcText, srcN);

  // 逃逸按钮
  const attached = S.mode === 'parasitic' && S.sporeState === 'attached';
  const ready = infOk && altOk && !attached;
  if (dom.escapeBtn) {
    if (dom.escapeBtn._ready !== ready) { dom.escapeBtn._ready = ready; dom.escapeBtn.classList.toggle('ready', ready); }
    dom.escapeBtn.disabled = !(infOk && altOk);
  }
  let sub;
  if (infOk && altOk && attached) sub = '先按 F 脱离宿主，再点击逃逸';
  else if (ready && S.endless) sub = S.hasEscaped ? '已破界 · 无尽继续中' : '条件已达成 · 点击破界冲击（+15 DNA）';
  else if (ready) sub = S.hasEscaped ? '已逃逸 · 点击回顾结算' : '条件已达成 · 点击破界逃逸';
  else sub = '累计感染 ' + Math.min(S.infectedTotal, ESC_INF) + '/' + ESC_INF + ' · 高度 ' + Math.min(Math.round(P.y), ESC_ALT) + '/' + ESC_ALT + 'm';
  setText(dom.escapeBtnSub, sub);

  // 气溶胶按钮（触屏）
  const airLv = up('air');
  if (dom.btnAerosol) {
    dom.btnAerosol.classList.toggle('hidden', airLv <= 0);
    if (airLv > 0) {
      const cd = S.airCooldown;
      dom.btnAerosol.classList.toggle('cooling', cd > 0);
      dom.btnAerosol.classList.toggle('ready', cd <= 0 && S.energy >= airCost());
      setText(dom.btnAirSmall, cd > 0 ? cd.toFixed(1) + 's' : '气溶胶');
    }
  }

  // 可进化提示点
  let anyBuy = false;
  for (let i = 0; i < UPGRADES.length; i++) {
    const def = UPGRADES[i], lv = up(def.id);
    if (lv < def.max && S.energy >= def.costs[lv]) { anyBuy = true; break; }
  }
  if (dom.evolveDot) dom.evolveDot.classList.toggle('hidden', !anyBuy || UI.evolveOpen);
  // v2.4：症状按钮 —— 显示当前手动症状期，有可解锁节点时亮起提示点
  if (dom.symptLabel) setText(dom.symptLabel, '症状 ' + symptomTier() + '期');
  if (dom.btnSympt) {
    dom.btnSympt.classList.toggle('on', symptomTier() > 0);
    let canSymp = false;
    for (let i = 0; i < SYMPTOM_TREE.length && !canSymp; i++) { const d = SYMPTOM_TREE[i]; if (!symptomHas(d.id) && d.req.every(r => symptomHas(r)) && S.energy >= d.cost) canSymp = true; }
    dom.btnSympt.classList.toggle('can-buy', canSymp && !UI.symptOpen);
  }

  // 环境标签
  if (dom.envTag) {
    let txt = '', cls = 'env-tag';
    if (attached) { txt = '🕸 附着宿主：活性锁定 · 不会被无人机锁定'; cls += ''; }
    else if (S.indoors) { txt = '🏠 室内：紫外线 -90% · 无人机丢失目标'; cls += ' house'; }
    else if (ENV.inWater) { txt = (ENV.ocean ? '🌊 海水浸没' : '💧 浸水保湿') + '：紫外伤害 -82%'; cls += ' water'; }
    else if (ENV.ocean && S.curOcean) { txt = '🌊 大海之上：下潜到海面可浸水保湿 · 按 T 瞬移能横跨海峡'; cls += ' water'; }
    else if (ENV.night) { txt = '🌙 夜间恢复活性 +' + (ENV.regen || 0).toFixed(2) + '/s'; cls += ' night'; }
    else if (ENV.uvDrain > 0.005) { txt = '☀ 日光灼烧 -' + ENV.uvDrain.toFixed(2) + '/s' + (up('uv') === 0 ? ' · 进化抗紫外可减伤' : ''); cls += ' sun'; }
    else { txt = '🌤 环境安全'; }
    dom.envTag.textContent = txt;
    if (dom.envTag._c !== cls) { dom.envTag._c = cls; dom.envTag.className = cls; }
  }
}

function showBanner(title, sub, type, ms) {
  if (!dom.banner) return;
  dom.bannerTitle.textContent = adaptKeys(title); dom.bannerSub.textContent = adaptKeys(sub || '');
  dom.banner.classList.remove('hidden'); dom.banner.classList.toggle('info', type === 'info');
  if (bannerTimeout) clearTimeout(bannerTimeout);
  bannerTimeout = setTimeout(() => { dom.banner.classList.add('hidden'); bannerTimeout = null; }, ms || 3000);
}
function hideBanner() {
  if (bannerTimeout) { clearTimeout(bannerTimeout); bannerTimeout = null; }
  if (dom.banner) dom.banner.classList.add('hidden');
}
function toast(text, cls) {
  text = adaptKeys(text);
  if (!dom.toasts) return;
  const now = performance.now();
  if (toastLast[text] && now - toastLast[text] < 1100) return;
  toastLast[text] = now;
  while (dom.toasts.children.length >= 3) dom.toasts.removeChild(dom.toasts.firstChild);
  const el = document.createElement('div');
  el.className = 'toast' + (cls ? ' ' + cls : '');
  el.textContent = text;
  dom.toasts.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 340); }, 2200);
}

/* ---------------- 进化面板 ---------------- */
function openEvolve() {
  if (S.screen !== 'playing' || UI.endOpen || UI.helpOpen) return;
  if (UI.symptOpen) { UI.symptOpen = false; if (dom.symptomPanel) dom.symptomPanel.classList.add('hidden'); }
  UI.evolveOpen = true; S.paused = true;
  releaseInputs();
  if (dom.evolvePanel) dom.evolvePanel.classList.remove('hidden');
  renderEvolve();
}
function closeEvolve() {
  if (!UI.evolveOpen) return;
  UI.evolveOpen = false;
  if (dom.evolvePanel) dom.evolvePanel.classList.add('hidden');
  S.paused = UI.helpOpen || UI.freePaused || UI.symptOpen;
  lastTime = performance.now();
  saveGame();
  updateHUD();
}
function toggleEvolve() { if (UI.evolveOpen) closeEvolve(); else openEvolve(); }
/* ---------------- v2.4：症状升级面板（手动 · 花 DNA 点症状树） ---------------- */
function openSymptomPanel() {
  if (S.screen !== 'playing' || UI.endOpen || UI.helpOpen) return;
  if (UI.evolveOpen) { UI.evolveOpen = false; if (dom.evolvePanel) dom.evolvePanel.classList.add('hidden'); }
  UI.symptOpen = true; S.paused = true;
  releaseInputs();
  if (dom.symptomPanel) dom.symptomPanel.classList.remove('hidden');
  renderSymptomPanel();
}
function closeSymptomPanel() {
  if (!UI.symptOpen) return;
  UI.symptOpen = false;
  if (dom.symptomPanel) dom.symptomPanel.classList.add('hidden');
  S.paused = UI.helpOpen || UI.freePaused || UI.evolveOpen;
  lastTime = performance.now();
  saveGame();
  updateHUD();
}
function toggleSymptomPanel() { if (UI.symptOpen) closeSymptomPanel(); else openSymptomPanel(); }
function renderSymptomPanel() {
  if (!dom.symptList) return;
  setText(dom.sympDna, S.energy);
  const tier = symptomTier();
  if (dom.sympTier) dom.sympTier.textContent = tier + ' 期 · ' + symptomName(tier);
  const sc = dom.symptList.scrollTop;
  let html = '';
  const tierTitle = ['', '轻症期', '发病期', '重症期'];
  const tierRisk = ['', '轻症 · 照常活动，不去医院', '明显症状 · 1/3~1/2 患者去医院门诊', '重症 · 必定去医院就诊'];
  const tierCls = ['', 'low', 'mid', 'high'];
  for (let t = 1; t <= 3; t++) {
    html += '<div class="symp-head"><span class="symp-tier">' + t + ' 期 · ' + tierTitle[t] + (tier >= t ? '（已达成）' : '') + '</span><span class="symp-risk ' + tierCls[t] + '">' + tierRisk[t] + '</span></div>';
    for (let k = 0; k < SYMPTOM_TREE.length; k++) {
      const d = SYMPTOM_TREE[k]; if (d.tier !== t) continue;
      const owned = symptomHas(d.id), canReq = d.req.every(r => symptomHas(r)), can = !owned && canReq && S.energy >= d.cost;
      let btn;
      if (owned) btn = '<button class="upg-btn" disabled>已解锁</button>';
      else if (!canReq) btn = '<button class="upg-btn" disabled>需前置<small>' + d.cost + ' DNA</small></button>';
      else btn = '<button class="upg-btn ' + (can ? 'can' : '') + '" data-symp="' + d.id + '" ' + (can ? '' : 'disabled') + '>' + (can ? '升级' : 'DNA 不足') + '<small>' + d.cost + ' DNA</small></button>';
      html += '<div class="upg ' + (owned ? 'maxed' : '') + '">' +
        '<div class="upg-ico">' + d.icon + '</div>' +
        '<div class="upg-body">' +
        '<div class="upg-top"><span class="upg-name">' + d.name + '</span><span class="upg-cat ' + (t >= 2 ? 'surv' : '') + '">' + tierTitle[t] + '</span>' +
        (d.req.length ? '<span class="pips"><span class="symp-req">前置：' + d.req.map(r => SYMPTOM_MAP[r].name).join('、') + '</span></span>' : '') + '</div>' +
        '<div class="upg-desc">' + d.desc + '</div>' +
        (owned ? '<div class="upg-max">✓ 已解锁 · 所有感染者已生效</div>'
               : !canReq ? '<div class="upg-next">🔒 先解锁前置症状</div>'
               : can ? '<div class="upg-next">可解锁：花 ' + d.cost + ' DNA 手动升级</div>'
               : '<div class="upg-next">🧬 还差 ' + (d.cost - S.energy) + ' DNA</div>') +
        '</div>' + btn + '</div>';
    }
  }
  dom.symptList.innerHTML = html;
  dom.symptList.scrollTop = sc;
  UI.lastActionKey = '';
}

function renderEvolve() {
  if (!dom.upgradeList) return;
  setText(dom.evoDna, S.energy);
  setText(dom.evoInf, S.infectedTotal);
  setText(dom.evoCount, totalUpgradeLevels());
  const sc = dom.upgradeList.scrollTop;
  let html = '';
  for (let i = 0; i < UPGRADES.length; i++) {
    const def = UPGRADES[i], lv = up(def.id), maxed = lv >= def.max;
    const cost = maxed ? null : def.costs[lv], can = !maxed && S.energy >= cost;
    let pips = '';
    for (let p = 0; p < def.max; p++) pips += '<i class="pip' + (p < lv ? ' on' : '') + '"></i>';
    html += '<div class="upg ' + (maxed ? 'maxed' : lv > 0 ? 'owned' : '') + '">' +
      '<div class="upg-ico">' + def.icon + '</div>' +
      '<div class="upg-body">' +
      '<div class="upg-top"><span class="upg-name">' + def.name + '</span><span class="upg-cat ' + (def.cat === 'surv' ? 'surv' : '') + '">' + (def.cat === 'surv' ? '生存' : '传播') + '</span><span class="pips">' + pips + '</span></div>' +
      '<div class="upg-desc">' + def.desc + '</div>' +
      (maxed ? '<div class="upg-max">✓ 已满级 · ' + def.next[def.max - 1] + '</div>' : '<div class="upg-next">下一级：' + def.next[lv] + '</div>') +
      '</div>' +
      (maxed
        ? '<button class="upg-btn" disabled>已满级</button>'
        : '<button class="upg-btn ' + (can ? 'can' : '') + '" data-buy="' + def.id + '" ' + (can ? '' : 'disabled') + '>' + (can ? '进化' : 'DNA 不足') + '<small>' + cost + ' DNA</small></button>') +
      '</div>';
  }
  dom.upgradeList.innerHTML = html;
  dom.upgradeList.scrollTop = sc;
}
function buyUpgrade(id) {
  const def = UPGRADE_MAP[id]; if (!def) return false;
  const lv = up(id); if (lv >= def.max) return false;
  const cost = def.costs[lv]; if (S.energy < cost) return false;
  S.energy -= cost; S.stats.dnaSpent += cost; S.evolutions[id] = lv + 1;
  unlockFeature(id);   // v2.1：花 DNA 解锁对应特征节点后，该特征的属性/能力才真正挂载
  if (id === 'horde' && unlockFeature('zombieForm')) {
    toast('🧟 特征解锁：丧尸化 —— 暴露者到点死亡并化作丧尸（丧尸外观 + 追咬）', 'gold');
  }
  if (id === 'membrane') S.activity = Math.min(maxActivity(), S.activity + 25);
  const P = S.player;
  const gy = Math.max(terrainHeight(P.x, P.z) + 0.4, 0.4);
  burstSparks(P.x, P.y + 0.4, P.z, '#ffe36a', 18, 4.5, 0.8, -0.2);
  spawnRing(P.x, Math.max(gy, P.y - 0.8), P.z, '#ffe36a', 6, 0.8);
  toast('🧬 进化完成：' + def.name + ' Lv.' + (lv + 1), 'gold');
  pulseEnergy();
  saveGame();
  renderEvolve();
  UI.lastActionKey = '';
  return true;
}

/* ---------------- 帮助 ---------------- */
function openHelp() {
  if (UI.helpOpen) return;
  UI.helpOpen = true;
  if (S.screen === 'playing') { S.paused = true; releaseInputs(); }
  if (dom.helpModal) dom.helpModal.classList.remove('hidden');
}
function closeHelp() {
  if (!UI.helpOpen) return;
  UI.helpOpen = false;
  if (dom.helpModal) dom.helpModal.classList.add('hidden');
  if (S.screen === 'playing') { S.paused = UI.evolveOpen || UI.helpOpen || UI.freePaused || UI.symptOpen; lastTime = performance.now(); }
}

/* =========================================================================
 * 主循环
 * ========================================================================= */
function loop(now) {
  requestAnimationFrame(loop);
  if (!lastTime) lastTime = now;
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  if (!(dt > 0)) dt = 0.016;
  dt = Math.min(dt, 0.2);
  realT += dt;

  if (S.screen === 'start') {
    S.dayTime = (S.dayTime + dt / DAY_LEN) % 1;
    refreshChunks(S.player.x, S.player.z);
    processChunkQueue(2);
    updateCamera(dt, realT);
    updateWorldVisuals(dt, realT);
    if (renderer) renderer.render(scene, camera);
    return;
  }

  if (S.screen === 'playing' && !S.paused) {
    // 倍速（0.25× / 1× / 2×）× 自由模式 timeScale：换算模拟时间，最多 14 个子步
    let rem = dt * (S.speed || 1) * ((S.gameMode === 'free' && S.freeCfg && S.freeCfg.timeScale) ? S.freeCfg.timeScale : 1);
    for (let i = 0; i < 14 && rem > 1e-4; i++) {
      const step = Math.min(rem, 0.05);
      simStep(step);
      rem -= step;
      if (S.screen !== 'playing') break;
    }
  }

  if (W.hurtFlash > 0) W.hurtFlash = Math.max(0, W.hurtFlash - dt);
  if (W.healFlash > 0) W.healFlash = Math.max(0, W.healFlash - dt);

  updateCamera(dt, realT);
  updateWorldVisuals(dt, realT);

  if (S.screen === 'playing') {
    updatePromptAndAction();
    uiAccum += dt;
    if (uiAccum >= 0.08) { uiAccum = 0; updateHUD(); }
  }
  if (dom.fxHurt) {
    const on = W.hurtFlash > 0 || W.healFlash > 0;
    dom.fxHurt.classList.toggle('on', on);
    dom.fxHurt.classList.toggle('heal', W.healFlash > 0 && W.hurtFlash <= 0);
  }
  // 帧率过低时自动降低渲染分辨率（移动端保底）
  perfAccum += dt; perfFrames++;
  if (perfAccum > 2.5) {
    const avg = perfAccum / perfFrames;
    if (avg > 0.035 && renderer.getPixelRatio() > 1.01) {
      renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() - 0.25));
      renderer.setSize(window.innerWidth, window.innerHeight, false);
    }
    perfAccum = 0; perfFrames = 0;
  }
  if (renderer) renderer.render(scene, camera);
}

/* ---------------- 启动 ---------------- */
storageOK = storageProbe();
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
