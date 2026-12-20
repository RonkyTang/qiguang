<div align="center">

# 栖光 · Qiguang

**回転できて、話しかけられて、暮らしが息づく 3D スマートホームシミュレーター**

リアルな 3D 住宅、10 系統の照明と 3 箇所のカーテン、屋外の天気・昼夜、**DeepSeek / OpenAI 互換 LLM 制御**、ローカル **SenseVoice INT8** 音声認識と**5 言語高速ストリーミング音声読み上げ（中 / 英 / 日 / 韓 / 仏）**、自律的に生活する住人、そして猫の「灿灿」をひとつのブラウザー画面にまとめました。

[![License](https://img.shields.io/badge/License-Apache_2.0-7c6cf0?style=flat-square)](../LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Full_Featured-2496ed?style=flat-square&logo=docker&logoColor=white)](#ワンクリック起動フル機能-docker-版)
[![WebGL 2](https://img.shields.io/badge/Render-WebGL_2-967afa?style=flat-square)](#主な体験)
[![ASR](https://img.shields.io/badge/ASR-SenseVoice_INT8-58b89a?style=flat-square)](#音声コマンドと-5-言語ストリーミング読み上げ)
[![TTS](https://img.shields.io/badge/TTS-5_Languages_VITS-e08a58?style=flat-square)](#音声コマンドと-5-言語ストリーミング読み上げ)

[简体中文](../README.md) · [English](README.en.md) · **日本語** · [한국어](README.ko.md) · [Français](README.fr.md)

<br>

![栖光 3D 住宅オーバービュー](screenshots/overview.jpg)

</div>

> **ご注意**：本プロジェクトはローカル動作のスマートホームシミュレーターであり、実際の家電は操作しません。機器状態・住人の行動・猫の挙動はすべてローカルでシミュレーションされます。公開アセットは作者オリジナルであり、実在の住宅測絵や個人の写真・動画・録音データは含まれません。

---

## ワンクリック起動（フル機能 Docker 版）

**すべての機能（ローカル音声認識・5 言語ローカル音声合成を含む）をそのまま体験できるよう、起動方法は Docker に統一しています。** WebGL 2 による 3D 住宅、照明・カーテン、住人と猫の生活、天気・昼夜連動、**DeepSeek / OpenAI 互換 LLM 指令（SQLite 永続化）**、常駐ウォームアップされる **SenseVoice INT8** 音声認識、そして **日本語 / 中国語 / 英語 / 韓国語 / フランス語** に対応した **高速ローカル VITS ニューラル音声ストリーミング読み上げ** がすぐ使えます。

### 前提条件

[Docker Desktop](https://www.docker.com/products/docker-desktop/)（macOS / Windows）または Docker Engine + Compose v2（Linux）のみ必要です。Node.js などの追加導入は不要です。

### 起動手順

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

> Windows ではエクスプローラーから `start.bat` をダブルクリックして起動することもできます。

スクリプトが Docker 環境を確認し、`web`（フロントエンド・SQLite・SSE モデルプロキシ）、`asr`（SenseVoice INT8 音声認識）、`tts`（5 言語高速 VITS 音声合成）の 3 つのコンテナをビルド・起動してヘルスチェック完了後に自動で **[http://127.0.0.1:8756/](http://127.0.0.1:8756/)** を開きます。

<details>
<summary>管理コマンドとモデルミラー指定</summary>

| 操作 | macOS / Linux | Windows |
| --- | --- | --- |
| 起動してブラウザーを開く | `./start.sh` | `start.bat` |
| ブラウザーを開かずに起動 | `./start.sh --no-open` | `start.bat --no-open` |
| コンテナの状態を確認 | `./start.sh status` | `start.bat status` |
| リアルタイムログを表示 | `./start.sh logs` | `start.bat logs` |
| 再起動 | `./start.sh restart` | `start.bat restart` |
| 停止してコンテナを削除 | `./start.sh stop` | `start.bat stop` |

- **初回ビルド**：多言語 SenseVoice INT8 音声認識モデルと 5 言語 22.05 kHz ニューラル音声合成モデル（中 / 英 / 日 / 韓 / 仏、合計約 **580 MB**、ミラー自動フォールバック対応）を取得し **SHA-256 検証** を行います。以降は Docker レイヤーキャッシュにより数秒で起動します。
- **カスタムミラーを指定**：
  ```sh
  ./start.sh --mirror "https://your-mirror.example/model.int8.onnx"
  ```
  または環境変数 `SENSEVOICE_MODEL_URL` を設定してください（固定バージョンの SHA-256 と一致する必要があります）。
- **安全性**：`asr` と `tts` は内部ネットワーク（`internal: true`）で常駐 CPU 推論・起動時ウォームアップを行い外部へポートを公開しません。3 コンテナとも読み取り専用ファイルシステムで動作し（SQLite 設定は永続ボリューム `qiguang-data` に保存）、`web` は `127.0.0.1:8756` にのみバインドされます。

</details>

---

## 主な体験

### 1. フルスクリーン 3D 住宅とリアルタイム反射

- **自由なカメラ操作**：ドラッグ／タッチ回転、ホイール／ピンチ拡大縮小、`Shift + ドラッグ` 移動、自動周回、ダブルクリック初期化、キーボード操作に対応。
- **多彩な視点**：断面カット付き全体俯瞰、**8 つの室内視点**（玄関、キッチン、リビングダイニング、バルコニー、ダイニング、バスルーム、寝室2、主寝室）、クリックで移動できる **2D 間取り図**。
- **天気と昼夜の同期**：室内の床・鏡面反射を備え、選択した都市の日の出・日の入り・雲量・雨雪に合わせて屋外の空と採光が変化します。

![フルスクリーン 3D 視点](screenshots/immersive.jpg)

### 2. 10 系統の照明、3 箇所のカーテンと家電操作

- **きめ細かい調光**：10 箇所の照明（間接照明・ペンダント・シーリング・ダウンライト・鏡前灯など）を個別／部屋別／全室一括で調光・開閉できます。
- **物理カーテンアニメーション**：リビング・主寝室・寝室2 のリネンカーテンが自然光減衰と連動して開閉します。
- **充実したシミュレーター機能**：エアコン温度設定（16–30°C）、ローカル合成 BGM、オーナー／ゲスト権限切り替え、障害シミュレーション、自動デモ、履歴スナップショットの再生と JSON エクスポート。

![デバイス操作パネル](screenshots/controls.png)

![複数部屋のカーテン操作](screenshots/curtains.jpg)

### 3. 自律的に暮らす住人と猫の「灿灿」

- **住人が実際に歩いて操作**：デフォルトの「人物実行」モードでは、照明やカーテンの指示を受けると住人が障害物を避けて壁スイッチや窓辺まで歩き、実際に操作します。お母さんの部屋（次卧）に入る前は必ずノックして返事を待ちます。
- **10 種類の日常ルーチン**：水を飲む、寝る、ソファでうたた寝、テレビを見る、掃除、灿灿と遊ぶ、PC 作業、食事、洗濯、身支度を時間帯や状態に応じて自律的に行います。
- **猫の「灿灿」とイースターエッグ**：部屋を歩き回り、ダッシュやジャンプ、昼寝、へそ天、毛糸玉遊びを楽しみます。クリックすると近距離で撫でる・ハイタッチ・猫じゃらしで遊べます。全室照明や全室カーテンの操作時には住人との息の合った特別アクションも発生します。

![住人と猫のインタラクション](screenshots/interaction.jpg)

---

### 4. 自然言語 LLM 指令と SQLite 永続化

- 右上の設定から幅広いサイドパネルを開き、「モデル設定」ページで **DeepSeek**（例：`https://api.deepseek.com`、`thinking: { type: "disabled" }` を自動付与して思考モードを無効化）または任意の **OpenAI 互換 Chat Completions API** の Base URL・API キー・モデル名を入力し、ワンクリックで接続テストできます。
- 住人の設定・音声読み上げ設定・モデル設定はすべて `web` コンテナの SQLite データベース（`/app/data/qiguang.sqlite`、`qiguang-data` 永続ボリューム）に保存され、再起動やイメージ更新後も保持されます。
- すべてのモデルリクエストはサーバー側プロキシ経由で SSE ストリーミング実行されるため、ブラウザーの CORS 設定は不要で、API キーもフロントエンドへ返却されません。モデル出力は既知のシミュレーション機器操作のみに制限され、既存の権限・状態チェックを通過します。

### 5. アシスタント「小栖 / Miya」、ウェイクワードと 5 言語高速ストリーミング読み上げ

- **アシスタント名・音声ウェイクアップ・連続対話**：中国語名は **小栖**、日本語・英語など中国語以外では **Miya** として応答します。オフライン音声ウェイクアップはデフォルト有効で、中国語は **`你好 小栖`** / **`嗨 小栖`**、その他言語は **`Hi Miya`** でハンズフリー起動できます。聞き返し（確認質問）の後は自動で続けて聴き取り、連続対話できます。
- **自然な 5 言語ストリーミング合成**：モデルの応答は SSE でストリーミング受信され、自然な文節ごとに並列プリフェッチ・合成し、最初の文節が整い次第 Web Audio でシームレスに再生します（約 100–200 ms の超低遅延）。
- ローカル `tts` コンテナは 22.05 kHz の高品質ニューラル音声モデルを内蔵し、**中国語（Matcha-TTS + Vocos）・英語（Piper Amy）・日本語（Piper-Plus Miko + OpenJTalk アクセント韻律）・韓国語（Mimic3 KSS）・フランス語（Piper Siwis）** を自動判別してオフライン CPU 推論で発声します。
- 快適な音声 UX：**オーブクリックまたは `Esc` での即時割り込み（Barge-in）**、読み上げ中の **BGM 自動ダッキング**、**オーブの音声レベル連動アニメーション＆ウェイク待機リング**、設定パネルでのウェイク／読み上げ ON/OFF・5 言語試聴・話速／音量調整に対応します。

## 音声コマンドと 5 言語ストリーミング読み上げ

右下の**光のオーブ**をクリックして話しかけると発話終了後に自動送信され、隣のキーボードボタンからは日本語・中国語・英語・韓国語・フランス語でのテキスト入力や履歴確認も可能です。

| シーン | 中国語コマンド例 | 動作内容 |
| --- | --- | --- |
| **聞き返しと補完** | `把灯打开` → `次卧` / `打开窗帘` → `主卧` | 照明をつける → 寝室2 / カーテンを開ける → 主寝室 |
| **指示代名詞と微調整** | `主卧顶灯调到50%` → `再暗一点` → `关掉它` | 主寝室ライト 50% → もう少し暗く → それを消す |
| **個別・全室照明** | `打开客厅吊灯` · `客餐厅灯带调到40%` · `关闭所有灯` | リビング照明オン・間接照明 40%・全消灯 |
| **カーテン制御** | `拉上客厅窗帘` · `关闭主卧窗帘` · `打开所有窗帘` | リビング閉・主寝室閉・全カーテン開 |
| **エアコンと音楽** | `把空调调到二十六度` · `播放轻音乐` · `暂停音乐` | エアコン 26°C・音楽再生・一時停止 |
| **状態確認と拒否** | `看看哪些灯亮着` · `查看窗帘状态` · `别关客厅灯` · `取消` | 点灯確認・カーテン確認・否定文は実行しない・取消 |

---

## 開発者向けリファレンス

<details>
<summary>ディレクトリ構成とソースビルド／テスト手順</summary>

```text
qiguang/
├── start.sh / start.bat       # Docker ワンクリック起動スクリプト
├── compose.yaml / Dockerfile  # Docker Compose 構成と Web ゲートウェイ
├── src/                       # フロントエンドソース（npm 依存ゼロ）
│   ├── shell.html             # HTML シェル・CSP
│   ├── app/                   # ルールエンジン・状態機械・UI・天気
│   ├── scene/                 # WebGL 2 描画・光学／音楽・カーテン・間取り図
│   ├── resident/              # 住人モデル・ナビゲーション・キュー・日常
│   ├── cat/                   # 灿灿モデル・距離場歩行・生活 AI・音声合成
│   ├── speech/                # 音声コントローラー・ASR アダプター・ウェイクワード（wake.js）・ストリーミング TTS（tts.js）
│   └── styles/                # スタイルシート
├── assets/                    # 圧縮 3D メッシュ（model.gz）・アイコン・テクスチャ
├── baker/                     # オフライン C++17 ジオメトリ／ライトマップベーカー
├── server/                    # Web / SQLite / SSE モデルプロキシ / 音声ゲートウェイ
├── scripts/                   # 単一 HTML ビルドスクリプト（build.cjs）
├── dist/                      # ビルド成果物（栖光-实景住宅.html）
├── voice/                     # SenseVoice ASR（sensevoice/）・5 言語 VITS TTS（tts/）・OpenCC・ルート
├── tests/                     # 16 個のユニットテスト + browser/ E2E テスト
└── docs/                      # 多言語 README とスクリーンショット
```

Node.js 18+ でビルドとテストを実行できます（`npm install` 不要）：

```sh
npm test            # 全 16 ユニットテストスイートを実行
npm run build       # dist/栖光-实景住宅.html を再ビルド
./start.sh          # Docker コンテナを再ビルドしてフル機能確認
```

</details>

---

## プライバシー・ライセンス・サードパーティ

- **プライバシー**：音声認識はローカル Docker コンテナのメモリ内のみで処理され、外部送信や録音保存は行いません。天気取得時のみ [Open-Meteo](https://open-meteo.com/) と [BigDataCloud](https://www.bigdatacloud.com/) へ通信します（位置情報は小数点 2 桁に丸められます）。
- **ライセンス**：本体は **Apache License 2.0**（[`LICENSE`](../LICENSE)）です。SenseVoice、sherpa-onnx、OpenCC、Vosk、アイコン等のサードパーティコンポーネントは各ディレクトリのライセンスおよび [`LICENSE-icons.txt`](../LICENSE-icons.txt) に従います。
- **コントリビューション**：[`CONTRIBUTING.md`](../CONTRIBUTING.md) をご覧ください。
