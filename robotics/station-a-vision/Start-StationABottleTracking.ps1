param([string]$Model, [string]$PythonPath)

$ErrorActionPreference = 'Stop'
$capstone = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).ProviderPath
if (-not $Model) {
    $Model = Join-Path $capstone 'station-a-bottles/smoke-provisional/runs/station-a-smoke/weights/best.pt'
}
$weights = (Resolve-Path -LiteralPath $Model).ProviderPath
if (-not $PythonPath) {
    $PythonPath = Join-Path $capstone '.venv-bottle-drafts/Scripts/python.exe'
}
$python = (Resolve-Path -LiteralPath $PythonPath).ProviderPath
$server = Join-Path $PSScriptRoot 'bottle_live_server.py'
$out = Join-Path $capstone 'output/bottle-live'
New-Item -ItemType Directory -Path $out -Force | Out-Null
$env:YOLO_CONFIG_DIR = Join-Path $capstone 'output/bottle-drafts/yolo-config'

$process = Start-Process -FilePath $python -ArgumentList @('-u', '-B', ('"' + $server + '"'), '--model', ('"' + $weights + '"')) `
    -WorkingDirectory $capstone -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput (Join-Path $out 'server.log') -RedirectStandardError (Join-Path $out 'server-errors.log')
for ($attempt = 0; $attempt -lt 20; $attempt++) {
    if ($process.HasExited) { throw "Bottle tracking stopped during startup. See $(Join-Path $out 'server-errors.log')" }
    if (Select-String -LiteralPath (Join-Path $out 'server.log') -Pattern 'RealSense bottle tracking ready' -Quiet -ErrorAction SilentlyContinue) {
        Write-Output "Bottle tracking ready at http://127.0.0.1:1887 (PID $($process.Id))"
        return
    }
    Start-Sleep -Milliseconds 500
}
throw "Bottle tracking has not reported readiness. See $(Join-Path $out 'server-errors.log')"
