import { fighterPalettes } from '../art/fighters.ts'

/**
 * Timing is in 60 Hz simulation ticks. Box coordinates are distances from the
 * character's foot pivot, positive towards the opponent (reach) and up (top).
 * A multi-hit move's damage and impact values are per successful hit.
 */
export type Move = {
  startup: number
  active: number
  recovery: number
  damage: number
  hitbox: { reach: number; top: number; bottom: number }
  stun: number
  push: number
  launch: number
  pose: 'lp' | 'lk' | 'hp' | 'hk' | 'cast' | 'upper'
  // Grounded footwork and full extension are separate. The same extra
  // reach also shifts the contact pose, including on jumping attacks.
  step?: number
  extension?: number
  pull?: boolean
  lowProfile?: boolean
}
// Named techniques keep battle logic independent of roster order or hotkeys.
// Lunge is applied every active frame. Retreat is a single impulse on startup.
const techniques = {
  funding: {},
  uppercut: { inv: 13 },
  constitution: {},
  beam: {},
  go: {},
  fold: { lunge: 26, charge: 30 },
  blink: { inv: 9 },
  moe: { hold: true, charge: 48 },
  rhythm: { lunge: 7, count: 3, spacing: 7, cancelToNormal: true },
  scroll: {},
  chain: { charge: 30 },
  shoulder: { lunge: 23, armor: 1 },
  shadows: { count: 2, spacing: 10 },
  sonic: {},
  react: { inv: 12, retreat: 16, lunge: 26 },
  tree: {},
  reward: { lunge: 7, count: 4, spacing: 5 },
  car: {},
  agree: {},
  research: { charge: 24 },
  rewind: {},
  compact: { charge: 33 },
  banana: {},
  veo: {},
  busy: { cooldown: 360 },
  reason: { charge: 48 },
  needle: { charge: 24 },
  slides: {},
  delivery: {},
  cursor: { charge: 36 },
  laugh: {},
  longtake: { inv: 10, spacing: 10 },
  mesh: { cooldown: 360 },
  packet: {},
  vacuum: {},
  decode: { spacing: 5, charge: 24 },
  swipeUp: { lunge: 15 },
  okr: {},
  boostFeed: { cooldown: 360 },
  seedance: { charge: 36 },
  mergeRain: {},
  prune: { lunge: 12 },
  reviewGate: { cooldown: 330 },
  rollbackPatch: { charge: 32 },
  labelBox: {},
  poach: {},
  delegate: { cooldown: 360 },
  vmBurst: { charge: 30 },
  go2: {},
  flipKick: { inv: 8 },
  servo: { armor: 1, lunge: 22 },
  g1Drive: { charge: 28 },
}
type Technique = keyof typeof techniques
export type Special = Move & {
  name: string
  desc: string
  cost: number
  technique: Technique
  charge?: number
  hold?: boolean
  cooldown?: number
  inv?: number
  armor?: number
  retreat?: number
  lunge?: number
  count?: number
  spacing?: number
  cancelToNormal?: boolean
}
export type Normal = 'lp' | 'lk' | 'hp' | 'hk'

type Profile = {
  name: string
  short: string
  en: string
  org: string
  role: string
  color: string
  hp: number
  speed: number
  gain: number
  // Percent modifiers. Power and defense affect normal attacks only.
  power: number
  defense: number
  tenacity: number
  hurtbox: { width: number; height: number }
  basics: Record<Normal, Move>
  specials: [Special, Special, Special, Special]
  ref: string
}
export type FighterData = Profile & {
  id: number
  palette: (typeof fighterPalettes)[number]
}

function move(
  pose: Move['pose'],
  [startup, active, recovery]: [number, number, number],
  damage: number,
  [reach, top, bottom]: [number, number, number],
  [stun, push, launch]: [number, number, number],
): Move {
  return { pose, startup, active, recovery, damage, hitbox: { reach, top, bottom }, stun, push, launch }
}

function special(technique: Technique, name: string, desc: string, attack: Move, cost = 25): Special {
  const skill: Special = { technique, name, desc, cost, ...attack, ...techniques[technique] }
  // A held punch has a shorter tap startup. All other charged skills commit on tap.
  if (skill.charge && !skill.hold) skill.startup = skill.charge
  return skill
}

function basic(
  pose: Normal,
  step: number,
  timing: [number, number, number],
  damage: number,
  box: [number, number, number],
  impact: [number, number, number],
  extraReach = 0,
): Move {
  const extension = { lp: 8, lk: 10, hp: 10, hk: 12 }[pose] + extraReach
  const [reach, top, bottom] = box
  return { ...move(pose, timing, damage, [reach + extension, top, bottom], impact), step, extension }
}

// Shorter attack cycles pay with damage or range. Pushback on fast normals
// stays low so it is possible to link a kick or cancel into a special.
function normals(delay: number, reach: number, power: number): Profile['basics'] {
  return {
    lp: basic('lp', 22 + delay * 2.6, [4 + delay, 4, 8], 42 + power, [111 + reach, 175, 104], [14, 3, 0]),
    lk: basic('lk', 27 + delay * 2.6, [5 + delay, 5, 9], 46 + power, [123 + reach, 113, 15], [15, 4, 0]),
    hp: basic('hp', 39 + delay * 2.6, [9 + delay, 6, 16], 83 + power, [122 + reach, 186, 91], [23, 10, 7]),
    hk: basic('hk', 47 + delay * 2.6, [11 + delay, 6, 17], 78 + power, [137 + reach, 187, 51], [25, 13, 9]),
  }
}

const profiles: Profile[] = [
  {
    name: '山姆·奥特曼',
    short: '奥特曼',
    en: 'Sam Altman',
    org: 'OpenAI',
    role: '算力均衡型',
    color: '#43efbc',
    hp: 2000,
    speed: 5.6,
    gain: 1.25,
    power: 0,
    defense: 0,
    tenacity: 0,
    hurtbox: { width: 94, height: 223 },
    basics: {
      ...normals(0, 0, 0),
      lp: basic('lp', 27, [4, 4, 7], 42, [111, 175, 104], [14, 3, 0]),
    },
    specials: [
      special(
        'funding',
        '星际之门·七万亿弹',
        '画张 $7T 大饼砸过去！顺便问你投不投下一轮。',
        move('cast', [10, 4, 18], 112, [108, 168, 40], [21, 11, 3]),
      ),
      special(
        'uppercut',
        '董事会反杀升龙',
        '周五被踢周一复职！起手无敌，升龙专治宫斗。',
        move('upper', [4, 13, 24], 132, [134, 253, 32], [26, 9, 13]),
      ),
      special(
        'agree',
        '4o 你说得太对了',
        '赛博舔狗标记 3 秒！下一击追加「真天才」半伤回声。',
        move('cast', [7, 3, 13], 64, [1200, 155, 69], [15, 3, 0]),
        20,
      ),
      special(
        'research',
        '深度研究·引用风暴',
        '蓄满定点砸三份 404 假链接！首击加重，出圈能躲。',
        move('cast', [13, 4, 23], 55, [1180, 198, 0], [18, 2, 0]),
        40,
      ),
    ],
    ref: '01_sam_altman.jpg',
  },
  {
    name: '达里奥·阿莫迪',
    short: '阿莫迪',
    en: 'Dario Amodei',
    org: 'Anthropic',
    role: '护栏防反型',
    color: '#ff985c',
    hp: 2120,
    speed: 5.2,
    gain: 1,
    power: 2,
    defense: 12,
    tenacity: 6,
    hurtbox: { width: 99, height: 226 },
    basics: {
      ...normals(1, 4, 4),
      hp: basic('hp', 31, [9, 5, 16], 87, [125, 180, 97], [21, 17, 4]),
    },
    specials: [
      special(
        'constitution',
        '宪法护盾',
        '橙盾挡一招！近身反震 140 伤害，附带破甲。',
        move('cast', [1, 35, 12], 140, [154, 209, 0], [25, 15, 8]),
      ),
      special(
        'beam',
        '长上下文射线',
        '200K 光束扫过半屏！同线命中 126，旧账一起算。',
        move('cast', [10, 6, 19], 126, [640, 142, 95], [21, 9, 0]),
      ),
      special(
        'rewind',
        'Claude Code /rewind',
        '帮你把项目全删重写了！两秒后回档，最多撤 120 伤。',
        move('cast', [4, 3, 14], 0, [0, 0, 0], [0, 0, 0]),
        20,
      ),
      special(
        'compact',
        '上下文压缩',
        '强行 /compact！压缩算力转爆伤，离圈可躲后续。',
        move('cast', [11, 4, 19], 68, [550, 200, 0], [25, 13, 10]),
        40,
      ),
    ],
    ref: '02_dario_amodei.jpg',
  },
  {
    name: '戴密斯·哈萨比斯',
    short: '哈萨比斯',
    en: 'Demis Hassabis',
    org: 'Google DeepMind',
    role: '棋圣战术型',
    color: '#70acff',
    hp: 2040,
    speed: 5.2,
    gain: 1,
    power: 4,
    defense: 5,
    tenacity: 8,
    hurtbox: { width: 95, height: 220 },
    basics: {
      ...normals(0, 2, 1),
      hp: { ...basic('hp', 40, [10, 5, 14], 84, [115, 178, 86], [23, 0, 0]), pull: true },
    },
    specials: [
      special(
        'go',
        'AlphaGo 神之一手',
        '第 37 手落子！半秒后原地爆发气柱，胜率归零。',
        move('cast', [6, 3, 14], 121, [85, 275, 0], [26, 4, 13]),
      ),
      special(
        'fold',
        'AlphaFold 蛋白折叠投',
        '诺奖级折叠摔！突进抓投无视格挡，抢攻可打断。',
        move('hp', [9, 10, 24], 140, [114, 182, 39], [26, 9, 9]),
      ),
      special(
        'banana',
        'Nano Banana 香蕉皮',
        '只换背景别动脸！原地生香蕉皮，踩中滑倒可跳过。',
        move('cast', [6, 4, 15], 83, [1180, 42, 0], [26, 12, 6]),
        15,
      ),
      special(
        'veo',
        'Veo 首尾帧',
        '首尾帧一致中间随缘抽象！末帧抛飞留在框内对手。',
        move('cast', [12, 5, 23], 161, [1180, 209, 0], [26, 6, 16]),
        40,
      ),
    ],
    ref: '03_demis_hassabis.jpg',
  },
  {
    name: '梁文锋',
    short: '梁文锋',
    en: 'Liang Wenfeng',
    org: 'DeepSeek',
    role: '低耗刺客型',
    color: '#6abfff',
    hp: 1980,
    speed: 5.9,
    gain: 1,
    power: 12,
    defense: 5,
    tenacity: 3,
    hurtbox: { width: 95, height: 222 },
    basics: {
      ...normals(0, 1, 0),
      lk: { ...basic('lk', 25, [5, 6, 10], 46, [144, 85, 9], [16, 4, 0]), lowProfile: true },
    },
    specials: [
      special(
        'blink',
        '量化高频闪步',
        '幻方高频交易！向前闪出固定距离，近身可穿背。',
        move('cast', [1, 4, 9], 0, [0, 0, 0], [0, 0, 0]),
        20,
      ),
      special(
        'moe',
        'MoE 稀疏重拳',
        '只激活 37B 拳头！点按 148，蓄满一拳 222。',
        move('hp', [14, 7, 21], 148, [163, 180, 38], [25, 15, 11]),
        15,
      ),
      special(
        'busy',
        '服务器繁忙 503',
        '503 请稍后！高韧 3 秒，挡一发弹道回 30% 算力。',
        move('cast', [2, 3, 9], 0, [0, 0, 0], [0, 0, 0]),
        15,
      ),
      special(
        'reason',
        'R1 深度思考',
        '<think> 0.8 秒！对手出招增伤，166 起，受击中断。',
        move('cast', [9, 4, 20], 166, [1180, 187, 42], [26, 16, 11]),
        40,
      ),
    ],
    ref: '04_liang_wenfeng.png',
  },
  {
    name: '杨植麟',
    short: '杨植麟',
    en: 'Yang Zhilin',
    org: 'Moonshot AI',
    role: '长文连段型',
    color: '#c3a2ff',
    hp: 1940,
    speed: 6.2,
    gain: 1,
    power: 6,
    defense: 1,
    tenacity: 9,
    hurtbox: { width: 91, height: 225 },
    basics: {
      ...normals(-1, -2, -3),
      hk: basic('hk', 48, [11, 8, 16], 75, [154, 211, 72], [26, 10, 13]),
    },
    specials: [
      special(
        'rhythm',
        '摇滚鼓点连踢',
        '清华鼓手安可！按节拍三连踢，可接普攻续连段。',
        move('hk', [5, 17, 12], 37, [148, 173, 27], [16, 3, 0]),
      ),
      special(
        'scroll',
        '长文本重压',
        '两百万字前女友式翻旧账！巨轴砸地，回合越晚越疼。',
        move('cast', [13, 6, 17], 106, [115, 285, 0], [26, 10, 8]),
      ),
      special(
        'needle',
        '长文档·大海捞针',
        '第十万行抓到你了！金针穿防，可由月光残影重放。',
        move('lp', [6, 3, 13], 71, [1180, 128, 103], [14, 3, 0]),
        15,
      ),
      special(
        'slides',
        'Kimi 一键成稿',
        '老板五分钟后要！上中下三页 PPT 糊脸，末页须蹲防。',
        move('cast', [9, 5, 19], 53, [1180, 212, 0], [15, 3, 0]),
        40,
      ),
    ],
    ref: '05_yang_zhilin.jpg',
  },
  {
    name: '唐杰',
    short: '唐杰',
    en: 'Tang Jie',
    org: '智谱 AI',
    role: '托管控场型',
    color: '#85e1ff',
    hp: 2160,
    speed: 4.8,
    gain: 1,
    power: 1,
    defense: 8,
    tenacity: 12,
    hurtbox: { width: 99, height: 223 },
    basics: {
      ...normals(1, 5, 5),
      hp: basic('hp', 34, [8, 5, 17], 88, [105, 166, 98], [25, 19, 8]),
    },
    specials: [
      special(
        'chain',
        '知识图谱锁链',
        '我们之间有条边！拉近定身，受控满 0.7 秒自动解控。',
        move('cast', [8, 4, 15], 76, [600, 150, 58], [18, 0, 0]),
      ),
      special(
        'shoulder',
        '清华算力铁山靠',
        '港股第一股的底座！霸体沉肩硬扛一击撞飞。',
        move('hp', [9, 10, 18], 130, [128, 172, 31], [25, 15, 8]),
      ),
      special(
        'delivery',
        'AutoGLM 点冰美式',
        '一秒送达原位！抢先喝到回血提速，当心被截胡。',
        move('cast', [5, 3, 12], 0, [0, 0, 0], [0, 0, 0]),
        20,
      ),
      special(
        'cursor',
        '浏览器·拖进回收站',
        '只让你点一下！抓住圈内对手拖到版边摔落。',
        move('cast', [9, 4, 18], 93, [740, 217, 0], [25, 8, 10]),
        45,
      ),
    ],
    ref: '06_tang_jie.jpg',
  },
  {
    name: '闫俊杰',
    short: '闫俊杰',
    en: 'Yan Junjie',
    org: 'MiniMax',
    role: '音画干扰型',
    color: '#ff87a3',
    hp: 2060,
    speed: 5.2,
    gain: 1,
    power: 5,
    defense: 6,
    tenacity: 5,
    hurtbox: { width: 98, height: 219 },
    basics: {
      ...normals(0, 1, 1),
      hp: basic('hp', 28, [9, 5, 17], 84, [148, 192, 122], [21, 11, 6]),
    },
    specials: [
      special(
        'shadows',
        'ABAB 双重影袭',
        'A 面还是 B 面？近身双幻影夹击，跑出范围可躲。',
        move('cast', [6, 17, 15], 58, [146, 177, 38], [19, 4, 1]),
      ),
      special(
        'sonic',
        '音色克隆震荡波',
        '猜猜哪句是我说的！推出粉橙声波弹击退打乱节奏。',
        move('cast', [8, 5, 17], 110, [87, 172, 36], [20, 15, 5]),
      ),
      special(
        'laugh',
        '情绪渲染·全员笑场',
        '星野情感拉满！命中让对手笑场，2 秒内出招慢 25%。',
        move('cast', [8, 3, 15], 76, [1180, 161, 56], [15, 5, 0]),
        20,
      ),
      special(
        'longtake',
        '海螺·一镜到底',
        'GPU 账单心疼只拍一条！跟拍三击穿身绕背收尾。',
        move('hk', [5, 34, 15], 55, [420, 180, 0], [15, 1, 0]),
        40,
      ),
    ],
    ref: '07_yan_junjie.jpg',
  },
  {
    name: '姚顺雨',
    short: '姚顺雨',
    en: 'Yao Shunyu',
    org: '腾讯混元',
    role: '智谋反制型',
    color: '#47dae8',
    hp: 1960,
    speed: 6.1,
    gain: 1,
    power: 7,
    defense: 3,
    tenacity: 7,
    hurtbox: { width: 92, height: 224 },
    basics: {
      ...normals(0, 0, -1),
      hp: basic('hp', 48, [10, 6, 14], 82, [138, 175, 92], [22, 16, 5]),
    },
    specials: [
      special(
        'react',
        'ReAct 循环反击',
        '先 Think 退步躲招，再 Act 突刺，专克大厂老兵。',
        move('hp', [11, 10, 16], 125, [140, 165, 42], [21, 12, 6]),
      ),
      special(
        'tree',
        '思维树三叉光刃',
        '小孩子才走单链！高中低三路分支光刃封锁走位。',
        move('cast', [10, 5, 19], 46, [77, 155, 53], [17, 6, 3]),
      ),
      special(
        'mesh',
        '混元 3D 建模墙',
        '一句话建模！免控 1.5 秒仍受伤，墙挡两发弹道。',
        move('cast', [5, 3, 16], 0, [0, 0, 0], [0, 0, 0]),
        20,
      ),
      special(
        'packet',
        '元宝红包雨',
        '0.01 元暴击！三批定点，末包加重，每中回 5% 算力。',
        move('cast', [10, 4, 20], 33, [1180, 210, 0], [12, 1, 0]),
        40,
      ),
    ],
    ref: '08_yao_shunyu.jpg',
  },
  {
    name: '罗福莉',
    short: '罗福莉',
    en: 'Luo Fuli',
    org: '小米 MiMo',
    role: '极速炼丹型',
    color: '#ff913b',
    hp: 1900,
    speed: 6.5,
    gain: 1,
    power: 0,
    defense: 0,
    tenacity: 10,
    hurtbox: { width: 88, height: 219 },
    basics: {
      ...normals(-1, -5, -4),
      hp: basic('hp', 61, [8, 5, 14], 79, [122, 194, 108], [21, 9, 6]),
      hk: basic('hk', 71, [10, 5, 16], 74, [134, 180, 88], [22, 15, 7]),
    },
    specials: [
      special(
        'reward',
        'RL 直播连打',
        '全网围观掉 Loss！四拳全中叠层，每层提速 10% 上限三层。',
        move('lp', [4, 18, 14], 29, [133, 153, 53], [14, 2, 0]),
      ),
      special(
        'car',
        '人车家全生态冲撞',
        '1999 交个朋友！召唤迷你 SU7 漂移撞下盘，须蹲防。',
        move('cast', [9, 6, 19], 121, [116, 83, 0], [24, 14, 11]),
      ),
      special(
        'vacuum',
        '小爱同学·扫地出门',
        '在呢！扫地机贴地往返清扫，回程从背后补一刀。',
        move('cast', [8, 4, 15], 49, [1180, 56, 0], [15, 3, 0]),
        20,
      ),
      special(
        'decode',
        'MiMo 直播多词连斩',
        '连夜说服高管！预警点三连斩，每层 RL 加一斩。',
        move('hp', [7, 44, 12], 45, [440, 205, 0], [16, 2, 0]),
        40,
      ),
    ],
    ref: '09_luo_fuli.jpg',
  },
  {
    name: '梁汝波',
    short: '梁汝波',
    en: 'Liang Rubo',
    org: '字节跳动',
    role: '全栈赛马型',
    color: '#56e4ff',
    hp: 2010,
    speed: 5.6,
    gain: 1,
    power: 8,
    defense: 6,
    tenacity: 6,
    hurtbox: { width: 96, height: 221 },
    basics: {
      lp: basic('lp', 22, [4, 4, 8], 47, [114, 175, 104], [14, 3, 0], 18),
      lk: basic('lk', 27, [5, 5, 9], 51, [126, 113, 15], [15, 4, 0], 18),
      hp: basic('hp', 39, [7, 6, 16], 84, [125, 186, 91], [23, 10, 7], 18),
      hk: basic('hk', 46.5, [9, 6, 17], 79, [140, 187, 51], [25, 13, 9], 18),
    },
    specials: [
      special(
        'swipeUp',
        '上划 · 下一条',
        '刷到你了！滑步上挑，命中破甲，错线能躲。',
        move('upper', [7, 6, 17], 113, [147, 205, 31], [20, 6, 14]),
      ),
      special(
        'okr',
        'OKR 赛马重压',
        '两路算力波先后压进，每发 62 伤害，上下走位能躲。',
        move('cast', [10, 6, 18], 62, [820, 160, 77], [10, 3, 0]),
      ),
      special(
        'boostFeed',
        'DOU+ 流量加热',
        '花 15 算力买热度！3 秒移速加两成，普攻命中多回 6 算力。',
        move('cast', [6, 2, 10], 0, [0, 0, 0], [0, 0, 0]),
        15,
      ),
      special(
        'seedance',
        'Seedance 2.0 分镜斩',
        '蓄力 0.6 秒后定点三连斩，末击挑空。跑出取景框能躲。',
        move('cast', [36, 4, 19], 94, [730, 220, 0], [21, 12, 10]),
        40,
      ),
    ],
    ref: '10_liang_rubo.png',
  },
  {
    name: '土豆姐',
    short: '土豆姐',
    en: 'Lauren Tan',
    org: 'xAI · @poteto',
    role: '极速合并型',
    color: '#69ff9b',
    hp: 1960,
    speed: 6.1,
    gain: 1.04,
    power: 6,
    defense: 6,
    tenacity: 5,
    hurtbox: { width: 90, height: 219 },
    basics: {
      ...normals(-1, 1, -2),
      hp: basic('hp', 39, [8, 5, 17], 81, [130, 186, 85], [21, 10, 5], 10),
    },
    specials: [
      special('mergeRain', '单月三千 PR 暴雨', '沿一条线连发三次合并请求，提前换线可躲开整串。',
        move('cast', [7, 4, 18], 42, [850, 163, 70], [6, 2, 0])),
      special('prune', '先做减法 · 删屎山', '滑步挥斩，命中清除战斗增益并破甲。免控保护保留。',
        move('hp', [10, 6, 20], 126, [155, 203, 40], [18, 11, 6])),
      special('reviewGate', '强制 Code Review', '清除破甲、减速和封能，接下来 2.5 秒高韧，受控时间减半。',
        move('cast', [7, 2, 12], 0, [0, 0, 0], [0, 0, 0]), 15),
      special('rollbackPatch', 'Grok · 一键回滚', '蓄力后在预警区落下巨型 X 斩。走出交叉线就能避开。',
        move('cast', [32, 4, 18], 190, [790, 225, 0], [23, 13, 11]), 40),
    ],
    ref: '11_lauren_tan_poteto.jpg',
  },
  {
    name: 'Alexandr Wang',
    short: 'Wang',
    en: 'Alexandr Wang',
    org: 'Meta · Muse',
    role: '标注统筹型',
    color: '#a498ff',
    hp: 2040,
    speed: 5.75,
    gain: 1,
    power: 12,
    defense: 10,
    tenacity: 6,
    hurtbox: { width: 93, height: 223 },
    basics: {
      lp: basic('lp', 22, [4, 4, 8], 46, [116, 175, 104], [14, 3, 0], 10),
      lk: basic('lk', 27, [5, 5, 9], 50, [128, 113, 15], [15, 4, 0], 10),
      hp: basic('hp', 44, [8, 5, 17], 88, [132, 182, 78], [22, 11, 6], 23),
      hk: basic('hk', 47, [9, 6, 17], 80, [142, 187, 51], [25, 13, 9], 10),
    },
    specials: [
      special('labelBox', '百亿数据标注铁拳', '红框圈定落点，延迟 0.3 秒重击破甲。上下走出框外可躲。',
        move('cast', [8, 3, 18], 146, [750, 220, 0], [18, 8, 5])),
      special('poach', '143 亿刀超级挖角', '蓝绿冲击波短暂定身，最多转走 20 算力。格挡可保住算力。',
        move('cast', [10, 4, 18], 100, [810, 168, 62], [11, 3, 0])),
      special('delegate', 'Muse · 后台接管', '委托后台代理，3 秒内本人每次普攻命中追加 18 点伤害。',
        move('cast', [8, 3, 11], 0, [0, 0, 0], [0, 0, 0]), 20),
      special('vmBurst', '三开虚拟机', '蓄力后分三路连续发射幻彩光弹，远离发射线或格挡。',
        move('cast', [30, 3, 22], 61, [870, 176, 50], [7, 3, 0]), 40),
    ],
    ref: '12_alexandr_wang.jpg',
  },
  {
    name: '王兴兴',
    short: '王兴兴',
    en: 'Wang Xingxing',
    org: '宇树科技',
    role: '电驱连携型',
    color: '#4de6ff',
    hp: 2040,
    speed: 5.8,
    gain: 1,
    power: 5,
    defense: 6,
    tenacity: 10,
    hurtbox: { width: 94, height: 222 },
    basics: {
      ...normals(0, 2, 0),
      hk: basic('hk', 49, [10, 6, 18], 83, [150, 205, 50], [22, 11, 10], 8),
    },
    specials: [
      special('go2', 'Go2 机器狗飞扑', '放出机器狗低空飞扑，扫下盘并弹起对手。可蹲防或换线。',
        move('cast', [10, 4, 18], 102, [860, 91, 0], [16, 7, 8])),
      special('flipKick', '电驱空翻踢', '起手短暂无敌，腾空踢飞近身对手。站防后可抓落地。',
        move('hk', [11, 8, 19], 129, [154, 265, 60], [19, 8, 15])),
      special('servo', '关节锁止 · 铁山靠', '启动时霸体扛一击，沿直线突进撞肩。上下错位可躲。',
        move('hp', [10, 8, 22], 111, [151, 178, 44], [16, 19, 5]), 25),
      special('g1Drive', 'G1 · 足底冲击', '蓄力踏地，电驱冲击波沿地面推进。跳跃或蹲防可反制。',
        move('cast', [28, 5, 19], 174, [840, 100, 0], [20, 17, 13]), 40),
    ],
    ref: '13_wang_xingxing.jpg',
  },
]

export const fighters: FighterData[] = profiles.map((profile, id) => ({
  ...profile,
  id,
  ref: 'assets/references/fighters/' + profile.ref,
  palette: fighterPalettes[id],
}))
