@echo off
setlocal EnableExtensions DisableDelayedExpansion
title FLOP Chat Testnet - Local Launcher
echo.
echo  FLOP Chat - Local Testnet
echo  Open-source third-party app: https://github.com/frederik-maker/flop-chat
echo  FLOP Chat runs on this computer only at http://127.0.0.1:8788/
echo.
where node.exe >nul 2>&1
if errorlevel 1 goto missing_node
where npm.cmd >nul 2>&1
if errorlevel 1 goto missing_node
where git.exe >nul 2>&1
if errorlevel 1 goto missing_git

set "NODE_MAJOR="
for /f "delims=" %%V in ('node.exe -p "process.versions.node.split('.')[0]"') do set "NODE_MAJOR=%%V"
if not defined NODE_MAJOR goto missing_node
if %NODE_MAJOR% LSS 22 goto outdated_node

rem Pin the reviewed upstream source revision instead of silently tracking mutable main.
set "FLOP_CHAT_COMMIT=a6f51d68912bf5b4a089ea685ce45e77046845b9"
set "APP_DIR=%USERPROFILE%\flop-chat"
if exist "%APP_DIR%" (
  if not exist "%APP_DIR%\server.mjs" goto folder_conflict
  if not exist "%APP_DIR%\.git" goto version_conflict
  echo [1/3] Verifying the existing local source without changing files...
) else (
  echo [1/3] Downloading FLOP Chat and selecting a fixed upstream revision...
  git.exe clone --depth 1 https://github.com/frederik-maker/flop-chat.git "%APP_DIR%"
  if errorlevel 1 goto failed
  git.exe -C "%APP_DIR%" fetch --depth 1 origin %FLOP_CHAT_COMMIT%
  if errorlevel 1 goto failed
  git.exe -C "%APP_DIR%" checkout --detach %FLOP_CHAT_COMMIT%
  if errorlevel 1 goto failed
)
rem Check after the parentheses: CMD expands percent variables when parsing a block.
set "INSTALLED_COMMIT="
for /f "delims=" %%H in ('git.exe -C "%APP_DIR%" rev-parse HEAD 2^>nul') do set "INSTALLED_COMMIT=%%H"
if not defined INSTALLED_COMMIT goto version_conflict
if /i not "%INSTALLED_COMMIT%"=="%FLOP_CHAT_COMMIT%" goto version_conflict
git.exe -C "%APP_DIR%" diff --quiet --exit-code
if errorlevel 1 goto version_conflict
git.exe -C "%APP_DIR%" diff --cached --quiet --exit-code
if errorlevel 1 goto version_conflict
echo [1/3] Source commit and tracked files verified: %INSTALLED_COMMIT%.

cd /d "%APP_DIR%"
if errorlevel 1 goto failed
if not exist "node_modules\@flop-labs\sdk\package.json" (
  echo [2/3] Installing Node.js dependencies from the repository lockfile...
  call npm.cmd ci
  if errorlevel 1 goto failed
) else (
  echo [2/3] Dependencies already installed. Not auto-updating code.
)
echo [3/3] Starting FLOP Chat. Keep this window open.
echo Open http://127.0.0.1:8788/ in your Chrome browser with SubWallet installed.
echo For safety, use SubWallet browser extension ONLY. Avoid local wallet import and recovery phrase options.
echo Never type your seed phrase into web pages, command prompts, or third-party apps.
echo Confirm every transaction and limit funds to a separate Testnet wallet. Third-party software is not audited.
echo To stop the local server, press Ctrl+C in this window.
echo.
call npm.cmd start
echo.
echo FLOP Chat has stopped.
pause
exit /b

:missing_node
echo ERROR: Please install Node.js 22 or newer from https://nodejs.org/en/download
goto stopped

:outdated_node
echo ERROR: Node.js 22 or newer required. Found major version %NODE_MAJOR%.
goto stopped

:missing_git
echo ERROR: Please install Git for Windows from https://git-scm.com/downloads/win
goto stopped

:version_conflict
echo ERROR: FLOP Chat source commit differs from the reviewed revision or tracked files were modified.
echo Nothing was changed. Do not overwrite wallet data or repository files automatically.
echo Review the existing installation and follow the manual pinned setup instructions.
goto stopped

:folder_conflict
echo ERROR: %APP_DIR% exists but is not a FLOP Chat installation.
echo Choose a different folder manually. This launcher will never overwrite it.
goto stopped

:failed
echo ERROR: Setup or startup failed. Read the message above.
:stopped
pause
exit /b 1
