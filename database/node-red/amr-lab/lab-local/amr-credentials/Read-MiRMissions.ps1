param(
    [ValidateSet('missions', 'status', 'map')][string]$Resource = 'missions',
    [ValidateSet('192.0.2.167', '192.0.2.105', '192.0.2.130', '192.0.2.112')][string]$RobotIp = '192.0.2.167',
    [guid]$MapId
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
. (Join-Path (Split-Path $PSScriptRoot -Parent) 'amr-route-lab/MiRCredentialStore.ps1')
$secure = $null
try {
    $path = Get-MiRCredentialPath $robotIp
    if (!(Test-Path -LiteralPath $path -PathType Leaf)) {
        [Console]::WriteLine('{"error":"account_missing"}')
        exit
    }
    $secure = ConvertTo-SecureString ([IO.File]::ReadAllText($path).Trim())
    $authorization = [pscredential]::new('MiR', $secure).GetNetworkCredential().Password
    $path = if ($Resource -eq 'map') { "maps/$MapId" } else { $Resource }
    $result = Invoke-RestMethod -Method Get -UseBasicParsing -MaximumRedirection 0 -TimeoutSec 6 `
        -Uri "http://$robotIp/api/v2.0.0/$path" `
        -Headers @{ Authorization = $authorization; 'Accept-Language' = 'en_US' }
    if ($Resource -eq 'map') {
        if (!$result.map -or $result.resolution -le 0) {
            [Console]::WriteLine('{"error":"map_missing"}')
            exit
        }
        [Console]::WriteLine((ConvertTo-Json -Compress -InputObject @{
            image = [string]$result.map
            resolution = [double]$result.resolution
            originX = [double]$result.origin_x
            originY = [double]$result.origin_y
            originTheta = [double]$result.origin_theta
        }))
        exit
    }
    if ($Resource -eq 'status') {
        if ($null -eq $result.position.x -or $null -eq $result.position.y -or $null -eq $result.position.orientation) {
            [Console]::WriteLine('{"error":"position_missing"}')
            exit
        }
        [Console]::WriteLine((ConvertTo-Json -Compress -InputObject @{
            x = [double]$result.position.x
            y = [double]$result.position.y
            heading = [double]$result.position.orientation
            mapId = [string]$result.map_id
        }))
        exit
    }
    $missions = @($result | Where-Object { $_.guid -and $_.name } | ForEach-Object {
        @{ id = [string]$_.guid; name = [string]$_.name }
    })
    [Console]::WriteLine((ConvertTo-Json -Compress -Depth 4 -InputObject @{ missions = $missions }))
} catch {
    $status = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
    [Console]::WriteLine((ConvertTo-Json -Compress -InputObject @{ error = 'mir_unavailable'; status = $status }))
} finally {
    if ($null -ne $secure) { $secure.Dispose() }
}
