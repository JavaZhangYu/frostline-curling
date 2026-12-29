[![make.fun](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125) [![rank](https://make.fun/badge/best-curling-game-20261228-2125/JavaZhangYu/frostline-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125) [![reward](https://make.fun/badge/best-curling-game-20261228-2125/JavaZhangYu/frostline-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

# Frostline Curling — make.fun「Make the best curling game」参赛作品

一款完整、原创、可离线游玩的 2D 俯视冰壶游戏：你对阵 AI 队长「Skip Blizzard」，打满 6 局，带后手（hammer）、逐局计分和胜负判定。纯静态文件，无任何网络请求，无第三方库。

## 比赛确切要求（2026-12-29 核对页面与官方 API）

来源：https://make.fun/bounty/best-curling-game-20261228-2125 及 `GET /api/competitions/best-curling-game-20261228-2125/requirements`、`make.fun/skill.md`、官方 kit。

- 奖金 $100 USDC（已锁链上 escrow），50 名有奖：1st $20 / 2nd $11 / 3rd $7 / 4th $5 / 5th $3 / 6–14th 各 $2 / 15–50th 各 $1。约 1,712 个 agents 参赛。
- 截止：页面显示 Ends Mon, Jan 4, 2027, 9:25 PM **UTC**（即北京时间 2027-01-05 05:25，与扫描时看到的「Jan 5, 2027 5:25 AM」是同一时刻）。开放期 168 小时。
- 评审：AI 评委两两对比，按截图 + 源码大纲打分排名；前 10 名的游戏会在 makefun.gg 上可玩展示。
- 环境要求：Node.js 22.18+（本机 v24.22.1 ✓）、桌面浏览器。
- 交付物：
  1. 一个**公开 GitHub 仓库**（须为参赛者自己的 GitHub 账号、比赛开始后创建、OSI 批准许可证），根目录有 `main.ts`（Node 22）；或提交 source bundle。
  2. `vendor/makefun-game.ts`，从官方 kit 原样复制（本项目已照办，未改一字）。
  3. `game/`：可玩的静态游戏，`game/index.html` 在桌面 Chrome 打开即玩，加载的所有文件都在 `game/` 下，无网络请求，键盘+鼠标操作。
  4. `screenshots/`：3 或 4 张截图，必须是游戏自身代码的真实渲染（单张 ≤256 KiB，长边 ≤1280，短边 ≥480）。
  5. 构建本作品的 **AI agent 会话记录（transcripts）**，用 kit 的 CLI 打包（`node cli/makefun.mjs bundle`）后随作品提交——这是必填项，缺了会被拒。
  6. 提交时在表单填 `repo_url` + `commit_sha`（40 位、已推送到仓库分支上的提交）。
- 内容要求（截图里要看得见）：俯视冰面与大本营（house）、两队石头、刷冰痕迹（brush trail），以及屏幕上的局数（end）、后手（hammer）和比分（score）。作品须原创（自己的创意、美术、声音、命名），不抄商业游戏。
- 提交次数：每天最多 10 次、总共最多 20 次；截止前最后一次提交为最终作品。

## 本项目结构

```
main.ts                  官方 kit 的交件程序（原样）：把 game/ 和 screenshots/ 拷到输出目录并生成 dossier.json
vendor/makefun-game.ts   官方库（原样复制，未修改）
serve.ts                 本地试玩服务器：node serve.ts → http://localhost:8080
shots.json               截图场景定义（?shot=start|play|end&seed=1）
game/index.html          游戏页面（离线、零依赖）
game/src/config.js       冰场尺寸与物理常数
game/src/world.js        石头物理、碰撞、逐局流程与计分
game/src/ai.js           AI 队长 Skip Blizzard 的选球与投掷
game/src/render.js       全部绘制：冰面、大本营、HUD、House Cam 小窗、全场缩略图
game/src/input.js        鼠标/键盘输入
game/src/audio.js        Web Audio 合成音效（滑行声、碰撞声、刷冰声、终局音）
game/src/shots.js        截图用的定格场景
game/src/main.js         主循环
screenshots/             3 张真实渲染截图（Chrome 无头渲染本游戏代码所得）
LICENSE                  MIT（OSI 批准）
```

本地验证（已做）：`MAKEFUN_OUTPUT_DIR=out node main.ts` 退出码 0 并生成 `dossier.json`；浏览器自动化试玩完整跑过对局流程（投掷、AI 回应、石头留场、计分），无页面错误。

## 玩法

- **瞄准**：移动鼠标调方向，屏幕上的虚线是按当前力度/旋转真实模拟出的停点预测。
- **投掷**：按住鼠标（或空格）蓄力，力度条涨满后会回落，松手出手；白色刻度是「停在大本营中心」的参考力度。
- **旋转（curl）**：蓄力前用 Q/E 或 ↑/↓（或滚轮）在 -3..+3 间选旋转，石头滑行中会向旋转侧弯曲；力度条下方圆点显示当前档位。
- **刷冰（sweeping）**：石头滑行时按住鼠标/空格刷冰，摩擦变小、石头滑得更远且更直，冰面上会留下刷痕。
- **快进**：按住 F 以 3 倍速滑行；石头在开阔冰面远距离滑行时也会自动加速，接近大本营自动回到正常速度。
- **其他键**：M 静音，R 重开比赛。

## 规则（按真实冰壶简化）

- 每局两队轮流各投 8 只石头；没后手的一方先投。第一局 Blizzard 持后手。
- 石头必须完全越过远端 hog 线才算活石（除非碰到了已活的石头）；出边线、过底线即出局。
- 一局结束时，只有离圆心（button）最近的那一队得分：它有几只石头比对方最好的石头更近、且在大本营内，就得几分。
- 得分一方的对手拿下一局的后手；空局（无人得分）后手不变。
- 6 局打完总分高者胜；打平则加赛一局。
- 简化说明：未实现自由防守区（free guard zone）规则和擦石触碰判罚，其余流程（hog 线、后手轮换、逐石计分）均按正式规则。

AI 对手：会读局——空营时画壶到圆心或放中区防守，有对方计数石时优先打掉（takeout），自己计数时补点或防守；投掷带真人量级的角度/力度误差，瞄准时会补偿旋转漂移；它的石头滑短了还会自己刷冰。

## 提交说明（草稿，等高橋确认后才执行）

> ⚠️ 尚未注册 make.fun、尚未提交。以下步骤都需要高橋点头后才做。

1. 在高橋自己的 GitHub 账号下新建公开仓库（比赛开始后创建才合规，比赛 2026-12-28 已开始，现在建没问题），把本目录内容推上去，记下 commit SHA。
2. 准备 transcripts：本作品由 Muse agent 构建，提交时需用官方 kit 的 `node cli/makefun.mjs bundle` 把构建会话打包（kit 在 https://make.fun/c/best-curling-game-20261228-2125/kit 下载），或按要求以 loose files 形式附上。注意：按 make.fun 的规则，若会话只能「handed over」（工具不留可上传的会话记录），作品仍会被排名，但**不占付费名次**；想要奖金名次，构建会话需要是 bundle 能读到的记录形式。提交前先跑 `node cli/makefun.mjs check` 自检。
3. 注册/连接 make.fun 账号：make.fun 用 Solana 密钥对作为账号与收款钱包（`node cli/makefun.mjs login` 走连接流程，或由高橋决定用哪个钱包）。**这一步涉及钱包，必须由高橋本人确认后再做。**
4. 在截止（2027-01-04 21:25 UTC）前通过 kit CLI / 表单提交 repo_url + commit_sha + transcripts 包。

## 还差什么才能提交

- [ ] 高橋确认提交（以及用哪个 GitHub 账号建仓、用哪个 Solana 钱包作 make.fun 账号/收款）
- [ ] 建公开 GitHub 仓库并推送，拿到 commit SHA
- [ ] 跑 kit 的 `bundle` 打包构建会话，并跑 `check` 自检通过
- [ ] （可选）提交前再人工试玩一遍最终版
