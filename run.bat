@echo off
title QA Analyzer
setlocal EnableDelayedExpansion

REM Root = folder where this bat lives (no trailing backslash)
set "ROOT=%~dp0"
if "!ROOT:~-1!"=="\" set "ROOT=!ROOT:~0,-1!"

echo.
echo  ================================================
echo   QA Analyzer - Setup and Start
echo  ================================================
echo.

REM --- Backend: create venv if missing -----------------------------------------
if not exist "!ROOT!\backend\.venv\Scripts\python.exe" (
    echo  [SETUP] Creating Python virtual environment...
    python -m venv "!ROOT!\backend\.venv"
    if errorlevel 1 (
        echo  [ERROR] Failed to create venv. Make sure Python is installed.
        pause
        exit /b 1
    )
    echo  [SETUP] Venv created.
) else (
    echo  [OK]    Python venv found, skipping.
)

REM --- Backend: install deps if fastapi or openai missing ----------------------
set "NEED_INSTALL=0"
if not exist "!ROOT!\backend\.venv\Lib\site-packages\fastapi" set "NEED_INSTALL=1"
if not exist "!ROOT!\backend\.venv\Lib\site-packages\openai" set "NEED_INSTALL=1"
if "!NEED_INSTALL!"=="1" (
    echo  [SETUP] Installing backend dependencies...
    "!ROOT!\backend\.venv\Scripts\pip.exe" install -r "!ROOT!\backend\requirements.txt"
    if errorlevel 1 (
        echo  [ERROR] pip install failed.
        pause
        exit /b 1
    )
    echo  [SETUP] Backend dependencies installed.
) else (
    echo  [OK]    Backend deps found, skipping.
)

REM --- Frontend: npm install if node_modules missing ---------------------------
if not exist "!ROOT!\frontend\node_modules" (
    echo  [SETUP] Installing frontend dependencies...
    pushd "!ROOT!\frontend"
    call npm install
    if errorlevel 1 (
        echo  [ERROR] npm install failed. Make sure Node.js is installed.
        popd
        pause
        exit /b 1
    )
    popd
    echo  [SETUP] Frontend dependencies installed.
) else (
    echo  [OK]    Frontend node_modules found, skipping.
)

echo.
echo  Starting services...
echo.

REM --- Launch backend ----------------------------------------------------------
echo  [1/2] Starting backend  (http://localhost:8000)...
set "BACKEND_CMD=cd /d !ROOT! && backend\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --port 8000"
start "QA Analyzer - Backend" cmd /k "!BACKEND_CMD!"

REM --- Launch frontend ---------------------------------------------------------
echo  [2/2] Starting frontend (http://localhost:5173)...
set "FRONTEND_CMD=cd /d !ROOT!\frontend && npm run dev"
start "QA Analyzer - Frontend" cmd /k "!FRONTEND_CMD!"

echo.
echo  ================================================
echo   Frontend ->  http://localhost:5173
echo   Backend  ->  http://localhost:8000
echo   API Docs ->  http://localhost:8000/docs
echo  ================================================
echo.

REM --- Wait for Vite then open browser -----------------------------------------
echo  Waiting for frontend to be ready...
:wait_loop
timeout /t 2 /nobreak > nul
curl -s --max-time 1 http://localhost:5173 > nul 2>&1
if errorlevel 1 goto wait_loop

echo  Frontend is up! Opening browser...
start "" "http://localhost:5173"

echo.
echo  Press any key to stop both services...
pause > nul

echo  Stopping services...
taskkill /fi "WindowTitle eq QA Analyzer - Backend*" /f > nul 2>&1
taskkill /fi "WindowTitle eq QA Analyzer - Frontend*" /f > nul 2>&1
echo  Done.
endlocal
