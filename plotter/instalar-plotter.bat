@echo off
chcp 65001 >nul
title Instalar plotter HP DesignJet 500 - OUTLINE
echo.
echo  Instalador da plotter OUTLINE
echo  ------------------------------
echo  1. A HP DesignJet 500 precisa estar ligada no USB e com o driver da HP instalado
echo     (ela tem que aparecer em Configuracoes ^> Impressoras).
echo  2. Este instalador compartilha a plotter so neste computador com o nome HP500
echo     e faz os arquivos .plt do app irem direto para ela.
echo.
net session >nul 2>&1
if errorlevel 1 (
  echo  Pedindo permissao de administrador para compartilhar a impressora...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
set "PS=powershell -NoProfile -ExecutionPolicy Bypass -Command"
for /f "usebackq delims=" %%P in (`%PS% "(Get-Printer | Where-Object { $_.Name -match 'DesignJet' } | Select-Object -First 1).Name"`) do set "IMPR=%%P"
if not defined IMPR (
  echo  Nao achei nenhuma impressora DesignJet. Instale o driver da HP DesignJet 500 e rode de novo.
  pause & exit /b 1
)
echo  Plotter encontrada: %IMPR%
%PS% "Set-Printer -Name '%IMPR%' -Shared $true -ShareName 'HP500'" || (echo  Nao consegui compartilhar a impressora. & pause & exit /b 1)
set "DIR=%LOCALAPPDATA%\OutlinePlotter"
if not exist "%DIR%" mkdir "%DIR%"
> "%DIR%\enviar.bat" (
  echo @echo off
  echo copy /b "%%~1" "\\%%COMPUTERNAME%%\HP500" ^>nul ^&^& ^(echo Enviado para a plotter: %%~nx1^) ^|^| ^(echo Nao consegui enviar. Confira se a plotter esta ligada. ^& pause^)
  echo timeout /t 3 ^>nul
)
reg add "HKCU\Software\Classes\.plt" /ve /d "OutlinePlotter.plt" /f >nul
reg add "HKCU\Software\Classes\OutlinePlotter.plt" /ve /d "Risco para a plotter OUTLINE" /f >nul
reg add "HKCU\Software\Classes\OutlinePlotter.plt\shell\open\command" /ve /d "\"%DIR%\enviar.bat\" \"%%1\"" /f >nul
echo.
echo  Pronto! Agora:
echo   - No app, em Exportar encaixe, escolha "Plotter HP DesignJet 500" e clique em Enviar.
echo   - No Chrome, clique na seta do arquivo baixado e marque "Sempre abrir arquivos deste tipo".
echo   - No painel da plotter deixe Linguagem grafica em Automatico (ou HP-GL/2).
echo.
pause
