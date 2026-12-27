param(
    [Parameter(Mandatory)][ipaddress]$Controller,
    [string]$SdkFolder = 'C:\Program Files\Solomon Technology Corp\AccuPick3D\Version_4.5.2'
)

$ErrorActionPreference = 'Stop'
if (-not [Environment]::Is64BitProcess) { throw 'Use 64-bit PowerShell.' }

# Pair verified against the installed AccuPick 4.5.2 managed declarations.
$expected = @{
    'AuboAPI.dll' = 'B97855E207B96208CCD71DBF0A59EAC233BE9E0CB7B98880D2303967DE0D3CCD'
    'libserviceinterface.dll' = '01A70F1C1CCEF3EEBE803E365A29C681FDCC5EA3CF310A0E80BC5AB5B1AF00FF'
}
foreach ($name in $expected.Keys) {
    $path = Join-Path $SdkFolder $name
    if ((Get-FileHash -LiteralPath $path).Hash -ne $expected[$name]) {
        throw "Different SDK binary: $name. Verify the vendor interface before use."
    }
}

function Check-Result([string]$operation, [int]$code) {
    if ($code -ne 0) { throw "$operation failed ($code)" }
}

$env:Path = "$SdkFolder;$env:Path"
$assembly = [Reflection.Assembly]::LoadFile((Join-Path $SdkFolder 'AuboAPI.dll'))
$api = $assembly.GetType('AuboAPI.AuboFunction', $true)
$waypoint = [Activator]::CreateInstance($assembly.GetType('AuboAPI.AuboProperty+wayPoint_S', $true))
$tool = [Activator]::CreateInstance($assembly.GetType('AuboAPI.AuboProperty+ToolKinematicsParam', $true))
$state = [Activator]::CreateInstance($assembly.GetType('AuboAPI.AuboProperty+RobotState', $true))
[uint16]$context = 0
Check-Result initialize ($api::rs_initialize())
try {
    Check-Result create_context ($api::rs_create_context([ref]$context))
    try {
        Check-Result login ($api::rs_login($context, $Controller.ToString(), 8899))
        try {
            Check-Result get_robot_state ($api::rs_get_robot_state($context, [ref]$state))
            Check-Result get_tool_kinematics ($api::rs_get_tool_kinematics_param($context, [ref]$tool))
            Check-Result get_current_waypoint ($api::rs_get_current_waypoint($context, [ref]$waypoint))
            $offset = $tool.toolInEndPosition
            $p = $waypoint.cartPos
            $q = $waypoint.orientation
            $xyz = @($p.x, $p.y, $p.z)
            $quat = @($q.w, $q.x, $q.y, $q.z)
            $joints = $waypoint.jointpos
            foreach ($value in ($xyz + $quat + $joints)) {
                if ([double]::IsNaN($value) -or [double]::IsInfinity($value)) { throw 'Invalid pose' }
            }
            $norm = $q.w*$q.w + $q.x*$q.x + $q.y*$q.y + $q.z*$q.z
            if ($joints.Length -ne 6 -or [Math]::Abs($norm - 1) -gt 0.001) { throw 'Invalid waypoint' }
            [ordered]@{
                timestamp = [DateTimeOffset]::Now.ToString('o')
                state = $state.ToString()
                tool_offset_m = @($offset.x, $offset.y, $offset.z)
                xyz_m = $xyz
                quaternion_wxyz = $quat
                joints_rad = $joints
                joints_deg = @($joints | ForEach-Object { $_ * 180 / [Math]::PI })
            } | ConvertTo-Json
        } finally {
            Check-Result logout ($api::rs_logout($context))
        }
    } finally {
        Check-Result destroy_context ($api::rs_destory_context($context))
    }
} finally {
    Check-Result uninitialize ($api::rs_uninitialize())
}
