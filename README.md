# Sound-chi-yuan · 情景对话图谱

用「第一性原理」学英语：从真实生活场景的高频对话入手（机场、餐厅、咖啡店、酒店、打车、购物、问路、看病……），每句配中文、连读标注、真人发音，词源最多一行点到为止。

线上地址：https://ciyuan-graph.pages.dev/ （单个关卡：`?play=<场景id>`）

## 玩法

- **首页球面气泡图**：每个情景一个带插图的气泡，按场景分组（hub），相关的情景才连线。每个场景最多同时显示 4 个气泡，打满 100% 的关会自动换成同场景的下一关（绿色「新关」标记）。
- **情景页**：插图、重点句、对话气泡（点一下就朗读）、整段听、连读弧线 + 美式 IPA、YouGlish 真人片段、相关情景。
- **▶ 开始闯关**：NPC 先说，轮到你时三选一或直接开口说（≥60% 匹配算对），选错有震动和中文解释。分数 = 一次答对的百分比，首页 HUD 显示总评分和徽章（灰 / 银 / 金）。
- **跟读**：首页左下角麦克风，说出任意单词，对应气泡就会闪光。
- **X 推荐**：从 @FanPiny 的点赞、转发、收藏里挑出的高频词和句子，单独成一块。
- **手感**：Web Audio 合成的点击音、叮声与触感反馈，弹簧回弹，Apple 风格球面投影。

## 交接

接手请先看 [HANDOFF.md](HANDOFF.md)：架构、部署、新增场景流程、设计规矩、自动化和待办。

## 目录

```
graph-app/      前端（Vite + React + Tailwind v4 + Motion）
  src/App.tsx               入口：首页、情景页、关卡
  src/components/
    watch-grid.tsx          球面气泡图（槽位轮换、缩放、吸附）
    role-play.tsx           闯关对话游戏
    linked.tsx              连读弧线 + IPA
    clip-player.tsx         YouTube 片段播放器
    map-listener.tsx        首页跟读识别
    x-quiz.tsx              X 推荐小测
  src/voice.ts / feel.ts    语音播放 / 声音与触感
  deploy.sh                 构建并发布到 Cloudflare Pages
graph-site/     数据构建与素材
  build.py                  把 notes 里的数据生成 data.js
  gen_dlg.py                生成情景插图（gpt-image-2）
  tts_x.py / link_x.py      生成语音、连读标注
  img/ audio/               场景插图与对话语音
notes/          数据源
  dialogues.json            场景、对话、错误选项、连读
  graph.json                词根、X 推荐
  words.csv / phrases.csv   学过的词和句子
  clips.json                真人发音片段
```

## 本地运行

```bash
cd graph-app
npm install
npm run build      # 输出到 dist/
bash deploy.sh     # 需要 Cloudflare Pages 令牌（不在仓库里）
```

图片生成和语音脚本调用 OpenAI 兼容接口，API key 通过环境/网关注入，仓库里不含任何密钥。
