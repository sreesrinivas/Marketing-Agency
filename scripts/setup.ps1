$ErrorActionPreference = "Stop"

$RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $RootDir

Write-Host "[1/3] Setting up Python environment in code\.venv..."
if (Get-Command uv -ErrorAction SilentlyContinue) {
    uv sync --project code
} else {
    py -m venv code\.venv
    code\.venv\Scripts\python.exe -m pip install --upgrade pip
    code\.venv\Scripts\python.exe -m pip install -r code\requirements.txt
}

Write-Host "[2/3] Setting up UI dependencies and building production bundle..."
if (Get-Command npm -ErrorAction SilentlyContinue) {
    npm --prefix code\ui install
    npm --prefix code\ui run build
} else {
    Write-Warning "npm not found; skipping UI build."
}

Write-Host "[3/3] Checking .env..."
if (-not (Test-Path ".env")) {
    Copy-Item "code\.env.example" ".env"
    Write-Host "Created .env from code\.env.example - add your API key before running live LLM mode."
}

Write-Host "Setup complete. Run 'code\.venv\Scripts\python.exe code\main.py' to generate output.csv."
