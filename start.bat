@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul

cd /d "%~dp0"

set "URL=http://127.0.0.1:8756/"
set "ACTION=start"
set "OPEN_BROWSER=1"
set "MODEL_URL=%SENSEVOICE_MODEL_URL%"

:parse
if "%~1"=="" goto parsed
if /i "%~1"=="start" (set "ACTION=start" & shift & goto parse)
if /i "%~1"=="stop" (set "ACTION=stop" & shift & goto parse)
if /i "%~1"=="down" (set "ACTION=stop" & shift & goto parse)
if /i "%~1"=="restart" (set "ACTION=restart" & shift & goto parse)
if /i "%~1"=="status" (set "ACTION=status" & shift & goto parse)
if /i "%~1"=="logs" (set "ACTION=logs" & shift & goto parse)
if /i "%~1"=="help" (goto usage)
if /i "%~1"=="-h" (goto usage)
if /i "%~1"=="--help" (goto usage)
if /i "%~1"=="--no-open" (set "OPEN_BROWSER=0" & shift & goto parse)
if /i "%~1"=="--mirror" (
  if "%~2"=="" (
    echo 错误：--mirror 需要提供模型地址。
    goto fail
  )
  set "MODEL_URL=%~2"
  shift
  shift
  goto parse
)
echo 未知参数：%~1
echo 运行 start.bat --help 查看用法。
goto fail

:usage
echo 栖光 · Qiguang — Docker 全功能一键启动脚本
echo.
echo 用法:
echo   start.bat [命令] [选项]
echo.
echo 命令:
echo   start      构建并启动全部服务（默认：3D 住宅 + 本地语音识别 + 五语本地语音播报 + QQ 音乐服务）
echo   stop       停止并清理容器与内部网络
echo   restart    重启全部服务
echo   status     查看容器运行与健康状态
echo   logs       实时查看 web、asr、tts 与 qqmusic 日志
echo   help       显示此帮助信息
echo.
echo 选项:
echo   --no-open         启动后不自动打开浏览器
echo   --mirror ^<URL^>    指定 SenseVoice INT8 模型镜像地址（需与校验值一致）
exit /b 0

:parsed
where docker >nul 2>&1
if errorlevel 1 (
  echo 错误：未检测到 Docker，请先安装并启动 Docker Desktop。
  echo 下载地址：https://www.docker.com/products/docker-desktop/
  goto fail
)

docker compose version >nul 2>&1
if errorlevel 1 (
  echo 错误：当前 Docker 缺少 Compose v2 插件，请升级 Docker Desktop。
  goto fail
)

docker info >nul 2>&1
if errorlevel 1 (
  echo 错误：Docker Desktop 未运行，请先启动 Docker Desktop 后重试。
  goto fail
)

if /i "%ACTION%"=="stop" (
  echo 正在停止栖光服务...
  docker compose down
  if errorlevel 1 goto fail
  echo 栖光已停止。
  goto done
)

if /i "%ACTION%"=="status" (
  docker compose ps
  goto done
)

if /i "%ACTION%"=="logs" (
  docker compose logs -f web asr tts qqmusic
  goto done
)

if /i "%ACTION%"=="restart" (
  echo 正在重启栖光服务...
  docker compose restart
  if errorlevel 1 goto fail
  docker compose up -d --wait
  if errorlevel 1 goto fail
  echo 栖光已重启：%URL%
  if "%OPEN_BROWSER%"=="1" start "" "%URL%"
  goto done
)

echo 正在构建并启动栖光全功能服务（3D 住宅 + 本地语音识别 + 五语流式语音播报 + QQ 音乐）...
echo 首次构建将自动下载并校验 SenseVoice 语音识别与 Kokoro/VITS 五语合成模型（合计约 430 MB），之后会由 Docker 缓存。
if not "%MODEL_URL%"=="" (
  docker compose build --build-arg "SENSEVOICE_MODEL_URL=%MODEL_URL%" asr
  if errorlevel 1 goto fail
)
docker compose up -d --build --wait
if errorlevel 1 goto fail

echo.
echo 栖光全功能服务已就绪！
echo 访问地址：%URL%
echo 包含功能：3D 实景交互 · 灯光与窗帘 · 人物与灿灿日常 · 本地语音识别 · 五语流式语音播报 · QQ 音乐 AI 点歌
echo 停止服务：start.bat stop
if "%OPEN_BROWSER%"=="1" start "" "%URL%"
goto done

:fail
echo %cmdcmdline% | find /i "/c" >nul && pause
exit /b 1

:done
echo %cmdcmdline% | find /i "/c" >nul && pause
exit /b 0
