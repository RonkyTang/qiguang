# 语音识别模块

栖光提供两条语音路径：

- 本地源码服务使用 `model-cn.tar.gz` 中的 Vosk 中文模型，在浏览器侧完成基础识别。
- Docker 服务使用 `voice/sensevoice/` 中的 SenseVoice INT8 服务。模型权重不会提交到 GitHub；Docker 构建时从固定版本地址下载约 229 MB 的模型，并校验 SHA-256 后才启动服务。

SenseVoice 的模型版本、来源和校验值记录在 `voice/sensevoice/Dockerfile`。模型和推理运行时受各自上游许可证约束，公开部署前请核对其再分发条件。

`asr-route.cjs` 只接受同源、16 kHz 单声道 WAV，并限制时长和请求大小；它不把音频写入文件。`opencc/` 用于简体转换，许可证文件保存在同目录。
