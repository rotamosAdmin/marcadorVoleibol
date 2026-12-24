#requires -Version 7.0
# Genera `dist/VolleyScore/` y su ZIP para publicar. Necesita Python 3.12, Node.js y conexión.
$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true

$renderer = $PSScriptRoot
$repository = Split-Path $renderer
$build = Join-Path $renderer "build"
$dist = Join-Path $renderer "dist"
$app = Join-Path $dist "VolleyScore"
$version = [regex]::Match(
    (Get-Content -Raw "$renderer/src/volleyscore_renderer/__init__.py"), '__version__ = "([^"]+)"'
).Groups[1].Value
if (-not $version) { throw "No se encuentra la versión" }

npm ci --prefix "$repository/web" | Out-Host
npm run build --prefix "$repository/web" | Out-Host

$ffmpeg = & "$renderer/fetch-ffmpeg.ps1"

# Un entorno nuevo, para que no entre en el ejecutable nada más de lo fijado.
$venv = Join-Path $build "venv"
if (Test-Path $build) { Remove-Item -Recurse -Force $build }
if (Test-Path $dist) { Remove-Item -Recurse -Force $dist }
# La fecha de la versión es la del commit, no la de cada arranque. Lo lee `build_info.py`.
$date = (git -C $repository log -1 --format=%cs).Trim()
if ($date -notmatch '^\d{4}-\d{2}-\d{2}$') { throw "No se puede leer la fecha del commit" }
New-Item -ItemType Directory $build | Out-Null
$info = Join-Path $build "build-info.json"
Set-Content $info (@{ date = $date } | ConvertTo-Json -Compress) -Encoding utf8NoBOM
py -3.12 -m venv $venv
$python = Join-Path $venv "Scripts/python.exe"
# Con `--require-hashes`: si un paquete descargado no coincide con su huella, la compilación falla.
& $python -m pip install --quiet --disable-pip-version-check --require-hashes -r "$renderer/requirements-build.txt"

& $python -m PyInstaller --noconfirm --onedir --windowed --log-level WARN `
    --name "VolleyScore" `
    --icon "$renderer/bundle/marcador.ico" `
    --paths "$renderer/src" `
    --exclude-module tkinter `
    --add-data "$repository/fonts;fonts" `
    --add-data "$repository/web/dist;interface" `
    --add-data "${info};." `
    --distpath $dist --workpath "$build/pyinstaller" --specpath $build `
    "$renderer/src/volleyscore_renderer/__main__.py"

# FFmpeg va junto al programa, que lo busca ahí antes que en el PATH.
Copy-Item "$ffmpeg/bin/ffmpeg.exe", "$ffmpeg/bin/ffprobe.exe" $app
Copy-Item "$renderer/bundle/LEEME.txt" $app

$licenses = New-Item -ItemType Directory "$app/licencias"
Copy-Item "$ffmpeg/LICENSE" "$licenses/FFmpeg-GPL.txt"
Copy-Item "$ffmpeg/README.txt" "$licenses/FFmpeg-compilacion.txt"
$base = & $python -c "import sys; print(sys.base_prefix)"
Copy-Item "$base/LICENSE.txt" "$licenses/Python.txt"
# Las de requirements.txt, que van dentro del ejecutable. Las que no traen su texto están en bundle/licencias.
# Sus nombres están normalizados con guiones (`resvg-py`); en el disco y en bundle/licencias, con guion bajo.
$packages = Get-Content "$renderer/requirements.txt" | Select-String '^([A-Za-z0-9_.-]+)==' |
    ForEach-Object { $_.Matches[0].Groups[1].Value -replace '[-.]', '_' }
foreach ($package in $packages) {
    $info = (Get-ChildItem -Directory "$venv/Lib/site-packages/$package-*.dist-info").FullName
    $text = Get-ChildItem "$info/licenses/LICENSE*" -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $text) { $text = Get-Item "$renderer/bundle/licencias/$package.txt" }
    Copy-Item $text "$licenses/$package.txt"
}
Copy-Item "$renderer/bundle/licencias/WebView2.txt" $licenses
foreach ($font in Get-ChildItem -Directory "$repository/fonts") {
    Copy-Item "$($font.FullName)/OFL.txt" "$licenses/fuente-$($font.Name)-OFL.txt"
}

$zip = Join-Path $dist "VolleyScore-$version-windows-x64.zip"
Compress-Archive -Path $app -DestinationPath $zip
$hash = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
Set-Content "$zip.sha256" "$hash  $(Split-Path $zip -Leaf)"
$zip
