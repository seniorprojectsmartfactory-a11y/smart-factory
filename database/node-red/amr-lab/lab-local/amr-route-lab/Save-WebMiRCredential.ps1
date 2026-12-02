$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'MiRCredentialStore.ps1')

$password = $null
$secureAuthorization = $null
try {
    [Console]::InputEncoding = [Text.Encoding]::UTF8
    $form = [Console]::In.ReadToEnd() | ConvertFrom-Json
    if ($form.mode -eq 'header') {
        $secureAuthorization = ConvertTo-SecureString $form.secret -AsPlainText -Force
    } else {
        $password = ConvertTo-SecureString $form.secret -AsPlainText -Force
        $secureAuthorization = ConvertTo-SecureString (New-MiRAuthorization $form.username $password) -AsPlainText -Force
    }
    Save-MiRCredential $form.ip $secureAuthorization
    [Console]::WriteLine('saved')
} catch {
    $failure = [regex]::Match($_.Exception.Message, '^MiR authentication check failed \((\d{3}|connection failed)\)')
    if ($failure.Success) {
        [Console]::WriteLine('check:' + $failure.Groups[1].Value)
    } else {
        [Console]::WriteLine('storage')
    }
    exit 1
} finally {
    if ($null -ne $password) { $password.Dispose() }
    if ($null -ne $secureAuthorization) { $secureAuthorization.Dispose() }
}
