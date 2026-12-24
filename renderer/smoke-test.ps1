#requires -Version 7.0
# Importa un proyecto y genera su vídeo con el programa empaquetado, sin Python ni FFmpeg en el PATH y en una ruta con
# espacios, tildes y eñes. Uso: ./smoke-test.ps1 [-App <carpeta del programa>] [-Log <fichero donde copiar el registro>]
# Con -Log, el registro del programa se copia ahí, pase o falle la prueba, para poder subirlo como artefacto de la CI.
param([string]$App = (Join-Path $PSScriptRoot "dist/VolleyScore"), [string]$Log)
$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true

$App = (Resolve-Path $App).Path

# Como un ZIP descargado de Internet y descomprimido con el Explorador: Windows marca cada fichero con ZoneId=3 y,
# sin quitar la marca, Python.Runtime.dll no se carga y la ventana no se abre. El programa solo la quita de sus
# ficheros: los demás de la carpeta (como si se hubiera descomprimido en Descargas) la conservan.
$stranger = Join-Path $App "otro-descargado.txt"
Set-Content -LiteralPath $stranger -Value "ajeno"
foreach ($file in Get-ChildItem $App -Recurse -File) {
    Set-Content -LiteralPath $file.FullName -Stream Zone.Identifier -Value "[ZoneTransfer]`r`nZoneId=3"
}
$marked = @(Get-Item (Join-Path $App "VolleyScore.exe"), (Join-Path $App "ffmpeg.exe"), (Join-Path $App "ffprobe.exe")) +
    @(Get-ChildItem (Join-Path $App "_internal") -Recurse -File)
$work = Join-Path ([IO.Path]::GetTempPath()) "volleyscore-prueba-$PID"
$folder = Join-Path $work "Vídeos/Temporada 26"
New-Item -ItemType Directory -Force $folder | Out-Null
try {
    $package = Join-Path $folder "Partido Peñón.zip"
    Copy-Item "$PSScriptRoot/../fixtures/match.zip" $package
    $video = Join-Path $folder "Peñón.mp4"
    & "$App/ffmpeg.exe" -v error -f lavfi -i "testsrc2=size=640x360:rate=30:duration=60" `
        -f lavfi -i "sine=frequency=440:duration=60" -c:v libx264 -preset ultrafast -pix_fmt yuv420p `
        -c:a aac $video

    $start = [Diagnostics.ProcessStartInfo]::new("$App/VolleyScore.exe")
    foreach ($argument in "--self-test", $package, $video, $folder) { $start.ArgumentList.Add($argument) }
    $start.Environment["PATH"] = "$env:SystemRoot\System32;$env:SystemRoot"
    $start.Environment["LOCALAPPDATA"] = $work
    foreach ($name in "PYTHONHOME", "PYTHONPATH") {
        [void]$start.Environment.Remove($name)
    }
    $process = [Diagnostics.Process]::Start($start)
    if (-not $process.WaitForExit(600000)) {
        $process.Kill($true)
        throw "El programa no ha terminado en 10 minutos"
    }

    $programLog = Join-Path $work "VolleyScore/registro.txt"
    $text = (Test-Path $programLog) ? (Get-Content -Raw $programLog) : "(sin registro)"
    if ($process.ExitCode -ne 0) { throw "El programa ha fallado ($($process.ExitCode)):`n$text" }
    $results = @(Get-ChildItem $folder -File | Where-Object Name -NotIn "Partido Peñón.zip", "Peñón.mp4")
    if ($results.Count -ne 1 -or $results[0].Name -ne "Final.mp4") {
        throw "Se esperaba Final.mp4:`n$($results.Name)`n$text"
    }
    $stillMarked = @($marked | Where-Object { Get-Item -LiteralPath $_.FullName -Stream Zone.Identifier -ErrorAction Ignore })
    if ($stillMarked.Count -gt 0) { throw "El programa no ha quitado la marca de descarga ($($stillMarked.Count) ficheros):`n$text" }
    if (-not (Get-Item -LiteralPath $stranger -Stream Zone.Identifier -ErrorAction Ignore)) {
        throw "El programa ha quitado la marca de descarga de un fichero ajeno:`n$text"
    }
    if (-not $text.Contains("Self-test: passed")) { throw "No ha terminado la prueba:`n$text" }
    if (-not $text.Contains((Join-Path $App "ffmpeg.exe"))) { throw "No ha usado su propio FFmpeg:`n$text" }
    $results | ForEach-Object { "Generado: $($_.Name) ($($_.Length) bytes)" }
    "Prueba superada: $App"
}
finally {
    $registro = Join-Path $work "VolleyScore/registro.txt"
    if ($Log -and (Test-Path $registro)) { Copy-Item -LiteralPath $registro -Destination $Log -Force }
    Remove-Item -Recurse -Force $work
    Remove-Item -Force -ErrorAction Ignore $stranger
}
