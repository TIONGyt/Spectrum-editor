$ErrorActionPreference = "SilentlyContinue"
$port = 3000

Write-Host "[INFO] Mencari proses yang sedang LISTEN pada port $port..."

# Prefer the Windows TCP cmdlet, then fall back to netstat for older systems.
$pids = @()
try {
    $pids = @(Get-NetTCPConnection -LocalPort $port -State Listen |
        Select-Object -ExpandProperty OwningProcess -Unique)
} catch {
    $pids = @()
}

if ($pids.Count -eq 0) {
    $lines = & netstat.exe -ano -p tcp
    foreach ($line in $lines) {
        if ($line -match "^\s*TCP\s+\S+:$port\s+\S+\s+LISTENING\s+(\d+)\s*$") {
            $pids += [int]$Matches[1]
        }
    }
    $pids = @($pids | Select-Object -Unique)
}

if ($pids.Count -eq 0) {
    Write-Host "[OK] Port $port sudah kosong."
    exit 0
}

foreach ($processId in $pids) {
    if ([int]$processId -gt 0) {
        Write-Host "[INFO] Menghentikan PID $processId yang memakai port $port..."
        & taskkill.exe /PID $processId /T /F | Out-Host
    }
}

# Wait until the port is released.
for ($attempt = 0; $attempt -lt 20; $attempt++) {
    Start-Sleep -Milliseconds 500
    $stillListening = @()
    try {
        $stillListening = @(Get-NetTCPConnection -LocalPort $port -State Listen)
    } catch {
        $stillListening = @()
    }

    if ($stillListening.Count -eq 0) {
        $netstatLines = & netstat.exe -ano -p tcp
        $stillListening = @($netstatLines | Where-Object {
            $_ -match "^\s*TCP\s+\S+:$port\s+\S+\s+LISTENING\s+\d+\s*$"
        })
    }

    if ($stillListening.Count -eq 0) {
        Write-Host "[OK] Port $port berhasil dikosongkan."
        exit 0
    }
}

Write-Host "[ERROR] Port $port masih digunakan setelah proses dihentikan."
exit 1
