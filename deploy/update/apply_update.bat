@echo off
REM  ePULSE update - run from THIS unzipped folder (not from E:\ePULSE_v1.0.0).
REM  Close the ePULSE window first. Optional argument: install folder (default E:\ePULSE_v1.0.0).
setlocal
set "NODE=E:\ePULSE_v1.0.0\backend\node-v22.19.0-win-x64\node.exe"
if not exist "%NODE%" set "NODE=node"
"%NODE%" "%~dp0apply_update.js" %*
echo.
pause
