#!/usr/bin/env bash
cd "$(dirname "$0")"

echo "==================================================="
echo "    EcoEd - Paperless Education Management System"
echo "==================================================="
echo ""

# 1. Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "[ERROR] Node.js is not found on your system!"
    echo "Please download and install Node.js from https://nodejs.org/"
    read -p "Press Enter to exit..."
    exit 1
fi

# 2. Auto-create .env if it does not exist
if [ ! -f ".env" ] && [ -f ".env.example" ]; then
    echo "[INFO] Creating .env configuration from .env.example..."
    cp .env.example .env
fi

# 3. Auto-install dependencies if node_modules is missing
if [ ! -d "node_modules" ]; then
    echo "[INFO] Installing required dependencies (one-time setup)..."
    npm install
fi

echo ""
echo "[INFO] Starting EcoEd Server on port 3000..."
echo "[INFO] Opening http://localhost:3000 in your default browser..."
echo ""

# 4. Automatically open default browser after a brief pause
(sleep 3 && {
    if command -v open &> /dev/null; then
        open "http://localhost:3000"
    elif command -v xdg-open &> /dev/null; then
        xdg-open "http://localhost:3000"
    fi
}) &

# 5. Launch the application
npm run dev
