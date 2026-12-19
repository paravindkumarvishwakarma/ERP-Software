@echo off
cd /d "%~dp0"
setlocal
set "PADAM_PORT=4180"
set "runtime=node"
where node >nul 2>nul
if errorlevel 1 for /f "delims=" %%N in ('powershell -NoProfile -Command "(Get-AppxPackage OpenAI.CodexPrimaryRuntime* | Sort-Object Version).InstallLocation"') do if exist "%%N\dependencies\node\bin\node.exe" set "runtime=%%N\dependencies\node\bin\node.exe"
start "Padam ERP" /min "%runtime%" server.mjs
timeout /t 2 /nobreak >nul
start "" http://127.0.0.1:4180/
