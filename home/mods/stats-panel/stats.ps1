$ErrorActionPreference = 'SilentlyContinue'
$M = " $env:SP_M "
$cpu0 = Get-CimInstance Win32_PerfRawData_PerfOS_Processor -Filter "Name='_Total'"
$pp0 = @{}; if ($M.Contains(' procs ')) { Get-CimInstance Win32_PerfRawData_PerfProc_Process | ForEach-Object { $pp0[$_.IDProcess] = $_ } }
$o = Get-CimInstance Win32_OperatingSystem
$ds = @(Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | Where-Object Size | Sort-Object { $_.DeviceID -ne $env:SystemDrive }, DeviceID)
$d = $ds | Where-Object DeviceID -eq $env:SystemDrive
"os=windows"; "osv=$($o.Caption)"
if ($M.Contains(' ident ')) { $a = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Environment').PROCESSOR_ARCHITECTURE; if ($a -eq 'AMD64') { $a = 'x86_64' } elseif ($a -eq 'ARM64') { $a = 'arm64' }; "arch=$a"; $c = Get-CimInstance Win32_ComputerSystem; "virt=$(if ("$($c.Manufacturer) $($c.Model)" -match 'Virtual|VMware|KVM|QEMU|Xen|Parallels|Bochs') { 'vm' } else { 'none' })" }
 "cores=$env:NUMBER_OF_PROCESSORS"; "up=$([int]((Get-Date) - $o.LastBootUpTime).TotalSeconds)"
"mem=$([int](100 * (1 - $o.FreePhysicalMemory / $o.TotalVisibleMemorySize)))"; "memtotal=$($o.TotalVisibleMemorySize)"; "memused=$($o.TotalVisibleMemorySize - $o.FreePhysicalMemory)"
$pf = Get-CimInstance Win32_PageFileUsage
"swapused=$(($pf | Measure-Object CurrentUsage -Sum).Sum)M"; "swaptotal=$(($pf | Measure-Object AllocatedBaseSize -Sum).Sum)M"
"disk=$([int](100 * (1 - $d.FreeSpace / $d.Size)))"; "disktotal=$([long]($d.Size / 1024))"; "diskfree=$([long]($d.FreeSpace / 1024))"
$ds | ForEach-Object { "vol=$([int](100 * (1 - $_.FreeSpace / $_.Size))) $([long]($_.Size / 1024)) $([long]($_.FreeSpace / 1024)) $($_.DeviceID)" }
$n = if ($M.Contains(' net ')) { [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object { $_.OperationalStatus -eq 'Up' -and $_.GetIPProperties().GatewayAddresses.Count } | Select-Object -First 1 }
if ($n) { $s = $n.GetIPStatistics(); "netdev=$($n.Name)"; "ip=$(($n.GetIPProperties().UnicastAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' } | Select-Object -First 1).Address)"; "rx=$($s.BytesReceived)"; "tx=$($s.BytesSent)"; "nettype=$($n.NetworkInterfaceType)" }
if ($M.Contains(' ping ')) { $p = Test-Connection 1.1.1.1 -Count 1; if ($p) { "ping=$($p.ResponseTime)" } }
$b = Get-CimInstance Win32_Battery | Select-Object -First 1
if ($b) { "battpct=$($b.EstimatedChargeRemaining)"; "battstate=$(if ($b.BatteryStatus -eq 1) { 'Discharging' } elseif ($b.BatteryStatus -eq 2 -or $b.BatteryStatus -eq 3) { 'Full' } else { 'Charging' })"; if ($b.BatteryStatus -eq 1 -and $b.EstimatedRunTime -lt 71582788) { "battmin=$($b.EstimatedRunTime)" } }
$nv = Get-Command nvidia-smi
if ($M.Contains(' gpu ') -and $nv) { "nvidia=$(nvidia-smi --query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu --format=csv,noheader,nounits | Select-Object -First 1)" }
if ($M.Contains(' gpu ') -and -not $nv) { $g = (Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Where-Object { $_.Name -like '*engtype_3D' } | Measure-Object UtilizationPercentage -Sum).Sum; $v = Get-CimInstance Win32_VideoController | Select-Object -First 1; if ($v -and $g -ne $null) { "gpu=$([int][math]::Min(100, $g))"; "gpuname=$($v.Name)" } }
$lhm = @(Get-CimInstance -Namespace root/LibreHardwareMonitor -ClassName Sensor -ErrorAction SilentlyContinue | ForEach-Object { [pscustomobject]@{ t = $_.SensorType; id = $_.Identifier; v = [double]$_.Value } })
if (-not $lhm) { try { $q = [System.Collections.Queue]::new(); $q.Enqueue((Invoke-RestMethod http://localhost:8085/data.json -TimeoutSec 1)); while ($q.Count) { $x = $q.Dequeue(); $v = (($x.Value -replace ',', '.') -replace '[^0-9.\-]', '') -as [double]; if ($x.SensorId -and $v -ne $null) { $lhm += [pscustomobject]@{ t = $x.Type; id = $x.SensorId; v = $v } }; foreach ($c in $x.Children) { $q.Enqueue($c) } } } catch {} }
if ($lhm) { $t = ($lhm | Where-Object { $_.t -eq 'Temperature' -and $_.id -match '^/(amd|intel)cpu/' } | Measure-Object v -Maximum).Maximum; if ($t) { "temp=$t" }; $f = ($lhm | Where-Object { $_.t -eq 'Fan' } | Measure-Object v -Maximum).Maximum; if ($f -ne $null) { "fan=$f" } }
$tl = @(); if ($nv) { $tl += 'nvidia-smi' }; if (Get-Command winget) { $tl += 'winget' }; if ($lhm -or (Get-Process LibreHardwareMonitor -ErrorAction SilentlyContinue) -or (Test-Path "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\LibreHardwareMonitor*") -or (Test-Path "$env:ProgramFiles\WinGet\Packages\LibreHardwareMonitor*") -or (Test-Path "$env:ProgramFiles\LibreHardwareMonitor*")) { $tl += 'lhm' }
"tools=$($tl -join ' ')"
$cpu1 = Get-CimInstance Win32_PerfRawData_PerfOS_Processor -Filter "Name='_Total'"
"cpu=$([int][math]::Max(0, 100 * (1 - ($cpu1.PercentProcessorTime - $cpu0.PercentProcessorTime) / ($cpu1.Timestamp_Sys100NS - $cpu0.Timestamp_Sys100NS))))"
if ($M.Contains(' procs ')) { Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object { $_.Name -ne '_Total' -and $_.Name -ne 'Idle' -and $_.IDProcess -ne $PID -and $pp0.ContainsKey($_.IDProcess) } | ForEach-Object { $a = $pp0[$_.IDProcess]; [pscustomobject]@{ c = [int](100 * ($_.PercentProcessorTime - $a.PercentProcessorTime) / ($_.Timestamp_Sys100NS - $a.Timestamp_Sys100NS)); r = $_.WorkingSetPrivate; n = $_.Name } } | Sort-Object c -Descending | Select-Object -First 3 | ForEach-Object { "proc=$($_.c) $([long]($_.r / 1024)) $($_.n)" } }
