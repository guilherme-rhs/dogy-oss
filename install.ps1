# Installs Dogy on Windows. It needs only Docker Desktop.
# Instala o Dogy no Windows. Precisa só do Docker Desktop.
#
#   powershell -ExecutionPolicy Bypass -File install.ps1                            this computer, http://localhost:3000
#   powershell -ExecutionPolicy Bypass -File install.ps1 -Port 3001                 this computer, another port
#   powershell -ExecutionPolicy Bypass -File install.ps1 -Domain dogy.example.com   server, with HTTPS
param(
  [ValidateRange(1, 65535)][int]$Port = 3000,
  [ValidatePattern('^[A-Za-z0-9.-]+$')][string]$Domain
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

$isPortuguese = (Get-UICulture).TwoLetterISOLanguageName -eq 'pt'
function Get-Text($pt, $en) { if ($isPortuguese) { $pt } else { $en } }
function Write-Text($pt, $en) { Write-Host (Get-Text $pt $en) }
function Stop-Install($pt, $en) { Write-Host (Get-Text $pt $en) -ForegroundColor Red; exit 1 }
# cmd hides the output: here PowerShell would turn each error line into a failure.
function Test-Docker($arguments) { cmd /c "docker $arguments >nul 2>&1"; $LASTEXITCODE -eq 0 }

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Stop-Install 'Falta o Docker Desktop. Instale e rode de novo: https://docs.docker.com/desktop/setup/install/windows-install/' `
    'Docker Desktop is missing. Install it and run this again: https://docs.docker.com/desktop/setup/install/windows-install/'
}
if (-not (Test-Docker 'compose version')) {
  Stop-Install 'Falta o Docker Compose: atualize o Docker Desktop.' 'Docker Compose is missing: update Docker Desktop.'
}
if (-not (Test-Docker 'info')) {
  Stop-Install 'O Docker não respondeu. Abra o Docker Desktop, espere ele ligar e rode de novo.' `
    'Docker did not answer. Open Docker Desktop, wait until it is running and try again.'
}

function New-Secret($bytes) {
  $buffer = New-Object byte[] $bytes
  $random = [Security.Cryptography.RandomNumberGenerator]::Create()
  $random.GetBytes($buffer)
  $random.Dispose()
  -join ($buffer | ForEach-Object { $_.ToString('x2') })
}

$envFile = Join-Path $PSScriptRoot '.env'
if (Test-Path -LiteralPath $envFile) {
  Write-Text 'Já existe um .env: ele continua como está.' 'There is already an .env: it stays as it is.'
  if ($PSBoundParameters.Count) {
    Write-Text 'Para mudar porta ou domínio, edite o .env (veja o README).' 'To change the port or the domain, edit .env (see the README).'
  }
} else {
  $lines = @(
    '# Secrets of this installation. Keep a copy in a safe place and never publish it.'
    '# Every other option is in .env.example.'
    "APP_URL=$(if ($Domain) { "https://$Domain" } else { "http://localhost:$Port" })"
    "PORT=$Port"
    "APP_SECRET=$(New-Secret 32)"
    "POSTGRES_PASSWORD=$(New-Secret 24)"
  )
  if ($Domain) { $lines += 'COMPOSE_PROFILES=https', "DOGY_DOMAIN=$Domain" }
  # Only this user can open the file, from before it has the passwords.
  [IO.File]::WriteAllText($envFile, '')
  $user = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  icacls $envFile /inheritance:r /grant:r "*${user}:F" | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Write-Text 'Aviso: outros usuários deste computador podem conseguir ler o .env.' 'Warning: other users of this computer may be able to read .env.'
  }
  # No byte order mark: Docker Compose would read it as part of the first name.
  [IO.File]::WriteAllText($envFile, ($lines -join "`n") + "`n")
  Write-Text 'Criei o .env com segredos novos.' 'Created .env with new secrets.'
}

Write-Text 'Montando e ligando o Dogy. A primeira vez demora vários minutos.' `
  'Building and starting Dogy. The first time takes several minutes.'
docker compose up -d --build --wait --wait-timeout 600
if ($LASTEXITCODE -ne 0) {
  Stop-Install "O Dogy não ligou. Veja o motivo acima ou em: docker compose logs dogy`nSe a porta já está em uso, troque PORT e APP_URL no .env e rode de novo." `
    "Dogy did not start. See the reason above or in: docker compose logs dogy`nIf the port is already in use, change PORT and APP_URL in .env and run this again."
}

$setup = docker compose logs --no-log-prefix dogy | Select-String '^DOGY_SETUP_URL=(\S+)' | Select-Object -Last 1
# After the first account exists, the old line in the log opens nothing.
$status = docker compose exec -T dogy curl -s -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1:3000/api/workspace/public
if ($setup -and $status -eq '404') {
  Write-Host ''
  Write-Text 'Pronto. Crie a sua conta neste endereço (ele leva o código de instalação, não mande para ninguém):' `
    'Done. Create your account at this address (it has the installation code, do not share it):'
  Write-Host "`n  $($setup.Matches[0].Groups[1].Value)`n"
} else {
  $address = (Select-String -LiteralPath $envFile '^APP_URL=(\S+)' | Select-Object -Last 1).Matches[0].Groups[1].Value
  Write-Text "Pronto. O Dogy está em $address" "Done. Dogy is at $address"
}
