@echo off
rem Abre o painel de balanceamento do Eldrin (precisa do Node instalado: nodejs.org)
cd /d "%~dp0..\.."
node ferramentas\painel-balanceamento\servidor.js
pause
