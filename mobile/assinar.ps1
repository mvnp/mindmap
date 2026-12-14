$ErrorActionPreference = 'Stop'
if (!$env:ACADEMY_URL -or $env:ACADEMY_URL -notmatch '^https://') { throw 'Defina ACADEMY_URL com a origem HTTPS.' }
$env:ACADEMY_DEV = '0'
$pasta = Join-Path $env:USERPROFILE '.android/academy-assinatura'
$chave = Join-Path $pasta 'academy.jks'
$credencial = Join-Path $pasta 'senha.dpapi'
if (!(Test-Path -LiteralPath $credencial) -or !(Test-Path -LiteralPath $chave)) {
    throw 'Faltam a chave de assinatura e a credencial local. Confira o README.'
}
Push-Location $PSScriptRoot
try {
    npm.cmd run sync
    if ($LASTEXITCODE) { throw 'Falha ao sincronizar o Capacitor.' }
    $senha = ConvertTo-SecureString (Get-Content -LiteralPath $credencial -Raw)
    $env:ACADEMY_STORE_PASSWORD = [System.Net.NetworkCredential]::new('', $senha).Password
    Set-Location android
    # No Windows PowerShell, o javac também envia avisos informativos para stderr.
    $ErrorActionPreference = 'Continue'
    ./gradlew.bat assembleRelease bundleRelease --console=plain
    $ErrorActionPreference = 'Stop'
    if ($LASTEXITCODE) { throw 'Falha ao compilar a versao assinada.' }
    Copy-Item -LiteralPath app/build/outputs/apk/release/app-release.apk -Destination ../../Academy.apk
    Copy-Item -LiteralPath app/build/outputs/bundle/release/app-release.aab -Destination ../../Academy.aab
} finally {
    Remove-Item Env:ACADEMY_STORE_PASSWORD -ErrorAction SilentlyContinue
    Pop-Location
}
