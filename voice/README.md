# 语音识别与多语种语音合成模块

栖光 Docker 全功能版内置两项常驻内网语音服务（均运行在 `internal: true` 的只读容器中，不上传云端、不保存录音）：

1. **本地多语种语音识别与唤醒（ASR）**：`voice/sensevoice/` 使用 SenseVoice INT8 模型（`language: 'auto'`，SHA-256 强校验），通过 `asr-route.cjs` 提供同源 `POST /voice/transcribe`（16 kHz 单声道 WAV），默认开启离线唤醒（中文 **`你好 小栖`** / **`嗨 小栖`**，其他语言 **`Hi Miya`**），并经 `opencc/` 转为简体中文。
2. **本地五语高质高速语音合成（TTS）**：`voice/tts/` 启动预热 5 套本地 22.05 kHz 神经语音模型，自动按文本语种切换并通过 `tts-route.cjs` 提供同源 `POST /voice/speak`（返回 22.05 kHz WAV，单句合成约 100–200 ms）：
   - **中文**：`csukuangfj/matcha-icefall-zh-baker` + `vocos-22khz-univ.onnx`（22.05 kHz Matcha-TTS 播音女声）
   - **日语**：`shinshin86/aituber-onair-miko-voice-piper-plus`（`sample-voice-v2.onnx`，MIT，22.05 kHz mb-istft VITS + OpenJTalk 音调重音，`@piper-plus/g2p` + `onnxruntime-node`）
   - **英语**：`csukuangfj/vits-piper-en_US-amy-medium`（22.05 kHz Piper VITS）
   - **韩语**：`csukuangfj/vits-mimic3-ko_KO-kss_low`（22.05 kHz Mimic3 VITS）
   - **法语**：`csukuangfj/vits-piper-fr_FR-siwis-medium`（22.05 kHz Piper VITS）

所有模型下载地址与 SHA-256 校验值均固定在各自的 `Dockerfile` 中。模型与推理运行时受各自上游许可证约束（含つくよみちゃんコーパス使用条款与 Data-Baker 非商用条款），公开再分发前请核对相关条款。
