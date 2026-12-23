#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

URL="http://127.0.0.1:8756/"
ACTION="start"
OPEN_BROWSER=1
MODEL_URL="${SENSEVOICE_MODEL_URL:-}"

usage() {
  cat <<'EOF'
栖光 · Qiguang — Docker 全功能一键启动脚本

用法:
  ./start.sh [命令] [选项]

命令:
  start      构建并启动全部服务（默认：3D 住宅 + 本地语音识别 + 五语本地语音播报 + QQ 音乐服务）
  stop       停止并清理容器与内部网络
  restart    重启全部服务
  status     查看容器运行与健康状态
  logs       实时查看 web、asr、tts 与 qqmusic 日志
  help       显示此帮助信息

选项:
  --no-open              启动后不自动打开浏览器
  --mirror <URL>         指定 SenseVoice INT8 模型镜像地址（需与校验值一致）
  -h, --help             显示此帮助信息

环境变量:
  SENSEVOICE_MODEL_URL   与 --mirror 相同，用于覆盖首次构建的模型下载地址
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    start|stop|down|restart|status|logs|help)
      ACTION="$1"
      shift
      ;;
    --no-open)
      OPEN_BROWSER=0
      shift
      ;;
    --mirror)
      if [[ $# -lt 2 ]]; then
        echo "错误：--mirror 需要提供模型地址。" >&2
        exit 1
      fi
      MODEL_URL="$2"
      shift 2
      ;;
    --mirror=*)
      MODEL_URL="${1#--mirror=}"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "未知参数：$1" >&2
      echo "运行 ./start.sh --help 查看用法。" >&2
      exit 1
      ;;
  esac
done

if [[ "$ACTION" == "help" ]]; then
  usage
  exit 0
fi

require_docker() {
  if ! command -v docker >/dev/null 2>&1; then
    echo "错误：未检测到 Docker，请先安装 Docker Desktop（macOS/Windows）或 Docker Engine（Linux）。" >&2
    echo "下载地址：https://www.docker.com/products/docker-desktop/" >&2
    exit 1
  fi
  if ! docker compose version >/dev/null 2>&1; then
    echo "错误：当前 Docker 缺少 Compose v2 插件，请升级 Docker 或安装 docker-compose-plugin。" >&2
    exit 1
  fi
  if ! docker info >/dev/null 2>&1; then
    echo "错误：Docker 服务未运行，请先启动 Docker Desktop 或 dockerd 后重试。" >&2
    exit 1
  fi
}

open_url() {
  [[ "$OPEN_BROWSER" -eq 1 ]] || return 0
  if [[ "$OSTYPE" == darwin* ]] && command -v open >/dev/null 2>&1; then
    open "$URL" >/dev/null 2>&1 || true
  elif grep -qi microsoft /proc/version 2>/dev/null && command -v cmd.exe >/dev/null 2>&1; then
    cmd.exe /c start "" "$URL" >/dev/null 2>&1 || true
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$URL" >/dev/null 2>&1 || true
  fi
}

require_docker

case "$ACTION" in
  stop|down)
    echo "正在停止栖光服务..."
    docker compose down
    echo "栖光已停止。"
    ;;
  status)
    docker compose ps
    ;;
  logs)
    docker compose logs -f web asr tts qqmusic
    ;;
  restart)
    echo "正在重启栖光服务..."
    docker compose restart
    docker compose up -d --wait
    echo "栖光已重启：$URL"
    open_url
    ;;
  start)
    if ! docker image inspect qiguang-home-asr:latest >/dev/null 2>&1 || ! docker image inspect qiguang-home-tts:latest >/dev/null 2>&1; then
      echo "首次构建将下载并校验 SenseVoice 语音识别与 Kokoro/VITS 五语合成模型（合计约 430 MB），之后会由 Docker 缓存。"
    fi
    echo "正在构建并启动栖光全功能服务（3D 住宅 + 本地语音识别 + 五语流式语音播报 + QQ 音乐）..."
    if [[ -n "$MODEL_URL" ]]; then
      docker compose build --build-arg "SENSEVOICE_MODEL_URL=$MODEL_URL" asr
    fi
    docker compose up -d --build --wait
    echo ""
    echo "栖光全功能服务已就绪！"
    echo "访问地址：$URL"
    echo "包含功能：3D 实景交互 · 灯光与窗帘 · 人物与灿灿日常 · 本地语音识别 · 五语流式语音播报 · QQ 音乐 AI 点歌"
    echo "停止服务：./start.sh stop"
    open_url
    ;;
esac
