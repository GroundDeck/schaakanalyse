# Maakt dist/schaakanalyse-<versie>.zip voor de Chrome Web Store (alleen de bestanden die de extensie nodig heeft).
# Gebruik: powershell -File scripts/pack.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$version = (Get-Content (Join-Path $root 'manifest.json') -Raw | ConvertFrom-Json).version
$include = @('manifest.json', 'index.html', 'LICENSE', 'css', 'data', 'ext', 'icons', 'js', 'lib', 'vendor')
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Force $dist | Out-Null
$zipPath = Join-Path $dist "schaakanalyse-$version.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath }
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($zipPath, 'Create')
try {
  foreach ($item in $include) {
    $full = Join-Path $root $item
    $files = if ((Get-Item $full).PSIsContainer) { Get-ChildItem $full -Recurse -File } else { @(Get-Item $full) }
    foreach ($f in $files) {
      # schuine strepen naar voren: de Web Store wil geen backslashes in zip-paden
      $rel = $f.FullName.Substring($root.Length + 1).Replace('\', '/')
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $rel, 'Optimal') | Out-Null
    }
  }
} finally { $zip.Dispose() }
Write-Host "Gemaakt: $zipPath"
