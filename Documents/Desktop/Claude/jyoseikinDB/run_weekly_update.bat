@echo off
chcp 65001 > nul
cd /d "%~dp0"
echo ===========================
echo  助成金マスターDB 週次更新
echo  %date% %time%
echo ===========================

python joseikin_updater.py

echo.
echo 完了しました。
pause
