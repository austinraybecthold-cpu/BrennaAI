#requires -Version 7.2
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[a-zA-Z0-9_-]+$')][string]$SourceService,
    [Parameter(Mandatory)][ValidatePattern('^[a-zA-Z0-9_-]+$')][string]$RestoreService,
    [Parameter(Mandatory)][ValidateNotNullOrEmpty()][string[]]$Tables,
    [Parameter(Mandatory)][ValidateScript({ Test-Path -LiteralPath $_ -PathType Container })]
    [string]$EncryptedWorkDirectory
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if ($SourceService -eq $RestoreService) { throw 'Use a dedicated isolated restore service.' }
foreach ($table in $Tables) {
    if ($table -cnotmatch '^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$') {
        throw 'Every table must be a lowercase schema.table identifier.'
    }
}
if ($env:PGPASSWORD) { throw 'Use protected libpq service/pass files instead of PGPASSWORD.' }

function Invoke-Pg {
    param([string]$Tool, [string[]]$PgArgs)
    $output = & $Tool @PgArgs
    if ($LASTEXITCODE -ne 0) { throw "$Tool exited with code $LASTEXITCODE." }
    return $output
}

function Get-RowCount {
    param([string]$Connection, [string]$Table)
    $schema, $relation = $Table.Split('.')
    $qualified = '"' + $schema + '"."' + $relation + '"'
    $lines = @(Invoke-Pg -Tool psql -PgArgs @(
        '-X', '-w', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-d', $Connection,
        '-c', "SELECT count(*) FROM $qualified;"
    ))
    if ($lines.Count -ne 1 -or "$($lines[0])" -notmatch '^\d+$') {
        throw "Invalid row count for $Table."
    }
    return [long]$lines[0]
}

$source = "service=$SourceService"
$maintenance = "service=$RestoreService dbname=postgres"
$database = 'brenna_drill_' + [guid]::NewGuid().ToString('N')
$restore = "service=$RestoreService dbname=$database"
$dump = Join-Path $EncryptedWorkDirectory "$database.dump"
$created = $false
$cleanupErrors = [System.Collections.Generic.List[string]]::new()
$started = [DateTimeOffset]::UtcNow

try {
    $before = @{}
    foreach ($table in $Tables) { $before[$table] = Get-RowCount -Connection $source -Table $table }
    Invoke-Pg -Tool pg_dump -PgArgs @('-w', '-Fc', '-f', $dump, '-d', $source) | Out-Null
    $archiveHash = (Get-FileHash -LiteralPath $dump -Algorithm SHA256).Hash
    foreach ($table in $Tables) {
        if ((Get-RowCount -Connection $source -Table $table) -ne $before[$table]) {
            throw "Source counts changed during dump for $table."
        }
    }

    Invoke-Pg -Tool psql -PgArgs @('-X','-w','-v','ON_ERROR_STOP=1','-d',$maintenance,
        '-c', "CREATE DATABASE $database TEMPLATE template0;") | Out-Null
    $created = $true
    Invoke-Pg -Tool psql -PgArgs @('-X','-w','-v','ON_ERROR_STOP=1','-d',$restore,
        '-c',"CREATE EXTENSION IF NOT EXISTS timescaledb; SELECT timescaledb_pre_restore();") | Out-Null
    Invoke-Pg -Tool pg_restore -PgArgs @('-w','--exit-on-error','--no-owner','--no-privileges',
        '-d',$restore,$dump) | Out-Null
    Invoke-Pg -Tool psql -PgArgs @('-X','-w','-v','ON_ERROR_STOP=1','-d',$restore,
        '-c','SELECT timescaledb_post_restore();') | Out-Null
    foreach ($table in $Tables) {
        $count = Get-RowCount -Connection $restore -Table $table
        if ($count -ne $before[$table]) {
            throw "Restore row count mismatch for $table."
        }
        Write-Output ([pscustomobject]@{ Table = $table; RestoredRows = $count })
    }
}
finally {
    if ($created) {
        try {
            Invoke-Pg -Tool psql -PgArgs @('-X','-w','-v','ON_ERROR_STOP=1','-d',$maintenance,
                '-c',"DROP DATABASE $database WITH (FORCE);") | Out-Null
        } catch { $cleanupErrors.Add("Temporary database cleanup failed for $database.") }
    }
    if (Test-Path -LiteralPath $dump) {
        try { Remove-Item -LiteralPath $dump -Force }
        catch { $cleanupErrors.Add("Temporary dump cleanup failed for $database.dump.") }
    }
    if ($cleanupErrors.Count) {
        throw ($cleanupErrors -join ' ')
    }
}
Write-Output ([pscustomobject]@{
    Result = 'passed'; ArchiveSHA256 = $archiveHash; StartedUtc = $started;
    EndedUtc = [DateTimeOffset]::UtcNow; TemporaryDatabase = $database
})
