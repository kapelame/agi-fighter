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
  fold: { lunge: 26 },
  blink: { inv: 9 },
  moe: {},
  rhythm: { lunge: 7, count: 3, spacing: 7, cancelToNormal: true },
  scroll: {},
  chain: {},
  shoulder: { lunge: 23, armor: 1 },
  shadows: { count: 2, spacing: 10 },
  sonic: {},
  react: { inv: 12, retreat: 16, lunge: 26 },
  tree: {},
  reward: { lunge: 7, count: 4, spacing: 5 },
  car: {},
  agree: {},
  research: {},
  rewind: {},
  compact: {},
  banana: {},
  veo: {},
  busy: {},
  reason: {},
  needle: {},
  slides: {},
  delivery: {},
  cursor: {},
  laugh: {},
  longtake: { inv: 10, spacing: 10 },
  mesh: {},
  packet: {},
  vacuum: {},
  decode: { spacing: 5 },
}
type Technique = keyof typeof techniques
// Original banter for the move list and in-match speech bubbles.
const quips: Record<Technique, string> = {
  funding: '先定个七万亿的小目标',
  uppercut: '董事会已被移出群聊',
  agree: '你这问题问得太好了！',
  research: '已查阅 404 个来源',
  constitution: '这拳不符合宪法',
  beam: '前文提到你会输',
  rewind: '谁让你重构整个项目的？',
  compact: '好的，我把需求忘了',
  go: '胜率只剩 0.01%',
  fold: '你这结构不太稳定',
  banana: '只换背景，脸别动！',
  veo: '首尾帧一致，中间随缘',
  blink: '价格已经打下来了',
  moe: '只激活一只拳头',
  busy: '请稍后再试',
  reason: '等等，让我再想想…',
  rhythm: '月之暗面，安可！',
  scroll: '两百万字，重点在最后',
  needle: '第十万行，抓到你了',
  slides: '老板，初稿已出！',
  chain: '我们之间有条边',
  shoulder: '这就是算力底座',
  delivery: '帮我点杯冰美式',
  cursor: '我只让你点一下！',
  shadows: 'A 面还是 B 面？',
  sonic: '猜猜哪句是我说的',
  laugh: '读得再有感情一点',
  longtake: '预算只够拍一条',
  react: '想一下，动一下',
  tree: '小孩子才做选择',
  mesh: '一句话，给我建个模',
  packet: '恭喜！你领到了暴击',
  reward: '奖励函数写对了！',
  car: '最后再公布价格',
  vacuum: '在呢！谁要被扫地出门？',
  decode: '下一拳，不服跑个分！',
}
export type Special = Move & {
  name: string
  desc: string
  cost: number
  technique: Technique
  meme: string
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
  quote: string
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
  return { technique, name, desc, cost, meme: quips[technique], ...attack, ...techniques[technique] }
}

function basic(
  pose: Normal,
  step: number,
  timing: [number, number, number],
  damage: number,
  box: [number, number, number],
  impact: [number, number, number],
): Move {
  const extension = { lp: 8, lk: 10, hp: 10, hk: 12 }[pose]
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
    role: '均衡压制',
    color: '#43efbc',
    hp: 2000,
    speed: 5.6,
    gain: 1.25,
    power: 0,
    defense: 0,
    tenacity: 0,
    quote: '下一轮融资，就从这记升龙开始！',
    hurtbox: { width: 94, height: 223 },
    basics: {
      ...normals(0, 0, 0),
      lp: basic('lp', 27, [4, 4, 7], 42, [111, 175, 104], [14, 3, 0]),
    },
    specials: [
      special(
        'funding',
        '千亿融资弹',
        '发射巨型绿色 $7T 冲击波，压制远处对手。',
        move('cast', [10, 4, 18], 112, [108, 168, 40], [21, 11, 3]),
      ),
      special(
        'uppercut',
        '董事会反杀升龙',
        '起手短暂无敌，用上勾拳迎击突进或跳入。',
        move('upper', [4, 13, 24], 132, [134, 253, 32], [26, 9, 13]),
      ),
      special(
        'agree',
        '4o 你说得对！',
        '附和弹标记 3 秒，下一击追加半伤回声。',
        move('cast', [7, 3, 13], 64, [1200, 155, 69], [15, 3, 0]),
        20,
      ),
      special(
        'research',
        '深度研究·引用风暴',
        '连续三轮追踪引证，最后一份报告击飞对手。',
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
    role: '防守反击',
    color: '#ff985c',
    hp: 2120,
    speed: 4.9,
    gain: 1,
    power: 2,
    defense: 12,
    tenacity: 6,
    quote: '护栏运行正常。刚才那拳合规。',
    hurtbox: { width: 99, height: 226 },
    basics: {
      ...normals(1, 4, 4),
      hp: basic('hp', 31, [9, 5, 16], 87, [125, 180, 97], [21, 17, 4]),
    },
    specials: [
      special(
        'constitution',
        '宪法护盾',
        '展开橙色护盾，挡下攻击时反震击退对手。',
        move('cast', [1, 35, 12], 120, [154, 209, 0], [25, 15, 8]),
      ),
      special(
        'beam',
        '长上下文射线',
        '向前发射 200K 穿透光束，射程覆盖半屏。',
        move('cast', [10, 6, 19], 114, [640, 142, 95], [21, 9, 0]),
      ),
      special(
        'rewind',
        'Claude Code 回档',
        '两秒后回到存档点，撤销最多 120 点伤害。',
        move('cast', [4, 3, 14], 0, [0, 0, 0], [0, 0, 0]),
        20,
      ),
      special(
        'compact',
        '上下文压缩',
        '压缩近处对手的算力槽，删掉的算力转成爆伤。',
        move('cast', [11, 4, 19], 116, [550, 200, 0], [25, 13, 10]),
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
    role: '战术择招',
    color: '#70acff',
    hp: 2040,
    speed: 5.2,
    gain: 1,
    power: 4,
    defense: 5,
    tenacity: 8,
    quote: '这一手，从开局就算到了。',
    hurtbox: { width: 95, height: 220 },
    basics: {
      ...normals(0, 2, 1),
      hp: { ...basic('hp', 40, [10, 5, 14], 84, [115, 178, 86], [23, 0, 0]), pull: true },
    },
    specials: [
      special(
        'go',
        'AlphaGo 神之一手',
        '落子锁定脚下位置，半秒后气柱爆发挑空。',
        move('cast', [6, 3, 14], 121, [85, 275, 0], [26, 4, 13]),
      ),
      special(
        'fold',
        'AlphaFold 蛋白折叠投',
        '突进抓投，近身无视防御将对手摔向地面。',
        move('hp', [9, 10, 24], 140, [114, 182, 39], [26, 9, 9]),
      ),
      special(
        'banana',
        'Nano Banana 换皮',
        '在对手脚下生成香蕉皮，踩中滑倒，可跳过。',
        move('cast', [6, 4, 15], 83, [1180, 42, 0], [26, 12, 6]),
        15,
      ),
      special(
        'veo',
        'Veo 首尾帧',
        '首帧取景，末帧将对手拽回原位并向上抛飞。',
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
    role: '低耗爆发',
    color: '#6abfff',
    hp: 1980,
    speed: 5.7,
    gain: 1,
    power: 12,
    defense: 2,
    tenacity: 3,
    quote: '这场胜利的成本，还能再降。',
    hurtbox: { width: 95, height: 222 },
    basics: {
      ...normals(0, 1, 0),
      lk: { ...basic('lk', 25, [5, 6, 10], 46, [144, 85, 9], [16, 4, 0]), lowProfile: true },
    },
    specials: [
      special(
        'blink',
        '量化高频闪步',
        '留下绿色 K 线残影，瞬间绕背抢占先机。',
        move('cast', [1, 4, 9], 0, [0, 0, 0], [0, 0, 0]),
      ),
      special(
        'moe',
        'MoE 稀疏重拳',
        '蓄力重拳击飞对手，仅消耗 15% 算力。',
        move('hp', [14, 7, 21], 139, [151, 180, 38], [25, 15, 11]),
        15,
      ),
      special(
        'busy',
        '服务器繁忙 503',
        '暂拒一次飞行道具，缓存命中返还 30% 算力。',
        move('cast', [2, 3, 9], 0, [0, 0, 0], [0, 0, 0]),
        15,
      ),
      special(
        'reason',
        'R1 深度思考',
        '一秒后发射推理光束，对手出招越多伤害越高。',
        move('cast', [9, 4, 20], 134, [1180, 187, 42], [26, 16, 11]),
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
    role: '高速连段',
    color: '#c3a2ff',
    hp: 1940,
    speed: 6.2,
    gain: 1,
    power: 6,
    defense: 1,
    tenacity: 9,
    quote: '听见鼓点了吗？下一段是返场！',
    hurtbox: { width: 91, height: 225 },
    basics: {
      ...normals(-1, -2, -3),
      hk: basic('hk', 48, [11, 8, 16], 75, [154, 211, 72], [26, 10, 13]),
    },
    specials: [
      special(
        'rhythm',
        '摇滚鼓点连踢',
        '按鼓点连踢三次，可接普通攻击延长连段。',
        move('hk', [5, 17, 12], 37, [148, 173, 27], [16, 3, 0]),
      ),
      special(
        'scroll',
        '长文本重压',
        '召唤巨型卷轴砸地，回合越晚伤害越高。',
        move('cast', [13, 6, 17], 106, [115, 285, 0], [26, 10, 8]),
      ),
      special(
        'needle',
        '长文档·大海捞针',
        '射出贯穿防御的金针，可由月光残影重放。',
        move('lp', [6, 3, 13], 71, [1180, 128, 103], [14, 3, 0]),
        15,
      ),
      special(
        'slides',
        'Kimi 一键成稿',
        '上中下三页幻灯片连发，最后一页必须蹲防。',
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
    role: '阵地控场',
    color: '#85e1ff',
    hp: 2160,
    speed: 4.8,
    gain: 1,
    power: 1,
    defense: 8,
    tenacity: 12,
    quote: '刚才在看论文。谁赢了？',
    hurtbox: { width: 99, height: 223 },
    basics: {
      ...normals(1, 5, 5),
      hp: basic('hp', 34, [8, 5, 17], 88, [105, 166, 98], [25, 19, 8]),
    },
    specials: [
      special(
        'chain',
        '知识图谱锁链',
        '射出节点锁链，命中拉近对手并定身 0.8 秒。',
        move('cast', [8, 4, 15], 76, [600, 150, 58], [18, 0, 0]),
      ),
      special(
        'shoulder',
        '清华算力铁山靠',
        '向前突进撞击，霸体可扛住一次攻击。',
        move('hp', [9, 10, 18], 130, [128, 172, 31], [25, 15, 8]),
      ),
      special(
        'delivery',
        'AutoGLM 点外卖',
        '一秒后咖啡送至原位，抢先拾取回血并提速。',
        move('cast', [5, 3, 12], 0, [0, 0, 0], [0, 0, 0]),
        20,
      ),
      special(
        'cursor',
        '浏览器·拖到回收站',
        '鼠标抓起对手，拖至版边摔落。可移动躲开。',
        move('cast', [9, 4, 18], 148, [740, 217, 0], [25, 8, 10]),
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
    role: '视听干扰',
    color: '#ff87a3',
    hp: 2060,
    speed: 5.2,
    gain: 1,
    power: 5,
    defense: 6,
    tenacity: 5,
    quote: '这段不用剪，直接上头条！',
    hurtbox: { width: 98, height: 219 },
    basics: {
      ...normals(0, 1, 1),
      hp: basic('hp', 28, [9, 5, 17], 84, [148, 192, 122], [21, 11, 6]),
    },
    specials: [
      special(
        'shadows',
        'ABAB 双重影袭',
        '幻影前后交替夹击，迫使对手换向防御。',
        move('cast', [6, 17, 15], 58, [146, 177, 38], [19, 4, 1]),
      ),
      special(
        'sonic',
        '语音克隆震荡波',
        '推出粉橙环形声波，击退对手打乱节奏。',
        move('cast', [8, 5, 17], 110, [87, 172, 36], [20, 15, 5]),
      ),
      special(
        'laugh',
        '情绪朗读·笑场',
        '笑声命中后，对手 2 秒内出招慢 25%。',
        move('cast', [8, 3, 15], 76, [1180, 161, 56], [15, 5, 0]),
        20,
      ),
      special(
        'longtake',
        '海螺·一镜到底',
        '镜头跟拍突进三击，越过对手从背后收尾。',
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
    role: '机动反制',
    color: '#47dae8',
    hp: 1960,
    speed: 6.1,
    gain: 1,
    power: 7,
    defense: 3,
    tenacity: 7,
    quote: '想好了，再动手。刚好快你一步。',
    hurtbox: { width: 92, height: 224 },
    basics: {
      ...normals(0, 0, -1),
      hp: basic('hp', 48, [10, 6, 14], 82, [138, 175, 92], [22, 16, 5]),
    },
    specials: [
      special(
        'react',
        'ReAct 循环反击',
        '先向后闪避，再向前突刺反击。',
        move('hp', [11, 10, 16], 125, [140, 165, 42], [21, 12, 6]),
      ),
      special(
        'tree',
        '思维树三叉光刃',
        '向高中低三路发射光刃，封锁对手走位。',
        move('cast', [10, 5, 19], 46, [77, 155, 53], [17, 6, 3]),
      ),
      special(
        'mesh',
        '混元 3D 建模墙',
        '面前建起三维网格，3 秒内阻挡两发飞行道具。',
        move('cast', [5, 3, 16], 0, [0, 0, 0], [0, 0, 0]),
        20,
      ),
      special(
        'packet',
        '元宝红包雨',
        '五个红包从天而降，每次命中返还 4% 算力。',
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
    role: '贴身速攻',
    color: '#ff913b',
    hp: 1900,
    speed: 6.5,
    gain: 1,
    power: 0,
    defense: 0,
    tenacity: 10,
    quote: '奖励到账，再快 10%！',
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
        '四拳全中获一层奖励，攻速每层提升 10%，上限三层。',
        move('lp', [4, 18, 14], 29, [133, 153, 53], [14, 2, 0]),
      ),
      special(
        'car',
        '人车家全生态冲撞',
        '召来迷你 SU7 漂移冲撞下盘，需要蹲防。',
        move('cast', [9, 6, 19], 121, [116, 83, 0], [24, 14, 11]),
      ),
      special(
        'vacuum',
        '小爱同学·全屋清扫',
        '扫地机贴地往返，回程从背后再扫一次。',
        move('cast', [8, 4, 15], 49, [1180, 56, 0], [15, 3, 0]),
        20,
      ),
      special(
        'decode',
        'MiMo 多词预测',
        '闪现三连斩，每层 RL 奖励追加一道预测斩。',
        move('hp', [7, 30, 16], 41, [440, 205, 0], [16, 2, 0]),
        40,
      ),
    ],
    ref: '09_luo_fuli.jpg',
  },
]

export const fighters: FighterData[] = profiles.map((profile, id) => ({
  ...profile,
  id,
  ref: 'assets/references/fighters/' + profile.ref,
  palette: fighterPalettes[id],
}))
