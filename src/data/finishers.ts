import { finishAction, finishImpact } from '../engine/finish.ts'

type Pose = number | 'cast' | 'win'
export type FinishKey = [frame: number, pose: Pose, x: number, altitude: number, facing?: -1 | 1]
type Sequence = { call: string; reply: string; keys: FinishKey[] }
const hit = finishImpact - finishAction

// Each change of cel is a hard cut. Interpolate the planted foot separately,
// so that a longer arm or a change of stance never moves the entire body.
export const actions: Sequence[] = [
  {
    call: '这轮融资，谁来领投？',
    reply: '你出局，我出资。',
    // GPT gathers the coins, steps back to charge and lunges through the beam.
    keys: [
      [0, 2, -760, 0], [13, 4, -488, 0], [21, 7, -427, 68], [32, 'cast', -444, 40],
      [45, 'cast', -477, 0], [60, 10, -516, 0], [67, 2, -507, 0], [74, 5, -399, 0],
      [82, 6, -324, 0], [hit, 6, -290, 0], [98, 4, -364, 0], [111, 'win', -397, 0],
    ],
  },
  {
    call: '你还有最后一次申诉机会。',
    reply: '申诉已读，维持封号。',
    // Claude reads the appeal, raises the book and brings the seal down.
    keys: [
      [0, 3, -580, 170], [13, 4, -480, 0], [22, 10, -467, 0], [36, 'cast', -444, 0],
      [52, 4, -458, 0], [60, 7, -410, 106], [71, 7, -369, 154], [79, 3, -350, 116],
      [hit, 6, -319, 0], [98, 4, -325, 0], [108, 'win', -365, 0],
    ],
  },
  {
    call: '这一步，我算了两遍。',
    reply: '两条时间线，你都输了。',
    // Gemini splits into two airborne kicks. See the reflected twin below.
    keys: [
      [0, 3, -603, 24], [16, 'cast', -494, 103], [32, 'cast', -426, 127],
      [46, 4, -480, 0], [54, 3, -458, 68], [66, 3, -377, 142], [76, 9, -328, 110],
      [hit, 9, -176, 28], [97, 8, -268, 0], [111, 'win', -355, 0],
    ],
  },
  {
    call: '大肥鱼，还差几口？',
    reply: '最后一口，吞了这片海！',
    // DeepSeek finishes her meal, springs up on the swell and dives.
    keys: [
      [0, 2, -775, 0], [11, 4, -510, 0], [18, 'cast', -501, 0], [38, 'cast', -501, 14],
      [47, 4, -485, 24], [57, 7, -440, 129], [70, 'win', -380, 161],
      [77, 3, -350, 136], [hit, 9, -239, 42], [98, 8, -281, 0], [112, 'win', -365, 21],
    ],
  },
  {
    call: '还记得开局那一刀吗？',
    reply: '上下文还在，再送你一刀。',
    // Kimi crosses the target twice, reversing her stance on the far side.
    keys: [
      [0, 'cast', -562, 0], [20, 'cast', -495, 0], [26, 4, -522, 0],
      [32, 2, -449, 26], [40, 6, 156, 56], [46, 4, 213, 0, -1],
      [52, 2, 183, 47, -1], [61, 6, -399, 113, -1], [67, 3, -506, 79],
      [73, 4, -493, 0], [80, 2, -419, 10], [hit, 6, -175, 39],
      [97, 8, -253, 0], [111, 'cast', -345, 0],
    ],
  },
  {
    call: '这道题，交给智能体。',
    reply: '全选，删除，清空回收站。',
    // GLM selects, drags upwards, then sweeps the file into the bin.
    keys: [
      [0, 2, -732, 0], [15, 5, -429, 0], [24, 'cast', -402, 0], [39, 10, -487, 0],
      [52, 7, -441, 66], [63, 3, -464, 86], [75, 4, -422, 0], [81, 8, -363, 0],
      [hit, 8, -246, 0], [100, 4, -310, 0], [109, 'win', -355, 0],
    ],
  },
  {
    call: '导演，这条要重拍吗？',
    reply: '咔！你的戏份到这儿了。',
    // MiniMax calls the take, ducks the film and snaps the slate shut.
    keys: [
      [0, 1, -590, 0], [14, 'cast', -461, 0], [31, 'cast', -454, 0],
      [42, 8, -408, 0], [52, 2, -350, 0], [61, 7, -313, 86], [69, 3, -351, 108],
      [77, 4, -400, 0], [83, 'cast', -386, 0], [hit, 'cast', -358, 0], [105, 'win', -413, 0],
    ],
  },
  {
    call: '这招，借你的力。',
    reply: '水能载舟，也能冻住你。',
    // Hunyuan catches the blow, yields, then sends ice across the floor.
    keys: [
      [0, 10, -405, 0], [17, 10, -513, 0], [26, 'cast', -490, 0],
      [43, 5, -416, 0], [54, 9, -378, 16], [63, 4, -439, 0], [74, 8, -414, 0],
      [81, 2, -367, 0], [hit, 7, -310, 72], [98, 3, -376, 93], [111, 'win', -427, 0],
    ],
  },
  {
    call: '坐稳了，零百加速！',
    reply: '秒表还没停，你先飞了。',
    // MiMo sends the hare ahead, jumps onto the car, then vaults off it.
    keys: [
      [0, 2, -831, 0], [13, 'cast', -624, 0], [25, 4, -646, 0], [33, 3, -644, 126],
      [44, 3, -602, 183], [53, 4, -519, 165], [65, 2, -384, 166],
      [74, 7, -262, 177], [80, 3, -231, 183], [hit, 9, -181, 123],
      [99, 8, -305, 0], [113, 'win', -364, 0],
    ],
  },
  {
    call: '豆包，这条完播率多少？',
    reply: '零！划走，下一条。',
    // Mark the clip, dip below it and sweep upwards at the impact cue.
    keys: [
      [0, 2, -765, 0], [13, 5, -493, 0], [23, 'cast', -440, 32],
      [39, 'cast', -433, 49], [54, 10, -467, 0], [66, 4, -409, 0],
      [78, 8, -302, 0], [hit, 7, -243, 110], [94, 3, -273, 166],
      [105, 4, -366, 0], [114, 'win', -398, 0],
    ],
  },
  {
    call: '还有一条没合，谁来审？',
    reply: '我审过啦，冲突全删！',
    // Ani fires three patches in step, then splits the diff with a rising X.
    keys: [
      [0, 2, -764, 0], [12, 4, -545, 0], [18, 1, -502, 0], [23, 5, -472, 0],
      [30, 0, -452, 0], [36, 6, -425, 0], [43, 1, -403, 0], [49, 'cast', -390, 0],
      [60, 10, -410, 0], [68, 4, -395, 0], [78, 2, -246, 0], [83, 7, -192, 8], [hit, 7, -139, 58],
      [95, 3, -218, 128], [108, 4, -305, 0], [116, 'win', -342, 0],
    ],
  },
  {
    call: '这个样本，怎么标？',
    reply: '出局，置信度百分之百！',
    // Jolly scans, lifts the sphere and sends it into the marked box.
    keys: [
      [0, 3, -592, 118], [10, 4, -487, 0], [18, 1, -463, 0], [24, 5, -435, 0],
      [34, 10, -431, 0], [48, 4, -460, 0], [59, 7, -417, 62], [64, 'cast', -382, 86],
      [74, 3, -372, 77], [83, 4, -365, 0], [hit, 'cast', -342, 0], [108, 'win', -374, 0],
    ],
  },
  {
    call: 'G1，演示一下动态平衡。',
    reply: '我站稳了。对面没有。',
    // G1 tests its reach with a side kick, tucks, flips and extends again.
    keys: [
      [0, 3, -658, 179], [15, 4, -439, 0], [22, 2, -356, 0], [29, 9, -254, 0],
      [38, 1, -285, 0], [44, 4, -319, 0], [51, 3, -321, 70], [65, 3, -285, 167],
      [79, 3, -256, 94], [82, 9, -232, 68], [hit, 9, -155, 20], [96, 3, -268, 80], [105, 4, -362, 0],
      [116, 'win', -383, 0],
    ],
  },
]

// Matchup-specific call-and-response exchanges.
export function dialogue(id: number, opponent: number) {
  if (id === 4 && opponent === 5) return { call: '老师，这题我有新解。', reply: '这一刀，超出教学大纲。' }
  if (id === 5 && opponent === 4) return { call: '植麟，这题再做一遍。', reply: '答案已清空，请重新作答。' }
  if (id === 9 && opponent === 7) return { call: '元宝又发红包了？', reply: '领完了，划走！' }
  if (id === 10 && opponent === 1) return { call: '又把我封了？', reply: '修好了，删掉封号那行。' }
  if (id === 11 && opponent === 0) return { call: '山姆的人呢？', reply: '已为你导入新同事。' }
  if (id === 12 && opponent === 8) return { call: '这次比零百？', reply: '可以，垂直方向。' }
  return actions[id]
}
