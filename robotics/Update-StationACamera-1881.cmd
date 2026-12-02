@echo off
setlocal
node "%~dp0Update-StationACamera-1881.cjs"
if errorlevel 1 (
    pause
    exit /b 1
)
start "" "http://127.0.0.1:1881/vision-qc-test"
