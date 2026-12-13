@echo off
chcp 65001 >nul
title Oto no Machi
set "PY=%USERPROFILE%\.venvs\oto-no-machi\Scripts\python.exe"
if not exist "%PY%" (echo Please run setup.bat first. & pause & exit /b 1)
"%PY%" -X utf8 -W ignore "%~dp0game.py" --open
if errorlevel 1 pause
