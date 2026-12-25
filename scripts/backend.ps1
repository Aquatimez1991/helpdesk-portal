param([ValidateSet('Run','Test','Package')][string]$Action = 'Run')
$ErrorActionPreference = 'Stop'
$env:DEBUG = 'false'
$env:TRACE = 'false'
$taskRoot = Split-Path -Parent $PSScriptRoot
if ($env:JAVA_HOME -and (Test-Path "$env:JAVA_HOME\bin\java.exe")) {
  $taskJava = $env:JAVA_HOME
} else { $taskJava = $null }
$taskCandidates = @($taskJava) + @(Get-ChildItem 'C:\Program Files\Java','C:\Program Files\Eclipse Adoptium' -Directory -ErrorAction SilentlyContinue | Sort-Object Name -Descending | ForEach-Object FullName)
foreach ($taskCandidate in $taskCandidates) {
  if (!$taskCandidate) { continue }
  if (!(Test-Path "$taskCandidate\bin\javac.exe")) { continue }
  $taskVersion = (& "$taskCandidate\bin\javac.exe" -version 2>&1 | Out-String)
  if ($taskVersion -match 'javac (\d+)' -and [int]$Matches[1] -ge 21) { $env:JAVA_HOME = $taskCandidate; break }
}
if (!$env:JAVA_HOME -or !($taskVersion -match 'javac (\d+)') -or [int]$Matches[1] -lt 21) { throw 'Se necesita un JDK 21 o posterior. Configura JAVA_HOME para esta terminal.' }
Push-Location (Join-Path $taskRoot 'backend')
try {
  $taskMaven = if (Test-Path '.\mvnw.cmd') { '.\mvnw.cmd' } else { 'mvn.cmd' }
  switch ($Action) {
    'Run' { & $taskMaven -B -ntp spring-boot:run }
    'Test' { & $taskMaven -B -ntp test }
    'Package' { & $taskMaven -B -ntp package '-DskipTests' }
  }
  if ($LASTEXITCODE -ne 0) { throw "Maven finalizó con código $LASTEXITCODE" }
} finally { Pop-Location }
