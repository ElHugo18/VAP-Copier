$ErrorActionPreference = 'Stop'

Write-Host 'Inicia el servidor de VAP Copier con Decolecta.' -ForegroundColor Cyan
$tokenDirectory = Join-Path $env:LOCALAPPDATA 'VAP Copier'
$tokenPath = Join-Path $tokenDirectory 'decolecta-token.dpapi'
$secureToken = $null

if (Test-Path -LiteralPath $tokenPath) {
  try {
    $secureToken = Get-Content -LiteralPath $tokenPath -Raw | ConvertTo-SecureString
    Write-Host 'Token local cifrado cargado.' -ForegroundColor Green
  }
  catch {
    Write-Host 'No se pudo descifrar el token guardado; se solicitará uno nuevo.' -ForegroundColor Yellow
  }
}

if ($null -eq $secureToken) {
  $secureToken = Read-Host 'Pegue aquí su token de Decolecta (se guardará cifrado en este usuario de Windows)' -AsSecureString
}

$tokenPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)

try {
  $env:DOCUMENT_PROVIDER = 'decolecta'
  $env:DECOLECTA_API_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($tokenPointer)

  if ([string]::IsNullOrWhiteSpace($env:DECOLECTA_API_TOKEN)) {
    throw 'El token no puede estar vacío.'
  }

  node test-decolecta.js
  if ($LASTEXITCODE -ne 0) {
    throw 'Decolecta rechazó la prueba o no respondió. Revisa el token, plan o conexión.'
  }

  New-Item -ItemType Directory -Path $tokenDirectory -Force | Out-Null
  ConvertFrom-SecureString -SecureString $secureToken | Set-Content -LiteralPath $tokenPath -Encoding ASCII
  Write-Host 'Token validado y guardado cifrado para este usuario de Windows.' -ForegroundColor Green

  npm start
}
finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($tokenPointer)
  Remove-Variable secureToken -ErrorAction SilentlyContinue
  Remove-Item Env:DECOLECTA_API_TOKEN -ErrorAction SilentlyContinue
  Remove-Item Env:DOCUMENT_PROVIDER -ErrorAction SilentlyContinue
}
