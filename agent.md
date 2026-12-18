# 栖光 · Qiguang — Agent 协作与维护手册

本文档为参与 **栖光（Qiguang）** 开发的 AI Agent 提供项目能力全景、架构契约、已确认的产品/设计决策、历史踩坑记录与标准验证流程。**每次修改代码前请先通读相关约束；当新增核心能力、变更约束或确认新偏好时，必须同步维护本文档。**

---

## 1. 项目定位与核心原则（不可违背）

1. **纯本地模拟，无真实硬件与隐私泄露**
   - 栖光是运行在浏览器中的 WebGL 2 三维智能家居模拟器；设备状态、人物日常与猫咪行为均在本地模拟，默认不连接真实硬件。
   - 严禁向仓库提交真实用户照片、视频、录音、密钥、本机绝对路径、未授权素材或 `.onnx` 模型权重。
2. **唯一对外启动方式：Docker 全功能版**
   - 对外只支持 Docker 启动（`./start.sh` / `start.bat` / `docker compose up -d --build --wait`），确保开箱即享完整功能：**WebGL 2 三维场景 + 动态灯光/窗帘 + 人物/灿灿仿真 + 常驻预热的 SenseVoice INT8 本地中文语音识别**。
   - 不得在 `README.md` 中重新引入非全功能的打开方式（例如双击离线 HTML 或降级本地 Node 服务），以免用户遇到麦克风受限或语音能力缺失。
3. **前端零第三方 npm 依赖 & 单文件构建产物**
   - 仓库根目录无 `package.json`，前端代码由 `build.cjs` 纯 Node 内联打包进 `栖光-实景住宅.html`（仅 `voice/sensevoice/` 容器侧依赖 `sherpa-onnx-node`）。
   - **硬性规则**：修改任何前端源码（`shell.html`、`*.js`、`*.css`、`icons.svg`、`voice/runtime.cjs`、贴图或 `model.gz`）后，**必须执行 `node build.cjs`** 重新生成 `栖光-实景住宅.html`；若正在运行 Docker，还需重新构建并重启 `web` 容器（`./start.sh --no-open`）才能生效。
4. **可访问性与动效偏好**
   - 所有面向用户的交互必须保持键盘可用（`Escape` 按层级逐级关闭弹窗/语音/面板/跟拍/追问；方向键、`+`/`-`、`Home` 控制 3D 场景）。
   - 必须尊重 `prefers-reduced-motion: reduce`（降低过渡动画、跳过非必要平滑插值）。

---

## 2. 已确认的产品与 UI 记忆（User Preferences）

- **语音聆听浮层 `#listening`**：**不要显示**底部的隐私或识别引擎提示文案（原 `#privacy` 元素“本机 Docker · SenseVoice 中文识别，不上传或保存录音。”已移除，请勿加回）。
- **操作不劫持镜头**：点击设备卡片开关、全屋灯控或窗帘开关时只执行操作，**不得自动切换或打断用户当前视角**；只有显式点击房间名称/户型图/抬头看灯/窗帘近景/「找我」/「找灿灿」时才移动镜头。
- **单句语音交互体验**：右下角流光球点击开始聆听，说完停顿后自动发送并关闭麦克风；仅确认后的最终识别结果（`isFinal`）可执行指令，中间态草稿（`#draft`）永不直接触发设备变更。
- **文档与截图**：`README.md` 顶部及核心功能区使用 `docs/screenshots/` 中的 5 张公开演示截图（`overview.jpg`、`immersive.jpg`、`controls.png`、`curtains.jpg`、`interaction.jpg`），修改文案时保持精炼、结构化并与实际功能一致。

---

## 3. 核心能力与模块地图

| 领域 | 关键文件 | 职责与核心不变量 |
| --- | --- | --- |
| **一键启动与容器编排** | `start.sh`, `start.bat`, `compose.yaml`, `Dockerfile`, `.dockerignore` | 双容器：`web`（只读 Alpine Node 网关，监听 `127.0.0.1:8756`）与 `asr`（只读内网容器，预热 SenseVoice INT8）。`start.sh` / `start.bat` 支持 `start`/`stop`/`restart`/`status`/`logs`/`--no-open`/`--mirror`。 |
| **打包与网关** | `shell.html`, `build.cjs`, `serve.cjs` | `build.cjs` 将全部前端资产拼入 `栖光-实景住宅.html` 并用 `new Function` 做语法校验；`serve.cjs --container` 注入 `<meta name="qiguang-asr" content="sensevoice-int8">` 并代理 `/voice/transcribe` 至 `http://asr:8080/decode`。 |
| **3D 渲染与相机** | `orbit.js`, `optics.js`, `curtains.js`, `floorplan.js` | 解压 `model.gz`（魔数 `0x51334733`，17 个绘制组），支持全屋正交剖切俯瞰 + 8 个室内视角 + 地板/镜面/电视墙反射 + 室外城市/雨雪着色器；`curtains.js` 驱动 3 处双开亚麻布帘（临界阻尼弹簧 + 采光衰减 `daylight()`）。 |
| **离线几何与光照烘焙** | `scene.h`, `ray.cpp`, `mesh.cpp`, `prepare-model.cjs`, `bake.py`, `model.gz` | 8100 × 9300 mm 住宅几何与逐顶点环境光 + 10 路可独立调光场。**注意**：`orbit.js` 中软装形变（沙发/床/抱枕）依赖 `num === 7431` 的 patch 索引区间，重新烘焙网格后须同步核对 `ranges`。 |
| **中文规则引擎与状态机** | `engine.js`, `cases.js`, `app.js`, `assistant.js` | 管理 12 路核心设备（0–9 灯光、10 客厅空调、11 客厅音响）与 3 路窗帘（12–14 客厅/主卧/次卧窗帘）。支持追问、指代（“它”/“再暗一点”）、只读查询、取消、模拟失败、屋主/访客权限拦截与快照回看。**严禁更改 0–11 设备通道编号顺序**。 |
| **人物仿真与延迟队列** | `resident-queue.js`, `human-nav.js`, `resident-life.js`, `resident-view.js`, `resident-props.js`, `resident-ui.js`, `human-head.js`, `human-render.js` | `actor` 模式下开关灯/窗帘先排队，**仅在人物到达目标并触发 `contact()` 时才由 `resident-queue.js` 写入状态**；导航直接从网格提取实测障碍物；进妈妈所在的次卧前必须先敲门（`knock`）并等待回应（`answer`）；含 10 种自主日常及全屋开关彩蛋。 |
| **猫咪（灿灿）仿真** | `cat.js`, `cat-walk.js`, `cat-life.js`, `cat-audio.js`, `cat-model.js`, `cat-render.js` | 基于 20 mm 距离场避障（禁入厨房和卫生间），支持散步/小跑/疯跑跳跃/打盹/露肚皮/玩毛线球/给人物让路/响应召唤合作彩蛋，以及近景摸头、击掌、逗猫棒互动与合成猫声。 |
| **室外天气与昼夜** | `weather.js`, `weather.css` | 独立于本地设备状态与历史记录；联网时调用 BigDataCloud（定位）与 Open-Meteo（天气/日出日落，坐标仅保留两位小数），驱动室外光照、云量与雨雪。 |
| **本地语音服务** | `speech.js`, `asr-speech.js`, `local-speech.js`, `voice/asr-route.cjs`, `voice/opencc/`, `voice/sensevoice/` | Docker 模式下只走 `asr-speech.js` → `/voice/transcribe`（16 kHz 单声道 WAV，时长与体积受限）→ `asr-route.cjs` 校验与静音裁剪 → SenseVoice INT8 解码 → OpenCC 繁转简。 |

---

## 4. 工程红线与历史踩坑记录（Must-Follow Rules）

1. **`.gitignore` 路径锚定（防止截图丢失）**
   - 忽略根目录测试截图必须写 **`/screenshots/`**，严禁写成 `screenshots/`，否则会连带忽略 `docs/screenshots/`，导致 GitHub README 图片 404。
2. **`.dockerignore` 白名单同步**
   - `.dockerignore` 使用 `*` + 显式放行（`!serve.cjs`、`!栖光-实景住宅.html`、`!voice/README.md`、`!voice/asr-route.cjs`、`!voice/opencc/`、`!voice/opencc/**`）。
   - 严禁随意添加通配排除（如 `*.cjs`）覆盖 `Dockerfile` 需要的文件；若 `Dockerfile` 新增 `COPY` 条目，必须同步在 `.dockerignore` 中加 `!` 放行。
3. **本机安全与网络隔离边界**
   - `compose.yaml` 中 `web` 与 `asr` 保持 `read_only: true`、`cap_drop: [ALL]`、`no-new-privileges:true`；`asr` 仅挂载内部网络 `voice`（`internal: true`），严禁暴露到宿主机端口。
   - `serve.cjs` 仅放行回环 Host（`127.0.0.1:<port>` 与 `localhost:<port>`），`asr-route.cjs` 强制校验同源 `Origin` 与 `Sec-Fetch-Site`，防止 DNS Rebinding 与跨站滥用。
   - `shell.html` 的 CSP 严格限制 `connect-src` 与 `script-src`，不得为图省事放宽为 `*` 或引入外部 CDN。
   - Docker 模式下（存在 `meta[name="qiguang-asr"]`），`speech.js` **严禁回退到浏览器在线云端语音服务**。
4. **SenseVoice 模型完整性**
   - `voice/sensevoice/Dockerfile` 对下载的 `model.int8.onnx` 与仓库内 `tokens.txt` 做 SHA-256 强校验。升级模型时必须同步更新 URL、校验值及第三方许可说明。
5. **物理执行与状态一致性**
   - `actor` 模式下不要绕过 `resident-queue.js` 直接写 `lab.s.dev` 或 `lab.s.curtains`（亮着灯的纯调光滑块除外）。
   - 修改 `human-nav.js` 或 `resident-life.js` 时，必须保证次卧敲门/回应权限链不被绕过，且任务取消/身份切换/进入回看时能安全清理待办队列（`discardTasks`）并放下被抱起的灿灿。
   - 修改 `cat.js` 与 `orbit.js` 的协作逻辑时，注意 `taskKitty` Proxy 保护：设备任务不得强行打断用户主动打开的灿灿近景。

---

## 5. 标准修改与验证清单

完成改动后，按涉及范围运行以下验证：

1. **任何前端改动（HTML / JS / CSS / 图标）**
   ```sh
   node build.cjs
   node test.cjs          # 必须全部通过（1206+ 条确定性规则与状态机用例）
   ```
2. **对应子系统单元测试**（零外部依赖，均可用 `node <file>` 直接运行）
   - 语音控制：`node speech-test.cjs`
   - 助手浮层：`node assistant-test.cjs`
   - 人物队列/导航/接触/协作：`node resident-test.cjs`、`node human-nav-test.cjs`、`node resident-contact-test.cjs`、`node resident-coop-test.cjs`
   - 猫咪路径/生活/尾巴/协作：`node cat-walk-test.cjs`、`node cat-life-test.cjs`、`node cat-route-test.cjs`、`node cat-tail-test.cjs`、`node cat-coop-test.cjs`
   - 窗帘与镜头：`node curtain-test.cjs`、`node camera-test.cjs`
3. **浏览器端测试**（已安装 Playwright + Chromium 时）
   - `browser-test.cjs`、`immersive-browser-test.cjs`、`orbit-test.cjs`、`resident-browser-test.cjs`、`cat-browser-test.cjs`、`curtain-browser-test.cjs`、`weather-browser-test.cjs`、`local-speech-browser-test.cjs`。
4. **Docker 全功能端到端验证**（修改 `Dockerfile`、`.dockerignore`、`compose.yaml`、`serve.cjs`、`voice/`、启动脚本或重新打包页面后必跑）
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
  - 新增或变更核心设备通道、启动方式、构建链路或容器架构；
  - 发现并修复新的隐蔽陷阱（配置、打包、着色器、导航、语音边界等）。
