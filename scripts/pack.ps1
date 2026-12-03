# Maakt in dist/ twee zips:
#   schaakanalyse-hulpextensie.zip    = kleine extensie die de online app opent (map extension/)
#   schaakanalyse-volledig-<versie>.zip = de hele app als extensie (werkt offline, maar werkt zichzelf niet bij)
# Gebruik: powershell -File scripts/pack.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$version = (Get-Content (Join-Path $root 'manifest.json') -Raw | ConvertFrom-Json).version
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Force $dist | Out-Null
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem

function New-Zip($zipPath, $base, $items) {
  if (Test-Path $zipPath) { Remove-Item $zipPath }
  $zip = [System.IO.Compression.ZipFile]::Open($zipPath, 'Create')
  try {
    foreach ($item in $items) {
      $full = Join-Path $base $item
      $files = if ((Get-Item $full).PSIsContainer) { Get-ChildItem $full -Recurse -File } else { @(Get-Item $full) }
      foreach ($f in $files) {
        # schuine strepen naar voren: Chrome wil geen backslashes in zip-paden
        $rel = $f.FullName.Substring($base.Length + 1).Replace('\', '/')
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $rel, 'Optimal') | Out-Null
      }
    }
  } finally { $zip.Dispose() }
  Write-Host "Gemaakt: $zipPath"
}

$ext = Join-Path $root 'extension'
New-Zip (Join-Path $dist 'schaakanalyse-hulpextensie.zip') $ext @('manifest.json', 'background.js', 'content.js', 'content.css', 'options.html', 'options.js', 'icons')
New-Zip (Join-Path $dist "schaakanalyse-volledig-$version.zip") $root @('manifest.json', 'index.html', 'LICENSE', 'css', 'data', 'ext', 'extension', 'icons', 'js', 'lib', 'vendor')
