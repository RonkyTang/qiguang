<div align="center">

# 栖光 · Qiguang

**可旋转、可对话、会生活的三维智能家居模拟器**

把实景 3D 住宅、10 路照明与 3 处窗帘、室外天气昼夜、本地 SenseVoice 中文语音助手、自主生活的人物和猫咪「灿灿」装进同一个浏览器画面。

[![License](https://img.shields.io/badge/License-Apache_2.0-7c6cf0?style=flat-square)](LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Full_Featured-2496ed?style=flat-square&logo=docker&logoColor=white)](#一键启动全功能-docker-版)
[![WebGL 2](https://img.shields.io/badge/Render-WebGL_2-967afa?style=flat-square)](#核心体验)
[![ASR](https://img.shields.io/badge/Voice-SenseVoice_INT8_Local-58b89a?style=flat-square)](#语音指令示例)

**简体中文** · [English](docs/README.en.md) · [日本語](docs/README.ja.md) · [한국어](docs/README.ko.md) · [Français](docs/README.fr.md)

<br>

![栖光三维住宅总览](docs/screenshots/overview.jpg)

</div>

> **说明**：本项目为本地智能家居模拟器，默认不连接真实硬件；设备状态、人物作息与猫咪行为均在本地实时模拟。全部场景素材均为作者原创公开，不代表真实住宅测绘数据，也不包含真实用户录音、照片或视频。

---

## 一键启动（全功能 Docker 版）

栖光**统一采用 Docker 一键启动**，开箱即享全部功能：完整 WebGL 2 实景住宅、动态灯光与窗帘、人物与猫咪互动、天气昼夜同步，以及容器内常驻预热的 **SenseVoice INT8 本地离线中文语音识别**（无需云端 API，不上传、不保存录音）。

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

脚本会自动检查 Docker 环境、构建并启动 `web`（前端服务）和 `asr`（SenseVoice 本地语音服务）两个容器，等待健康检查通过后自动打开浏览器访问 **[http://127.0.0.1:8756/](http://127.0.0.1:8756/)**。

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

- **首次构建说明**：首次启动会从 Hugging Face 自动下载约 **229 MB** 的 SenseVoice INT8 模型并进行 **SHA-256 校验**；之后由 Docker 层缓存，再次启动只需几秒。
- **使用镜像站 / 内网模型源**：
  ```sh
  ./start.sh --mirror "https://你的固定模型地址/model.int8.onnx"
  ```
  或通过环境变量 `SENSEVOICE_MODEL_URL="..." ./start.sh` 指定（须与固定版本模型的 SHA-256 一致）。
- **推理与安全说明**：`asr` 容器默认使用 CPU 常驻推理并在启动时预热，运行在内部隔离网络中（不对外暴露端口），`web` 与 `asr` 均以只读容器运行；Web 服务默认仅监听本机 `127.0.0.1:8756`（浏览器访问 `127.0.0.1:8756` 或 `localhost:8756` 均可获得麦克风权限）。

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

### 4. 自然语言模型指令与设置

- 右上角设置以宽屏侧栏呈现，包含独立的「大模型配置」页，可填写 OpenAI 兼容 Chat Completions 的 Base URL、API Key 与模型名称，并测试连接。
- 配置只保存在当前浏览器。可填写本机模型服务地址；本地服务需允许浏览器跨域（CORS）访问。
- 语音最终转写与键盘输入共用模型解析入口，支持多语言、自由表达和复合动作。模型输出仅能映射到已知的模拟设备操作，并继续经过现有权限与状态逻辑；未配置、解析失败或连接错误时不会执行设备变化。

### 5. SQLite 配置持久化

- 人物偏好与大模型配置统一写入 Docker `web` 服务的 SQLite 数据库，不再以浏览器 `localStorage` 作为正式存储。
- Docker Compose 使用 `qiguang-data` 持久化卷保存 `/app/data/qiguang.sqlite`；重启或更新容器不会丢失配置。
- 模型请求固定关闭思考/推理模式：请求使用 `reasoning_effort: "none"`，提示词也要求只返回受限 JSON，不输出推理过程。

## 语音指令示例

点击右下角**流光球**即可说出普通话指令，说完自动发送并关闭麦克风；也可点击旁边的键盘按钮进行文字输入、查看执行记录或切换故障模拟。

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
├── compose.yaml / Dockerfile  # 双容器编排与 Web 网关镜像
├── src/                       # 前端源码（零第三方 npm 依赖）
│   ├── shell.html             # 页面外壳与 CSP 策略
│   ├── app/                   # 规则引擎、状态机、主控、对话浮层、天气
│   ├── scene/                 # WebGL 2 渲染、镜头、光学/合成音乐、窗帘、户型图
│   ├── resident/              # 人物建模/渲染、网格导航、任务队列、日常与跟拍
│   ├── cat/                   # 灿灿建模/渲染、距离场避障步态、生活状态与猫声
│   ├── speech/                # 语音控制器与 ASR 适配
│   └── styles/                # 界面样式表
├── assets/                    # 压缩三维网格（model.gz）、图标精灵与贴图
├── baker/                     # 离线 C++17 场景几何与光照烘焙工具链
├── server/                    # Web / ASR 网关服务（serve.cjs）
├── scripts/                   # 单文件构建脚本（build.cjs）
├── dist/                      # 打包产物（栖光-实景住宅.html）
├── voice/                     # SenseVoice INT8 服务、OpenCC 简繁转换与语音路由
├── tests/                     # 14 个零依赖单元测试套件 + browser/ 端到端测试
└── docs/                      # 多语言 README 与公开演示截图
```

### 修改源码后重新构建与测试

需要 Node.js 18+（无需 `npm install`）：

```sh
npm test            # 运行全部 14 个单元测试套件（含 1200+ 条规则用例）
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
