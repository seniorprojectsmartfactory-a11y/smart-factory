function Get-MiRCredentialPath([string]$RobotIp) {
    $address = $null
    if (![Net.IPAddress]::TryParse($RobotIp, [ref]$address) -or
        $address.AddressFamily -ne [Net.Sockets.AddressFamily]::InterNetwork -or
        $address.ToString() -ne $RobotIp) {
        throw 'Use an IPv4 address such as 192.0.2.105.'
    }
    $folder = Join-Path $env:LOCALAPPDATA 'AMR Route Lab'
    if ($RobotIp -eq '192.0.2.105') { return Join-Path $folder 'MiR105.credential' }
    Join-Path $folder "MiR-$RobotIp.credential"
}

function New-MiRAuthorization([string]$Username, [System.Security.SecureString]$Password) {
    $sha = [Security.Cryptography.SHA256]::Create()
    $bytes = $null
    $headerBytes = $null
    try {
        $credential = [pscredential]::new($Username, $Password)
        $bytes = [Text.Encoding]::UTF8.GetBytes($credential.GetNetworkCredential().Password)
        $hash = [BitConverter]::ToString($sha.ComputeHash($bytes)).Replace('-', '').ToLowerInvariant()
        $headerBytes = [Text.Encoding]::UTF8.GetBytes("${Username}:$hash")
        'Basic ' + [Convert]::ToBase64String($headerBytes)
    } finally {
        $sha.Dispose()
        if ($null -ne $bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
        if ($null -ne $headerBytes) { [Array]::Clear($headerBytes, 0, $headerBytes.Length) }
    }
}

function Save-MiRCredential([string]$RobotIp, [System.Security.SecureString]$SecureAuthorization) {
    $path = Get-MiRCredentialPath $RobotIp
    $authorization = [pscredential]::new('MiR', $SecureAuthorization).GetNetworkCredential().Password.Trim()
    if ($authorization -notmatch '^Basic [A-Za-z0-9+/]+=*$') { throw 'Invalid MiR Authorization value.' }
    try {
        $null = Invoke-WebRequest -UseBasicParsing -MaximumRedirection 0 -TimeoutSec 6 `
            -Uri "http://$RobotIp/api/v2.0.0/missions" `
            -Headers @{ Authorization = $authorization; 'Accept-Language' = 'en_US' }
    } catch {
        $code = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 'connection failed' }
        throw "MiR authentication check failed ($code). The saved credential was not changed."
    }
    $null = New-Item -ItemType Directory -Force -Path (Split-Path -Parent $path)
    $temporary = "$path.$([guid]::NewGuid()).tmp"
    $backup = "$temporary.bak"
    try {
        ConvertFrom-SecureString $SecureAuthorization | Set-Content -LiteralPath $temporary -Encoding ASCII
        if (Test-Path -LiteralPath $path -PathType Leaf) {
            [IO.File]::Replace($temporary, $path, $backup)
        } else {
            [IO.File]::Move($temporary, $path)
        }
    } finally {
        if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary -Force }
        if (Test-Path -LiteralPath $backup) { Remove-Item -LiteralPath $backup -Force }
    }
}
