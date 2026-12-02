<#
.SYNOPSIS
One-command Windows-to-Linux remote provisioning script for Brian Mayberry's host over Tailscale SSH.

.EXAMPLE
.\scripts\provision_brian_remote.ps1 -TailscaleIp "100.101.102.103" -Domain "app.brenna.ai"
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$TailscaleIp,

    [Parameter(Mandatory = $false)]
    [string]$SshUser = "deploy",

    [Parameter(Mandatory = $false)]
    [string]$Domain = "localhost",

    [Parameter(Mandatory = $false)]
    [string]$RemoteDir = "/opt/brenna-ai",

    [switch]$DryRun
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$BootstrapSh = Join-Path $PSScriptRoot "bootstrap_linux_prod.sh"

Write-Host "=== BrennaAI Remote Linux Provisioner (Windows -> Tailscale SSH) ===" -ForegroundColor Cyan
Write-Host "Target: $SshUser@$TailscaleIp | Domain: $Domain | Dir: $RemoteDir"

if ($TailscaleIp -notmatch "^100\.") {
    Write-Warning "IP '$TailscaleIp' is not in Tailscale CGNAT range (100.x.y.z). Ensure SSH is restricted to private VPN."
}

if (-not (Test-Path $BootstrapSh)) {
    throw "Missing Linux bootstrap script at $BootstrapSh"
}

if ($DryRun) {
    Write-Host "[DRY-RUN] Verified local repository ($RepoRoot) and bootstrap_linux_prod.sh." -ForegroundColor Green
    Write-Host "[DRY-RUN] Would run: ssh $SshUser@$TailscaleIp 'sudo mkdir -p $RemoteDir && sudo chown $SshUser`:$SshUser $RemoteDir'"
    Write-Host "[DRY-RUN] Would sync repository archive and execute bootstrap_linux_prod.sh --domain $Domain"
    exit 0
}

# 1. Verify passwordless / Ed25519 SSH connectivity over Tailscale
ssh -o BatchMode=yes -o ConnectTimeout=8 "$SshUser@$TailscaleIp" "uname -a && docker --version && docker compose version"
if ($LASTEXITCODE -ne 0) {
    throw "SSH preflight failed. Confirm Tailscale is connected and your Ed25519 public key is installed on $SshUser@$TailscaleIp."
}

# 2. Prepare target directory and stream git archive cleanly (never uploads local .env or .venv)
ssh "$SshUser@$TailscaleIp" "sudo mkdir -p $RemoteDir && sudo chown ${SshUser}:${SshUser} $RemoteDir"
& "C:\Program Files\Git\cmd\git.exe" -C $RepoRoot archive --format=tar HEAD | ssh "$SshUser@$TailscaleIp" "tar -xf - -C $RemoteDir"

# 3. Execute Linux hardening, TimescaleDB RLS verification, backup timer, and isolated restore drill
ssh "$SshUser@$TailscaleIp" "chmod +x $RemoteDir/scripts/*.sh && DOMAIN='$Domain' bash $RemoteDir/scripts/bootstrap_linux_prod.sh"

Write-Host "=== Remote Linux Provisioning & Restore Drill Complete ===" -ForegroundColor Green
