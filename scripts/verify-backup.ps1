param(
  [Parameter(Mandatory=$true)][string]$Backup,
  [string]$ReportDirectory = 'output/recovery',
  [ValidatePattern('^postgres:18([.][0-9]+)?(@sha256:[a-f0-9]{64})?$')][string]$Image = 'postgres:18',
  [ValidateRange(256,65536)][int]$TmpfsMegabytes = 2048
)
$ErrorActionPreference = 'Stop'
function Invoke-RecoveryDocker([string[]]$Arguments, [string]$FailureMessage) {
  $taskPreviousPreference = $ErrorActionPreference
  try {
    # Windows PowerShell trata stderr nativo como error antes de revisar el código.
    # Capturarlo evita publicar mensajes SQL con posibles valores de registros.
    $ErrorActionPreference = 'Continue'
    $taskLines = & docker @Arguments 2>&1
    $taskCode = $LASTEXITCODE
  } finally { $ErrorActionPreference = $taskPreviousPreference }
  if ($taskCode -ne 0) { throw $FailureMessage }
  return $taskLines
}
$taskRoot = Split-Path -Parent $PSScriptRoot
$taskArchive = (Resolve-Path -LiteralPath $Backup).Path
$taskChecksumFile = "$taskArchive.sha256"
if (!(Test-Path -LiteralPath $taskChecksumFile)) { throw 'Falta el archivo .sha256 del respaldo. Genera uno nuevo con db:backup.' }
$taskChecksum = (Get-Content -LiteralPath $taskChecksumFile -Raw).Trim()
if ($taskChecksum -notmatch '^([a-fA-F0-9]{64})\s+') { throw 'El archivo de integridad no tiene un SHA-256 válido.' }
$taskExpected = $Matches[1]
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $taskArchive).Hash -ne $taskExpected) {
  throw 'El respaldo no coincide con su SHA-256. No se inició ninguna restauración.'
}
$taskContainer = 'cyberdesk-recovery-' + [Guid]::NewGuid().ToString('N')
$taskCreated = $false
try {
  # Sin puertos, sin red, sin volumen de trabajo y sin conexión a la aplicación.
  Invoke-RecoveryDocker @('run','--detach','--name',$taskContainer,'--label','cyberdesk.purpose=recovery-test','--network','none','--mount',"type=tmpfs,destination=/var/lib/postgresql,tmpfs-size=$($TmpfsMegabytes * 1MB)",'--env','POSTGRES_DB=cyberdesk','--env','POSTGRES_USER=cyberdesk_owner','--env','POSTGRES_HOST_AUTH_METHOD=trust',$Image) 'No se pudo crear PostgreSQL aislado para la recuperación.' | Out-Null
  $taskCreated = $true
  $taskReady = $false
  for ($taskAttempt=0; $taskAttempt -lt 90; $taskAttempt++) {
    # El servidor temporal de initdb solo abre socket Unix; esperar el definitivo.
    & docker exec $taskContainer pg_isready -h 127.0.0.1 -U cyberdesk_owner -d cyberdesk *> $null
    if ($LASTEXITCODE -eq 0) { $taskReady = $true; break }
    Start-Sleep -Milliseconds 500
  }
  if (!$taskReady) { throw 'PostgreSQL de recuperación no inició a tiempo.' }
  Invoke-RecoveryDocker @('exec',$taskContainer,'psql','-X','--no-password','-U','cyberdesk_owner','-d','cyberdesk','-v','ON_ERROR_STOP=1','-c','CREATE ROLE cyberdesk_app NOLOGIN') 'No se pudo preparar el rol de permisos en la base aislada.' | Out-Null
  Invoke-RecoveryDocker @('cp',$taskArchive,"${taskContainer}:/tmp/archive.dump") 'No se pudo copiar el respaldo al contenedor aislado.' | Out-Null
  Invoke-RecoveryDocker @('exec',$taskContainer,'pg_restore','--no-password','--no-owner','--single-transaction','--exit-on-error','-U','cyberdesk_owner','-d','cyberdesk','/tmp/archive.dump') 'Falló la restauración completa. No se tocó la base de trabajo. Revisa origen, versión y espacio del respaldo.' | Out-Null
  Invoke-RecoveryDocker @('cp',(Join-Path $PSScriptRoot 'verify-backup.sql'),"${taskContainer}:/tmp/verify.sql") 'No se pudo copiar la verificación.' | Out-Null
  $taskResult = Invoke-RecoveryDocker @('exec',$taskContainer,'psql','-X','--no-password','-U','cyberdesk_owner','-d','cyberdesk','-v','ON_ERROR_STOP=1','-qAt','-f','/tmp/verify.sql') 'El respaldo se restauró, pero fallaron las comprobaciones de integridad, migraciones o permisos.'
  $taskChecks = ($taskResult -join "`n") | ConvertFrom-Json
  $taskReport = [ordered]@{
    formatVersion=1; verifiedAtUtc=[DateTime]::UtcNow.ToString('o'); archive=[IO.Path]::GetFileName($taskArchive)
    sha256=$taskExpected.ToLowerInvariant(); restoreVerified=$true; isolated=$true; checks=$taskChecks
  }
  $taskDirectory = if ([IO.Path]::IsPathRooted($ReportDirectory)) { $ReportDirectory } else { Join-Path $taskRoot $ReportDirectory }
  New-Item -ItemType Directory -Force -Path $taskDirectory | Out-Null
  $taskReportPath = Join-Path $taskDirectory ($taskContainer + '.json')
  [IO.File]::WriteAllText($taskReportPath, ($taskReport | ConvertTo-Json -Depth 8), [Text.UTF8Encoding]::new($false))
  Write-Output "Restauración e integridad verificadas. Informe: $taskReportPath"
} finally {
  if ($taskCreated) {
    try { Invoke-RecoveryDocker @('rm','--force',$taskContainer) 'No se pudo retirar el contenedor.' | Out-Null }
    catch { Write-Warning "No se pudo retirar el contenedor temporal $taskContainer. No contiene volúmenes persistentes." }
  }
}
