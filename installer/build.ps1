# SightOS Build Script for Windows
# Run this script as Administrator

param(
    [switch]$Clean = $false,
    [switch]$Install = $false,
    [switch]$Package = $false,
    [switch]$All = $false
)

$ErrorActionPreference = "Stop"

# Configuration
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$ElectronDir = Join-Path $ProjectRoot "electron-app"
$PythonDir = Join-Path $ProjectRoot "python-backend"
$DistDir = Join-Path $ProjectRoot "dist"
$PythonVersion = "3.11.5"

function Write-Header {
    param([string]$Message)
    Write-Host "`n========================================" -ForegroundColor Cyan
    Write-Host $Message -ForegroundColor Cyan
    Write-Host "========================================`n" -ForegroundColor Cyan
}

function Clean-Build {
    Write-Header "Cleaning previous builds..."
    
    if (Test-Path $DistDir) {
        Remove-Item -Recurse -Force $DistDir
        Write-Host "✓ Removed dist directory" -ForegroundColor Green
    }
    
    # Clean node modules
    $NodeModules = Join-Path $ElectronDir "node_modules"
    if (Test-Path $NodeModules) {
        Remove-Item -Recurse -Force $NodeModules
        Write-Host "✓ Removed node_modules" -ForegroundColor Green
    }
    
    # Clean Python virtual environment
    $PythonVenv = Join-Path $PythonDir "venv"
    if (Test-Path $PythonVenv) {
        Remove-Item -Recurse -Force $PythonVenv
        Write-Host "✓ Removed Python virtual environment" -ForegroundColor Green
    }
}

function Install-Dependencies {
    Write-Header "Installing dependencies..."
    
    # Check if Node.js is installed
    try {
        $NodeVersion = node --version
        Write-Host "✓ Node.js $NodeVersion" -ForegroundColor Green
    } catch {
        Write-Host "✗ Node.js is not installed. Please install Node.js 18+ from https://nodejs.org/" -ForegroundColor Red
        exit 1
    }
    
    # Check if Python is installed
    try {
        $PythonVersion = python --version
        Write-Host "✓ Python $PythonVersion" -ForegroundColor Green
    } catch {
        Write-Host "✗ Python is not installed. Please install Python 3.8+ from https://python.org/" -ForegroundColor Red
        exit 1
    }
    
    # Install Node.js dependencies
    Write-Host "Installing Node.js dependencies..." -ForegroundColor Yellow
    Set-Location $ElectronDir
    npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "✗ Failed to install Node.js dependencies" -ForegroundColor Red
        exit 1
    }
    Write-Host "✓ Node.js dependencies installed" -ForegroundColor Green
    
    # Create Python virtual environment
    Write-Host "Setting up Python virtual environment..." -ForegroundColor Yellow
    Set-Location $PythonDir
    python -m venv venv
    
    # Install Python dependencies
    $PipPath = Join-Path $PythonDir "venv\Scripts\pip.exe"
    & $PipPath install --upgrade pip
    & $PipPath install -r requirements.txt
    
    if ($LASTEXITCODE -ne 0) {
        Write-Host "✗ Failed to install Python dependencies" -ForegroundColor Red
        exit 1
    }
    Write-Host "✓ Python dependencies installed" -ForegroundColor Green
    
    # Download Tesseract if not present
    $TesseractPath = "C:\Program Files\Tesseract-OCR\tesseract.exe"
    if (-not (Test-Path $TesseractPath)) {
        Write-Host "Tesseract OCR not found. Downloading..." -ForegroundColor Yellow
        $TesseractUrl = "https://github.com/UB-Mannheim/tesseract/releases/download/v5.3.1/tesseract-ocr-w64-setup-v5.3.1.20231005.exe"
        $InstallerPath = Join-Path $env:TEMP "tesseract-setup.exe"
        
        Invoke-WebRequest -Uri $TesseractUrl -OutFile $InstallerPath
        Write-Host "Please install Tesseract OCR from: $InstallerPath" -ForegroundColor Yellow
        Write-Host "Default installation path: C:\Program Files\Tesseract-OCR\" -ForegroundColor Yellow
        Start-Process -Wait -FilePath $InstallerPath
    } else {
        Write-Host "✓ Tesseract OCR found at $TesseractPath" -ForegroundColor Green
    }
}

function Package-Application {
    Write-Header "Packaging SightOS application..."
    
    Set-Location $ElectronDir
    
    # Build the application
    Write-Host "Building Electron application..." -ForegroundColor Yellow
    npm run build:win
    
    if ($LASTEXITCODE -ne 0) {
        Write-Host "✗ Build failed" -ForegroundColor Red
        exit 1
    }
    
    # Find the built executable
    $ExePath = Get-ChildItem -Path $DistDir -Filter "*.exe" -Recurse | Select-Object -First 1
    
    if ($ExePath) {
        Write-Host "✓ Application packaged successfully!" -ForegroundColor Green
        Write-Host "Executable: $($ExePath.FullName)" -ForegroundColor Green
        
        # Create portable version
        $PortableDir = Join-Path $DistDir "SightOS Portable"
        if (-not (Test-Path $PortableDir)) {
            New-Item -ItemType Directory -Path $PortableDir
        }
        
        Copy-Item $ExePath.FullName -Destination (Join-Path $PortableDir "SightOS.exe")
        
        # Copy Python backend
        $PythonDist = Join-Path $PortableDir "python-backend"
        Copy-Item $PythonDir -Destination $PythonDist -Recurse -Force
        
        # Remove unnecessary files from Python backend
        $ItemsToRemove = @("__pycache__", "*.pyc", "test*", "*.log")
        foreach ($pattern in $ItemsToRemove) {
            Get-ChildItem -Path $PythonDist -Include $pattern -Recurse | Remove-Item -Recurse -Force
        }
        
        Write-Host "✓ Portable version created in: $PortableDir" -ForegroundColor Green
    } else {
        Write-Host "✗ Could not find built executable" -ForegroundColor Red
    }
}

function Create-Installer {
    Write-Header "Creating installer..."
    
    # Check if Inno Setup is installed
    $InnoSetupPath = "C:\Program Files (x86)\Inno Setup 6\ISCC.exe"
    if (-not (Test-Path $InnoSetupPath)) {
        Write-Host "Inno Setup not found. Creating simple installer..." -ForegroundColor Yellow
        
        # Create batch installer
        $BatchInstaller = @"
@echo off
echo Installing SightOS...
echo.

REM Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo Python is not installed. Please install Python 3.8+ from https://python.org/
    pause
    exit /b 1
)

REM Check Node.js
node --version >nul 2>&1
if errorlevel 1 (
    echo Node.js is not installed. Please install Node.js 18+ from https://nodejs.org/
    pause
    exit /b 1
)

REM Create desktop shortcut
echo Creating shortcuts...
powershell -Command "`$WshShell = New-Object -ComObject WScript.Shell; `$Shortcut = `$WshShell.CreateShortcut(`"`$Home\Desktop\SightOS.lnk`"); `$Shortcut.TargetPath = `"%~dp0SightOS.exe`"; `$Shortcut.Save()"

echo.
echo Installation complete!
echo You can now run SightOS from your desktop shortcut.
pause
"@
        
        $BatchPath = Join-Path $DistDir "Install-SightOS.bat"
        $BatchInstaller | Out-File -FilePath $BatchPath -Encoding ASCII
        
        Write-Host "✓ Simple installer created: $BatchPath" -ForegroundColor Green
    } else {
        Write-Host "✓ Inno Setup found, creating proper installer..." -ForegroundColor Green
        
        # Inno Setup script would go here
        # This is a simplified version
    }
}

# Main execution
try {
    if ($Clean -or $All) {
        Clean-Build
    }
    
    if ($Install -or $All) {
        Install-Dependencies
    }
    
    if ($Package -or $All) {
        Package-Application
        Create-Installer
    }
    
    if (-not ($Clean -or $Install -or $Package -or $All)) {
        Write-Host "Usage: .\build.ps1 [-Clean] [-Install] [-Package] [-All]" -ForegroundColor Yellow
        Write-Host "  -Clean    : Clean previous builds" -ForegroundColor Yellow
        Write-Host "  -Install  : Install dependencies" -ForegroundColor Yellow
        Write-Host "  -Package  : Package application" -ForegroundColor Yellow
        Write-Host "  -All      : Run all steps" -ForegroundColor Yellow
    }
    
    Write-Header "Build process completed!"
    
} catch {
    Write-Host "Error: $_" -ForegroundColor Red
    exit 1
}