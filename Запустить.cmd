@echo off
setlocal
cd /d "%~dp0Studio" || exit /b 1
chcp 65001 >nul
if defined ESKIZ_PYTHON (
    "%ESKIZ_PYTHON%" -X utf8 app.py
) else (
    py -3 -V >nul 2>&1
    if errorlevel 1 (
        python -X utf8 app.py
    ) else (
        py -3 -X utf8 app.py
    )
)
if errorlevel 1 (
    echo Install Python 3.12 or open index.html for a read-only preview.
    pause
)
