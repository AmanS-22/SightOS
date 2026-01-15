@echo off
echo Starting SightOS Development Environment...
echo.

echo [1/2] Starting Python Backend...
start cmd /k "cd python-backend && .venv\Scripts\activate && python main.py"

echo [2/2] Starting Electron Frontend...
timeout /t 5 /nobreak >nul
start cmd /k "cd electron-app && npm start"

echo.
echo Both processes started!
echo - Python Backend: http://localhost:8000
echo - Electron WebSocket: ws://localhost:8001
echo.
echo Press Ctrl+C to stop all processes
pause