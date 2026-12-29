# 《AGI 格斗》开发指南

改招式时，先在训练场确认起手和命中，再到联机房间核对双方的画面和血量。一个技能即使在单机表现正常，网络延迟下重算过去几帧时也可能重复扣血。下面按需要修改的功能列出源码和验证方法。

## 启动游戏

使用 Node.js 24，与仓库的持续集成环境保持一致。首次运行或锁文件变更后，在仓库根目录执行 `npm ci`。

| 目的 | 操作 | 验证结果 |
| --- | --- | --- |
| 边改边看 | `npm run dev` | 打开 [本地游戏](http://127.0.0.1:5173/)，修改源码后刷新页面，能看到新结果 |
| 测试打包版本 | `npm run build && npm start` | 用两个浏览器窗口访问本地游戏，一个建房，另一个输入房间码加入 |
| 测试离线包 | `npm run build` | 将生成的 `index.html` 单独复制到空目录，断网打开，能进入训练场并召唤伙伴 |

两个服务默认都使用 5173 端口，切换时先停止上一个。离线文件可用于单机测试，联机需要房间服务。

## 按任务找代码

新增格斗家和伙伴时，使用仓库内的 [`$agi-add-fighter`](.agents/skills/agi-add-fighter/SKILL.md)。其中的脚本能核对角色编号、提取透明图集的帧框，并用实际战斗逻辑重放召唤。

| 任务 | 从这里开始 | 重点检查 |
| --- | --- | --- |
| 调整拳脚、蓄力和状态 | [角色数据](src/data/fighters.ts)、[战斗判定](src/engine/battle.ts)、[方向组合](src/engine/directions.ts)、[专属机制](src/engine/signatures.ts) | 左右换边后判定一致。检查纵深、蓄力中断、受控保护和对手能否走出攻击范围 |
| 调整格斗家被动 | [数据](src/data/passives.ts)、[判定](src/engine/passives.ts)、[战斗提示](src/ui/fight-hud.ts)、[联机校验](src/net/rules.ts) | 检查触发时机、冷却和小局重置。核对图鉴和出招表的描述。2V2 选择同一角色，确认进度各自独立，伙伴命中不会冒领奖励 |
| 调整召唤物 | [伙伴数据](src/data/summons.ts)、[行动](src/engine/partner.ts)、[自动技能](src/engine/partner-skills.ts) | 满算力时默认单按 O 召唤。伙伴有独立血量，能自主施法。击倒伙伴后确认持续效果按设计结束 |
| 调整单挑斩杀 | [时间轴](src/engine/finish.ts)、[动作和台词](src/data/finishers.ts)、[追击](src/art/finish-actions.ts)、[命中特效](src/art/finish-strikes.ts)、[镜头与字幕](src/art/finish.ts)、[测试](tests/finish.test.ts) | 用 `Battle.finisher` 和 `Battle.age` 驱动 300 帧演出，普通 KO 仍为 125 帧。预览后在联机单挑换边检查慢放、字幕、音效和下一局。绘制时不播放音效或改动伤害 |
| 调整胜利特写 | [前九人图集](assets/atlases/victory.webp)、[梁汝波与豆包](assets/atlases/pair9.webp)、[三组新搭档](assets/ART.md#三组新搭档)、[结算数据](src/ui/victory-data.ts)、[画面](src/ui/victory.ts)、[测试](tests/victory.test.ts) | 核对图鉴十三人、左右换边、镜像与 2v2 同角色。局间由 `roundVictory` 在 KO 尾段和下局开场前 30 帧展示，不改变联机计时。整场结果显示满 60 帧再启用结算选项。核对训练 AI 击倒后复位且不计分、手动预览不改变战况、窄屏投票和重选 |
| 添加角色与图集 | [格斗家](src/data/fighters.ts)、[伙伴](src/data/summons.ts)、[帧坐标](src/art/frames.ts)、[离线打包](build.mjs)、[网站图片清单](net/game-assets.mjs) | 两张角色表按相同顺序追加，保留已有编号。核对单挑和组队能选到最后一位，手机点选与键盘选择一致。分别在离线包和网页版检查头像、动作、召唤、斩杀和胜利 |
| 改键或调整触控 | [键位](src/engine/bindings.ts)、[动作解析](src/engine/control.ts)、[移动端](src/ui/mobile.ts)、[出招表](src/ui/movelist.ts) | 测简单、组合、街机三套模式。改键后刷新仍生效。手机横屏同时推摇杆和按技能，松手后停止移动 |
| 修改表现 | [页面](src/page.html)、[主程序](src/main.ts)、[动作编排](src/art/choreography.ts)、[音效](src/audio.ts) | 动作与命中帧对齐。保留音效开关，不加入人声或台词气泡 |
| 调整房间或 2v2 | [房间服务](net/server.mjs)、[单挑同步](src/net/duel.ts)、[选位](src/net/seating.ts)、[组队同步](src/net/squad-sync.ts) | 用 2 至 4 个独立窗口验证换边、换位、电脑补位和开战后各端的血量与胜负 |

## 让各端得到相同的结果

1. 战斗每秒推进 60 步。用战斗帧计时，避免让系统时间、渲染帧率或未固定种子的随机数影响命中、消耗和冷却。
2. 联机传递动作，键盘映射保留在本机。变更输入时核对 [rules.ts](src/net/rules.ts) 的 `mask`、`decode` 和 `heldMask`。延迟期间不能凭空多出一次攻击、跳跃或召唤。
3. 新增影响胜负的状态时，检查 `Battle.checkpoint()` 是否保存和恢复它。可变数组和集合需要独立快照。核对 `checksum()` 是否能发现差异。若新旧客户端对相同输入会算出不同结果，更新 `rulesVersion`。
4. 用 [回滚测试](tests/rollback.test.ts) 和 [组队同步测试](tests/squad-sync.test.ts) 比较正常输入与延迟输入。相同操作重算后，双方血量、伙伴状态和确认帧校验值应一致。
5. 角色编号从 0 开始。第 11 至 13 位对应 ID 10、11、12。组队时保留编号之间的分隔符，确认 `[1,0,10,2]` 和 `[10,1,0,2]` 不能互相确认开战。另测双位数编号的同角色、电脑补位和延迟召唤。

## 验证与交付

先跑相关用例。例如，修复连续受控后无法脱身的问题时，运行 `npx tsx --test tests/escape.test.ts`。改梁汝波或豆包时，运行 `npx tsx --test tests/feed.test.ts tests/partner-skills.test.ts`，检查分镜斩定点后能否走出取景框、击倒豆包后光雨是否停止、同传能否解除减速和封能。调整角色强度时，可用 `npx tsx scripts/balance.ts` 比较改动前后的电脑对测结果，再实际换边试玩。

改土豆姐、Alexandr Wang 或王兴兴时，先跑 `npx tsx --test tests/trio.test.ts tests/partner-skills.test.ts tests/squad-sync.test.ts`。检查清增益是否保留免控、红框出现后能否换线、G1 两脚是否共用落点。用训练场和联机实测复核 Ani 脉冲、Jolly 减伤盾和 G1 空翻的时机。检查手机横屏上选人最后一排与地图栏的触控区。

调整被动时，运行 `npx tsx --test tests/passives.test.ts tests/passive-sync.test.ts`。用[触发测试](tests/passives.test.ts)验证格挡、命中与计时边界，再用[同步测试](tests/passive-sync.test.ts)确认回滚重算不会重复回血、回算力或缩短冷却。实战中按 **C** 核对出招表，留意血条旁的被动提示。训练场保留被动冷却。

提交前依次执行以下检查。任一步失败，先处理失败原因，再重新验证。

```sh
npm run check
npm test
npm run build:web
node .agents/skills/agi-add-fighter/scripts/check-roster.mjs --web --expect 13
git diff --check
git diff --cached --check
```

- **公开内容**　检查 `git status --short` 和暂存差异，保留[素材署名](assets/references/MANIFEST.md)。排除原始参考图、密钥、房间凭据、依赖目录和构建产物。玩法或键位改变时，同步更新 [README](README.md) 和游戏内提示。
- **宣传片**　README 顶部的 GitHub 视频附件地址需单独成段。替换后用未登录窗口确认播放器能播放，并检查 60 秒和 30 秒原片下载、片尾二维码和游戏入口。视频原片位于 `docs/`，不会打入游戏。
- **发布**　上游仓库的 `main` 由 [发布工作流](.github/workflows/web.yml) 自动构建和发布。保留[固定游戏地址](https://kpae.ai/agi-fighter/)和相对接口 `./api/room`。仅在受信任的工作流内运行 `scripts/publish.mjs`。已获授权推送时，核对远端提交和工作流结果，报告提交链接。
