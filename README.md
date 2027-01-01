# 丧尸病毒：无限逃逸 (ZOMBIE VIRUS: INFINITE ESCAPE)

一个 3D 网页游戏（Three.js r128，单页静态站，可离线本地打开）：玩法参考《瘟疫公司》，但你要扮演并升级一枚**丧尸病毒**——一边在阳光下存活，一边用各种途径感染人类、扩张尸群，最后飞到 120m 高空破界逃逸。

## 玩法速览
- **三种开局**
  - 寄生型：先附着到人类身上，等宿主揉眼/抠鼻/抹嘴/抓脸时按 E 侵入。
  - 自由型：独立存活，更耐日晒、夜间活性恢复更快。
  - 无尽模式：自由型开局、不弹通关结算；世界警报（无人机数量/冷却、解药研发速度）随存活时间和感染数持续升级，本机记录最佳纪录。
- **传播途径**：接触感染、污染水源、空气气溶胶（R）、动物宿主（狗/鼠/鸟）、入侵信号塔（网络传播）、尸群追咬。
- **生存压力**：白天紫外线灼烧活性。活性归零即死亡；暴露度过高会招来消杀无人机。
- **10 项升级**：黏膜渗透、水源传播、空气传播、动物宿主、网络传播、尸群本能、抗紫外线、厚壁、伪装蛋白、消毒抗性。
- **无界地图**：长、宽、高均无上限，区块程序化生成并随你移动流式加载。
- **胜利条件**：累计感染 ≥ 30 且海拔 ≥ 120m → 破界逃逸（可进入无尽模式）。
- **本地存档**：每 4 秒自动写入 localStorage，刷新/重开可读档继续。

## v2.5 新增（逻辑梳理：未知阶段 / 医院回避 / 解药两阶段）
- **未知阶段（`virusDiscovered=false`）人类完全无察觉**：
  - 居民（`updateSusFlee`）不再因为附近有感染者/丧尸而逃跑、躲进民宅、逃到海边乘船 —— 直接返回只做闲逛（`threatT` 保持、清掉残留 `flee/hideIdx/boat`）。
  - 医护人员（`updateHumans` 的 `medic` 分支）不再追着暴露者治疗，只正常巡诊（`medTarget=null`）。
  - 只有在 `triggerVirusDiscovery()` 之后才进入「防疫状态」：居民逃跑/躲屋/乘船、医护戴面罩（`aerosolShield`）并开始救人、解药研发启动。
- **没点症状树就不会去医院**：0~1 期（无症状/轻症）感染者 `updateHospSeek` 永不产生 `hospSeek`；`updateSymptom` 每帧检查若其身处医院区域会把闲逛目标设到区域外 4m；`pickWanderTarget` 为 <2 期且无 `hospSeek` 的感染者过滤掉落在医院区域内的闲逛点。受控人类（自由模式）不受此限制。
- **解药两阶段（研究 → 开发）**：`config.js` 新增 `CURE_RESEARCH_END=50 / CURE_PHASES / curePhaseOf(cure, discovered, research) / curePhasePct(cure)`；`S.curePhase = 'none' | 'research' | 'development' | 'done'`（存档写入并由 `curePhaseOf` 还原，旧档按 cure 推导）。
  - 总进度 `S.cure` 0→50 为**研究阶段**（阶段内 0→100%，HUD `🔬 研究 N%`，进度条按阶段百分比显示）；
  - 到 50（研究 100%）自动切到**开发阶段**（临床试验/量产，阶段内 0→100%，HUD `💉 开发 N%`，行加 `.dev` 样式），弹横幅「🔬 解药研究完成 → 进入「开发阶段」」+ toast，`saveGame()`；
  - 到 100（开发 100%）→ `cureDefeat()`（`curePhase='done'`，结算文案写明研究+开发两阶段）；无尽模式 `hasEscaped` 后两阶段都冻结。
  - 速率：`cureRatePerSec()` 研究 `(0.045+0.0105×pool)×(1−0.72×min(1,感染/160))×(1+0.05×本地医护)`，开发 `(0.030+0.0075×pool)×(1−0.82×min(1,感染/200))×(1+0.04×本地医护)`，无尽再 ×(1+0.2×波次)；发现/关闭研究时返回 0。
  - 阶段内节点提示：研究 50% / 研究 85%+ / 开发过半（横幅）；`cureDefeat` 结算说明两阶段完成。
- **HUD / 文案 / 沙盒**：`updateHUD` 解药条改两阶段显示（图标 🔬/💉、文本 `研究N%`/`开发N%`/`完成`、`title` 说明、`未发现`/`已暂停`）；`curePhaseLabel()` 用于自由面板与提示条；`state()` 新增 `curePhase / cureResearch / cureDev / cureLabel`；`setCureProgress()/setDiscoveryState()` 同步阶段；`__ZV__` 新增 `curePhaseLabel / curePhasePct / CURE_RESEARCH_END`；`index.html` 帮助文案更新「未知阶段」「两阶段解药」。
- **测试证据**：`testshots/v25.py` 10/10 PASS（未知阶段 30s 有感染者混人群：0 次逃跑/躲屋/乘船、医护 cureT=0；0 期感染者 400 次闲逛 0 次选到医院区域、硬塞进医院被劝出、12s 无 hospSeek 不触发发现；发现后居民逃跑躲屋 + 医护治愈 +1；研究阶段 HUD/百分比；跨 50 进开发阶段横幅/HUD/样式；开发速率更慢且随感染下降；开发 100% 人类胜利；无尽开发阶段逃脱冻结；存档/沙盒 setCureProgress/setDiscoveryState）；回归：`smoke.py` 38/38、`v2.py` 40/40、`v3.py` 19/19、`v4.py` 25/25、`v5.py` 16/16、`v5m.py` 4/4、`mobile.py` 10/10。

## v2.4 新增（手动症状升级 UI —— 替换 v2.3 的潜伏期自动升级）
> v2.3 的「按潜伏期比例自动升级症状」已全部移除（`SYMPTOM_LEV / SYMPTOM_INCUB_CARRIER / symptomStageOf / symptomThreshold / bumpSymptom` 删除）。症状现在像《瘟疫公司》一样，**由玩家花 DNA 在症状面板里手动点节点解锁**，不会随时间自动升级。

- **症状树**（`config.js`：`SYMPTOM_TREE / SYMPTOM_MAP / SYMPTOM_IDS / emptySymptoms / symptomTier / symptomHas / symptomSeekProb / symptomCoughInt / symptomCoughProb / symptomCoughRange`，全局状态 `S.symptoms = {每个节点: false}` 默认全部未解锁）：
  | 期 | 节点(🔑id) | 花费 | 前置 | 效果 |
  |---|---|---|---|---|
  | 1 轻症 | 😷 咳嗽 `cough` | 8 DNA | — | 进入轻症期：偶尔咳嗽（白色飞沫粒子），每 6.5s 在 8m 内 14% 概率飞沫传染 1 名未感染者。**小病，照常活动，不去医院** |
  | 1 轻症 | 🌡️ 低热乏力 `fever` | 12 | cough | 飞沫间隔 6.5→5s、概率 14%→24%、范围 →9m。仍是轻症，不去医院 |
  | 2 发病 | 🩸 高烧咳血 `hemo` | 20 | fever | 进入发病期：外观发红、咳橙色血粒子；每 1.6s 有 34% 概率决定去医院门诊 |
  | 2 发病 | 🔴 全身皮疹 `rash` | 18 | fever | 飞沫概率 +8%、范围 +1m；就医概率 34%→50% |
  | 3 重症 | ⚡ 抽搐 `seizure` | 30 | hemo | 进入重症期：外观青灰弓背、走得慢、**必定去医院** |
  | 3 重症 | 💀 昏迷衰竭 `coma` | 36 | seizure | 丧尸化计时 +30%；重症者就医被检测（医院检测门槛仍为 ≥2 期） |
- **症状期 = 已解锁节点的最高期**（`symptomTier()` 0~3，`SYMPTOM_NAMES`：无症状潜伏 / 轻症·咳嗽低热 / 发病·高烧咳血 / 重症·抽搐衰竭）。玩家解锁/锁定节点后 `syncAllSymptoms()` 立刻把场上全体暴露者 `h.symp` 同步到新期数，并且区块流式加载（`buildChunk / makeHumanInChunk`）里的暴露者同样继承当前期数；新被感染者（`exposeHuman`）与自由模式 `freeSpawn('exp')` 也直接继承。**没有 `sympT / incub` 进度条式升级**。
- **就医与发现链**（`updateHospSeek`，沿用 `nearestHospitalTo / triggerVirusDiscovery`）：0~1 期绝不产生 `hospSeek`、医院检测门槛 `symp≥2` 不变；2 期按 `symptomSeekProb()` 每 1.6s 掷一次；3 期必去。到达医院区域即 `triggerVirusDiscovery('symptom-hospital')` → `virusDiscovered=true / researchUnlocked=true`，解药按原规则（感染越多越慢）从 0 开始涨。**不解锁 2/3 期症状又不去医院，研究永久不启动**。
- **症状升级 UI**：
  - HUD 顶部新增按钮 `🧫 症状 N期 (U)`（`#btnSympt / #symptLabel`），有可解锁节点且 DNA 够时亮红点；按 `U` 或点按钮打开 `#symptomPanel`（暂停游戏，`UI.symptOpen` 与进化/帮助/自由面板互斥，Esc/U 关闭）。
  - 面板按 1/2/3 期分组（`.symp-head` + 风险徽章：轻症·不去医院 / 明显症状·1/3~1/2 去医院门诊 / 重症·必定就医），每节点显示图标、名称、期别、前置、效果说明、状态行（可解锁 / 还差 N DNA / 先解锁前置 / ✓ 已解锁）与购买按钮（`data-symp`）；点击 → `buySymptom(id)` 扣 DNA（计入 `stats.dnaSpent`）、写 `S.symptoms[id]=true`、同步全体、弹提示「🧫 症状升级：xxx → 全体现有感染者进入「…」」、存档 + 刷新面板/HUD。
  - 已解锁节点不可重复购买；前置未满足或 DNA 不足时按钮禁用（`sympCanUnlock`）。
- **自由模式面板**（`renderFreePanel` 实体区）：原「最近感染者症状+1」改为两个按钮「🧫 解锁下一期症状（手动）」（`unlockNextSymptomTier()`，沿主干 cough→fever→hemo→seizure 免费解锁下一条）与「↩ 重置症状」（`resetSymptoms()`，全部归 0 并同步全体）；沙盒 API `setSympNode(id, on)` 可单点解锁/锁定（解锁自动补齐前置）。
- **存档**：`makeSaveObject` 新增 `symptoms`；读档恢复 `S.symptoms`（旧档无该字段 → 全部未解锁），`resetFeatureState()`（新游戏 / 回标题）同时清空症状。
- **调试 API**（`window.__ZV__`）：`updateSymptom / symptomName / symptomTier / symptomHas / sympCanUnlock / buySymptom / setSympNode / resetSymptoms / unlockNextSymptomTier / openSymptomPanel / closeSymptomPanel / toggleSymptomPanel / renderSymptomPanel / nearestHospitalTo / updateHospSeek`；`state()` 新增 `symptoms / symptTier / symptOpen`，`ctlSymp` 精简为 `{state, symp, name, seeking}`。
- **测试证据**（本地 `python3 -m http.server 8765` + Chromium/SwiftShader）：`testshots/v5.py` 16/16 PASS（默认未解锁 / 不随时间升级 / 面板分组与购买 / 前置与 DNA 门槛 / 轻症不就医 / 发病期 34%→50% / 重症必就医并触发 symptom-hospital 发现 / 昏迷 +30% / 自由面板解锁-重置 / 存档读档），`testshots/v5m.py` 4/4 PASS（390×844 移动端按钮布局、面板适配、面板内购买、关闭恢复）；回归：`smoke.py` 38/38、`v2.py` 40/40、`v3.py` 19/19、`v4.py` 25/25、`mobile.py` 10/10。

## v2.3 新增（已被 v2.4 手动症状升级替换，以下为历史记录）
- **症状分期**（`config.js`：`SYMPTOM_NAMES / SYMPTOM_LEV / SYMPTOM_INCUB_CARRIER / symptomStageOf / symptomName / symptomThreshold`）：每个暴露者（`exp`）都有 `symp`（0~3 期）与 `sympT`（已潜伏时间），按潜伏期 `incub` 的比例推进：
  - `0` 无症状（潜伏期，`sympT < 28%`）：外观同普通感染者，不去医院；
  - `1` 轻微咳嗽、低热（`≥28%`）：偶尔冒白色咳嗽粒子，**小病照常散步，不会去医院**，医院也不当回事；
  - `2` 高烧、咳血（`≥60%`）：头/躯干发红（`HE_HEAD_FEVER / HE_TORSO_FEVER`），咳橙色粒子，每 1.6s 判定一次、**34% 概率**决定去医院门诊（`hospSeek`，目标为医院区域边缘）；
  - `3` 重症抽搐、意识模糊（`≥85%`）：外观青灰弓背（`HE_HEAD_SEVERE / HE_TORSO_SEVERE`）、行走变慢，**必去医院**（医院在 150m 内且已加载时）。
  - `incub`：解锁「丧尸化」时 = 转丧尸计时（`h.timer`，约 6.5s×latencyMult），症状随之按比例快速出现；未解锁时携带者 `incub = 30s × latencyMult()`，同样会升级到 2/3 期但不会变丧尸——所以轻症/潜伏期不会就医，疫情拖久了才有人去。
- **就医 → 发现病毒**：`updateHospSeek()` 驱使其走向 `hospSeek.tx/tz`，进入医院区域后由 `updateHospitalDiscovery()` 以 `symptom-hospital` 触发 `virusDiscovered`（`triggerVirusDiscovery` 的横幅会写明具体原因）；到达前先由 `updateHospSeek` 兜底检测。
- **医院检测门槛**：`updateHospitalDiscovery()` ② 规则改为「暴露者 `symp≥2` 才被检测」，**无症状/轻微咳嗽的人路过医院或进医院看小病不会暴露**（丧尸、病毒本体闯入、医院内感染/死亡转化等事件仍照旧触发）。`humanTest()`（受控人类在医院按 E 检测）与 `human-sample` 采样不变。
- **治愈清零**：医护把暴露者治好（`cureT≥5`）时 `symp/sympT/incub/hospSeek` 全部清零。
- **自由模式**：面板「实体控制」新增「🤒 最近感染者症状+1」（`bumpSymptomNear()/bumpSymptom()`，`data-fa="sympt"`）；受控人类（`playerControl='human'`）也会升级症状，`getActiveContext()` 的提示里带「当前症状：…」，`state()` 新增 `symp: [各期人数]`、`hospSeekers`、`ctlSymp`；`__ZV__` 新增 `updateSymptom / symptomName / symptomStageOf / nearestHospitalTo / updateHospSeek / bumpSymptom / bumpSymptomNear`。
- **修复**：主城医院在地形偏低的随机种子下可能整城不生成（`makeHospitalSpec` 增加 `force`，主城医院必出，60 个随机种子验证全部生成）。

## v2.2 新增（自由模式：沙盒 / 双视角控制）
- **模式变量**：`S.gameMode = 'standard' | 'free'`。按 `Y` 或 HUD 右上「🛠 自由」切换，`setGameMode()` 只改控制/规则状态并复位控制绑定，**不调用任何世界重建**（世界、区块、疫源、解药进度原样保留）。退出自由模式时 `freeCfg` 回到默认、控制回到 virus。
- **控制对象** `S.playerControl = 'human' | 'parasite' | 'none'`（按 `G` 循环，或面板按钮）：`setControl()` 直接引用已存在的人类对象（`W.ctlHuman`，不复制实体），释放时调用 `releaseCtlHuman()` 复位其 AI 字段（`target/wanderTimer/flee/medT`）再交回 AI。
  - human：`applyHumanCtl()` 用 WASD/摇杆（相机相对方向）手动移动受控人类，跳过其 AI 决策但仍推进状态机（exp→丧尸化/携带者、冷却）；`E` → `humanInteract()`：医院区域内 `hospitalTest()`（区域内有暴露者/丧尸/病毒 → `human-test` 发现）、对感染者采样（`human-sample` 发现、`🧪 采样结果`）、受控丧尸 `E` 撕咬。
  - parasite：原病毒玩法（移动/接触/气溶胶/附着/瞬移/进化面板），未改动。
  - none：双方 AI。未受控的病毒由 `updateVirusAI()` 接管：飞向最近未感染者、进入交互范围触发 `triggerAction()`、周围 ≥2 目标时自动气溶胶；`freeCfg.autoAI=false` 时原地悬浮。
- **视角** `S.playerView = 'human' | 'parasite'`（按 `V`）：`camAnchorPos()` 决定相机目标与区块流式加载中心（`updateCamera` / `updateChunksForPlayer` 都改用锚点）；human 视角看 `W.ctlHuman`，没有就旁观离病毒最近的人类。`unloadChunk()` 不会卸载 `ctlHuman` 所在区块，避免受控实体被卸载丢失。
- **输入隔离**：`onKeyDown` 中 E→`performAction()`（human 控制走人类互动 / none 忽略）、R→`performAerosol()`（非病毒控制直接提示禁用）、F/T/B 仅控制病毒时可用；触摸按钮同样走 `performAction/performAerosol`；`getActiveContext()` 给不同控制对象不同的上下文/引导（`buildGuide`）。
- **自由面板**（`#freePanel`，`renderFreePanel()` + `onFreePanelClick/onFreeBodyInput` 事件委托）：
  - 时间：`toggleFreePause()`（`UI.freePaused` → `S.paused`，与进化/帮助面板互不覆盖）、`setTimeScale(0.25~4)`，主循环 `dt × S.speed × timeScale`；
  - 实体：`freeSpawn('human'|'medic'|'exp'|'zombie'|'spore')`、`freeDeleteNearest()`、`clearAllSpores()`；人类/感染者/丧尸写入 `ch.info.humans` 并维护 `ch.mem`（`humansTotal/exposed/zombies/medicsDown`），删除时置 `removed=true` 并同步 `mem`，区块重建不会复活；寄生孢子 `W.spores` 是自动寻敌并 `exposeHuman(h,'spore')` 的独立单位（最多 16 个）；
  - 进化：`setFeatureNode(id, on)` 手动解锁/锁定 12 个特征节点（解锁 evolve 节点至少 Lv.1；锁定 horde/zombieForm 会 `demoteZombies()` 把场上丧尸退回暴露者携带者并修正区块记忆）；
  - 发现/研究：`setDiscoveryState(disc, research)`、`setCureProgress(0~100)`（滑块/数字框）—— 仍以 `virusDiscovered` 为前提，未发现时进度不计算；
  - 规则开关：`freeCfg.god`（`die()` 拦截 + 活性下限 65）、`freeCfg.infRes`（DNA 维持 ≥500）、`freeCfg.autoAI`、`freeCfg.forceRule`（`featureUnlocked()` 无视锁定，用于强制挂载；关闭时回落活性上限并退回丧尸）。
- **规则默认生效**：`freeSpawn('zombie')` 在未解锁 `zombieForm` 且未开 `forceRule` 时会被拒绝并提示；未发现病毒时 `cureRatePerSec()==0` 不变。
- **存档**：新增 `gameMode / playerView / playerControl / freeCfg`；读档时人类控制会重新就近绑定一个已存在的人类（不新建），孢子实体不跨存档（`resetWorldData()` 清理）。
- **调试 API**（`window.__ZV__`）：`inFree/setGameMode/toggleFreeMode/setControl/cycleControl/setView/toggleView/freeCfg/openFreePanel/closeFreePanel/toggleFreePanel/setTimeScale/toggleFreePause/freeSpawn/freeDeleteNearest/clearAllSpores/spawnSpore/removeHumanEntity/setFeatureNode/demoteZombies/setDiscoveryState/setCureProgress/performAction/performAerosol/humanInteract/hospitalTest/getActiveContext/camAnchorPos`；`state()` 增加 `gameMode/control/view/free/freePanelOpen/freePaused/timeScale/ctl/ctlInList/anchor/spores/pausedFlag`。
- **新热键**：`Y` 自由模式 · `P` 面板 · `G` 切换控制对象 · `V` 切换视角（Esc 优先关面板；输入框聚焦时不触发）。

## v2.1 新增（逻辑规则）
- **特征/进化锁定**：`FEATURE_INFO` 里 12 个特征节点开局全部 `unlocked=false`。`up(id)` 在特征未解锁时恒返回 0 —— 没解锁就不加活性上限 / 紫外线抗性 / 暴露系数 / 尸群加成，也不挂任何能力。读档时 `syncFeaturesFromEvolutions()` 用已买等级还原特征位。
- **丧尸化是特征**：暴露者潜伏到点不再默认变形。只有解锁「尸群本能」Lv.1（`zombieForm` 特征）后，暴露者到点才会死亡并变成丧尸（丧尸外观 + 追咬）；解锁前暴露者只是稳定携带者（`timer=0`、`carrier=true`，照常计入累计感染）。解锁那一刻场上携带者立刻转化。旧存档里已有丧尸（`zombiesTotal>0`）自动视为已解锁。
- **气溶胶免疫是特征**：医护的面罩免疫（`aerosolShield`）同样默认不挂载 —— 发现病毒前医护会被气溶胶感染；病毒被发现后人类进入防疫状态，才解锁该特征（空气 Lv.2 前免疫）。
- **解药研究默认关闭**：`virusDiscovered=false / researchUnlocked=false`，`cure=0`，`cureRatePerSec()` 直接返回 0，`updateCure()` 不计算不增长；HUD 解药条显示「未发现」+ 空条（`.cure-row.undiscovered`）。
- **医院实体 + 发现触发链**：每座城市生成一栋白墙红腰带、屋顶大红十字的医院（`makeHospitalSpec` / `chunkInfo.hospitals` / `hospitalAt`，出生城市必有），楼体外扩 5m 为「医院区域」。三条触发路径：①病毒本体闯进医院区域（`virus-enter`）；②暴露者/丧尸走进医院区域（`infected-enter` / `zombie-enter`，每步 `updateHospitalDiscovery()` 检测）；③医院区域里发生感染（`exposeHuman` 监听，`infection-in-hospital`）或死亡转化（`turnZombie` 监听，`death-in-hospital`）。触发即 `triggerVirusDiscovery()`：`virusDiscovered=true`、`researchUnlocked=true`、`cure=0` 重新起算、解锁医护面罩特征。没被访问/检测到 → 解药永远不启动。
- **研发增长规则**：解锁后按原逻辑增长（`(0.045+0.0105×医护池) × (1−0.72×min(1,累计感染/160)) × (1+0.05×本地医护≤6)`，无尽再 ×(1+0.2×波次)），感染越多越慢；100% → 人类胜利（`cureDefeat`）；逃脱成功（`hasEscaped`，含无尽模式破界冲击）后冻结进度。
- **存档**：新增 `features / virusDiscovered / researchUnlocked / discoveredAt / discoveredBy`；旧档缺字段按「未解锁、未发现」处理，未发现时 `cure` 强制归零。
- **调试 API**（`window.__ZV__`）：`triggerDiscovery(how)`、`hospitalAt(x,z)`、`hospitalsInChunk(cx,cz)`、`featureUnlocked(id)`、`unlockFeature(id)`；`state()` 增加 `discovered / research / discoveredBy / features / inHospital / zombiesForm`。

## v2.0 新增
- **医护人员**：白大褂 + 红十字，会主动跑去给暴露者「治疗」（累计 5 秒救回 1 人）；感染医护人员会让全人类解药研发池 -1，Lv.1 时对你释放的气溶胶免疫。
- **人类解药**：左上角 💉 解药条持续上涨（感染的人越多研发越慢），到 100% 人类获胜、病毒失败；破界逃逸（非无尽）后解药冻结。
- **人类会逃跑**：居民看到丧尸/暴露者会四散奔逃、钻进民宅躲起来（躲屋后水源/信号塔/动物/气溶胶/尸群都碰不到他，只有你也进屋才能抓到）；本国感染 ≥10 后，部分居民会一路逃到海边乘船离境（人口流失）。
- **跨国 + 大海**：世界由多国（18 个国名，各国建筑配色不同）与大海拼成，首次进入他国 +8 DNA；贴着海面低飞可浸水躲太阳。
- **瞬移**：按 T（手机点 ⚡ 按钮）朝视角方向跳 1300m，冷却 120 秒；能横跨海峡、甩开无人机或脱离包围，附着宿主时不可用。
- **倍速**：按 X（手机 ⏩ 按钮）在 1× → 2× → 0.25× 间循环，冷却、解药、巡逻全部随倍速变化。
- **可进入的民宅**：城市里有 2~3 栋可走进去的房子（客厅/卧室/厨房/儿童房/书房 5 种主题，家具装饰各不相同），从门洞进入、也可从屋顶降落；进屋后外壳隐藏方便观察，紫外线 -90%、无人机丢失目标、暴露度增长 -75%。
- **无尽模式**：见上；死亡或解药完成时结算「存活时间 / 累计感染 / 警报等级」并写入本机最佳纪录。

## 操作
- 手机：左下摇杆移动，屏幕右侧单指拖动转视角，右下按钮互动/气溶胶/脱离，左下升降键上升/下降，右上 🧫 症状 / 🧬 进化 / ⚡ 瞬移 / ⏩ 倍速 / 🛠 自由。
- 电脑：WASD 移动，Shift 加速，空格/C 升降，E 互动，R 气溶胶，B/Tab 进化，**U 症状升级面板**，F 脱离，T 瞬移，X 倍速，Esc 关闭面板。

## 本地运行
直接双击 `index.html`，或 `python3 -m http.server 8765` 后访问 `http://127.0.0.1:8765/`。

## 版本
v2.5（逻辑梳理：未发现阶段人类无察觉 —— 不逃跑/不躲屋/医护不救人；没点症状树的感染者不去医院、绕开医院区域；解药改为「研究阶段 0→100% → 开发阶段 0→100%」两段，开发完才人类胜利）——在 v2.4 基础上修正，存档向下兼容（curePhase 按 cure 推导）。
v2.4（手动症状升级 UI：花 DNA 在症状面板点 6 个症状节点，症状期=已解锁最高期；轻症不就医、发病期 34%/50% 概率就医、重症必就医并触发病毒发现）——替换 v2.3 的潜伏期自动升级，存档向下兼容（旧档 symptoms 视为全未解锁）。
v2.3（症状升级：潜伏无症状 → 轻微咳嗽低热 → 高烧咳血 → 重症抽搐；轻症不就医不暴露，明显症状/重症才主动去医院并被检测出病毒）——在 v2.2 基础上叠加，存档向下兼容。
v2.2（自由模式沙盒 / 双视角控制：控制对象与视角切换、输入隔离、时间/实体/进化/发现状态/规则开关面板）——在 v2.1 基础上叠加，存档向下兼容。
v2.1（特征默认未解锁 / 解药默认关闭 / 医院发现触发链 / 丧尸化与气溶胶免疫改为特征节点）——在 v2.0 基础上收紧逻辑规则，存档格式向下兼容（v1、v2.0 存档可继续读取）。
v2.0（跨国大海 / 民宅室内 / 医护人员与解药 / 人类逃亡 / 瞬移 / 倍速 / 无尽模式）——在 v1.0 基础上迭代，存档格式保持兼容（v1 存档可继续读取）。
v1.0
