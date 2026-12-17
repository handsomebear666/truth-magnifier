@echo off
chcp 65001 >nul
title 真相放大镜 · 手机实时预览
cd /d "%~dp0"
echo.
echo   正在启动手机实时预览服务，请稍候...
echo.
node tools/live-server.js 8848
pause
