# codesign-cert.ps1 - Makes the Authenticode certificate build.ps1 signs the programs and installers with.
#   powershell -File tools\installer\codesign-cert.ps1 [-Subject "CN=MoOdY69"] [-Password <pw>]
# Writes .private\codesign.pfx and .private\codesign-password.txt (never committed); build.ps1 then
# signs with them by itself. For GitHub's release.yml, set the secrets it prints.
# A self-signed certificate puts the publisher's name in the files and shows they are unchanged since
# signing, but Windows doesn't trust it: SmartScreen still warns until a CA-issued certificate is used.
param([string]$Subject = "CN=MoOdY69", [string]$Password = "", [int]$Years = 5)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$private = Join-Path $root ".private"
$pfx = Join-Path $private "codesign.pfx"
if (Test-Path $pfx) { throw "$pfx already exists: delete it first to make a new certificate" }
New-Item -ItemType Directory -Force $private | Out-Null
if (-not $Password) { $Password = [Convert]::ToBase64String((1..24 | ForEach-Object { Get-Random -Maximum 256 }) -as [byte[]]) }

$cert = New-SelfSignedCertificate -Subject $Subject -Type CodeSigningCert -HashAlgorithm SHA256 `
  -KeyAlgorithm RSA -KeyLength 3072 -KeyExportPolicy Exportable -NotAfter (Get-Date).AddYears($Years) `
  -CertStoreLocation "Cert:\CurrentUser\My"
$secure = ConvertTo-SecureString -String $Password -Force -AsPlainText
Export-PfxCertificate -Cert $cert -FilePath $pfx -Password $secure | Out-Null
Export-Certificate -Cert $cert -FilePath (Join-Path $private "codesign.cer") | Out-Null
[IO.File]::WriteAllText((Join-Path $private "codesign-password.txt"), $Password)
# The private key lives in the .pfx; keep it out of the certificate store.
Remove-Item "Cert:\CurrentUser\My\$($cert.Thumbprint)" -DeleteKey

"certificate: $Subject, thumbprint $($cert.Thumbprint), valid to $($cert.NotAfter.ToString('yyyy-MM-dd'))"
"written: $pfx"
"GitHub secrets for release.yml:"
"  [Convert]::ToBase64String([IO.File]::ReadAllBytes('$pfx')) | gh secret set CODESIGN_PFX_BASE64"
"  Get-Content '$(Join-Path $private "codesign-password.txt")' -Raw | gh secret set CODESIGN_PASSWORD"
