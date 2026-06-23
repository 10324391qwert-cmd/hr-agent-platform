@echo off
setlocal enabledelayedexpansion
echo.
echo ========================================
echo  HR Agent Platform - Quick Start
echo ========================================
echo.

:: ---- 日志文件 ----
set LOG=%~dp0start.log
echo [%date% %time%] Starting... > "%LOG%"

:: ---- 清除可能冲突的环境变量 ----
set NODE_OPTIONS=
echo [%date% %time%] NODE_OPTIONS cleared >> "%LOG%"

:: ---- 查找 Node.js ----
set NODE_PATH=
echo [%date% %time%] Searching for node... >> "%LOG%"
where node >> "%LOG%" 2>&1
if %errorlevel% == 0 (
    for /f "tokens=*" %%i in ('where node 2^>^&1') do (
        echo [DEBUG] Candidate: %%i >> "%LOG%"
        if not defined NODE_PATH set NODE_PATH=%%i
    )
)
:: 验证找到的是否是 node.exe
if defined NODE_PATH (
    echo !NODE_PATH! | findstr /i "node.exe" >nul
    if !errorlevel! NEQ 0 (
        echo [WARN] !NODE_PATH! is not node.exe, clearing >> "%LOG%"
        set NODE_PATH=
    )
)
if not defined NODE_PATH (
    if exist "C:\Program Files\nodejs\node.exe"      set NODE_PATH=C:\Program Files\nodejs\node.exe
    if exist "C:\Program Files (x86)\nodejs\node.exe" set NODE_PATH=C:\Program Files (x86)\nodejs\node.exe
    if exist "%APPDATA%\nvm\current\node.exe"          set NODE_PATH=%APPDATA%\nvm\current\node.exe
    if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set NODE_PATH=%LOCALAPPDATA%\Programs\nodejs\node.exe
)
if not defined NODE_PATH (
    for /d %%d in ("%USERPROFILE%\.workbuddy\binaries\node\versions\*") do (
        if exist "%%d\node.exe"     set NODE_PATH=%%d\node.exe
        if exist "%%d\bin\node.exe" set NODE_PATH=%%d\bin\node.exe
        for /d %%s in ("%%d\node-v*-win-x64") do (
            if exist "%%s\node.exe" set NODE_PATH=%%s\node.exe
        )
    )
)
if not defined NODE_PATH (
    echo [ERROR] Node.js not found! >> "%LOG%"
    echo [ERROR] Node.js not found!
    echo Please install Node.js from https://nodejs.org/ ^(v18 or later^)
    echo Log: %LOG%
    pause
    exit /b 1
)

echo [OK] Node.js: %NODE_PATH% >> "%LOG%"
echo [OK] Node.js: %NODE_PATH%
for /f "tokens=*" %%v in ('"%NODE_PATH%" -e "process.stdout.write(process.version)" 2^>^&1') do (
    echo [OK] Version: %%v >> "%LOG%"
    echo [OK] Version: %%v
)

:: ---- 检查 Python（可选） ----
set PYTHON_FOUND=0
where python >nul 2>&1
if %errorlevel% == 0 (
    set PYTHON_FOUND=1
    for /f "tokens=*" %%p in ('where python 2^>^&1') do (
        echo [OK] Python: %%p >> "%LOG%"
        echo [OK] Python: %%p
        goto :python_done
    )
)
:python_done
if %PYTHON_FOUND% == 0 (
    echo [INFO] Python not found - image PDF vision parsing will be unavailable >> "%LOG%"
    echo [INFO] Python not found - image PDF vision parsing will be unavailable
    echo        Cloud AI parsing still works without Python
)

:: ---- 加载 .env 环境变量 ----
if exist "%~dp0.env" (
    echo [OK] Loading .env configuration >> "%LOG%"
    for /f "usebackq tokens=1,* delims==" %%a in ("%~dp0.env") do (
        set "line=%%a"
        if not "!line:~0,1!"=="#" (
            if not "%%b"=="" set "%%a=%%b"
        )
    )
)

:: ---- 检查后端依赖 ----
if not exist "%~dp0server\node_modules\express" (
    echo.
    echo [INFO] Installing server dependencies...
    echo [INFO] Installing server dependencies... >> "%LOG%"
    cd /d "%~dp0server"
    call npm install --omit=dev >> "%LOG%" 2>&1 || (
        echo [ERROR] Cannot install dependencies. >> "%LOG%"
        echo [ERROR] Cannot install dependencies. Please run:
        echo   cd server ^&^& npm install
        echo Log: %LOG%
        pause
        exit /b 1
    )
    echo [OK] Dependencies installed. >> "%LOG%"
    echo [OK] Dependencies installed.
)

:: ---- 检查端口占用 ----
set PORT_VAL=3001
if defined PORT set PORT_VAL=%PORT%
netstat -ano | findstr ":%PORT_VAL% " | findstr "LISTENING" >nul 2>&1
if %errorlevel% == 0 (
    echo [INFO] Port %PORT_VAL% is in use, stopping old process... >> "%LOG%"
    echo [INFO] Port %PORT_VAL% is in use, stopping old process...
    for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%PORT_VAL% " ^| findstr "LISTENING"') do (
        taskkill /PID %%a /F >nul 2>&1
    )
    timeout /t 2 /nobreak >nul
)

:: ---- 检查前端构建 ----
if not exist "%~dp0dist\index.html" (
    echo.
    echo [INFO] Building frontend...
    echo [INFO] Building frontend... >> "%LOG%"
    cd /d "%~dp0"
    if exist "node_modules\vite\bin\vite.js" (
        "!NODE_PATH!" node_modules/vite/bin/vite.js build >> "%LOG%" 2>&1
    ) else (
        call npm install >> "%LOG%" 2>&1
        call npm run build >> "%LOG%" 2>&1 || (
            echo [ERROR] Frontend build failed. >> "%LOG%"
            echo [ERROR] Frontend build failed.
            echo   If deploying from package, ensure dist/ folder is included.
            echo Log: %LOG%
            pause
            exit /b 1
        )
    )
    if not exist "%~dp0dist\index.html" (
        echo [ERROR] Frontend build failed! >> "%LOG%"
        echo [ERROR] Frontend build failed!
        echo Log: %LOG%
        pause
        exit /b 1
    )
    echo [OK] Frontend built. >> "%LOG%"
    echo [OK] Frontend built.
)

:: ---- 启动服务 ----
echo.
echo ========================================
echo  Starting HR Agent Platform...
echo ========================================
echo.
echo  URL:  http://localhost:%PORT_VAL%
echo  DB:   %~dp0server\hr_agent.db
echo  Log:  %LOG%
echo.
echo  Default login: admin / admin123
echo  Press Ctrl+C to stop.
echo.

cd /d "%~dp0server"
echo [%date% %time%] Starting: "%NODE_PATH%" index.js >> "%LOG%"
"%NODE_PATH%" index.js >> "%LOG%" 2>&1
echo [%date% %time%] Process exited with code %errorlevel% >> "%LOG%"
echo Process exited with code %errorlevel%. See log: %LOG%
pause
