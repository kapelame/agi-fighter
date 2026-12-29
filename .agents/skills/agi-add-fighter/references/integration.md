# 玩法与联机

下列路径相对游戏根目录。以当前源码为准。可以用 `rg -n 'swipeUp|boostFeed|seedance|doubao|feedBoost' src tests` 追踪一组已有角色如何跨文件接入。再查 `rg -n '\[id\]|\[p\.id\]|\[owner\.id\]|case 9:|=== 9\b' src` 找到没有角色名的索引。区分编号、帧数和旧角色特例，避免全局替换数字。

## 从招式到命中

| 接入点 | 操作和检查 |
| --- | --- |
| `src/data/fighters.ts` | 在 `profiles` 末尾追加属性、受击框、`lp/hp/lk/hk` 普攻和四个 `special`，在 `techniques` 登记招式键。每秒 60 步。`move` 依次取起手、有效、收招，范围取距离、上沿、下沿。多段伤害按每次命中算。非按住型蓄力会用 `charge` 覆盖起手。 |
| `src/engine/battle.ts` | `Battle.execute` 的 a、b 入首次有效帧分支。区分保留近身接触和只发射一次的远程招，避免同一帧再打一次贴身伤害。a、b、d 默认带破甲、减速、封能，改掉时同步 `src/ui/movelist.ts` 的 `statusHint`。 |
| `src/engine/signatures.ts` 和 `zones.ts` | c、d 通常由 `signature` 处理。像 `servo` 这样的突进近战走 `Battle.execute` 的逐帧碰撞，避免第一帧就用掉接触次数。持续物检查 `occupied`。蓄力被打断不得留下伤害回调。定点技在释放或预警时取位，预警与命中共用范围和纵深，落地时再检测谁仍在圈内。多段招明示哪些段共用落点。 |
| `src/engine/ai.ts` | 给 `CPU.special` 配置有效距离、纵深、算力、血量和权重。缺分支时电脑可能整场只出普攻。补一场电脑会主动释放的测试。 |
| `src/data/passives.ts` 和 `src/engine/passives.ts` | 写明触发条件、收益、计数目标、冷却与清零时机。`cooldown: 0` 表示每小局一次。计数归各自的 `Player`，区分人物与伙伴命中、格挡、致死伤害。补 `fight-hud.ts`、`movelist.ts` 和 `art/effects.ts` 的徽记、进度与冷却反馈。窄屏按第一个中文逗号换行。 |
| `src/data/summons.ts` | 同 ID 追加伙伴，绑定 `SummonActions` 和 `onCast`，在 `Battle.castAssist` 实现出场效果并填写 `partnerHP`。明确伙伴倒下后哪些定时效果结束。 |
| `src/engine/partner.ts` 和 `partner-skills.ts` | 配置 `styles` 追击或绕侧、攻击顺序和 `partnerSkills` 自动技。确认出场结束后继续走位、独立掉血、跨线追击并在冷却后再施放。测试队友倒下及同角色两名玩家各带伙伴。 |

**用一个案例校准判定。** 梁汝波的分镜斩蓄力 36 步，预警出现后走出取景框可躲开三击。`tests/feed.test.ts` 在预警处存档，分别验证站定、侧移和按原输入重算。为新招选择对应的反制，用相同方法测左右镜像、命中帧、伤害、冷却、算力和被打断。用 `battle.tick` 计战斗时间，命中停顿时渲染帧仍可能前进。

## 选人和联机边界

- **同一张卡**　`src/ui/select.ts` 的 `gridColumns`、`pickRect` 决定绘制与触控区域。`src/main.ts` 的 `peek`、方向键跨行、点按确认和 `src/ui/tall.ts` 的竖屏裁切要匹配。当前五列三排可放 15 人，扩到第四排前要重排或分页。重排后验证末行空格、长名字、场地选择、手机横竖切换及 `src/net/squad-ui.ts`、`squad.css` 的四席选人。
- **两位数编号**　`src/net/rules.ts` 的 `validFighter` 应接受最后一位并拒绝 `fighters.length`，`validLineup` 仍要求四个席位。检查 `duel.ts`、`squad.ts`、`squad-sync.ts` 的选人、准备和房间规则。防止退回 `ids.join('')`。去掉分隔符后，阵容 `[1,0,10,2]` 和 `[10,1,0,2]` 都会变成 `10102`。保留分隔符，验证各端阵容不一致时无法开局。
- **回滚**　新增影响胜负的状态在 `Player` 上显式初始化。`Battle.checkpoint()` 要独立复制可变集合，`checksum()` 覆盖人物、伙伴和效果。用固定输入比较延迟与即时两条轨迹，确认重算不重复扣血、回血或结算冷却。规则或阵容兼容性改变时递增 `rulesVersion`，验证旧客户端被拒绝。保持原网址和相对房间接口。
- **演出**　`src/data/lore.ts` 补简介、召唤、胜利、镜像台词。`src/data/finishers.ts` 补 `actions`，配合 `src/art/finish*.ts`、`src/ui/combat.ts` 和 `src/audio.ts`。沿用 `src/engine/finish.ts` 时间轴，单挑斩杀与全模式胜利分开验证。保持静音开关，不添加人声和战斗气泡。

## 实机验收

1. 运行针对性测试。检查 `tests/battle.test.ts` 的血量表与 `tests/spacing.test.ts` 的四个距离边界。镜像两侧最远距离要命中，远 1 像素要打空。补对应的 `charge`、`choreography`、`partners`、`partner-skills`、`passives`、`passive-sync`、`finish` 和 `victory` 用例。人数相关循环尽量读表，保留独立的期望值。
2. 构建后用 `npm start` 启动本机房间服务。桌面键盘与手机触控分别选择最后一名和前一名，在训练场验证普攻、方向技、四招、被动、召唤和倒地。核对三套键位、图鉴预览、出招表、左右朝向、背后和纵深躲避。单独打开离线 `index.html`，断网确认也能进训练场。
3. 用独立窗口试联机 1V1 和 2V2。覆盖换边换座、电脑补位和四真人席，同角色镜像、伙伴被击倒与重召、局间胜利、整场结算及重选。对照各端阵容、血量、算力、计时和胜负。用 `tests/rollback.test.ts`、`tests/duel.test.ts`、`tests/squad-sync.test.ts` 验证预测迟到输入和规则不一致。
4. 调整强度时用 `npx tsx scripts/balance.ts` 固定种子、交换左右场对测。结合实际命中率、可躲避时间、连续受控与真人试玩再调。报告电脑对局口径，勿把模拟胜率当作玩家胜率。
