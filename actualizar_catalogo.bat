@echo off
chcp 65001 >nul
title Amigo UNAL - Sincronizar Catalogo SIA Sede Medellin

cd /d "%~dp0"

echo ============================================================
echo   AMIGO UNAL · Sincronizador del Catalogo SIA Sede Medellin
echo ============================================================
echo.

if not exist ".venv\Scripts\python.exe" (
    echo [1/4] Creando entorno virtual .venv...
    python -m venv .venv
)

echo [2/4] Verificando dependencias...
".venv\Scripts\python.exe" -m pip install -q -r requirements.txt

echo.
echo Opciones de sincronizacion:
echo   1) Rapida: Solo Ingenieria Fisica (3506) [~2 min]
echo   2) Facultad de Ciencias completa (3065) [~8 min]
echo   3) Facultad de Minas completa (3068) [~15 min]
echo   4) TODA la Sede Medellin (11 facultades, 54 pregrados)
echo   5) Ingresar un codigo de plan especifico
echo.
set /p OPC="Elige una opcion (1-5) [Enter=1]: "
if "%OPC%"=="" set OPC=1

echo.
echo [3/4] Consultando sia.unal.edu.co/Catalogo con Edge local...
if "%OPC%"=="1" (
    ".venv\Scripts\python.exe" scripts\bot_catalogo_sia.py --plan 3506 --channel msedge
) else if "%OPC%"=="2" (
    ".venv\Scripts\python.exe" scripts\bot_catalogo_sia.py --facultad "3065 FACULTAD DE CIENCIAS" --channel msedge
) else if "%OPC%"=="3" (
    ".venv\Scripts\python.exe" scripts\bot_catalogo_sia.py --facultad "3068 FACULTAD DE MINAS" --channel msedge
) else if "%OPC%"=="4" (
    ".venv\Scripts\python.exe" scripts\bot_catalogo_sia.py --all --channel msedge
) else if "%OPC%"=="5" (
    set /p CUSTOM_PLAN="Escribe el codigo del plan (ej. 3520): "
    ".venv\Scripts\python.exe" scripts\bot_catalogo_sia.py --plan "%CUSTOM_PLAN%" --channel msedge
)

if errorlevel 1 (
    echo.
    echo [ERROR] La sincronizacion termino con errores. Revisa el mensaje arriba.
    pause
    exit /b 1
)

echo.
echo [4/4] Subiendo catalogo actualizado a GitHub (GitHub Actions publicara Pages)...
git add data\catalogo_medellin.json data\planes_medellin.json data\metadata.json
git diff --staged --quiet
if errorlevel 1 (
    git commit -m "SIA Sync Sede Medellin [%date% %time:~0,5%]"
    git pull --rebase origin main
    git push origin main
    echo.
    echo [OK] Listo! GitHub Actions publicara los cupos actualizados en https://stebym.github.io/amigo-unal/
) else (
    echo [INFO] No hubo cambios respecto al ultimo corte en GitHub.
)

echo.
pause
