# 栖光 · Qiguang

栖光是一个可旋转、可交互的三维智能家居模拟器。它把家庭空间、灯光、窗帘、天气、语音指令、人物日常和猫咪互动放在同一个浏览器界面里。

当前公开版本包含完整的演示户型、3D 人物、灿灿猫咪、灯光和窗帘动画。场景素材来自本项目作者，允许随本项目公开使用。网页默认不连接真实家居设备；设备状态、人物行为和猫咪行为都是本地模拟。

[English](#english) · [日本語](#日本語) · [한국어](#한국어) · [Français](#français)

## 预览

![栖光三维住宅总览](docs/screenshots/overview.jpg)

![全屏三维视角](docs/screenshots/immersive.jpg)

![人物与猫咪互动](docs/screenshots/interaction.jpg)

![多房间窗帘控制](docs/screenshots/curtains.jpg)

## 最快开始：直接打开网页

如果只想先体验界面，不需要 Docker，也不需要安装 npm 依赖：

```sh
git clone https://github.com/RonkyTang/qiguang.git
cd qiguang
open 栖光-实景住宅.html
```

也可以在文件管理器中双击 `栖光-实景住宅.html`。直接打开适合体验三维场景、旋转视角、灯光、窗帘、人物和猫咪动画。浏览器对本地文件的麦克风权限限制可能导致语音功能不可用，此时可以使用页面中的键盘输入。

## 本地源码运行

源码构建只需要 Node.js 18 或更高版本。构建过程只读取仓库里的文件，不安装第三方 npm 依赖：

```sh
cd qiguang
node test.cjs
node build.cjs
node serve.cjs --open
```

浏览器打开 [http://127.0.0.1:8756/](http://127.0.0.1:8756/)。`node test.cjs` 会运行中文指令解析和设备状态机的确定性用例；`node build.cjs` 会把模型、贴图、图标、样式和脚本重新嵌入 `栖光-实景住宅.html`。

本地服务会优先使用仓库里的 Vosk 中文模型进行浏览器端识别。录音只在当前设备内存中处理，不会由项目自动上传到云端。若系统或浏览器没有给麦克风权限，文字输入仍然可用。

停止服务可在终端按 `Ctrl+C`。服务只监听 `127.0.0.1`，不会把页面暴露到局域网。

## Docker 运行：推荐方式

Docker 版本会启动两个常驻容器：`web` 提供网页，`asr` 在内部网络中运行 SenseVoice INT8 中文识别。识别服务在容器启动时加载并预热模型，每次语音请求不需要重新启动模型服务。

Docker 首次构建会从 Hugging Face 下载约 229 MB 的 SenseVoice 模型，并用 SHA-256 校验；模型权重没有提交到 GitHub，因此首次构建需要网络，之后由 Docker 层缓存。

```sh
git clone https://github.com/RonkyTang/qiguang.git
cd qiguang
docker compose up -d --build --wait
```

然后访问 [http://127.0.0.1:8756/](http://127.0.0.1:8756/)。查看状态：

```sh
docker compose ps
docker compose logs -f web asr
```

停止并删除容器和网络：

```sh
docker compose down
```

默认只绑定到本机 `127.0.0.1:8756`。如果要让同一局域网的其他设备访问，需要自行修改 `compose.yaml` 的端口绑定，并确认这符合你的网络安全要求。

### Docker 语音模型与 GPU

当前 Docker 识别服务使用 SenseVoice INT8 CPU 推理，模型常驻在 `asr` 容器内。它不依赖宿主机的 Whisper 服务，也不会每句重新拉起服务。Docker Desktop for Mac 通常不能像 Linux Docker 那样直接把 NVIDIA CUDA GPU 透传给容器，因此默认配置使用 CPU；在支持 NVIDIA Container Toolkit 的 Linux 主机上，可将识别运行时替换为对应 GPU 推理后端。

如果需要使用镜像站或企业内部模型源，可以在构建时覆盖 URL：

```sh
docker compose build --build-arg SENSEVOICE_MODEL_URL="你的固定模型地址" asr
docker compose up -d --wait
```

自定义地址必须指向同一版本模型，否则 Docker 的 SHA-256 校验会拒绝构建。

## 主要交互

- 鼠标拖动或触摸旋转三维场景，滚轮或双指缩放；可切换全屋、房间和俯瞰视角。
- 点击灯光、窗帘和设备卡片可以立即改变状态，不会为了操作自动切换到特写镜头。
- 右下角光球打开麦克风，中文语音转写后可以执行“打开客厅灯”“关闭所有窗帘”等指令；文字输入可以作为备用方式。
- 灯光支持单灯、房间和全屋操作；窗帘支持客厅、主卧、次卧以及全屋开合。
- 灿灿会在允许的房间随机走动、玩耍、睡觉、翻身露肚皮或慵懒休息；点击它可以互动。
- 人物会在家中随机进行喝水、睡觉、看电视、打扫、与猫咪玩、使用电脑、吃饭、洗衣和卫生间整理等行为。
- 设置页可以调整人物移动速度、动效偏好和界面选项；减少动态效果偏好会降低非必要动画。
- 天气和室外昼夜信息按浏览器定位或授权城市查询显示。没有网络或定位授权时，设备模拟仍可使用。

![即时设备控制](docs/screenshots/controls.png)

## 项目结构

- `shell.html`、`build.cjs`：网页外壳和单文件构建入口。
- `orbit.js`、`optics.js`、`mesh.cpp`、`ray.cpp`：WebGL 相机、材质光照和离线网格烘焙。
- `human-*.js`、`resident-*.js`：人物模型、动作、路径、任务队列和交互。
- `cat-*.js`：灿灿的模型、动画、随机生活状态和互动。
- `engine.js`、`cases.js`：中文设备指令解析、权限和事务状态机。
- `speech.js`、`asr-speech.js`、`local-speech.js`：语音采集和识别适配。
- `weather.js`：天气、城市和昼夜信息。
- `voice/`：浏览器端 Vosk、本地 Docker 网关、SenseVoice 服务和 OpenCC 简繁转换。
- `scene.h`、`prepare-model.cjs`、`model.gz`：三维场景几何和压缩模型。
- `docs/screenshots/`：公开演示截图。

## 测试与构建

基础测试不需要额外依赖：

```sh
node test.cjs
node build.cjs
```

如果已经安装 Playwright 和 Chromium，可以运行浏览器端检查：

```sh
node browser-test.cjs
node orbit-test.cjs
node resident-browser-test.cjs
```

修改 `scene.h` 或 `ray.cpp` 后，需要使用 C++17 编译器和 Python Pillow/NumPy 重新烘焙模型；详细流程见 [`bake.py`](bake.py) 和源码中的注释。普通使用者不需要重新烘焙。

## 隐私、许可与第三方组件

本项目演示场景是公开发布的原创项目素材，但请不要把它理解为真实住宅测绘数据，也不要把本项目中的人物或猫模型用于冒充真实身份。项目不包含用户上传的原始视频、照片或录音文件。

主项目使用 Apache License 2.0，详见 [`LICENSE`](LICENSE)。SenseVoice、Vosk、sherpa-onnx、OpenCC 以及图标等第三方组件分别受其自己的许可证约束，许可文件放在对应目录中。发布衍生版本前，请同时检查模型权重和运行时的再分发条件。

## English

### What is Qiguang?

Qiguang is an interactive 3D smart-home simulator. It combines a rotatable home scene, lighting and curtains, weather and day/night information, local voice commands, resident routines, and a friendly cat companion in one browser experience.

The public release includes the demo floor plan, 3D resident, Cancan cat, lighting, curtain animation, and interaction assets. Devices are simulated locally; the project does not control real hardware by default.

### Run it

```sh
git clone https://github.com/RonkyTang/qiguang.git
cd qiguang
open 栖光-实景住宅.html
```

For source builds:

```sh
node test.cjs
node build.cjs
node serve.cjs --open
```

For Docker and local SenseVoice speech recognition:

```sh
docker compose up -d --build --wait
```

Open `http://127.0.0.1:8756/`. The first Docker build downloads and verifies the pinned INT8 model. The ASR service stays warm in its container.

### Highlights

- Orbit, zoom, room views, and full-screen presentation.
- Immediate light and curtain controls, including whole-home actions.
- Chinese voice commands with local browser or Docker recognition paths.
- Randomized cat and resident activities with click interactions.
- Weather and outdoor day/night display.
- Reproducible build and deterministic rule-engine tests.

## 日本語

### 栖光について

栖光は、回転できる 3D の家の中で照明、カーテン、天気、昼夜、音声操作、住人の生活動作、猫のインタラクションを体験できるスマートホームシミュレーターです。公開版にはデモ用の間取り、3D キャラクター、猫の灿灿、照明とカーテンのアニメーションが含まれています。実際の家電は操作せず、状態はブラウザー内でシミュレーションされます。

### 起動方法

```sh
git clone https://github.com/RonkyTang/qiguang.git
cd qiguang
open 栖光-实景住宅.html
```

ソースを再構築する場合：

```sh
node test.cjs
node build.cjs
node serve.cjs --open
```

Docker と中国語音声認識を使う場合：

```sh
docker compose up -d --build --wait
```

ブラウザーで `http://127.0.0.1:8756/` を開いてください。Docker の初回ビルドでは固定バージョンの SenseVoice INT8 モデルをダウンロードして検証します。認識サービスはコンテナ内で常駐します。

## 한국어

### 프로젝트 소개

栖光은 회전 가능한 3D 스마트홈 시뮬레이터입니다. 조명, 커튼, 날씨와 낮밤 정보, 로컬 음성 명령, 거주자의 생활 동작, 고양이 상호작용을 하나의 브라우저 화면에서 제공합니다. 공개 버전에는 데모 평면도, 3D 캐릭터, 고양이 灿灿, 조명과 커튼 애니메이션이 포함되어 있습니다. 실제 가전은 기본적으로 제어하지 않으며 모든 상태는 로컬에서 시뮬레이션됩니다.

### 실행 방법

```sh
git clone https://github.com/RonkyTang/qiguang.git
cd qiguang
open 栖光-实景住宅.html
```

소스 빌드:

```sh
node test.cjs
node build.cjs
node serve.cjs --open
```

Docker와 중국어 음성 인식:

```sh
docker compose up -d --build --wait
```

`http://127.0.0.1:8756/`을 열어 주세요. Docker 최초 빌드 시 고정된 SenseVoice INT8 모델을 다운로드하고 SHA-256을 확인합니다. 음성 인식 서비스는 컨테이너 안에서 계속 실행됩니다.

## Français

### Présentation

Qiguang est un simulateur de maison intelligente en 3D et interactif. Il réunit une scène que l’on peut faire pivoter, les lumières et les rideaux, la météo et le cycle jour/nuit, les commandes vocales locales, les activités de l’habitant et les interactions avec le chat 灿灿.

La version publique contient le plan de démonstration, les modèles 3D, les animations et les interactions. Les appareils sont simulés localement et aucun appareil réel n’est commandé par défaut.

### Lancer le projet

```sh
git clone https://github.com/RonkyTang/qiguang.git
cd qiguang
open 栖光-实景住宅.html
```

Pour reconstruire depuis les sources :

```sh
node test.cjs
node build.cjs
node serve.cjs --open
```

Pour Docker et la reconnaissance vocale chinoise :

```sh
docker compose up -d --build --wait
```

Ouvrez `http://127.0.0.1:8756/`. La première construction Docker télécharge et vérifie le modèle SenseVoice INT8 fixé par version. Le service de reconnaissance reste actif dans son conteneur.

## 贡献 / Contributing

欢迎提交渲染、交互、语音适配、测试和文档改进。新增模型、图片、字体、音效或第三方代码时，请在提交中注明来源、版本和许可证。请不要提交密钥、绝对路径、录音、调试缓存或未授权的第三方模型。

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for contribution guidelines.
