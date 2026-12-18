# Eldrin 3D — protótipo de ARPG isométrico

Projeto **separado** do Eldrin original. Nada daqui vai para o jogo publicado (eldrinonline.com.br):
não usa a conta, o Supabase nem os arquivos do jogo. Fica só neste branch e nunca é juntado ao `main`.

## O que tem
- Câmera de cima na diagonal, herói (Cavaleiro) que anda com clique ou com o controle na tela do celular.
- Bandos de monstros: Lobo Sombrio, Goblin Saqueador, Esqueleto Arqueiro (atira de longe), Ogro da Colina.
  10% dos bandos têm um Campeão (mais forte, mais saque). A cada 75 abates aparece o Guardião Corrompido (chefe).
- Saque com raridades (Comum, Rara, Épica, Lendária) e atributos sorteados (dano, vida, crítico, roubo de vida,
  bônus de habilidade...). Mochila com 30 espaços, 7 espaços de equipamento, comparação com o item equipado.
- Build: 3 habilidades (Giro da Lâmina, Investida, Selo de Chamas) e 3 passivas; cada nível dá 1 ponto.
- Acampamento com fogueira: zona segura que cura.
- Progresso salvo no próprio navegador (localStorage `eldrin3d-v1`).

## Arquivos
- `index.html`, `estilo.css`, `jogo.js` — o jogo (JS puro, sem build).
- `three.min.js` — Three.js 0.160 (licença MIT em `three-LICENSE.txt`), local para não depender de CDN.
- `gerar-arquivo-unico.js` — junta tudo num HTML só: `node eldrin-3d/gerar-arquivo-unico.js saida.html`.

## Testar
`cd eldrin-3d && python3 -m http.server 8123` e abrir http://localhost:8123/.
`window.Eldrin3D.estado()` mostra o estado do jogo (para testes automáticos).
