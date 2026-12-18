<div align="center">

# Qiguang · 栖光

**An interactive, voice-controlled 3D smart-home simulator that feels alive**

Combine a rotatable WebGL 2 apartment, 10 dimmable lighting circuits, 3 animated curtains, live outdoor weather & daylight, a local **SenseVoice INT8** Chinese voice assistant, an autonomous 3D resident, and a longhair cat companion (**Cancan**) in a single browser viewport.

[![License](https://img.shields.io/badge/License-Apache_2.0-7c6cf0?style=flat-square)](../LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Full_Featured-2496ed?style=flat-square&logo=docker&logoColor=white)](#one-click-start-full-featured-docker)
[![WebGL 2](https://img.shields.io/badge/Render-WebGL_2-967afa?style=flat-square)](#core-experience)
[![ASR](https://img.shields.io/badge/Voice-SenseVoice_INT8_Local-58b89a?style=flat-square)](#voice-command-examples)

[简体中文](../README.md) · **English** · [日本語](README.ja.md) · [한국어](README.ko.md) · [Français](README.fr.md)

<br>

![Qiguang 3D Home Overview](screenshots/overview.jpg)

</div>

> **Note**: Qiguang is a local smart-home simulator and does not control real hardware by default. Device states, resident routines, and cat behavior are simulated locally. All scene assets are original works created by the project author and do not contain real user recordings, photos, videos, or architectural survey data.

---

## One-Click Start (Full-Featured Docker)

Qiguang uses **Docker as its sole launch method** so every feature works out of the box: full WebGL 2 3D rendering, animated lighting & curtains, autonomous resident & cat interactions, outdoor weather sync, and a warm, resident **SenseVoice INT8** local Mandarin speech recognition service (no cloud API, audio never uploaded or saved).

### Prerequisites

Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) (macOS / Windows) or Docker Engine + Compose v2 (Linux). No Node.js or other host dependencies are required.

### Launch

**macOS / Linux:**

```sh
git clone https://github.com/RonkyTang/qiguang.git
cd qiguang
./start.sh
```

**Windows:**

```bat
git clone https://github.com/RonkyTang/qiguang.git
cd qiguang
start.bat
```

> On Windows, you can also double-click `start.bat` directly in File Explorer.

The script checks your Docker environment, builds and starts both `web` (frontend gateway) and `asr` (SenseVoice INT8 container), waits until both pass health checks, and opens **[http://127.0.0.1:8756/](http://127.0.0.1:8756/)** automatically.

<details>
<summary>Management commands & custom model mirror</summary>

| Action | macOS / Linux | Windows |
| --- | --- | --- |
| Start & open browser | `./start.sh` | `start.bat` |
| Start without opening browser | `./start.sh --no-open` | `start.bat --no-open` |
| Check container health | `./start.sh status` | `start.bat status` |
| Follow live logs | `./start.sh logs` | `start.bat logs` |
| Restart services | `./start.sh restart` | `start.bat restart` |
| Stop & clean up | `./start.sh stop` | `start.bat stop` |

- **First build**: Downloads and SHA-256 verifies the pinned ~229 MB SenseVoice INT8 model from Hugging Face, then caches it in Docker layers so subsequent starts take seconds.
- **Custom model mirror**:
  ```sh
  ./start.sh --mirror "https://your-mirror.example/model.int8.onnx"
  ```
  or set `SENSEVOICE_MODEL_URL="..."` (the file must match the pinned SHA-256 digest).
- **Security & inference**: `asr` runs warm CPU inference on an internal Docker network (`internal: true`, no exposed host ports). Both containers run with read-only filesystems and dropped Linux capabilities. `web` binds strictly to `127.0.0.1:8756` (both `http://127.0.0.1:8756/` and `http://localhost:8756/` are accepted for microphone access).

</details>

---

## Core Experience

### 1. Full-Screen Rotatable 3D Home

- **Fluid navigation**: Orbit by dragging/touching, zoom with wheel/pinch, pan with `Shift + drag`, auto-orbit, double-click to recenter, or control with keyboard arrows and `Home`.
- **Multiple perspectives**: Orthographic cutaway overview (dynamic wall sections + toggleable ceilings/fixtures), **8 first-person interior rooms** (foyer, kitchen, living/dining, balcony, dining corner, bathroom, second bedroom, main bedroom), and an interactive **2D floor plan**.
- **Real-time reflections & outdoor weather**: Floor and mirror reflections indoors; automatic city lookup/search drives outdoor sky, clouds, rain/snow, and natural daylight from local sunrise/sunset, with a manual day/night preview toggle.

![Immersive Full-Screen 3D View](screenshots/immersive.jpg)

### 2. 10 Lighting Circuits, 3 Curtains & Appliances

- **Per-fixture lighting**: Individually dim 10 lighting channels (living/dining cove, living pendant, main bedroom cove & ceiling light, second bedroom light, kitchen/bathroom/foyer downlights, vanity mirror light, balcony light), control by room, or toggle all lights at once.
- **Physically animated curtains**: Double-leaf linen drapes across the living room, main bedroom, and second bedroom with spring motion, woven shaders, and real-time daylight attenuation.
- **Complete simulator controls**: Living room A/C (16–30°C), procedurally synthesized electric-piano loop, Owner / Guest permission roles, fault simulation, standalone guided tour, and read-only snapshot replay & JSON export.

![Instant Device Controls](screenshots/controls.png)

![Multi-Room Curtain Controls](screenshots/curtains.jpg)

### 3. Autonomous 3D Resident & Cancan the Cat

- **Physical execution**: In the default **Actor** mode, the resident puts down whatever they are doing, navigates around real mesh obstacles to wall switches or window rails, and operates them physically—even knocking and waiting for Mom's reply before entering the second bedroom.
- **10 daily routines**: Autonomously drinks water, sleeps, naps on the sofa, watches TV, cleans, plays with Cancan, uses the computer, eats, does laundry, and grooms in the mirror. Click **Find Me** (`找我`) for smooth collision-aware camera tracking, or customize walking speed, pace, sound effects, or switch to **Instant** mode in Settings.
- **Cancan the Cat & Easter eggs**: Cancan explores allowed rooms, sprints with ballistic hops, naps, rolls belly-up, bats a yarn ball, and yields in narrow passages. Click Cancan for close-up play (pet, high-five, cat wand with synthesized purrs and meows). Whole-home light or curtain commands trigger synchronized human–cat Easter egg routines.

![Resident and Cancan Interaction](screenshots/interaction.jpg)

---

### 4. Natural-language model commands and settings

- The top-right settings open a wide drawer with a dedicated model configuration page. Enter an OpenAI-compatible Chat Completions Base URL, API key, and model name, then test the connection.
- Configuration is stored only in this browser. Local model endpoints are supported; the local service must allow browser CORS requests.
- Final speech transcripts and typed commands share the same multilingual model interpretation path, including compound requests. Model output is restricted to known simulated-device actions and still passes through existing permissions and state handling. No device changes occur when configuration is missing or parsing/connection fails.

### 5. SQLite configuration persistence

- Resident preferences and model settings are stored in the web container’s SQLite database; browser `localStorage` is not the primary store.
- Docker Compose keeps `/app/data/qiguang.sqlite` in the `qiguang-data` persistent volume, so settings survive restarts and image updates.
- Model requests explicitly disable reasoning with `reasoning_effort: "none"`; the prompt also requires only restricted JSON without a chain of thought.

## Voice Command Examples

Click the glowing **orb** at the bottom right to speak a Mandarin command (auto-sends on pause), or click the keyboard button beside it to type commands, inspect logs, or arm fault simulation.

| Category | Example Mandarin Commands | Meaning |
| --- | --- | --- |
| **Clarification** | `把灯打开` → `次卧` / `打开窗帘` → `主卧` | Turn on the light → Second bedroom / Open curtains → Main bedroom |
| **Coreference & dimming** | `主卧顶灯调到50%` → `再暗一点` → `关掉它` | Set main bedroom light to 50% → Dimmer → Turn it off |
| **Single & whole-home** | `打开客厅吊灯` · `客餐厅灯带调到40%` · `关闭所有灯` | Turn on living pendant · Set cove to 40% · Turn off all lights |
| **Curtains** | `拉上客厅窗帘` · `关闭主卧窗帘` · `打开所有窗帘` | Close living curtains · Close main bedroom curtains · Open all curtains |
| **A/C & music** | `把空调调到二十六度` · `播放轻音乐` · `暂停音乐` | Set A/C to 26°C · Play music · Pause music |
| **Read-only & guardrails** | `看看哪些灯亮着` · `查看窗帘状态` · `别关客厅灯` · `取消` | Check lit lights · Check curtains · Negation rejected · Cancel |

---

## Developer Reference

<details>
<summary>Project layout, building from source & testing (for contributors)</summary>

### Directory Layout

```text
qiguang/
├── start.sh / start.bat       # One-click full-featured Docker launchers
├── compose.yaml / Dockerfile  # Multi-container Compose setup & web gateway image
├── src/                       # Zero-dependency frontend source
│   ├── shell.html             # HTML shell & strict CSP
│   ├── app/                   # Rule engine, state machine, app controller, assistant, weather
│   ├── scene/                 # WebGL 2 orbit renderer, optics/audio, curtains, floor plan
│   ├── resident/              # Human sculpt/rig, mesh navigation, task queue, routines, tracking
│   ├── cat/                   # Cancan mesh/renderer, distance-field gait, life AI, audio
│   ├── speech/                # Speech controller & ASR adapters
│   └── styles/                # Stylesheets
├── assets/                    # Compressed 3D mesh (model.gz), SVG icon sprite & textures
├── baker/                     # Offline C++17 geometry & lightmap baking toolchain
├── server/                    # Loopback Web / ASR gateway (serve.cjs)
├── scripts/                   # Single-file HTML bundler (build.cjs)
├── dist/                      # Built single-file bundle (栖光-实景住宅.html)
├── voice/                     # SenseVoice INT8 service, OpenCC conversion & ASR route
├── tests/                     # 14 zero-dependency unit suites + browser/ E2E tests
└── docs/                      # Localized READMEs & public screenshots
```

### Build & Test

Requires Node.js 18+ (no `npm install` needed):

```sh
npm test            # Run all 14 unit test suites (1,200+ deterministic engine checks & more)
npm run build       # Rebuild dist/栖光-实景住宅.html
./start.sh          # Rebuild & start Docker to verify the full-featured stack
```

If Playwright and Chromium are installed, you can also run the browser suites in `tests/browser/`. After editing `baker/scene.h` or `baker/ray.cpp`, re-bake the mesh with a C++17 compiler (see [`baker/bake.py`](../baker/bake.py)). Engineering invariants and agent memory are documented in [`agent.md`](../agent.md).

</details>

---

## Privacy, License & Third-Party Components

- **Privacy**: Speech recognition runs strictly in local Docker container memory; audio is never uploaded or written to disk. When online, weather lookup queries [Open-Meteo](https://open-meteo.com/) and [BigDataCloud](https://www.bigdatacloud.com/) using coordinates rounded to two decimal places.
- **License**: Licensed under **Apache License 2.0** (see [`LICENSE`](../LICENSE)). Third-party components including SenseVoice, sherpa-onnx, OpenCC, Vosk, and icons remain subject to their respective licenses stored in their directories and [`LICENSE-icons.txt`](../LICENSE-icons.txt).
- **Contributing**: Improvements to rendering, interaction, voice, tests, and docs are welcome—see [`CONTRIBUTING.md`](../CONTRIBUTING.md).
