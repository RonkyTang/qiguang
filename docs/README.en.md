<div align="center">

# Qiguang · 栖光

**Where light settles, and home comes alive.**
*栖居光影之间，让家有呼吸、有回应、有温度。*

Combine a rotatable WebGL 2 apartment, 10 dimmable lighting circuits, 3 animated curtains, live outdoor weather & daylight, **DeepSeek / OpenAI-compatible LLM control**, local speech recognition, **fast 5-language streaming neural TTS (ZH / EN / JA / KO / FR)**, an autonomous 3D resident, and a longhair cat companion (**Cancan**) in a single browser viewport.

[![License](https://img.shields.io/badge/License-Apache_2.0-7c6cf0?style=flat-square)](../LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Full_Featured-2496ed?style=flat-square&logo=docker&logoColor=white)](#one-click-start-full-featured-docker)
[![WebGL 2](https://img.shields.io/badge/Render-WebGL_2-967afa?style=flat-square)](#core-experience)
[![ASR](https://img.shields.io/badge/ASR-SenseVoice_INT8-58b89a?style=flat-square)](#voice-commands--5-language-streaming-tts)
[![TTS](https://img.shields.io/badge/TTS-5_Languages_VITS-e08a58?style=flat-square)](#voice-commands--5-language-streaming-tts)

[简体中文](../README.md) · **English** · [日本語](README.ja.md) · [한국어](README.ko.md) · [Français](README.fr.md)

<br>

![Qiguang 3D Home Overview](screenshots/overview.jpg)

</div>

> **Note**: Qiguang is a local smart-home simulator and does not control real hardware by default. Device states, resident routines, and cat behavior are simulated locally. All scene assets are original works created by the project author and do not contain real user recordings, photos, videos, or architectural survey data.

---

## The Story Behind "Qiguang (栖光)"

- **Qi (栖)** means to roost, rest, and dwell in peace—a living home where curtains open with the dawn, a longhair cat named **Cancan** naps on the sofa, beds, or TV stand, and a gentle voice companion **Miya (小栖)** listens at your pace.
- **Guang (光)** is both the live daylight streaming across the balcony and the warm glow of ten lighting circuits—a quiet kind of intelligence that steps behind the light and answers only when needed.

> At sunrise, real outdoor light touches the balcony floor first. The sheer curtains glide open, and Cancan hops down from the quilt to curl up in a patch of sunlight on the sofa. When dusk brings a touch of rain, there are no cold menus to hunt through—just call out *"Hi Miya"* (or *"你好，小栖"*) like speaking to an old friend. The living room pendant warms the air, *"Night by the Window"* begins to play, the resident politely knocks before entering Mom's room, and pauses their routine to come play with Cancan when you ask.
>
> **Qiguang is a home that breathes—where light settles, and home comes alive.**

---

## One-Click Start (Full-Featured Docker)

Qiguang uses **Docker as its sole launch method** so every feature works out of the box: full WebGL 2 3D rendering, animated lighting & curtains, autonomous resident & cat interactions, outdoor weather sync, **DeepSeek / OpenAI-compatible LLM control (persisted in local SQLite)**, warm **SenseVoice INT8** speech recognition, and **fast local 5-language VITS neural TTS (Chinese, English, Japanese, Korean, French)** with streaming playback.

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

The script checks your Docker environment, builds and starts `web` (frontend gateway + SQLite store + SSE LLM proxy), `asr` (SenseVoice INT8), and `tts` (5-language VITS neural synthesis), waits until all three pass health checks, and opens **[http://127.0.0.1:8756/](http://127.0.0.1:8756/)** automatically.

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

- **First build**: Downloads and SHA-256 verifies the pinned multilingual SenseVoice ASR model and 5-language 22.05 kHz neural TTS models (ZH/EN/JA/KO/FR, ~580 MB total with automatic mirror fallback), then caches them in Docker layers so subsequent starts take seconds.
- **Custom model mirror**:
  ```sh
  ./start.sh --mirror "https://your-mirror.example/model.int8.onnx"
  ```
  or set `SENSEVOICE_MODEL_URL="..."` (the file must match the pinned SHA-256 digest).
- **Security & inference**: `asr` and `tts` run pre-warmed CPU inference on an internal Docker network (`internal: true`, no exposed host ports). All three containers use read-only filesystems (SQLite config lives in the `qiguang-data` named volume). `web` binds strictly to `127.0.0.1:8756`.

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

### 4. Natural-Language LLM Control & SQLite Persistence

- Open the right-side Settings drawer → **Model Config** to configure **DeepSeek** (e.g. `https://api.deepseek.com`, automatically sends `thinking: { type: "disabled" }` to disable thinking mode) or any **OpenAI-compatible Chat Completions API**, and test connectivity in one click.
- Resident preferences, TTS playback settings, and LLM config are stored in the `web` container's SQLite database (`/app/data/qiguang.sqlite` on the `qiguang-data` persistent volume), surviving container restarts and image upgrades.
- All LLM requests are proxied server-side over SSE (no browser CORS setup required; API keys are never returned to the browser). Model output is strictly bounded to known simulated-device actions and passes through existing permission and state guardrails.

### 5. Assistant "小栖 / Miya", Wake Word & Fast 5-Language Streaming TTS

- **Identity, hands-free wake word & continuous follow-ups**: The assistant is named **小栖** in Chinese and **Miya** in English and all non-Chinese languages. Offline **Wake Word** is enabled by default: say **`你好 小栖`** or **`嗨 小栖`** (Chinese), or **`Hi Miya`** (other languages) — either standalone to trigger listening, or in one breath with a command. When the assistant asks a clarifying question, the mic automatically stays open for continuous multi-turn dialogue.
- **Natural 5-language streaming synthesis**: LLM replies stream over SSE, split incrementally on natural clause boundaries, prefetch in parallel, and play gaplessly via Web Audio with ~100–200 ms time-to-first-audio.
- The local `tts` container bundles 22.05 kHz studio-quality neural voices and automatically routes **Chinese (Matcha-TTS + Vocos), English (Piper Amy), Japanese (Piper-Plus Miko + OpenJTalk pitch-accent prosody), Korean (Mimic3 KSS), and French (Piper Siwis)** purely on local CPU.
- Polished voice UX: **instant barge-in** (click the orb or press `Esc`), **automatic music ducking** while speaking, **live orb audio visualization & standby wake ring**, plus Settings toggles for wake word, TTS, one-click 5-language preview, speed, and volume.

## Voice Commands & 5-Language Streaming TTS

- **LLM & SQLite settings**: Open the right-side Settings drawer → **Model Config** to connect **DeepSeek** (automatically sends `thinking: { type: "disabled" }` to disable thinking mode) or any **OpenAI-compatible Chat Completions API**. Settings and preferences persist in local SQLite, and requests are proxied server-side (no browser CORS setup, API keys never returned to the browser).
- **Fast 5-language streaming neural TTS & wake word**: Say **`你好 小栖`** / **`嗨 小栖`** (Chinese) or **`Hi Miya`** (other languages) to wake the assistant hands-free, with automatic continuous listening during follow-up questions. Replies stream over SSE, split on natural clause boundaries, prefetch in parallel, and play gaplessly via Web Audio across **Chinese (Matcha-TTS + Vocos), English (Piper Amy), Japanese (Piper-Plus Miko), Korean (Mimic3 KSS), and French (Piper Siwis)**, with **instant barge-in**, **automatic music ducking**, **live orb visualization**, and **one-click 5-language preview**.

Click the glowing **orb** at the bottom right to speak, or click the keyboard button beside it to type commands in Chinese, English, Japanese, Korean, or French.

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
│   ├── speech/                # Speech controller, ASR adapters, wake-word listener (wake.js) & streaming TTS (tts.js)
│   └── styles/                # Stylesheets
├── assets/                    # Compressed 3D mesh (model.gz), SVG icon sprite & textures
├── baker/                     # Offline C++17 geometry & lightmap baking toolchain
├── server/                    # Loopback Web / SQLite / SSE LLM proxy / voice gateway
├── scripts/                   # Single-file HTML bundler (build.cjs)
├── dist/                      # Built single-file bundle (栖光-实景住宅.html)
├── voice/                     # SenseVoice ASR (sensevoice/), 5-language VITS TTS (tts/), OpenCC & routes
├── tests/                     # 16 zero-dependency unit suites + browser/ E2E tests
└── docs/                      # Localized READMEs & public screenshots
```

### Build & Test

Requires Node.js 18+ (no `npm install` needed):

```sh
npm test            # Run all 16 unit test suites (1,200+ deterministic engine checks, LLM proxy & TTS)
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
