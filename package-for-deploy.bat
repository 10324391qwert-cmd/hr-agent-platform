@echo off
setlocal enabledelayedexpansion
echo.
echo ========================================
echo  HR Agent Platform - Deployment Packager
echo ========================================
echo.

:: ---- 配置 ----
set PROJECT_DIR=%~dp0
set OUTPUT_DIR=%PROJECT_DIR%hr-agent-platform-deploy
set NODE_EXE=

:: ---- 查找 Node.js ----
where node >nul 2>&1
if %errorlevel% == 0 (
    for /f "tokens=*" %%i in ('where node') do (
        if not defined NODE_EXE set NODE_EXE=%%i
    )
)
if not defined NODE_EXE (
    for /d %%d in ("%USERPROFILE%\.workbuddy\binaries\node\versions\*") do (
        if exist "%%d\node.exe" set NODE_EXE=%%d\node.exe
        for /d %%s in ("%%d\node-v*-win-x64") do (
            if exist "%%s\node.exe" set NODE_EXE=%%s\node.exe
        )
    )
)
if not defined NODE_EXE (
    echo [ERROR] Node.js not found! Cannot build frontend.
    pause
    exit /b 1
)
echo [OK] Node.js: %NODE_EXE%

:: ---- 步骤1: 构建前端 ----
echo.
echo [1/4] Building frontend...
if not exist "%PROJECT_DIR%node_modules\vite\bin\vite.js" (
    echo [INFO] Installing frontend dependencies...
    cd /d "%PROJECT_DIR%"
    call npm install 2>nul
)
cd /d "%PROJECT_DIR%"
"%NODE_EXE%" node_modules/vite/bin/vite.js build
if not exist "%PROJECT_DIR%dist\index.html" (
    echo [ERROR] Frontend build failed!
    pause
    exit /b 1
)
echo [OK] Frontend built.

:: ---- 步骤2: 清理旧包 ----
echo.
echo [2/4] Cleaning old package...
if exist "%OUTPUT_DIR%" rmdir /s /q "%OUTPUT_DIR%"
mkdir "%OUTPUT_DIR%"
echo [OK] Output directory ready.

:: ---- 步骤3: 复制文件 ----
echo.
echo [3/4] Copying files...

:: 后端核心
mkdir "%OUTPUT_DIR%\server"
mkdir "%OUTPUT_DIR%\server\routes"
mkdir "%OUTPUT_DIR%\server\services"
mkdir "%OUTPUT_DIR%\server\middleware"
mkdir "%OUTPUT_DIR%\server\parser"
mkdir "%OUTPUT_DIR%\server\utils"
mkdir "%OUTPUT_DIR%\server\tools"

copy /y "%PROJECT_DIR%server\index.js" "%OUTPUT_DIR%\server\" >nul
copy /y "%PROJECT_DIR%server\db.js" "%OUTPUT_DIR%\server\" >nul
copy /y "%PROJECT_DIR%server\aiParser.js" "%OUTPUT_DIR%\server\" >nul
copy /y "%PROJECT_DIR%server\package.json" "%OUTPUT_DIR%\server\" >nul
copy /y "%PROJECT_DIR%server\pdf_to_images.py" "%OUTPUT_DIR%\server\" >nul
copy /y "%PROJECT_DIR%server\pdf_buffer_to_images.py" "%OUTPUT_DIR%\server\" >nul

:: routes
for %%f in ("%PROJECT_DIR%server\routes\*.js") do copy /y "%%f" "%OUTPUT_DIR%\server\routes\" >nul

:: services
for %%f in ("%PROJECT_DIR%server\services\*.js") do copy /y "%%f" "%OUTPUT_DIR%\server\services\" >nul

:: middleware
for %%f in ("%PROJECT_DIR%server\middleware\*.js") do copy /y "%%f" "%OUTPUT_DIR%\server\middleware\" >nul

:: parser
for %%f in ("%PROJECT_DIR%server\parser\*.js") do copy /y "%%f" "%OUTPUT_DIR%\server\parser\" >nul

:: utils
for %%f in ("%PROJECT_DIR%server\utils\*.js") do copy /y "%%f" "%OUTPUT_DIR%\server\utils\" >nul

:: tools (BOSS sync)
if exist "%PROJECT_DIR%server\tools\sync_boss_resumes.py" (
    copy /y "%PROJECT_DIR%server\tools\sync_boss_resumes.py" "%OUTPUT_DIR%\server\tools\" >nul
)

:: 前端构建产物
mkdir "%OUTPUT_DIR%\dist"
xcopy /e /y /q "%PROJECT_DIR%dist" "%OUTPUT_DIR%\dist\" >nul

:: 配置文件
copy /y "%PROJECT_DIR%.env.example" "%OUTPUT_DIR%\" >nul
copy /y "%PROJECT_DIR%package.json" "%OUTPUT_DIR%\" >nul

:: 启动脚本
copy /y "%PROJECT_DIR%start.bat" "%OUTPUT_DIR%\" >nul

:: 部署说明
copy /y "%PROJECT_DIR%DEPLOY.md" "%OUTPUT_DIR%\" >nul

echo [OK] Files copied.

:: ---- 步骤4: 安装后端依赖到包中 ----
echo.
echo [4/4] Installing server dependencies...
cd /d "%OUTPUT_DIR%\server"
call npm install --omit=dev 2>nul
if %errorlevel% neq 0 (
    echo [WARN] npm install failed in package dir. Dependencies will need to be installed on target machine.
)

:: ---- 完成 ----
echo.
echo ========================================
echo  Package created successfully!
echo ========================================
echo.
echo  Output: %OUTPUT_DIR%
echo.
echo  Next steps:
echo  1. Copy "%OUTPUT_DIR%" to target PC
echo  2. Install Node.js (v18+) on target PC
echo  3. If using AI vision: install Python + PyMuPDF
echo  4. Copy .env.example to .env and edit
echo  5. Double-click start.bat
echo.
pause
