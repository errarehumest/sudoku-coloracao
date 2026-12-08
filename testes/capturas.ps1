# Tira capturas de tela da interface com o Edge em modo headless.
# Uso: .\testes\capturas.ps1   (executar na pasta do projeto)
param([string]$Saida = "$PSScriptRoot\capturas")
$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$py = $env:PYTHON_EXE; if (-not $py) { $py = 'python' }
New-Item -ItemType Directory -Force $Saida | Out-Null
$raiz = Split-Path $PSScriptRoot -Parent
$srv = Start-Process -FilePath $py -ArgumentList '-m', 'http.server', '8765', '--bind', '127.0.0.1', '--directory', $raiz -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 2
$casos = @(
  @{ nome = 'desktop_inicial'; tam = '1440,1700'; url = 'index.html' },
  @{ nome = 'desktop_resolvido'; tam = '1440,1700'; url = 'testes/ui.html?acoes=chkAnimar:check:0,btnResolver,btnUnicidade' },
  @{ nome = 'desktop_cores_circular'; tam = '1440,1700'; url = 'testes/ui.html?acoes=chkAnimar:check:0,btnResolver,chkCores:check:1,selLayout:valor:circular,x:cel:40' },
  @{ nome = 'desktop_comparacao'; tam = '1440,2600'; url = 'testes/ui.html?acoes=numPistas:valor:17,btnGerar,btnComparar&espera=2500' },
  @{ nome = 'desktop_animacao'; tam = '1440,1700'; url = 'testes/ui.html?acoes=rangeVelocidade:valor:20,btnResolver&espera=600' },
  @{ nome = 'celular_manual'; tam = '500,2200'; url = 'testes/ui.html?acoes=chkManual:check:1,x:tecla:5,x:tecla:ArrowRight,x:tecla:3,btnTema' },
  @{ nome = 'celular_blocos'; tam = '500,2400'; url = 'testes/ui.html?acoes=chkAnimar:check:0,btnResolver,selLayout:valor:blocos' }
)
foreach ($c in $casos) {
  $arq = Join-Path $Saida ($c.nome + '.png')
  $perfil = Join-Path $env:TEMP ('edge-cap-' + $c.nome)
  if (Test-Path $perfil) { Remove-Item -Recurse -Force $perfil -ErrorAction SilentlyContinue }
  & $edge --headless=new --no-sandbox --disable-gpu --disable-extensions --disable-component-update --hide-scrollbars --no-first-run --user-data-dir=$perfil "--window-size=$($c.tam)" --virtual-time-budget=9000 "--screenshot=$arq" ("http://127.0.0.1:8765/" + $c.url) 2>$null | Out-Null
  Write-Output "$($c.nome): $(Test-Path $arq)"
}
Stop-Process -Id $srv.Id -Force
