Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$base = 'http://127.0.0.1:1881'
$route = '/vision-qc-test'
$headers = @{ 'Node-RED-API-Version' = 'v2' }
$flowPath = Join-Path $PSScriptRoot 'station-a-realsense-rgb.flow.json'
$packaged = Get-Content -LiteralPath $flowPath -Raw -Encoding UTF8 | ConvertFrom-Json
$replacement = $packaged | Where-Object type -eq 'function'
$expectedResponse = $packaged | Where-Object type -eq 'http response'

try {
    $current = Invoke-RestMethod -Uri "$base/flows" -Headers $headers -TimeoutSec 5
} catch {
    throw "Cannot access the Node-RED editor API on port 1881. Open $base in Node-RED and sign in if prompted. Details: $($_.Exception.Message)"
}
if (-not $current.rev -or -not $current.flows) {
    throw 'Node-RED did not return a flow revision and configuration.'
}

$routes = @($current.flows | Where-Object {
    $_.type -eq 'http in' -and $_.url -eq $route -and $_.method -eq 'get'
})
if ($routes.Count -ne 1) {
    throw 'Expected one GET /vision-qc-test node in the existing flow. No changes were deployed.'
}
$entry = $routes[0]
$render = @($current.flows | Where-Object {
    $_.type -eq 'function' -and $_.z -eq $entry.z -and $_.name -eq $replacement.name
})
$response = @($current.flows | Where-Object {
    $_.type -eq 'http response' -and $_.z -eq $entry.z -and $_.name -eq $expectedResponse.name
})
if ($render.Count -ne 1 -or $response.Count -ne 1 -or
    @($entry.wires[0]).Count -ne 1 -or @($render[0].wires[0]).Count -ne 1 -or
    $entry.wires[0][0] -ne $render[0].id -or $render[0].wires[0][0] -ne $response[0].id -or
    $render[0].func -notmatch 'station-a-realsense-rgb-last-live-result') {
    throw 'The camera route wiring differs from the expected RealSense flow. No changes were deployed.'
}

if ($render[0].func -ne $replacement.func) {
    $render[0].func = $replacement.func
    $headers['Node-RED-Deployment-Type'] = 'nodes'
    $payload = @{ rev = $current.rev; flows = $current.flows } | ConvertTo-Json -Depth 100 -Compress
    Invoke-RestMethod -Uri "$base/flows" -Method Post -Headers $headers -TimeoutSec 10 `
        -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($payload)) | Out-Null
}

$page = Invoke-WebRequest -Uri "$base$route" -UseBasicParsing -TimeoutSec 5
if ($page.Content -notmatch 'id="reference"' -or $page.Content -notmatch 'id="overlay"') {
    throw 'The camera route did not return the object-detection controls.'
}
Write-Output "Object detection is ready at $base$route"
