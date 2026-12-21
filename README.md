<div align="center">

# 栖光 · Qiguang

**栖居光影之间，让家有呼吸、有回应、有温度。**
*Where light settles, and home comes alive.*

把实景 3D 住宅、10 路照明与 3 处窗帘、室外天气昼夜、DeepSeek / OpenAI 兼容大模型控制、本地语音识别与**五语高速流式语音播报（中 / 英 / 日 / 韩 / 法）**、自主生活的人物和猫咪「灿灿」装进同一个浏览器画面。

[![License](https://img.shields.io/badge/License-Apache_2.0-7c6cf0?style=flat-square)](LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Full_Featured-2496ed?style=flat-square&logo=docker&logoColor=white)](#一键启动全功能-docker-版)
[![WebGL 2](https://img.shields.io/badge/Render-WebGL_2-967afa?style=flat-square)](#核心体验)
[![ASR](https://img.shields.io/badge/ASR-SenseVoice_INT8-58b89a?style=flat-square)](#语音指令与多语种流式播报)
[![TTS](https://img.shields.io/badge/TTS-5_Languages_VITS-e08a58?style=flat-square)](#语音指令与多语种流式播报)

**简体中文** · [English](docs/README.en.md) · [日本語](docs/README.ja.md) · [한국어](docs/README.ko.md) · [Français](docs/README.fr.md)

<br>

![栖光三维住宅总览](docs/screenshots/overview.jpg)

</div>

> **说明**：本项目为本地智能家居模拟器，默认不连接真实硬件；设备状态、人物作息与猫咪行为均在本地实时模拟。全部场景素材均为作者原创公开，不代表真实住宅测绘数据，也不包含真实用户录音、照片或视频。

---

## 关于「栖光」的故事

- **栖（Qī）**：本义是归巢、停歇与安居——有窗帘随晨昏开合，有一只叫**灿灿**的小猫在沙发、床边与电视柜间打盹巡逻，也有懂你语气的陪伴者**小栖 / Miya**。
- **光（Guāng）**：既是穿过阳台与窗纱的实时天光，也是全屋十路灯具随心境流转的人间灯火，更是技术退到光影背后、只在需要时亮起的恰到好处的温度。

> 清晨，太阳越过地平线，窗外的实时天光先一步落在阳台地板上，纱帘缓缓拉开，灿灿从被窝里轻巧跃下，踩着光斑跳上沙发团成一团。黄昏风起微雨时，你不必在冰冷的菜单里层层翻找，只需像和老朋友一样轻声唤一句「你好，小栖」或「Hi Miya」——客厅吊灯亮起暖意，《窗边夜色》缓缓流淌；屋子里的“我”进妈妈房间前会先轻轻敲门，听到你喊“逗一下灿灿”，便停下手里的事走回客厅和它击个掌。
>
> **栖光，就是一间会“呼吸”的屋子——栖居光影之间，让家有呼吸、有回应、有温度。**

---

## 一键启动（全功能 Docker 版）

栖光**统一采用 Docker 一键启动**，开箱即享全部功能：完整 WebGL 2 实景住宅、动态灯光与窗帘、人物与猫咪互动、天气昼夜同步、**DeepSeek / OpenAI 兼容大模型指令解析（SQLite 本地持久化）**、常驻预热的 **SenseVoice INT8 本地语音识别**，以及覆盖**中文 / 英语 / 日语 / 韩语 / 法语**的**本地高速 VITS 神经语音流式播报**（无需云端语音 API，不上传、不保存录音）。

### 前置要求

只需安装 [Docker Desktop](https://www.docker.com/products/docker-desktop/)（macOS / Windows）或 Docker Engine + Compose v2（Linux），无需安装 Node.js 或其他依赖。

### 一键运行

**macOS / Linux：**

```sh
git clone https://github.com/RonkyTang/qiguang.git
cd qiguang
./start.sh
```

**Windows：**

```bat
git clone https://github.com/RonkyTang/qiguang.git
cd qiguang
start.bat
```

> Windows 用户也可以直接在文件资源管理器中双击 `start.bat`。

脚本会自动检查 Docker 环境、构建并启动 `web`（前端网关 + SQLite 配置库 + 模型 SSE 代理）、`asr`（SenseVoice 语音识别）和 `tts`（五语高速 VITS 语音合成）三个容器，等待健康检查通过后自动打开浏览器访问 **[http://127.0.0.1:8756/](http://127.0.0.1:8756/)**。

<details>
<summary>常用管理命令与自定义模型源</summary>

| 操作 | macOS / Linux | Windows |
| --- | --- | --- |
| 一键启动并打开页面 | `./start.sh` | `start.bat` |
| 仅启动不打开浏览器 | `./start.sh --no-open` | `start.bat --no-open` |
| 查看运行与健康状态 | `./start.sh status` | `start.bat status` |
| 查看实时日志 | `./start.sh logs` | `start.bat logs` |
| 重启服务 | `./start.sh restart` | `start.bat restart` |
| 停止并清理容器 | `./start.sh stop` | `start.bat stop` |

- **首次构建说明**：首次启动会自动下载并 **SHA-256 校验** SenseVoice INT8 多语种语音识别模型与五语 22.05 kHz 神经语音合成模型（中 / 英 / 日 / 韩 / 法，合计约 580 MB，下载失败会自动回退国内镜像）；之后由 Docker 层缓存，再次启动只需几秒。
- **使用镜像站 / 内网模型源**：
  ```sh
  ./start.sh --mirror "https://你的固定模型地址/model.int8.onnx"
  ```
  或通过环境变量 `SENSEVOICE_MODEL_URL="..." ./start.sh` 指定（须与固定版本模型的 SHA-256 一致）。
- **推理与安全说明**：`asr` 与 `tts` 容器默认使用 CPU 常驻推理并在启动时完成全语种预热，部署在内部隔离网络中（不对外暴露端口），三个容器均以只读根文件系统运行（配置 SQLite 持久化在独立命名卷 `qiguang-data` 中）；Web 服务默认仅监听本机 `127.0.0.1:8756`。

</details>

---

## 核心体验

### 1. 全屏可旋转 3D 实景住宅

- **自由操控**：鼠标拖动 / 触摸旋转、滚轮 / 双指缩放、Shift 拖动平移，支持自动环绕、双击归位与键盘方向键操控。
- **多重视角**：全屋剖切俯瞰（动态墙体剖面 + 可隐藏顶灯与灯槽）、**8 个室内第一人称视角**（玄关、厨房、客餐厅、阳台、餐区、卫生间、次卧、主卧）以及可点击跳转的 **2D 户型导览图**。
- **实时反射与昼夜天气**：室内视角提供地板与镜面实时反射；顶部天气栏支持城市定位与搜索，室外天空、云层雨雪与室内自然采光会随当地日出日落自动变化，也可一键手动预览白天 / 夜晚。

![全屏三维视角](docs/screenshots/immersive.jpg)

### 2. 10 路灯光、3 处窗帘与家电控制

- **精细照明控制**：独立调节 10 路灯具（客餐厅灯带、客厅吊灯、主卧灯带、主卧顶灯、次卧顶灯、厨房筒灯、卫生间筒灯、镜前灯、阳台顶灯、玄关筒灯），支持按房间控制与一键「打开/关闭所有灯」。
- **物理布帘动画**：客厅、主卧、次卧三处双开亚麻窗帘带褶皱与自然光衰减计算，支持单间或全屋开合，点击房间标题即可切换到窗帘近景。
- **完整实验特性**：支持客厅空调（16–30°C）、本地合成轻音乐《窗边夜色》、屋主 / 访客权限切换、故障模拟、独立自动演示，以及执行记录的只读快照回看与导出。

![即时设备控制](docs/screenshots/controls.png)

![多房间窗帘控制](docs/screenshots/curtains.jpg)

### 3. 自主生活的人物与猫咪「灿灿」

- **人物亲手执行**：默认「人物执行」模式下，下达开关灯或窗帘指令后，人物会放下手边的事，绕过障碍走到对应墙面开关或窗边亲手操作；进入妈妈所在的次卧前，即使门开着也会先敲门等待回应。
- **10 种自主日常**：空闲时人物会根据时间与状态自主喝水、睡觉、沙发打盹、看电视、打扫、陪灿灿玩、用电脑、吃饭、洗衣服、对镜整理；点击左上角「找我」可平滑跟拍或近景查看，在右上角设置中可调节行走速度、生活节奏、音效或切换为「立即执行」。
- **猫咪「灿灿」互动与彩蛋**：长毛猫灿灿会在允许的房间自主散步、疯跑跳跃、打盹、翻身露肚皮、玩毛线球并在狭窄处给人物让路；点击它即可进入近景撸猫（摸头、击掌、逗猫棒，配合成猫叫与呼噜声）。开关全屋灯光或全屋窗帘时，人物与灿灿还会触发专属默契协作彩蛋。

![人物与猫咪互动](docs/screenshots/interaction.jpg)

---

### 4. 自然语言大模型指令与 SQLite 持久化

- 点击右上角设置打开宽屏侧栏，可在「大模型配置」页填写 **DeepSeek**（如 `https://api.deepseek.com`，自动携带 `thinking: { type: "disabled" }` 关闭思考模式）或任意 **OpenAI 兼容 Chat Completions** 的 Base URL、API Key 与模型名称，并一键测试连接。
- 人物偏好、语音播报设置与大模型配置统一保存在 Docker `web` 服务的 SQLite 数据库（`/app/data/qiguang.sqlite`，挂载在持久化卷 `qiguang-data` 中，重启或更新容器不会丢失）。
- 所有模型请求均经 `web` 服务端代发并支持 SSE 流式返回（无需配置浏览器 CORS，API Key 不回传前端）；模型输出被严格限制在已知模拟设备操作范围内，并继续经过现有权限与状态逻辑。

### 5. 智能助手「小栖 / Miya」、语音唤醒与五语高速流式播报（中 / 英 / 日 / 韩 / 法）

- **助手称呼、语音唤醒与连续对话**：智能助手中文名为 **小栖**，英文及其他非中文语境下为 **Miya**。默认开启离线「语音唤醒」：中文说 **`你好 小栖`** 或 **`嗨 小栖`**，其他语言说 **`Hi Miya`**（支持唤醒后自动接续聆听、追问场景连续对话，也支持一口气说出「嗨小栖，打开客厅吊灯」/「Hi Miya, turn on the living room light」）。
- **自然高质五语流式播报**：大模型回复通过 SSE 流式到达浏览器，按自然子句边界切分并并行预合成，首句就绪后经 Web Audio 无缝队列播报，首句耗时仅百毫秒级。
- 本地 `tts` 容器内置 22.05 kHz 高质神经语音模型，自动识别并切换 **中文（Matcha-TTS + Vocos 播音女声）、英语（Piper Amy）、日语（Piper-Plus Miko + OpenJTalk 音调重音）、韩语（Mimic3 KSS）与法语（Piper Siwis）**，全程本地 CPU 推理、不联网。
- 完整语音体验：支持**点击流光球或按 `Esc` 随时打断（Barge-in）**、播报时**自动压低轻音乐音量（Audio Ducking）**、**流光球声波律动与唤醒待机呼吸环**，以及在设置页中开关唤醒/播报、五语一键试听和调节语速/音量。

## 语音指令与多语种流式播报

- **大模型配置与持久化**：点击右上角设置抽屉 →「大模型配置」，填写 **DeepSeek**（如 `https://api.deepseek.com`，自动携带 `thinking: { type: "disabled" }` 关闭思考模式）或任意 **OpenAI 兼容接口**（如 Ollama / OpenAI / 兼容网关）。配置与偏好保存在本地 SQLite 中，模型请求由服务端代理代发（无需配置浏览器 CORS，API Key 不回传前端）。
- **五语极速流式语音播报（中 / 英 / 日 / 韩 / 法）**：小栖 / Miya 通过 SSE 流式接收模型回复，按自然子句切分并并行预合成，首句就绪即在浏览器 Web Audio 中无缝播放，自动识别 **中文、英语、日语、韩语、法语** 并切换对应本地 22.05 kHz 神经语音；支持 **`你好 小栖` / `嗨 小栖` / `Hi Miya` 本地语音唤醒与追问连续对话**、**点击光球或按 `Esc` 随时打断（Barge-in）**、播放《窗边夜色》时**自动压低背景音乐（Audio Ducking）**、**流光球声波律动**，以及在设置页中开关唤醒/播报、五语一键试听和调节语速/音量。

点击右下角**流光球**即可语音发指令，说完自动发送并关闭麦克风；也可点击旁边的键盘按钮输入中文、英语、日语、韩语或法语指令、查看执行记录或切换故障模拟。

| 场景 | 试试这样说 |
| --- | --- |
| **追问与补全** | `把灯打开` → `次卧` / `打开窗帘` → `主卧` |
| **指代与微调** | `主卧顶灯调到50%` → `再暗一点` → `关掉它` |
| **单灯与全屋** | `打开客厅吊灯` · `客餐厅灯带调到40%` · `关闭所有灯` |
| **窗帘控制** | `拉上客厅窗帘` · `关闭主卧窗帘` · `打开所有窗帘` |
| **空调与音乐** | `把空调调到二十六度` · `播放轻音乐` · `暂停音乐` |
| **只读查询与边界** | `看看哪些灯亮着` · `查看窗帘状态` · `别关客厅灯` · `取消` |

---

## 开发者参考

<details>
<summary>目录结构与源码构建 / 测试说明（仅二次开发修改源码时需要）</summary>

### 目录结构

```text
qiguang/
├── start.sh / start.bat       # Docker 全功能一键启动脚本（macOS/Linux & Windows）
├── compose.yaml / Dockerfile  # 三容器编排与 Web 网关镜像
├── src/                       # 前端源码（零第三方 npm 依赖）
│   ├── shell.html             # 页面外壳与 CSP 策略
│   ├── app/                   # 规则引擎、状态机、主控、大模型指令、对话浮层、天气
│   ├── scene/                 # WebGL 2 渲染、镜头、光学/合成音乐、窗帘、户型图
│   ├── resident/              # 人物建模/渲染、网格导航、任务队列、日常与跟拍
│   ├── cat/                   # 灿灿建模/渲染、距离场避障步态、生活状态与猫声
│   ├── speech/                # 语音控制器、ASR 适配、本地唤醒（wake.js）与流式 TTS（tts.js）
│   └── styles/                # 界面样式表
├── assets/                    # 压缩三维网格（model.gz）、图标精灵与贴图
├── baker/                     # 离线 C++17 场景几何与光照烘焙工具链
├── server/                    # Web / SQLite / 模型 SSE 代理 / 语音网关（serve.cjs, config-db.cjs, model-proxy.cjs）
├── scripts/                   # 单文件构建脚本（build.cjs）
├── dist/                      # 打包产物（栖光-实景住宅.html）
├── voice/                     # SenseVoice 识别（sensevoice/）、五语 VITS 合成（tts/）、OpenCC 与路由
├── tests/                     # 16 个零依赖单元测试套件 + browser/ 端到端测试
└── docs/                      # 多语言 README 与公开演示截图
```

### 修改源码后重新构建与测试

需要 Node.js 18+（无需 `npm install`）：

```sh
npm test            # 运行全部 16 个单元测试套件（含 1200+ 条规则用例与 TTS/模型代理测试）
npm run build       # 重新打包 dist/栖光-实景住宅.html
./start.sh          # 重新构建并启动 Docker 验证全功能体验
```

如已安装 Playwright 与 Chromium，可运行 `tests/browser/` 中的浏览器端测试。修改 `baker/scene.h` 或 `baker/ray.cpp` 后需使用 C++17 编译器重新烘焙模型（详见 [`baker/bake.py`](baker/bake.py) 与源码注释）。项目工程规范与记忆见 [`agent.md`](agent.md)。

</details>

---

## 隐私、许可与第三方组件

- **隐私说明**：语音识别在本地 Docker 容器内存中完成，音频不会上传至外部服务器或写入磁盘。仅在联网使用天气功能时向 [Open-Meteo](https://open-meteo.com/) 与 [BigDataCloud](https://www.bigdatacloud.com/) 请求城市与公开天气数据（设备定位坐标仅保留两位小数）。
- **开源许可**：主项目采用 **Apache License 2.0**，详见 [`LICENSE`](LICENSE)。SenseVoice、sherpa-onnx、OpenCC、Vosk 及图标等第三方组件分别受其各自许可证约束，许可文本存放在对应目录及 [`LICENSE-icons.txt`](LICENSE-icons.txt) 中。发布衍生版本前请核对模型权重与运行时的再分发条款。
- **参与贡献**：欢迎提交渲染、交互、语音与测试改进，详见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。
