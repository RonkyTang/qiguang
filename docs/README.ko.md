<div align="center">

# 栖光 · Qiguang

**빛과 그림자 사이에 머물며, 집이 숨 쉬고 응답하고 온기를 품는 곳.**
*Where light settles, and home comes alive.*

실감 나는 WebGL 2 3D 주택, 10개 조명 회로와 3개 커튼, 실시간 날씨·낮밤 변화, **DeepSeek / OpenAI 호환 LLM 제어**, 로컬 **SenseVoice INT8** 음성 인식과 **5개 언어 고속 스트리밍 음성 출력(중 / 영 / 일 / 한 / 불)**, 자율적으로 생활하는 거주자, 그리고 고양이 「灿灿」을 하나의 브라우저 화면에 담았습니다.

[![License](https://img.shields.io/badge/License-Apache_2.0-7c6cf0?style=flat-square)](../LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Full_Featured-2496ed?style=flat-square&logo=docker&logoColor=white)](#원클릭-실행-전체-기능-docker-버전)
[![WebGL 2](https://img.shields.io/badge/Render-WebGL_2-967afa?style=flat-square)](#핵심-기능)
[![ASR](https://img.shields.io/badge/ASR-SenseVoice_INT8-58b89a?style=flat-square)](#음성-명령-및-5개-언어-스트리밍-음성-출력)
[![TTS](https://img.shields.io/badge/TTS-5_Languages_VITS-e08a58?style=flat-square)](#음성-명령-및-5개-언어-스트리밍-음성-출력)

[简体中文](../README.md) · [English](README.en.md) · [日本語](README.ja.md) · **한국어** · [Français](README.fr.md)

<br>

![栖光 3D 주택 개요](screenshots/overview.jpg)

</div>

> **안내**: 본 프로젝트는 로컬 스마트홈 시뮬레이터이며 실제 가전 기기를 제어하지 않습니다. 모든 기기 상태, 거주자 일상, 고양이 행동은 로컬에서 시뮬레이션됩니다. 공개된 3D 에셋은 작성자의 창작물이며 실제 사용자의 사진·영상·녹음 파일은 포함되어 있지 않습니다.

---

## 「栖光(Qiguang)」에 담긴 이야기

- **栖(서)**: 새가 둥지에 내려앉듯 편안히 쉬고 머무는 삶. 아침저녁으로 커튼이 열리고 닫히며, 고양이 **灿灿(찬찬)**이 소파와 침대, TV 장식장 위에서 낮잠을 자고, 다정한 음성 동반자 **Miya(小栖)**가 곁에서 귀 기울입니다.
- **光(광)**: 발코니를 넘어 스며드는 실시간 자연광이자 집 안 10개 조명이 만들어 내는 따뜻한 불빛. 기술은 빛 뒤편으로 물러나고, 필요할 때만 알맞은 온도로 응답하는 지능을 뜻합니다.

> 아침 해가 떠오르면 바깥의 실시간 햇살이 가장 먼저 발코니 바닥에 내려앉습니다. 커튼이 부드럽게 열리고, 찬찬은 침대에서 사뿐히 뛰어내려 햇볕이 드는 소파 위로 올라가 몸을 웅크립니다. 해 질 녘 비가 내리기 시작해도 차가운 메뉴를 뒤질 필요가 없습니다. 오랜 친구에게 말을 걸듯 “Hi Miya”(또는 “你好, 小栖”)라고 부르면 거실 펜던트 등이 따뜻하게 켜지고 《창가의 밤빛》이 잔잔히 흐릅니다. 집 안의 거주자는 엄마 방에 들어가기 전에 조심스레 노크를 하고, 찬찬과 놀아 달라고 하면 하던 일을 멈추고 거실로 돌아와 하이파이브를 건넵니다.
>
> **栖光은 살아 숨 쉬는 집——빛과 그림자 사이에 머물며, 집이 숨 쉬고 응답하고 온기를 품는 공간입니다.**

---

## 원클릭 실행 (전체 기능 Docker 버전)

로컬 음성 인식 및 5개 언어 로컬 음성 합성을 포함한 **모든 기능을 별도 설정 없이 바로 사용할 수 있도록 Docker 실행 방식만 지원**합니다. WebGL 2 3D 공간, 조명·커튼 애니메이션, 거주자 및 고양이 상호작용, 날씨 연동, **DeepSeek / OpenAI 호환 LLM 명령(SQLite 영속 저장)**, 상주 예열되는 **SenseVoice INT8** 음성 인식, 그리고 **한국어 / 중국어 / 영어 / 일본어 / 프랑스어**를 지원하는 **고속 로컬 VITS 신경망 스트리밍 음성 출력**이 함께 실행됩니다.

### 사전 요구 사항

[Docker Desktop](https://www.docker.com/products/docker-desktop/) (macOS / Windows) 또는 Docker Engine + Compose v2 (Linux)만 설치하면 됩니다. Node.js 등 추가 설치는 필요하지 않습니다.

### 실행 방법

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

> Windows에서는 파일 탐색기에서 `start.bat`을 더블 클릭하여 바로 실행할 수도 있습니다.

스크립트가 Docker 환경을 확인한 뒤 `web`(프런트엔드 게이트웨이 + SQLite + SSE 모델 프록시), `asr`(SenseVoice INT8 음성 인식), `tts`(5개 언어 고속 VITS 음성 합성) 3개 컨테이너를 빌드·실행하고, 헬스체크가 완료되면 브라우저에서 **[http://127.0.0.1:8756/](http://127.0.0.1:8756/)** 을 자동으로 엽니다.

<details>
<summary>관리 명령어 및 커스텀 모델 미러 설정</summary>

| 작업 | macOS / Linux | Windows |
| --- | --- | --- |
| 실행 후 브라우저 열기 | `./start.sh` | `start.bat` |
| 브라우저를 열지 않고 실행 | `./start.sh --no-open` | `start.bat --no-open` |
| 컨테이너 상태 확인 | `./start.sh status` | `start.bat status` |
| 실시간 로그 보기 | `./start.sh logs` | `start.bat logs` |
| 서비스 재시작 | `./start.sh restart` | `start.bat restart` |
| 중지 및 컨테이너 정리 | `./start.sh stop` | `start.bat stop` |

- **최초 빌드**: 다국어 SenseVoice INT8 음성 인식 모델과 5개 언어 22.05 kHz 신경망 음성 합성 모델(중 / 영 / 일 / 한 / 불, 총 약 **580 MB**, 자동 미러 폴백 지원)을 다운로드하고 **SHA-256 무결성 검증**을 수행합니다. 이후에는 Docker 레이어 캐시가 사용되어 몇 초 만에 시작됩니다.
- **커스텀 미러 사용**:
  ```sh
  ./start.sh --mirror "https://your-mirror.example/model.int8.onnx"
  ```
  또는 `SENSEVOICE_MODEL_URL` 환경 변수를 지정하세요(고정 버전의 SHA-256과 일치해야 함).
- **보안 설계**: `asr`과 `tts` 컨테이너는 내부 격리 네트워크(`internal: true`)에서 시작 시 전 언어 예열 및 상주 CPU 추론을 수행하며 외부 포트를 열지 않습니다. 3개 컨테이너 모두 읽기 전용 파일시스템으로 실행되며(SQLite 설정은 `qiguang-data` 영속 볼륨에 보관), `web`은 `127.0.0.1:8756`에만 바인딩됩니다.

</details>

---

## 핵심 기능

### 1. 전체 화면 3D 주택과 실시간 반사

- **자유로운 시점 제어**: 드래그/터치 회전, 휠/핀치 확대·축소, `Shift + 드래그` 이동, 자동 회전, 더블 클릭 초기화 및 키보드 조작 지원.
- **다양한 시점**: 단면 절개 전체 조감도, **8개 실내 1인칭 시점**(현관, 주방, 거실/식당, 발코니, 식사 공간, 욕실, 작은방, 안방) 및 클릭으로 이동하는 **2D 평면도**.
- **실시간 반사 및 날씨·낮밤 동기화**: 실내 바닥·거울 반사를 지원하며, 도시 위치 기반으로 일출·일몰, 구름, 비/눈 및 실내 자연 채광이 자동 연동됩니다.

![전체 화면 3D 뷰](screenshots/immersive.jpg)

### 2. 10개 조명, 3개 커튼 및 가전 제어

- **세밀한 조명 제어**: 10개 조명(거실/안방 간접등, 거실 펜던트, 방별 천장등, 주방/욕실/현관 매입등, 화장대 거울등, 발코니등)을 개별·방별·전체로 조절할 수 있습니다.
- **물리 커튼 애니메이션**: 거실, 안방, 작은방의 리넨 커튼이 자연광 감쇠와 함께 부드럽게 개폐됩니다.
- **완벽한 시뮬레이션 도구**: 거실 에어컨(16–30°C), 로컬 합성 배경 음악, 집주인/손님 권한 전환, 장애 시뮬레이션, 자동 데모, 실행 기록 스냅샷 되돌아보기 및 JSON 내보내기 지원.

![기기 제어 패널](screenshots/controls.png)

![방별 커튼 제어](screenshots/curtains.jpg)

### 3. 자율 생활 거주자와 고양이 「灿灿」

- **직접 걸어가 조작하는 거주자**: 기본 「인물 실행」 모드에서는 조명이나 커튼 명령을 받으면 거주자가 장애물을 피해 벽면 스위치나 창가로 직접 걸어가 조작합니다. 어머니 방(작은방)에 들어가기 전에는 꼭 문을 두드리고 응답을 기다립니다.
- **10가지 자율 일상**: 물 마시기, 취침, 소파 낮잠, TV 시청, 청소, 灿灿과 놀기, 컴퓨터 사용, 식사, 빨래, 거울 정리 등을 시간대에 맞춰 스스로 수행합니다.
- **고양이 「灿灿」과 협동 이스터에그**: 허용된 공간을 산책하거나 전력 질주·점프하고, 낮잠·배 보이기·털실 공놀이를 하며 좁은 통로에서는 길을 비켜 줍니다. 클릭하면 쓰다듬기·하이파이브·고양이 낚싯대 상호작용이 가능하며, 전체 조명/커튼 조작 시 거주자와의 협동 이스터에그가 발동됩니다.

![거주자와 고양이 상호작용](screenshots/interaction.jpg)

---

### 4. 자연어 LLM 명령 및 SQLite 영속화

- 오른쪽 상단 설정을 눌러 넓은 사이드 패널의 「모델 설정」 페이지에서 **DeepSeek**(예: `https://api.deepseek.com`, `thinking: { type: "disabled" }` 자동 전송으로 사고 모드 비활성화) 또는 임의의 **OpenAI 호환 Chat Completions API**의 Base URL, API 키, 모델 이름을 입력하고 원클릭 연결 테스트를 할 수 있습니다.
- 거주자 환경설정, 음성 출력 설정, 모델 설정은 모두 `web` 컨테이너의 SQLite 데이터베이스(`/app/data/qiguang.sqlite`, `qiguang-data` 영속 볼륨)에 저장되어 재시작 및 이미지 업데이트 후에도 유지됩니다.
- 모든 모델 요청은 서버 측 프록시를 통해 SSE 스트리밍으로 전달되므로 브라우저 CORS 설정이 필요 없으며 API 키도 프런트엔드로 노출되지 않습니다. 모델 출력은 알려진 시뮬레이션 기기 작업으로 제한되고 기존 권한 및 상태 검증을 거칩니다.

### 5. 어시스턴트 「小栖 / Miya」, 음성 호출 및 5개 언어 고속 스트리밍 음성 출력

- **어시스턴트 이름·핸즈프리 음성 호출·연속 대화**: 중국어 이름은 **小栖**, 한국어·영어 등 비중국어 환경에서는 **Miya**로 응답합니다. 오프라인 음성 호출이 기본 활성화되어 있으며, 중국어는 **`你好 小栖`** 또는 **`嗨 小栖`**, 기타 언어는 **`Hi Miya`**로 호출할 수 있습니다. 되묻기 질문 후에는 마이크가 자동으로 이어서 열려 연속 대화가 가능합니다.
- **자연스러운 5개 언어 스트리밍 합성**: LLM 응답은 SSE로 스트리밍 수신되어 자연스러운 문절 단위로 분할·병렬 사전 합성되며, 첫 문절이 준비되는 즉시 Web Audio로 끊김 없이 재생됩니다(약 100–200 ms 초저지연).
- 로컬 `tts` 컨테이너는 22.05 kHz 고품질 신경망 음성 모델을 내장해 **중국어(Matcha-TTS + Vocos)·영어(Piper Amy)·일본어(Piper-Plus Miko + OpenJTalk 억양)·한국어(Mimic3 KSS)·프랑스어(Piper Siwis)**를 자동 감지하고 오프라인 CPU 추론으로 발화합니다.
- 완성도 높은 음성 UX: **오브 클릭 또는 `Esc` 즉시 중단(Barge-in)**, 발화 중 **배경 음악 자동 볼륨 감쇠(Audio Ducking)**, **오브 음파 연동 애니메이션 및 호출 대기 링**, 설정 패널의 호출/출력 토글·5개 언어 미리 듣기·속도/볼륨 슬라이더를 제공합니다.

## 음성 명령 및 5개 언어 스트리밍 음성 출력

우측 하단의 **빛나는 오브**를 클릭해 말하면 발화 종료 후 자동 전송되며, 옆의 키보드 버튼으로 한국어·중국어·영어·일본어·프랑스어 텍스트 입력 및 기록 확인도 가능합니다.

| 상황 | 중국어 명령 예시 | 의미 |
| --- | --- | --- |
| **되묻기 및 보완** | `把灯打开` → `次卧` / `打开窗帘` → `主卧` | 불 켜줘 → 작은방 / 커튼 열어줘 → 안방 |
| **지시어 및 미세 조절** | `主卧顶灯调到50%` → `再暗一点` → `关掉它` | 안방 천장등 50% → 조금 더 어둡게 → 꺼줘 |
| **개별 및 전체 조명** | `打开客厅吊灯` · `客餐厅灯带调到40%` · `关闭所有灯` | 거실 펜던트 켜기 · 간접등 40% · 모든 불 끄기 |
| **커튼 제어** | `拉上客厅窗帘` · `关闭主卧窗帘` · `打开所有窗帘` | 거실 커튼 닫기 · 안방 커튼 닫기 · 모든 커튼 열기 |
| **에어컨 및 음악** | `把空调调到二十六度` · `播放轻音乐` · `暂停音乐` | 에어컨 26°C · 음악 재생 · 일시 정지 |
| **상태 조회 및 거부** | `看看哪些灯亮着` · `查看窗帘状态` · `别关客厅灯` · `取消` | 켜진 등 확인 · 커튼 상태 확인 · 부정문 차단 · 취소 |

---

## 개발자 참고

<details>
<summary>디렉터리 구조 및 소스 빌드 / 테스트 안내</summary>

```text
qiguang/
├── start.sh / start.bat       # Docker 원클릭 실행 스크립트
├── compose.yaml / Dockerfile  # 컨테이너 구성 및 Web 게이트웨이 이미지
├── src/                       # 프런트엔드 소스 (npm 의존성 없음)
│   ├── shell.html             # HTML 셸 및 CSP
│   ├── app/                   # 규칙 엔진, 상태 머신, 앱 컨트롤러, 어시스턴트, 날씨
│   ├── scene/                 # WebGL 2 렌더링, 광학/오디오, 커튼, 평면도
│   ├── resident/              # 거주자 모델, 내비게이션, 작업 큐, 일상, 추적 카메라
│   ├── cat/                   # 灿灿 모델, 거리장 보행, 생활 AI, 오디오 합성
│   ├── speech/                # 음성 컨트롤러, ASR 어댑터, 음성 호출(wake.js) 및 스트리밍 TTS(tts.js)
│   └── styles/                # 스타일시트
├── assets/                    # 압축 3D 메시(model.gz), 아이콘 스프라이트, 텍스처
├── baker/                     # 오프라인 C++17 지오메트리/라이트맵 베이커
├── server/                    # Web / SQLite / SSE 모델 프록시 / 음성 게이트웨이
├── scripts/                   # 단일 HTML 번들러(build.cjs)
├── dist/                      # 빌드 결과물(栖光-实景住宅.html)
├── voice/                     # SenseVoice ASR(sensevoice/), 5개 언어 VITS TTS(tts/), OpenCC, 라우트
├── tests/                     # 16개 유닛 테스트 + browser/ E2E 테스트
└── docs/                      # 다국어 README 및 스크린샷
```

Node.js 18+ 환경에서 별도 설치 없이 실행할 수 있습니다:

```sh
npm test            # 16개 전체 유닛 테스트 실행
npm run build       # dist/栖光-实景住宅.html 다시 빌드
./start.sh          # Docker 재빌드 및 전체 기능 검증
```

</details>

---

## 개인정보, 라이선스 및 서드파티

- **개인정보**: 음성 인식은 로컬 Docker 컨테이너 메모리에서만 처리되며 외부 전송이나 녹음 저장을 하지 않습니다. 온라인 날씨 조회 시에만 [Open-Meteo](https://open-meteo.com/) 및 [BigDataCloud](https://www.bigdatacloud.com/)에 소수점 둘째 자리로 반올림된 좌표를 전송합니다.
- **라이선스**: 메인 프로젝트는 **Apache License 2.0** ([`LICENSE`](../LICENSE))을 따릅니다. SenseVoice, sherpa-onnx, OpenCC, Vosk 및 아이콘은 각 디렉터리의 라이선스와 [`LICENSE-icons.txt`](../LICENSE-icons.txt)의 적용을 받습니다.
- **기여 안내**: [`CONTRIBUTING.md`](../CONTRIBUTING.md)를 참고해 주세요.
