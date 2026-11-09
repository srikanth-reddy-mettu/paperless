@echo off
title EcoEd - Paperless Education System
cd /d "%~dp0"

echo ===================================================
echo     EcoEd - Paperless Education Management System
echo ===================================================
echo.

:: 1. Check if Node.js is installed
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not found on your system!
    echo Please download and install Node.js from https://nodejs.org/
    echo.
    pause
    exit /b 1
)

:: 2. Auto-create .env if it does not exist
if not exist ".env" (
    if exist ".env.example" (
        echo [INFO] Creating .env configuration from .env.example...
        copy ".env.example" ".env" >nul
    )
)

:: 3. Auto-install dependencies if node_modules is missing
if not exist "node_modules\" (
    echo [INFO] Installing required dependencies (one-time setup)...
    call npm install
    if %errorlevel% neq 0 (
        echo [ERROR] Failed to install dependencies. Please check your internet connection.
        pause
        exit /b 1
    )
)

echo.
echo [INFO] Starting EcoEd Server on port 3000...
echo [INFO] Opening http://localhost:3000 in your default browser...
echo.

:: 4. Automatically open browser in 3 seconds
start "" cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:3000"

:: 5. Launch the application
call npm run dev

if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Server encountered an error.
    pause
)
