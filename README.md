<div align="center">

# 栖光 · Qiguang

**可旋转、可对话、会生活的三维智能家居模拟器**

把实景 3D 住宅、10 路照明与 3 处窗帘、室外天气昼夜、本地 SenseVoice 中文语音助手、自主生活的人物和猫咪「灿灿」装进同一个浏览器画面。

[![License](https://img.shields.io/badge/License-Apache_2.0-7c6cf0?style=flat-square)](LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Full_Featured-2496ed?style=flat-square&logo=docker&logoColor=white)](#一键启动全功能-docker-版)
[![WebGL 2](https://img.shields.io/badge/Render-WebGL_2-967afa?style=flat-square)](#核心体验)
[![ASR](https://img.shields.io/badge/Voice-SenseVoice_INT8_Local-58b89a?style=flat-square)](#语音指令示例)

[简体中文](#核心体验) · [English](#english) · [日本語](#日本語) · [한국어](#한국어) · [Français](#français)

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
- **推理与安全说明**：`asr` 容器默认使用 CPU 常驻推理并在启动时预热，部署在内部隔离网络中（不对外暴露端口），`web` 与 `asr` 均以只读容器运行；Web 服务默认仅监听本机 `127.0.0.1:8756`（浏览器访问 `127.0.0.1:8756` 或 `localhost:8756` 均可获得麦克风权限）。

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
<summary>项目结构与源码构建 / 测试说明（仅二次开发修改源码时需要）</summary>

### 目录结构

- `start.sh`、`start.bat`、`compose.yaml`、`Dockerfile`：Docker 全功能一键启动与容器编排。
- `shell.html`、`build.cjs`、`serve.cjs`：单文件网页打包入口与 Web / ASR 网关。
- `orbit.js`、`optics.js`、`curtains.js`、`floorplan.js`、`weather.js`：WebGL 2 渲染、相机控制、物理窗帘、户型导览与室外天气。
- `human-*.js`、`resident-*.js`：人物模型、导航寻路、任务队列、自主日常与跟拍视角。
- `cat-*.js`、`cat.js`：灿灿模型、避障步态、随机生活状态、合成音效与互动。
- `engine.js`、`cases.js`、`app.js`、`assistant.js`：中文指令规则引擎、权限状态机与对话浮层。
- `speech.js`、`asr-speech.js`、`voice/`：语音采集与 Docker 侧 SenseVoice INT8 + OpenCC 简繁转换服务。
- `scene.h`、`mesh.cpp`、`ray.cpp`、`prepare-model.cjs`、`model.gz`：离线 3D 场景几何与光照烘焙。
- `docs/screenshots/`：README 公开演示截图。

### 修改源码后重新构建与测试

需要 Node.js 18+（零第三方 npm 依赖）：

```sh
node test.cjs       # 运行 1200+ 条中文指令解析与状态机确定性自检
node build.cjs      # 重新打包 栖光-实景住宅.html
./start.sh          # 重新构建并启动 Docker 验证全功能体验
```

如已安装 Playwright 与 Chromium，可运行仓库中的 `*-test.cjs` 浏览器端测试。修改 `scene.h` 或 `ray.cpp` 后需使用 C++17 编译器重新烘焙模型（详见 [`bake.py`](bake.py) 与源码注释）。

</details>

---

## 隐私、许可与第三方组件

- **隐私说明**：语音识别在本地 Docker 容器内存中完成，音频不会上传至外部服务器或写入磁盘。仅在联网使用天气功能时向 [Open-Meteo](https://open-meteo.com/) 与 [BigDataCloud](https://www.bigdatacloud.com/) 请求城市与公开天气数据（设备定位坐标仅保留两位小数）。
- **开源许可**：主项目采用 **Apache License 2.0**，详见 [`LICENSE`](LICENSE)。SenseVoice、sherpa-onnx、OpenCC、Vosk 及图标等第三方组件分别受其各自许可证约束，许可文本存放在对应目录及 [`LICENSE-icons.txt`](LICENSE-icons.txt) 中。发布衍生版本前请核对模型权重与运行时的再分发条款。
- **参与贡献**：欢迎提交渲染、交互、语音与测试改进，详见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

---

## English

**Qiguang** is an interactive 3D smart-home simulator running in your browser. It brings together a rotatable WebGL 2 home, 10 dimmable lights, 3 animated curtains, live outdoor weather and day/night lighting, a local **SenseVoice INT8** Chinese voice assistant, an autonomous 3D resident, and a longhair cat companion (**Cancan**). All devices are simulated locally.

### One-Click Start (Full-Featured Docker)

Docker is the sole supported launch method so every feature—including warm, local Chinese speech recognition—works out of the box.

```sh
git clone https://github.com/RonkyTang/qiguang.git
cd qiguang
./start.sh        # macOS / Linux (use start.bat on Windows)
```

Then open **http://127.0.0.1:8756/** (opened automatically by the script). The first build downloads and SHA-256 verifies the pinned ~229 MB SenseVoice INT8 model and caches it in Docker layers. Run `./start.sh stop` (or `start.bat stop`) to stop.

---

## 日本語

**栖光（Qiguang）** は、回転可能な 3D 住宅の中で 10 系統の照明、3 箇所のカーテン、天気・昼夜、ローカル **SenseVoice INT8** 中国語音声アシスタント、自律的に生活する住人、そして猫の **灿灿** とのインタラクションを体験できるスマートホームシミュレーターです（すべてローカルでシミュレーションされます）。

### ワンクリック起動（フル機能 Docker 版）

全機能（ローカル音声認識を含む）をそのまま利用できるよう、起動方法は Docker に統一されています。

```sh
git clone https://github.com/RonkyTang/qiguang.git
cd qiguang
./start.sh        # macOS / Linux（Windows は start.bat）
```

起動後、自動的に **http://127.0.0.1:8756/** が開きます。初回ビルド時に固定バージョンの SenseVoice INT8 モデル（約 229 MB）を取得・SHA-256 検証し、以降はキャッシュされます。停止は `./start.sh stop`（Windows は `start.bat stop`）を実行してください。

---

## 한국어

**栖光(Qiguang)** 은 회전 가능한 3D 주거 공간에서 10개 조명, 3개 커튼, 실시간 날씨·낮밤 변화, 로컬 **SenseVoice INT8** 중국어 음성 비서, 자율적으로 생활하는 거주자, 그리고 고양이 **灿灿** 과의 상호작용을 한 화면에서 경험할 수 있는 스마트홈 시뮬레이터입니다(모든 기기는 로컬에서 시뮬레이션됩니다).

### 원클릭 실행 (전체 기능 Docker 버전)

로컬 음성 인식을 포함한 모든 기능을 바로 사용할 수 있도록 Docker 실행 방식만 지원합니다.

```sh
git clone https://github.com/RonkyTang/qiguang.git
cd qiguang
./start.sh        # macOS / Linux (Windows는 start.bat)
```

실행이 완료되면 자동으로 **http://127.0.0.1:8756/** 이 열립니다. 최초 빌드 시 고정 버전의 SenseVoice INT8 모델(약 229 MB)을 다운로드해 SHA-256 검증 후 캐시합니다. 종료하려면 `./start.sh stop` (Windows는 `start.bat stop`)을 실행하세요.

---

## Français

**Qiguang** est un simulateur de maison intelligente en 3D interactif. Il réunit une scène WebGL 2 orientable, 10 éclairages réglables, 3 rideaux animés, la météo et le cycle jour/nuit, un assistant vocal chinois local (**SenseVoice INT8**), un habitant autonome et le chat **Cancan** (tous les appareils sont simulés localement).

### Démarrage en un clic (Docker complet)

Docker est l’unique mode de lancement afin de garantir toutes les fonctionnalités dès le départ, y compris la reconnaissance vocale locale préchauffée.

```sh
git clone https://github.com/RonkyTang/qiguang.git
cd qiguang
./start.sh        # macOS / Linux (start.bat sous Windows)
```

Le script ouvre automatiquement **http://127.0.0.1:8756/** une fois les conteneurs prêts. La première construction télécharge et vérifie (SHA-256) le modèle SenseVoice INT8 (~229 Mo), puis le met en cache. Pour arrêter : `./start.sh stop` (`start.bat stop` sous Windows).
