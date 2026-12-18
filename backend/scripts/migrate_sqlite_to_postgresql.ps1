param(
    [Parameter(Mandatory = $true)]
    [string]$Python,

    [switch]$LoadIntoPostgresql
)

$ErrorActionPreference = "Stop"
$Backend = Split-Path -Parent $PSScriptRoot
$SourceDatabase = Join-Path $Backend "db.sqlite3"
$BackupDirectory = Join-Path $Backend "backups"
$Timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$BackupFile = Join-Path $BackupDirectory ("db.sqlite3." + $Timestamp + ".bak")
$DataFile = Join-Path $BackupDirectory ("platepulse-data." + $Timestamp + ".json")

New-Item -ItemType Directory -Force -Path $BackupDirectory | Out-Null

if (-not (Test-Path $SourceDatabase)) {
    throw "SQLite database not found: $SourceDatabase"
}

& $Python -c "import sqlite3,sys; src=sqlite3.connect(sys.argv[1]); dst=sqlite3.connect(sys.argv[2]); src.backup(dst); dst.close(); src.close()" $SourceDatabase $BackupFile
if ($LASTEXITCODE -ne 0) { throw "SQLite backup failed." }

Push-Location $Backend
try {
    & $Python manage.py dumpdata accounts operations --natural-foreign --natural-primary --indent 2 --output $DataFile
    if ($LASTEXITCODE -ne 0) { throw "Application-data export failed." }

    if ($LoadIntoPostgresql) {
        & $Python manage.py migrate --noinput
        if ($LASTEXITCODE -ne 0) { throw "PostgreSQL migrations failed." }
        & $Python manage.py loaddata $DataFile
        if ($LASTEXITCODE -ne 0) { throw "PostgreSQL data load failed." }
    }
}
finally {
    Pop-Location
}

Write-Output "SQLite backup: $BackupFile"
Write-Output "Application data export: $DataFile"
if (-not $LoadIntoPostgresql) {
    Write-Output "Data load was not performed. Review the export, configure PostgreSQL, then rerun with -LoadIntoPostgresql."
}
