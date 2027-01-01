param([Parameter(Mandatory=$true)][string]$PortableZip,[Parameter(Mandatory=$true)][string]$OutputExe)
$ErrorActionPreference='Stop'
$zip=(Resolve-Path -LiteralPath $PortableZip).Path
$out=$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputExe)
if((Test-Path -LiteralPath $out) -or -not $out.EndsWith('.exe')){throw 'Choose a new .exe file'}
$version=(Get-Content -LiteralPath "$PSScriptRoot/../package.json" -Encoding utf8 -Raw|ConvertFrom-Json).version
if($version -notmatch '^\d+\.\d+\.\d+-internal\.\d+$'){throw 'Internal builds only'}
$sum=(Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash.ToLowerInvariant()
if($sum -ne (Get-Content -LiteralPath "$zip.sha256").Split(' ')[0]){throw 'Package hash mismatch'}
$info=Join-Path ([IO.Path]::GetTempPath()) ("build-"+[Guid]::NewGuid().ToString("N")+".cs")
[IO.File]::WriteAllText($info,('static class BuildInfo{public const string Hash="'+$sum+'";public const string Version="'+$version+'";}'))
$compiler=Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
& $compiler /nologo /optimize+ /target:winexe /platform:x64 /codepage:65001 /reference:System.IO.Compression.dll /reference:Microsoft.CSharp.dll "/resource:$zip,portable.zip" "/out:$out" (Join-Path $PSScriptRoot 'Setup.cs') $info
if($LASTEXITCODE -ne 0){throw 'Compilation failed'}
$hex=(Get-FileHash -Algorithm SHA256 -LiteralPath $out).Hash.ToLowerInvariant()
[IO.File]::WriteAllText("$out.sha256","$hex  $([IO.Path]::GetFileName($out))"+[Environment]::NewLine,[Text.Encoding]::ASCII)
Write-Output $hex
