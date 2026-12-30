# 交接文档 · 情景对话图谱（Sound-chi-yuan）

> 给接手的 AI / 开发者先看这份。最后更新：2026-12-30。负责人：Bob（冯光谱），GitHub `pu873967671-code`。
> 用简体中文和他沟通，结论先行、短句，不讲过程。

## 1. 这是什么

Bob 学英语的个人网页 App。目标：简单的——教 1 岁儿子说简单英语；难的——不看字幕看美剧。
方法：从真实生活场景的高频对话入手（机场、餐厅、咖啡店、酒店、打车、购物、问路、看病、家庭），每句配中文、连读标注、真人语音；词源最多一行。

- 线上：https://ciyuan-graph.pages.dev/ （直接进关卡：`?play=<场景id>`，如 `?play=checkin`）
- 仓库：https://github.com/pu873967671-code/Sound-chi-yuan （`main`）
- 托管：Cloudflare Pages 项目 `ciyuan-graph`，账号 ID `37c61fb2c1fef5006b79f558a8a938dc`
- KV 命名空间 `HIST`（id `3f18d454f99c4916bb8d1ac33c0d84c0`）已在 Pages 项目里绑定为 `env.HIST`，存游玩记录（`/api/hist`、`/api/play`）

## 2. 目录与数据流

```
notes/dialogues.json  ─┐   场景/对话/错误选项/连读（主数据，手工+AI 编写）
notes/graph.json      ─┤   词根、X 推荐(recommended)、旧词源数据
notes/clips.json      ─┤   YouGlish 真人片段 {"dlg:<id>": [{video,start,caption,term}]}
notes/scores.json     ─┤   各场景最好成绩（面板同步来的）
notes/words.csv       ─┘   学过的词
        │  graph-site/build.py
        ▼
graph-site/data.js  +  graph-site/img/  +  graph-site/audio/
        │  graph-app/deploy.sh（复制到 public/ → vite build → 全部打包成一个 _worker.js → 上传 Pages）
        ▼
https://ciyuan-graph.pages.dev/
```

### 前端 `graph-app/`（Vite + React 18 + Tailwind v4 + Motion）
| 文件 | 作用 |
|---|---|
| `src/App.tsx` | 入口：首页 HUD（总评分+徽章）、情景页 DialogPage、`nextLevel`（约 L36）、槽位 `SLOTS`/`pool` |
| `src/components/watch-grid.tsx` | 首页球面气泡图（球面投影、捏合缩放、吸附、呼吸、槽位轮换、`alias`） |
| `src/components/role-play.tsx` | 闯关：NPC 先说，你三选一或开口说（≥60% 匹配），错了震动+中文理由 |
| `src/components/linked.tsx` | 连读弧线 + 蓝色美式 IPA |
| `src/components/clip-player.tsx` | YouTube IFrame 片段（muted autoplay、playsinline） |
| `src/components/map-listener.tsx` | 首页左下角金色麦克风，连续识别，说中单词气泡闪光 |
| `src/components/x-quiz.tsx` | X 推荐小测 |
| `src/voice.ts` | 播放预录 mp3（一个 Audio 元素，SIL 解锁），失败退回 speechSynthesis |
| `src/feel.ts` | Web Audio 合成点击音 / ding（拇指琴）/ 触感 |
| `src/today.ts`、`practice.ts`、`history.ts` | 今日场景、跟读进度、历史同步 KV |
| `deploy.sh` | 一键构建+部署 |

### 数据/素材 `graph-site/`
| 文件 | 作用 |
|---|---|
| `build.py` | notes → `data.js`（节点、连线、音频路径、X 推荐区块 `hub:x`） |
| `gen_dlg.py <id...>` | 为新场景生成插图（gpt-image-2 → 520px JPEG）和每句语音（gpt-4o-mini-tts） |
| `tts_x.py` | 给 X 推荐句子补语音（deploy.sh 自动调用） |
| `link_x.py` | 给 X 推荐句子补连读标注（deploy.sh 自动调用，失败不影响部署） |
| `img/dlg/<id>.jpg` | 场景插图；`img/ico/<hub>.png`(160px) 与 `img/ico/big/<hub>.webp`(560px) 是场景玩具图标 |
| `audio/<id>-<行号>.mp3`、`<id>-key.mp3` | 对话语音；`audio/x/` 是 X 推荐句子 |
| `build_etym.py` | 旧版词源图谱，保留备查 |

## 3. 本地运行与部署

```bash
cd graph-app && npm install
# 生成数据+构建+部署（需要两个环境变量，见下）
export CLOUDFLARE_API_TOKEN=...   # Pages 编辑权限
export OPENAI_API_KEY=...         # 生图/语音/连读用；不设也能部署，只是跳过补语音
export OPENAI_BASE_URL=https://vps.afgpcn.cc.cd/v1   # 默认值就是它；也可换成任何 OpenAI 兼容地址
timeout 118 bash deploy.sh
curl -s "https://ciyuan-graph.pages.dev/?x=$RANDOM" | grep -o 'index-[^"]*\.js'   # 看新 hash 上线没
```

注意：
- 仓库里**没有任何密钥**。Hark 环境下密钥在网络层注入；换别的 agent 就用上面的环境变量。
- 所有静态资源都打进 `_worker.js`（Hark 环境里 Pages 直传资源会失败才这么做；别的环境可改回 wrangler 直传），当前约 2–3 MB，接近 Workers 体积上限。再大就要把 img/audio 挪到 R2。
- 边缘缓存：`img/ico/big/*.webp` 不带参数会 404，前端用 `?v=2`。
- 中转只有 `vps.afgpcn.cc.cd` 能用（`afgp.cc.cd` 502、`afgp.de5.net` 503）。
- 沙盒没 rsync，用 tar 管道；ImageMagick 有问题，用 PIL 处理图片。

## 4. 新增一个场景的标准流程

1. 在 `notes/dialogues.json` 的 `dialogues` 加一项：`{id, hub, label, phrase, zh, pic, lines:[[who,en,zh],...]}`
   - 自然美式口语，3–5 行，每行配中文；词源最多一行
   - 约两周内不重复场景
2. `wrong` 加错误选项：`"<id>:<行号>": [[错句, 中文理由], [错句, 中文理由]]`（每个 You 行两条）
3. `link` 加连读：`"<id>:<行号>": [[词序号, "IPA 片段"], ...]`
4. 需要时在 `related` 加 `[a, b, 为什么相关]`
5. `python3 graph-site/gen_dlg.py <id>` 生成插图和语音
6. 真人片段写进 `notes/clips.json` 的 `dlg:<id>`（来源只用 YouGlish：`youglish.com/pronounce/<短语>/english/us`，取前 2 条的视频 id、`t=` 秒数、字幕；看到 Quota exceeded 就停，不重试）
7. `bash graph-app/deploy.sh`

新 hub（场景大类）还要：`hubs` 里加 `{key:{label,en}}`，并做 `img/ico/<hub>.png`（160px）和 `img/ico/big/<hub>.webp`（560px），3D 玩具风，和现有图标一致。

## 5. 设计规矩（用户定过的，别改回去）

- 首页：Apple 风真球面投影，气泡白边软阴影，背景玩具半透明、不晃。
- 每个 hub 最多同时显示 4 个气泡；某格到 100% 自动换同 hub 下一关，带绿色「新关」角标。
- 分数用百分比（一次答对的比例），不用星星；首页 HUD = 总评分 % + 盾牌徽章（灰 <30%、银 30–69%、金 ≥70%）。
- 点按要有触感音；翻页**不要** whoosh 音；ding 是柔和拇指琴（三角铃被否）。
- 已否决：三角铃 ding、Magnet Grid、绿色圆环（12-02）、系统机器人 TTS。
- 改动要明显可见，不要「微调到看不出来」。
- iOS：Safari 不能自动开麦克风（要一次点击）；麦克风授权横幅网页无法去掉；应用内浏览器会强制全屏视频，建议用 Safari / 添加到主屏幕。

## 6. 自动化（原来在 Hark 上跑的，换平台需要自己重建）

1. **X 推荐每日补充**（每天 09:00 北京时间）：只读打开 @FanPiny 的点赞 `x.com/FanPiny/likes`、转发、书签各最近 20 条；跳过 `notes/x-recommend-seen.txt` 里的链接；挑 2–3 个有生动希腊/拉丁词根、不重复的高频词 + 1–3 句帖子原文口语句，写进 `notes/graph.json` 的 `recommended`（words/sentences 各最多 12 条，每条必须带 `url` 原帖链接和 `image`（pbs.twimg.com 图片改成 `name=medium`））；topics 最多 8 个；然后部署，发用户一条 ≤5 行中文摘要。**对 X 绝对只读**：不点赞、不转发、不发帖、不关注。
2. **每日补真人视频**（09:30）：找 `clips.json` 里缺 `dlg:<id>` 的场景（目前缺 `pharmacy`、`how-old`），每次最多 5 个，按第 4 节第 6 步抓 YouGlish；有新增才部署并告诉用户。
3. **Home 面板「每日情景对话」**（Hark 专有，每小时刷新）：每天一个真实场景，3–5 句对话可在面板里直接选答案，图片 `https://ciyuan-graph.pages.dev/img/dlg/<id>.jpg`，按钮「▶ 玩这段对话」跳 `?play=<id>`，成绩回写 `notes/scores.json`。先走完图谱已有场景，新场景完成后才进图谱。换平台的话可以不做，网页本身已包含全部功能。

## 7. 现状与待办

- 场景：9 个 hub、22 个对话（机场 9 个，轮换 4 格）。用户已玩 19/22。
- 未在真机验证：槽位轮换 + 新关角标、alias 打开正确场景、闯关音频结尾自动下一句、机场新场景音频文字、`index-CPCuaBEI.js` 那次语音重叠修复。
- 待办：
  - `pharmacy`、`how-old` 缺真人片段（YouGlish 额度）
  - X 推荐里约 3 条句子缺连读（`link_x.py` 的模型恢复后重跑）
  - 首页跟读说太快可能漏词（map `busy` 队列）
  - 可能加 App 内音量旋钮
  - Worker 体积快到上限 → 素材挪 R2
- 更多历史：`notes/design-history.md`（设计演变和用户每次的原话），`handoff/PROJECT-brief.md`（Hark 项目简报原文）。
