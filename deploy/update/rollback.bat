@echo off
REM  ePULSE - undo an update:  rollback.bat "E:\backups\ePULSE\<stamp>_before_<commit>"
REM  (apply_update printed that folder). Close the ePULSE window first.
setlocal
set "NODE=E:\ePULSE_v1.0.0\backend\node-v22.19.0-win-x64\node.exe"
if not exist "%NODE%" set "NODE=node"
"%NODE%" "%~dp0rollback.js" %*
echo.
pause
