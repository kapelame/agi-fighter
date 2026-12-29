import { summonPalettes } from '../art/summons.ts'

// The engine binds these actions to the current pair of fighters on cast.
// Profiles contain no mutable battle state, including in mirror matches.
export type SummonActions = {
  sora: () => void
  judge: () => void
  star: () => void
  rice: () => void
  replay: () => void
  agent: () => void
  record: () => void
  reflect: () => void
  flash: () => void
}

type Profile = {
  name: string
  model: string
  alias: string
  title: string
  desc: string
  color: string
  duration: number // spell duration in simulation ticks after the cut-in
  onCast: (fx: SummonActions) => void
  refs: string[]
}
export type SummonData = Profile & {
  id: number
  palette: (typeof summonPalettes)[number]
}

const profiles: Profile[] = [
  {
    name: 'GPT娘',
    model: 'GPT',
    alias: '白龙娘',
    title: '白龙唤云 · Sora幻境降临',
    desc: 'Sora 在预警圈里降下六段暴雨。命中后持续 4 秒，每秒吸取对手 15% 算力。',
    color: '#d4c4ff',
    duration: 96,
    onCast: (fx) => fx.sora(),
    refs: ['01_gpt_chan_adult.jpg', '01_gpt_chan_chibi.png'],
  },
  {
    name: 'Claude娘',
    model: 'Claude',
    alias: '橘发持书大小姐',
    title: '宪法圣裁 · 拒答结界',
    desc: '打断圈内地面对手，沉默 3 秒，禁用必杀和召唤技。小蟹贴地破防。可跳起或跑出预警圈。',
    color: '#ffab63',
    duration: 95,
    onCast: (fx) => fx.judge(),
    refs: ['02_claude_chan_adult.jpg', '02_claude_chan_chibi.png'],
  },
  {
    name: 'Gemini娘',
    model: 'Gemini',
    alias: '四角星猫耳娘',
    title: '多模态星爆 · 双瞳同步',
    desc: '光弹、双星斩与音波轰击固定区域，以虹彩四角星引爆浮空。哈萨比斯获得 5 秒加速。',
    color: '#d790ff',
    duration: 110,
    onCast: (fx) => fx.star(),
    refs: ['03_gemini_chan_adult.jpg', '03_gemini_chan_chibi.png'],
  },
  {
    name: 'DeepSeek娘',
    model: 'DeepSeek',
    alias: '蓝鲸女仆娘',
    title: '深海推理 · 摸鱼米饭暴击',
    desc: '干饭 1.5 秒，受击时鲸尾反击，远处可躲出预警圈。吃完回复 20% 生命和 40% 算力。',
    color: '#63bdff',
    duration: 90,
    onCast: (fx) => fx.rice(),
    refs: ['04_deepseek_chan_adult.jpg', '04_deepseek_chan_chibi.png'],
  },
  {
    name: 'Kimi娘',
    model: 'Kimi',
    alias: '月之暗面长笛少女',
    title: '月之暗面 · 长笛回响',
    desc: '长笛奏出七彩虹光波，月光残影沿原轨迹重演过去 4 秒的所有攻击。与残影一起追击可延长连段。',
    color: '#c4c7ff',
    duration: 240,
    onCast: (fx) => fx.replay(),
    refs: ['05_kimi_chan_adult.jpg', '05_kimi_chan_chibi.png'],
  },
  {
    name: '智谱GLM娘',
    model: 'GLM',
    alias: '阔耳狐娘',
    title: '阔耳聆听 · 矩阵增幅',
    desc: '矩阵波后 5 秒内，唐杰向前发射方块并拦截一次飞行道具。Z 标记让对手多受 25% 伤害。',
    color: '#97d8ff',
    duration: 300,
    onCast: (fx) => fx.agent(),
    refs: ['06_glm_chan_adult.jpg', '06_glm_chan_chibi.png'],
  },
  {
    name: 'MiniMax娘',
    model: 'MiniMax',
    alias: '海螺 AI 记者娘',
    title: '海螺开机 · 声画定格剪辑',
    desc: '取景框亮起后短暂定格框内对手。声波在原处连续轰击，末击破防，可跑出画面躲避。',
    color: '#ff91ad',
    duration: 120,
    onCast: (fx) => fx.record(),
    refs: ['07_minimax_chan_adult.jpg'],
  },
  {
    name: '腾讯混元娘',
    model: '混元',
    alias: '新中式企鹅太极少女',
    title: '混元太极 · 企鹅算盘大阵',
    desc: '太极阵反弹飞行道具 3 秒，巨型企鹅滑行撞飞并冰冻对手。下一次必杀伤害提升 40%，无视防御。',
    color: '#78e6ff',
    duration: 110,
    onCast: (fx) => fx.reflect(),
    refs: ['08_hunyuan_chan_adult.jpg'],
  },
  {
    name: '小米MiMo兔娘',
    model: 'MiMo',
    alias: '机能兔耳双马尾少女',
    title: 'MiMo-Flash · 极速兔袭与米兔爆破',
    desc: '连投三颗弹跳米兔炸弹，以兔耳闪电光束收尾。命中后超频 5 秒，移速提升 25%，收招大幅加快。',
    color: '#ff9c43',
    duration: 110,
    onCast: (fx) => fx.flash(),
    refs: ['09_mimo_chan_adult.png', '09_mimo_chan_turnaround.png'],
  },
]

export const summons: SummonData[] = profiles.map((profile, id) => ({
  ...profile,
  id,
  refs: profile.refs.map((file) => 'assets/references/summons/' + file),
  palette: summonPalettes[id],
}))
