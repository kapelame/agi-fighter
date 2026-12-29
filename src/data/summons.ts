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
  doubao: () => void
  ani: () => void
  jolly: () => void
  unitree: () => void
}

type Profile = {
  name: string
  model: string
  alias: string
  title: string
  desc: string
  color: string
  duration: number // visible ticks, excluding the cut-in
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
    desc: 'Sora 小云在预警圈降下六段视频暴雨，命中后连吸 4 秒算力（每秒 15%），白龙真不客气。',
    color: '#d4c4ff',
    duration: 96,
    onCast: (fx) => fx.sora(),
    refs: ['01_gpt_chan_adult.jpg', '01_gpt_chan_chibi.png'],
  },
  {
    name: 'Claude娘',
    model: 'Claude',
    alias: '橘发持书大小姐',
    title: '宪法圣裁 · 封号结界',
    desc: '翻开法典打断圈内对手，Clawd 橙蟹贴地破防！离开封号橙圈或击倒她才解封（双 Claude 圈缩小）。',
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
    desc: '文图音三模态定点齐发，虹彩四角星收尾浮空，哈萨比斯同步加速 5 秒！',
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
    desc: '端碗带薪干饭 1.5 秒：敢打断就挨巨鲸拍浪反杀，不打扰则吃完回 20% 血与 40% 算力！',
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
    desc: '长笛射出三棱镜虹光，月光残影把过去 4 秒出招一字不差重演一遍，双倍连段爽翻！',
    color: '#c4c7ff',
    duration: 240,
    onCast: (fx) => fx.replay(),
    refs: ['05_kimi_chan_adult.jpg', '05_kimi_chan_chibi.png'],
  },
  {
    name: '智谱GLM娘',
    model: 'GLM',
    alias: '阔耳狐娘',
    title: '阔耳聆听 · AutoGLM代打',
    desc: '拉下睡眠眼罩开启 5 秒 AutoGLM 代打：直线发射矩阵块、挡一次弹道并挂 25% 易伤！',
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
    desc: '举起海螺打板开机，取景框定格对手后粉橘声波连轰、末击破防，跑出画面才能躲！',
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
    desc: '算盘拨响展开 3 秒反弹太极阵，红围巾巨鹅冰冻撞飞，下次必杀增伤 40% 且无视防御！',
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
    desc: '三颗弹跳米兔炸弹接兔耳橙电光束！命中即刻超频 5 秒，移速 +25% 且收招飞快！',
    color: '#ff9c43',
    duration: 110,
    onCast: (fx) => fx.flash(),
    refs: ['09_mimo_chan_adult.png', '09_mimo_chan_turnaround.png'],
  },
  {
    name: '豆包',
    model: 'Doubao',
    alias: '多模态助手',
    title: '豆包全家桶 · 国民流量轰炸',
    desc: '声波打断并减速，定点落下四轮光雨。登场 1.5 秒内每 0.25 秒回 2 算力。',
    color: '#56e4ff',
    duration: 90,
    onCast: (fx) => fx.doubao(),
    refs: ['10_doubao_official.png'],
  },
  {
    name: 'Ani',
    model: 'Grok',
    alias: 'Grok 伴侣',
    title: '伴侣模式 · 哥特好感暴击',
    desc: '三发紫黑脉冲，首发命中扣 20 算力，末击挑空。换线或格挡可躲。',
    color: '#db88ff',
    duration: 80,
    onCast: (fx) => fx.ani(),
    refs: ['11_grok_ani_official.png', '11_grok_ani_keyart.jpg'],
  },
  {
    name: 'Jolly',
    model: 'Muse',
    alias: 'Meta 个人助手',
    title: 'Muse 智能体 · 幻彩光球',
    desc: '举球给 Wang 5 秒减伤盾，三次瞄准后直线发射光球。发射后仍可侧移。',
    color: '#a498ff',
    duration: 92,
    onCast: (fx) => fx.jolly(),
    refs: ['12_meta_muse_jolly.jpg', '12_meta_muse_jolly_full.png'],
  },
  {
    name: 'Unitree G1',
    model: 'G1',
    alias: '宇树人形机器人',
    title: '具身爆发 · 高扭矩回旋踢',
    desc: '空降侧踹接空翻飞踢，站防或离开落点可躲。出场和出拳时有霸体。',
    color: '#4de6ff',
    duration: 62,
    onCast: (fx) => fx.unitree(),
    refs: ['13_unitree_g1_official.jpg', '13_unitree_g1_kick.jpg'],
  },
]

export const summons: SummonData[] = profiles.map((profile, id) => ({
  ...profile,
  id,
  refs: profile.refs.map((file) => 'assets/references/summons/' + file),
  palette: summonPalettes[id],
}))
