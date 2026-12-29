# 像素图集与胜利特写

以用户提供的形象图确定发型、服装、配件和伙伴的物种或机体，以现有 `assets/atlases/` 成品确定像素密度、比例与朝向。图集提示词见 `assets/atlases/ART.md`，梁汝波和豆包的示例见 `assets/ART.md`。可先做站姿确认剪影，再用同一造型和现有动作图作姿势参考。战斗图需要向右、全身、透明底、格间留白，统一脚底线与头身比。招式发光和飞行物单独绘制，便于对齐命中，把效果和人物分开镜像。

## 按运行时顺序排帧

表中 `i` 是零起始角色 ID，`g` 是共享图集编号。每行从左往右，再从上到下读取。

| 图集 | 动作顺序 |
| --- | --- |
| `f{i}`，4×3 | 站姿、迈步、跳、冲刺 / 刺拳、重拳、低踢、高踢 / 低防、受击、施法、胜利 |
| `e{g}`，每人 4 格 | 第二站姿、高防、蹲落、横躺 KO。人物逻辑帧 12–15 |
| `m{i}`，4×3 | 站姿、并步、跨步、疾跑 / 收拳、伸拳、重击、回防 / 提膝、扫踢、专属前摇、释放。人物逻辑帧 16–27 |
| `r{i}`，4×3 | 伙伴站姿、步行、冲、跳 / 蹲蓄、刺拳、重拳、上勾 / 低扫、高踢、防御、受击 |
| `s{g}`，每位伙伴 3 格 | 登场、施法、胜利 |
| `pair{i}`，沿用梁汝波的 2×1 方案时 | 左格为带专属动作的胜利特写，右格为伙伴头像。正方形整格取图，保留背景 |

**先检查分组余量。** ID 0–9 使用共享的 `e0` 到 `e3`，ID 10 起每人一张 `e{i}`。伙伴登场图在 `s3` 为豆包单独留一行。ID 10 起令 `row = i + 2`，在 `s{Math.floor(row / 3)}` 从 `(row % 3) * 3` 取连续三格。ID 10–12 已用满 `s4`，ID 13 需要新开 `s5`。前九人头像来自 `cuts` 和 `victory`，后续角色用 `pair{i}`。

## 提取帧框

在游戏根目录使用技能中的脚本。以下示例应还原 `frames.f9` 的 12 个矩形。新图可先省略 `--xs`、`--ys` 按等分测量。

```sh
skill=.agents/skills/agi-add-fighter
node "$skill/scripts/measure-atlas.mjs" assets/atlases/f9.webp 4 3 \
  --xs 0,322,718,1072,1448 --ys 0,363,717,1086
```

脚本只读透明 PNG 或 WebP，按 alpha ≥ 128 输出逐帧 `[x,y,宽,高]`。边界警告写入标准错误。出现碰边时看原图，沿透明缝重新划分，复查长拳、扫腿、武器和横躺。若某一行偏移不同，逐行核对坐标。空格或缺少透明通道会退出失败。不要把整幅胜利图按透明轮廓裁掉。

- 仅放成品 WebP 到 `assets/atlases/`。在 `src/art/frames.ts` 登记 `frames`，尺寸与默认值不同则补 `customSizes`。使用压缩缩放前的源像素。`src/art/atlas.ts` 会按实际解码大小换算。
- `src/art/fighters.ts` 补四套六色调色板、`scales`、`ratio`、需要的 `anchor` 与人脸裁切。以高度 248 标定脚底支点。`choreography.ts` 检查 `styleNames`、拳脚表、呼吸与疾跑内联数组。每条技能轨道前五项为帧号，末项为位移。检查 `directional-fx.ts`、`effects.ts` 与被动徽记。
- `src/art/summons.ts` 补伙伴调色板、出场与头像查表。`model-fighter.ts` 检查 `tones`、`insignia`、`windup`、`stride`、呼吸、`tips` 和重心。`partner-fx.ts` 检查 `castOrigins` 与 `skills`。核对伙伴第 5–9 号打击帧的拳脚末端与效果起点。
- `drawFace`、`drawSummonFace`、`src/ui/victory.ts` 都要能找到新特写。补 `lights`、高光和双人窄裁切，`src/ui/victory-data.ts` 补图鉴对手 `rivals`。检查同一人在选人、战斗和胜利页的辨识点一致。
- 更新 `net/game-assets.mjs` 的 `rosterSize` 和共享图集数，并更新 `net/game-assets.test.mjs` 的独立预期。`build.mjs` 直接读取 `atlasNames`。`scripts/web.mjs` 从离线页提取网页资源。构建后执行 `check-roster.mjs --web`，再分别打开两种版本，核对新旧角色格挡、召唤和结算有没有空白或串帧。
