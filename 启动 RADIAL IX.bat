@echo off
chcp 65001 >nul
title RADIAL IX — 九缸星形航空发动机 | ENGINEERING IN MOTION
echo ================================================================
echo   RADIAL IX — 九缸星形航空发动机三维交互展示系统
echo   ENGINEERING IN MOTION · 机械律动之美
echo ================================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [错误] 未检测到 Node.js 环境，请先安装 Node.js ^(推荐 v18+^)。
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [1/2] 正在首次安装依赖包 ^(Three.js / GSAP / Vite^)...
    call npm install
)

echo [启动] 正在启动本地高性能 WebGL2 开发服务器并自动打开浏览器...
start "" "http://localhost:5173"
call npm run dev
pause
