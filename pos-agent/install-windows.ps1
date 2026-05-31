# Salon OS POS 打印代理 · Windows 安装(注册计划任务,开机自启)
# 用法(管理员 PowerShell):
#   .\install-windows.ps1 -ExePath "C:\SalonPOS\salon-pos-agent-windows-x64.exe"
param(
  [string]$ExePath = "$PSScriptRoot\salon-pos-agent-windows-x64.exe",
  [string]$Driver = "mock",
  [int]$Port = 19911
)

if (-not (Test-Path $ExePath)) {
  Write-Error "找不到可执行文件: $ExePath"
  exit 1
}

$taskName = "SalonPOSAgent"
$action = New-ScheduledTaskAction -Execute $ExePath
$trigger = New-ScheduledTaskTrigger -AtLogOn
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
$env1 = @{ POS_PRINTER_DRIVER = $Driver; POS_AGENT_PORT = "$Port" }

# 设环境变量(用户级,供任务继承)
foreach ($k in $env1.Keys) { [Environment]::SetEnvironmentVariable($k, $env1[$k], "User") }

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Force -Description "Salon OS local POS print/cash-drawer agent"
Start-ScheduledTask -TaskName $taskName

Write-Host "已注册并启动计划任务 '$taskName'。代理监听 http://127.0.0.1:$Port (driver=$Driver)。"
Write-Host "卸载:Unregister-ScheduledTask -TaskName $taskName -Confirm:`$false"
