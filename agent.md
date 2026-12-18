# 栖光 · Qiguang — Agent 协作与维护手册

本文档为参与 **栖光（Qiguang）** 开发的 AI Agent 提供项目能力全景、目录与架构契约、已确认的产品/设计决策、历史踩坑记录与标准验证流程。**每次修改代码前请先通读相关约束；当新增核心能力、变更约束或确认新偏好时，必须同步维护本文档。**

---

## 1. 项目定位与核心原则（不可违背）

1. **纯本地模拟，无真实硬件与隐私泄露**
   - 栖光是运行在浏览器中的 WebGL 2 三维智能家居模拟器；设备状态、人物日常与猫咪行为均在本地模拟，默认不连接真实硬件。
   - 严禁向仓库提交真实用户照片、视频、录音、密钥、本机绝对路径、未授权素材或 `.onnx` 模型权重。
2. **唯一对外启动方式：Docker 全功能版**
   - 对外只支持 Docker 启动（`./start.sh` / `start.bat` / `docker compose up -d --build --wait`），确保开箱即享完整功能：**WebGL 2 三维场景 + 动态灯光/窗帘 + 人物/灿灿仿真 + 常驻预热的 SenseVoice INT8 本地中文语音识别**。
   - 不得在 README 中重新引入非全功能的打开方式（例如双击离线 HTML 或降级本地 Node 服务），以免用户遇到麦克风受限或语音能力缺失。
3. **前端零第三方 npm 依赖 & 单文件构建产物**
   - 根目录 `package.json` 仅提供脚本入口（`npm run build` / `npm test`），**严禁引入第三方 npm 运行时依赖**（仅 `voice/sensevoice/` 容器侧依赖 `sherpa-onnx-node`）。
   - **硬性规则**：修改任何前端源码（`src/**`、`assets/**`、`voice/runtime.cjs`、`LICENSE-icons.txt` 等）后，**必须执行 `npm run build`（即 `node scripts/build.cjs`）** 重新生成 `dist/栖光-实景住宅.html`；若正在运行 Docker，还需重建并更新 `web` 容器（`./start.sh --no-open`）才能生效。
4. **多语言文档同步**
   - 每种语言维护独立完整的 README：根目录 `README.md`（简体中文），以及 `docs/README.en.md`、`docs/README.ja.md`、`docs/README.ko.md`、`docs/README.fr.md`。
   - 调整核心功能、启动方式、目录结构或截图时，须同步保持 5 份 README 一致。
5. **可访问性与动效偏好**
   - 所有面向用户的交互必须保持键盘可用（`Escape` 按层级逐级关闭弹窗/语音/面板/跟拍/追问；方向键、`+`/`-`、`Home` 控制 3D 场景）。
   - 必须尊重 `prefers-reduced-motion: reduce`（降低过渡动画、跳过非必要平滑插值）。

---

## 2. 已确认的产品与 UI 记忆（User Preferences）

- **语音聆听浮层 `#listening`**：**不要显示**底部的隐私或识别引擎提示文案（原 `#privacy` 元素“本机 Docker · SenseVoice 中文识别，不上传或保存录音。”已移除，请勿加回）。
- **操作不劫持镜头**：点击设备卡片开关、全屋灯控或窗帘开关时只执行操作，**不得自动切换或打断用户当前视角**；只有显式点击房间名称/户型图/抬头看灯/窗帘近景/「找我」/「找灿灿」时才移动镜头。
- **单句语音交互体验**：右下角流光球点击开始聆听，说完停顿后自动发送并关闭麦克风；仅确认后的最终识别结果（`isFinal`）可执行指令，中间态草稿（`#draft`）永不直接触发设备变更。
- **模型指令设置**：自然语言设备指令统一经用户配置的 OpenAI-compatible / DeepSeek Chat Completions 模型解析；模型配置与人物偏好统一落入 web 容器 SQLite（`/app/data/qiguang.sqlite`），API Key 仅保存在 SQLite 中，`GET /api/config` 只返回 `hasApiKey` 布尔值，不回传明文密钥。模型请求由 `server/serve.cjs`（`/api/model/chat` + `server/model-proxy.cjs`）代发以规避浏览器 CORS。**默认关闭思考模式**：DeepSeek 接口/模型使用官方 `thinking: { type: "disabled" }`（见 DeepSeek 思考模式指南），其他 OpenAI 兼容模型使用 `reasoning_effort: "none"`（遇 HTTP 400 不支持参数时自动降级重试）。模型输出必须限制为已知设备/动作（含 `客餐厅灯带` 精确匹配、禁止单条混用窗帘与灯具、音响仅 `on/off`）并经 `machine.submitAction` 校验；自动演示 `walk`、设备弹窗滑块/关闭按钮与追问快捷按钮直接走本地确定性执行，不依赖外部模型。
- **设置面板**：右侧加宽抽屉，具备常规设置与模型配置两个页面；SQLite 异步加载偏好后须同步刷新界面控件与音效；支持键盘关闭、窄屏与 `prefers-reduced-motion`。
- **仓库整洁度**：根目录保持精简（仅保留文档、许可证、启动脚本与容器/项目根配置），源码、素材、烘焙工具、服务端、脚本、构建产物、多语言文档与测试一律按目录归类，禁止把新文件散落到根目录。

---

## 3. 目录结构与模块契约

```text
qiguang/
├── README.md                  # 简体中文主文档
├── agent.md                   # 本文档：Agent 能力、记忆与约束
├── CONTRIBUTING.md            # 贡献指南
├── LICENSE / LICENSE-icons.txt
├── package.json               # 零依赖脚本清单（build / test / test:engine）
├── start.sh / start.bat       # Docker 全功能一键启动脚本（macOS/Linux & Windows）
├── compose.yaml / Dockerfile  # 双容器编排与 Web 网关镜像
├── .dockerignore / .gitignore
├── src/
│   ├── shell.html             # 页面外壳与严格 CSP
│   ├── app/                   # engine.js, cases.js, app.js, assistant.js, weather.js
│   ├── scene/                 # orbit.js, optics.js, curtains.js, floorplan.js
│   ├── resident/              # human-head.js, human-render.js, human-nav.js, resident-*.js
│   ├── cat/                   # cat.js, cat-model.js, cat-render.js, cat-walk.js, cat-life.js, cat-audio.js
│   ├── speech/                # speech.js, asr-speech.js, local-speech.js
│   └── styles/                # style.css, immersive.css, resident-ui.css, weather.css
├── assets/                    # model.gz, icons.svg, still/cancan/coat/resident.webp, layers/l0..l3.webp
├── baker/                     # scene.h, ray.cpp, mesh.cpp, bake.py, prepare-model.cjs
├── server/                    # serve.cjs（本机回环 Web / ASR 网关）
├── scripts/                   # build.cjs（单文件 HTML 打包器）
├── dist/                      # 栖光-实景住宅.html（打包产物）
├── voice/                     # asr-route.cjs, opencc/, sensevoice/, runtime.cjs, vosk.js, model-cn.tar.gz
├── tests/                     # paths.cjs, run-unit.cjs, 14 个 *.test.cjs + browser/*.browser.test.cjs
└── docs/                      # README.{en,ja,ko,fr}.md + screenshots/*.{jpg,png}
```

### 关键不变量

- **设备通道编号（`src/app/engine.js`）**：0–9 灯光、10 客厅空调、11 客厅音响、12–14 窗帘（客厅/主卧/次卧），**严禁更改 0–11 原有通道编号顺序**。
- **压缩网格与可动软装（`assets/model.gz` & `src/scene/orbit.js`）**：魔数 `0x51334733`、17 个绘制组；`orbit.js` 的沙发/床/抱枕形变依赖 `num === 7431` 的 patch 索引区间，重新烘焙网格后须同步核对 `ranges`。
- **人物物理执行队列（`src/resident/resident-queue.js` & `resident-life.js`）**：`actor` 模式下仅在人物手触开关/拉帘/彩蛋到位触发 `contact()` 时才调用 `apply()` 写入真实状态，禁止绕过队列提前写状态（亮着灯的纯调光滑块除外）。
- **次卧敲门门禁（`src/resident/human-nav.js` & `resident-life.js`）**：进入妈妈所在次卧前必须先触发 `knock` 与 `answer`，不得跳过权限校验。
- **猫咪近景保护（`src/scene/orbit.js` & `src/cat/cat.js`）**：`taskKitty` Proxy 保护用户主动打开的灿灿近景不被设备任务强行打断；灿灿 20 mm 距离场禁入厨房和卫生间。

---

## 4. 工程红线与历史踩坑记录（Must-Follow Rules）

1. **`.gitignore` 路径锚定（防止截图丢失）**
   - 忽略根目录测试截图必须写 **`/screenshots/`**，严禁写成 `screenshots/`，否则会连带忽略 `docs/screenshots/`，导致 GitHub README 图片全部 404。
2. **`.dockerignore` 白名单同步**
   - `.dockerignore` 采用 `*` + 显式放行（`!server/`、`!server/serve.cjs`、`!server/config-db.cjs`、`!server/model-proxy.cjs`、`!dist/`、`!dist/栖光-实景住宅.html`、`!voice/`、`!voice/README.md`、`!voice/asr-route.cjs`、`!voice/opencc/`、`!voice/opencc/**`）。
   - 严禁随意添加通配排除覆盖 `Dockerfile` 需要的文件；若 `Dockerfile` 新增 `COPY` 条目，必须同步在 `.dockerignore` 中加 `!` 放行。
3. **本机安全与网络隔离边界**
   - `compose.yaml` 中 `web` 与 `asr` 保持 `read_only: true`、`cap_drop: [ALL]`、`no-new-privileges:true`；`asr` 仅挂载内部网络 `voice`（`internal: true`），严禁暴露到宿主机端口。
   - `server/serve.cjs` 仅放行回环 Host（`127.0.0.1:<port>` 与 `localhost:<port>`），`voice/asr-route.cjs` 强制校验同源 `Origin` 与 `Sec-Fetch-Site`，防止 DNS Rebinding 与跨站滥用。
   - `src/shell.html` 的 CSP 严格限制 `connect-src` 与 `script-src`，不得放宽为 `*` 或引入外部 CDN。
   - Docker 模式下（存在 `meta[name="qiguang-asr"]`），`src/speech/speech.js` **严禁回退到浏览器在线云端语音服务**。
4. **SenseVoice 模型完整性**
   - `voice/sensevoice/Dockerfile` 对下载的 `model.int8.onnx` 与仓库内 `tokens.txt` 做 SHA-256 强校验。升级模型时必须同步更新 URL、校验值及第三方许可说明。
5. **测试路径约定**
   - `tests/` 中所有测试统一通过 `tests/paths.cjs` 解析源码、资源与 `dist/栖光-实景住宅.html`，确保从任意工作目录执行均不失效；新增模块若需测试读取，须同步登记到 `tests/paths.cjs`。

---

## 5. 标准修改与验证清单

完成改动后，按涉及范围运行以下验证：

1. **任何前端改动（`src/**` / `assets/**`）**
   ```sh
   npm run build          # 重新打包 dist/栖光-实景住宅.html
   npm test               # 一键运行全部 14 个零依赖单元测试套件
   ```
2. **浏览器端测试**（已安装 Playwright + Chromium 时）
   - 运行 `tests/browser/` 下对应套件（如 `node tests/browser/immersive.browser.test.cjs`）。
3. **Docker 全功能端到端验证**（修改 `Dockerfile`、`.dockerignore`、`compose.yaml`、`server/`、`voice/`、启动脚本或重新打包页面后必跑）
   ```sh
   ./start.sh --no-open
   ./start.sh status      # 确认 web 与 asr 均为 healthy
   ```
   - 确认 `http://127.0.0.1:8756/` 与 `http://localhost:8756/` 返回 HTTP 200 且包含 `<meta name="qiguang-asr" content="sensevoice-int8">`。
   - 确认 `POST /voice/transcribe`（16 kHz 单声道 WAV + 同源 `Origin`）能正常经 `asr` 容器解码返回 HTTP 200 JSON。
   - 确认 `git status` 无意外忽略或误提交的临时文件。

---

## 6. 维护约定

- 每当本项目发生以下变化，**在同一次任务中同步更新本 `agent.md`**：
  - 用户明确提出新的 UI/交互偏好或禁止项；
  - 新增或变更目录结构、核心设备通道、启动方式、构建链路或容器架构；
  - 发现并修复新的隐蔽陷阱（配置、打包、着色器、导航、语音边界等）。
