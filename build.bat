@echo off
setlocal

:: RebelDraw Windows Build & Packaging Script
:: Automates packaging and installer creation for Windows.
:: Requires Node.js >= 22.13.0 (winget install OpenJS.NodeJS.LTS)

:: Ensure we are in the project root
if not exist "package.json" (
    echo Error: package.json not found. Please run this script from the project root.
    exit /b 1
)

if "%~1"=="" (
    call :show_help
    exit /b 1
)

if /i "%~1"=="--help" goto :opt_help
if /i "%~1"=="-h" goto :opt_help
if /i "%~1"=="/?" goto :opt_help
if /i "%~1"=="--local" goto :opt_local
if /i "%~1"=="--exe" goto :opt_exe
if /i "%~1"=="--installer" goto :opt_exe
if /i "%~1"=="--make" goto :opt_exe
if /i "%~1"=="--clean" goto :opt_clean

echo Invalid option: %~1
echo.
call :show_help
exit /b 1

:opt_help
call :show_help
exit /b 0

:opt_local
call :check_node
if errorlevel 1 exit /b 1
call :check_deps
if errorlevel 1 exit /b 1
node scripts\sync-version.js
echo Building local unpacked Windows app...
call npm run package_no_sign
if errorlevel 1 (
    echo Error: Build failed.
    exit /b 1
)
echo Build complete! Check the 'out\' directory.
exit /b 0

:opt_exe
call :check_node
if errorlevel 1 exit /b 1
call :check_deps
if errorlevel 1 exit /b 1
node scripts\sync-version.js
echo Building Windows installer ^(RebelDraw.Setup.exe^) and ZIP...
call npm run make
if errorlevel 1 (
    echo Error: Installer build failed.
    exit /b 1
)
echo Installer build complete! Check the 'out\make\' directory.
exit /b 0

:opt_clean
echo Cleaning build directories...
if exist "out" rmdir /s /q "out"
if exist ".webpack" rmdir /s /q ".webpack"
echo Cleanup complete.
exit /b 0

:check_node
where node >nul 2>&1
if errorlevel 1 (
    echo Error: Node.js not found in PATH.
    echo Please install Node.js ^>= 22.13.0 ^(e.g., winget install OpenJS.NodeJS.LTS^).
    exit /b 1
)
where npm >nul 2>&1
if errorlevel 1 (
    echo Error: npm not found in PATH.
    exit /b 1
)
exit /b 0

:check_deps
if not exist "node_modules" (
    echo Installing dependencies...
    call npm install
    if errorlevel 1 (
        echo Error: npm install failed.
        exit /b 1
    )
)
exit /b 0

:show_help
echo Usage: build.bat [option]
echo.
echo Options:
echo   --local      Build a local, unpacked Windows app in out\ ^(fastest for testing^)
echo   --exe        Build Windows installer ^(RebelDraw.Setup.exe^) and ZIP in out\make\
echo   --clean      Remove the 'out\' and '.webpack\' directories
echo   --help       Show this help message
exit /b 0
