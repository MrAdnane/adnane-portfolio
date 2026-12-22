@echo off
setlocal
cd /d "%~dp0"
title Adnane Portfolio - local test

echo ============================================
echo   Adnane Portfolio - local test + admin
echo ============================================
echo.

if not exist package.json goto wrongfolder
if not exist backend\package.json goto wrongfolder

where node >nul 2>nul
if errorlevel 1 goto nonode
where npm >nul 2>nul
if errorlevel 1 goto nonode

netstat -ano | findstr /R /C:":5173 .*LISTENING" >nul
if not errorlevel 1 goto already
netstat -ano | findstr /R /C:":4000 .*LISTENING" >nul
if not errorlevel 1 goto already

if not exist node_modules goto installfront
goto checkback
:installfront
echo Installing frontend packages. First time only, please wait...
call npm install
if errorlevel 1 goto failed
:checkback
if not exist backend\node_modules\pg-mem goto installback
goto askpass
:installback
echo Installing backend packages. First time only, please wait...
call npm --prefix backend install --include=dev
if errorlevel 1 goto failed

:askpass
echo.
set "ADMIN_PASSWORD="
set /p ADMIN_PASSWORD=Choose a password for this local test only - it is not saved anywhere: 
if "%ADMIN_PASSWORD%"=="" goto askpass

set USE_INMEMORY_DB=1
set NODE_ENV=development
for /f %%i in ('node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"') do set JWT_SECRET=%%i
set ADMIN_EMAIL=adn.mouloudi@gmail.com

echo.
echo Starting backend and frontend in two new windows...
echo Keep both windows open while you test.
start "Portfolio BACKEND - keep open" cmd /k npm --prefix backend run dev
start "Portfolio FRONTEND - keep open" cmd /k npm run dev

echo Waiting a few seconds, then opening the admin page...
timeout /t 6 /nobreak >nul
start "" http://localhost:5173/admin

echo.
echo Sign in with:
echo   Email:    adn.mouloudi@gmail.com
echo   Password: the one you just typed
echo.
echo If the page cannot connect yet, wait a few seconds and refresh.
echo This is a local test: data resets when you close the BACKEND window.
echo To stop everything, close the BACKEND and FRONTEND windows.
echo.
pause
exit /b 0

:already
echo The portfolio already seems to be running on this computer.
echo Opening the admin page. Sign in with the password you used
echo when you started it.
echo.
echo If that is not your portfolio, close the old terminals
echo and run this file again.
start "" http://localhost:5173/admin
echo.
pause
exit /b 0

:wrongfolder
echo This file is in the wrong folder.
echo Put it in the main portfolio folder, next to package.json
echo and the backend folder, then double-click it again.
echo.
pause
exit /b 1

:nonode
echo Node.js was not found on this computer.
echo Install Node.js 20 or newer from nodejs.org, then try again.
echo.
pause
exit /b 1

:failed
echo.
echo Installation failed. Read the error above, or send a
echo screenshot of this window to Muse.
echo.
pause
exit /b 1
