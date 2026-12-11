# Eldrin na Play Store: o que preencher no Play Console

## Ficha da loja
- **Nome do app** (até 30): `Eldrin Online: RPG Medieval`
- **Descrição curta** (até 80): `RPG medieval místico: cace monstros, forje itens e lute na Arena no D20.`
- **Descrição completa** (até 4000):

```
Eldrin Online é um RPG medieval místico, todo em português, para jogar com amigos.

⚔ Crie seu herói: escolha a raça e a classe, e evolua até se tornar uma lenda.
🐺 Cace monstros em regiões cada vez mais perigosas e derrote os chefes da história.
🏰 Entre em masmorras em grupo e divida os prêmios com o seu grupo.
🎲 Lute na Arena no D20: cada rolagem pode virar a batalha.
🔨 Forje e encante armas e armaduras, monte conjuntos e cace itens lendários.
🛡 Funde uma aliança, pinte o seu brasão e dispute o ranking com outros clãs.
💬 Converse no chat do reino, faça amigos e negocie no leilão.
🎉 Eventos de temporada com lojas e prêmios exclusivos.

Seu progresso fica salvo na nuvem: jogue no celular ou no navegador (eldrinonline.com.br) com a mesma conta.
Comunidade no Discord: discord.gg/85ZFvz6ye
```

- **Categoria:** Jogos › RPG · **Tags:** RPG, Fantasia, Multijogador, Medieval
- **E-mail de contato:** eldrinonline@gmail.com · **Site:** https://eldrinonline.com.br
- **Política de Privacidade:** https://eldrinonline.com.br/privacidade/

## Imagens
| O quê | Tamanho | Observação |
|---|---|---|
| Ícone | 512×512 PNG | já existe: `assets/app/icone-512.png` |
| Imagem de destaque | 1024×500 PNG/JPG | logo do Eldrin sobre o fundo da tela de entrada |
| Capturas do celular | 2 a 8, em pé, 1080×1920 (9:16) | sugestão: Herói, Caçada, Arena com D20, Forja, Aliança, Mercado |

## Conteúdo do app (menu "Política" › "Conteúdo do app")
- **Acesso ao app:** "Todas ou algumas funcionalidades são restritas" → criar uma conta de teste
  (ex.: usuário `RevisorPlay`) e informar usuário e senha. Nunca usar a conta de admin.
- **Anúncios:** Não, o app não contém anúncios.
- **Público-alvo:** 13 a 15, 16 a 17 e 18+. (Sem menores de 13: tem chat livre.) "Atrai crianças?" Não.
- **App de notícias / governo / saúde / financeiro:** Não.
- **Exclusão de conta:** URL https://eldrinonline.com.br/excluir-conta/ (também dá no app em ⚙ › Conta).

## Segurança dos dados
- Coleta ou compartilha dados? **Sim.** Criptografados em trânsito? **Sim.** Usuário pode pedir exclusão? **Sim.**

| Tipo de dado | Coletado | Compartilhado | Obrigatório | Para quê |
|---|---|---|---|---|
| Informações pessoais › Endereço de e-mail | Sim | Não | Sim | Gerenciamento da conta |
| Informações pessoais › IDs do usuário (nome de usuário) | Sim | Não | Sim | Funcionalidade do app, Gerenciamento da conta |
| Mensagens › Outras mensagens no app (chat) | Sim | Não | Não | Funcionalidade do app |
| Atividade no app › Interações com o app | Sim | Não | Sim | Análise, Funcionalidade do app |
| Informações e desempenho do app › Registros de falhas / Diagnóstico | Sim | Não | Sim | Análise |
| Identificadores do dispositivo (token de notificação) | Sim | Não | Não | Funcionalidade do app (notificações) |

"Compartilhado" = Não, porque os serviços (Supabase, Firebase) processam os dados em nosso nome; a Play não conta isso
como compartilhamento. No app da Play não há compra, então nada de "Informações financeiras".

## Classificação de conteúdo (questionário IARC)
- Categoria: **Jogo**.
- Violência: **Sim**, violência de fantasia (personagens de fantasia, sem sangue realista, sem violência contra humanos reais).
- Medo/terror: monstros de fantasia, leve. Sexo, nudez, palavrões, drogas, álcool, tabaco: **Não**.
- Jogos de azar: **Não** (o D20 decide a luta, mas não se aposta dinheiro de verdade).
- Usuários interagem entre si (chat)? **Sim**. Compartilha localização? **Não**. Compras digitais no app? **Não**.
- Resultado esperado: Classificação Livre a 12 anos (ClassInd), PEGI 7/12.

## Teste fechado (obrigatório para conta pessoal nova)
- Pelo menos **12 testadores** com o app instalado por **14 dias seguidos** antes de pedir a produção.
- Criar uma lista de e-mails (Google) dos testadores, subir o `Eldrin-play.aab` em "Teste fechado" e mandar o link no Discord.

## Assinatura
- Ativar o **Play App Signing** e enviar o `.aab` assinado com a chave do jogo (ela vira a "chave de upload").
- O `.aab` sai no GitHub: release `app-android`, arquivo `Eldrin-play.aab` (só depois de publicar no main).
- **Termos de Serviço:** https://eldrinonline.com.br/termos/ (status de comerciante: Sim)
