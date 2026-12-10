#!/bin/sh
# Abre o painel de balanceamento do Eldrin (precisa do Node instalado: nodejs.org)
cd "$(dirname "$0")/../.." && node ferramentas/painel-balanceamento/servidor.js
