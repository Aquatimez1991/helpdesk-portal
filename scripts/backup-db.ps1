param(
  [string[]]$ComposeFile = @('compose.yml'),
  [string]$EnvironmentFile = '.env',
  [string]$OutputDirectory = 'output/backups',
  [ValidatePattern('^[a-z][a-z0-9-]*$')][string]$Service = 'db'
)
$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path -Parent $PSScriptRoot
$taskToken = [Guid]::NewGuid().ToString('N')
$taskRemote = "/tmp/cyberdesk-backup-$taskToken.dump"
$taskCopied = $false
Push-Location $taskRoot
try {
  $taskCompose = @('compose', '--env-file', $EnvironmentFile)
  foreach ($taskFile in $ComposeFile) { $taskCompose += @('-f', $taskFile) }
  $taskDirectory = if ([IO.Path]::IsPathRooted($OutputDirectory)) { $OutputDirectory } else { Join-Path $taskRoot $OutputDirectory }
  $taskDirectory = [IO.Path]::GetFullPath($taskDirectory)
  New-Item -ItemType Directory -Force -Path $taskDirectory | Out-Null
  $taskFileName = 'cyberdesk-' + [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ') + '-' + $taskToken.Substring(0,8) + '.dump'
  $taskFinal = Join-Path $taskDirectory $taskFileName
  $taskPartial = "$taskFinal.partial"
  # La conexión local del contenedor no necesita exponer contraseñas al host.
  & docker @taskCompose exec -T $Service pg_dump --no-password -U cyberdesk_owner -d cyberdesk -Fc --serializable-deferrable -f $taskRemote
  if ($LASTEXITCODE -ne 0) { throw 'Falló pg_dump. No se creó un respaldo válido.' }
  & docker @taskCompose exec -T $Service pg_restore --list $taskRemote | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo leer el índice del respaldo.' }
  & docker @taskCompose cp "${Service}:$taskRemote" $taskPartial
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo copiar el respaldo.' }
  $taskHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $taskPartial).Hash.ToLowerInvariant()
  $taskMetadata = [ordered]@{
    formatVersion = 1; database = 'cyberdesk'; createdAtUtc = [DateTime]::UtcNow.ToString('o')
    archive = $taskFileName; sha256 = $taskHash; bytes = (Get-Item -LiteralPath $taskPartial).Length
    verification = 'archive-index-only'; restoreVerified = $false
  }
  [IO.File]::WriteAllText("$taskFinal.sha256", "$taskHash  $taskFileName`n", [Text.UTF8Encoding]::new($false))
  [IO.File]::WriteAllText("$taskFinal.json", ($taskMetadata | ConvertTo-Json), [Text.UTF8Encoding]::new($false))
  # Un .dump solo aparece después de completar copia, integridad y metadatos.
  Move-Item -LiteralPath $taskPartial -Destination $taskFinal
  $taskCopied = $true
  Write-Output $taskFinal
} finally {
  if ($taskCompose) {
    try { & docker @taskCompose exec -T $Service rm -f -- $taskRemote 2>$null | Out-Null }
    catch { Write-Warning 'No se pudo retirar el archivo temporal del contenedor.' }
  }
  if (!$taskCopied -and $taskPartial -and (Test-Path -LiteralPath $taskPartial)) { Remove-Item -LiteralPath $taskPartial }
  Pop-Location
}
