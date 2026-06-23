@echo off
chcp 65001 >nul
echo.
echo ========================================
echo  HR Agent 本地数据库服务
echo ========================================
echo.

set NODE_PATH=C:\Users\Aurora\.workbuddy\binaries\node\versions\22.12.0.installing.11972.__extract_temp__\node-v22.12.0-win-x64\node.exe

if not exist "%NODE_PATH%" (
    echo [错误] 找不到 Node.js，请先安装 Node.js
    echo 下载地址: https://nodejs.org/
    pause
    exit /b 1
)

cd /d "%~dp0server"
echo [信息] 启动数据库服务...
echo [信息] 数据库文件: %~dp0server\hr_agent.db
echo [信息] 服务地址: http://localhost:3001
echo.
echo 按 Ctrl+C 停止服务
echo.

"%NODE_PATH%" index.js
pause
