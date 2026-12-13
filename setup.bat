@echo off
setlocal
set "VENV=%USERPROFILE%\.venvs\oto-no-machi"
set "PYV="
for %%V in (3.13 3.12 3.11 3.10) do if not defined PYV py -%%V -c "import sys" >nul 2>nul && set "PYV=%%V"
if not defined PYV (echo Python 3.10 - 3.13 is required: https://www.python.org/downloads/ & goto fail)
echo Setting up Oto no Machi with Python %PYV%. This downloads several hundred MB and uses about 1.5 GB of disk.
if not exist "%VENV%\Scripts\python.exe" py -%PYV% -m venv "%VENV%" || goto fail
"%VENV%\Scripts\python.exe" -m pip install --disable-pip-version-check torch==2.14.1 --index-url https://download.pytorch.org/whl/cpu || goto fail
"%VENV%\Scripts\python.exe" -m pip install --disable-pip-version-check -r "%~dp0requirements.txt" || goto fail
rem basic-pitch asks for an old TensorFlow on Python 3.11+, but this game only uses its ONNX model. So its parts are listed in requirements.txt instead.
"%VENV%\Scripts\python.exe" -m pip install --disable-pip-version-check --no-deps basic-pitch==0.4.0 resampy==0.4.2 || goto fail
"%VENV%\Scripts\python.exe" -W ignore -c "import demucs, librosa, soundfile, yt_dlp, imageio_ffmpeg, basic_pitch.inference" || goto fail
echo.
echo Done. Open start.bat to play.
pause
exit /b 0
:fail
echo.
echo Setup did not finish. See the message above.
pause
exit /b 1
