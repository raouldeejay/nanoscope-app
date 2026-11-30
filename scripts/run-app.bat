@echo off
setlocal
set ROOT=%~dp0..
set UI_DIST=%ROOT%\agent\ui_dist

if "%~1"=="--rebuild" goto build
if not exist "%UI_DIST%\index.html" goto build
goto run

:build
call "%ROOT%\scripts\build-ui.sh" 2>nul
if errorlevel 1 (
  cd /d "%ROOT%\web"
  call npm ci
  call npm run build
  rmdir /s /q "%UI_DIST%" 2>nul
  mkdir "%UI_DIST%"
  xcopy /e /i /y "%ROOT%\web\dist\*" "%UI_DIST%\"
)

:run
cd /d "%ROOT%\agent"
where uv >nul 2>nul
if %ERRORLEVEL%==0 (
  uv sync --extra dev --no-editable -q
  uv run nanoscope-agent --app --serve-ui "%UI_DIST%" %*
) else (
  call .venv\Scripts\activate.bat
  nanoscope-agent --app --serve-ui "%UI_DIST%" %*
)
