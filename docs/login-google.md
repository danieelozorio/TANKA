# Entrar com Google: o que configurar (uma vez só)

O código já está pronto. O botão "Entrar com Google" só aparece depois que o `googleClientId` for colocado em
`js/config.js` (é público, pode ir no código). O "segredo do cliente" vai SÓ no painel do Supabase: nunca no código,
nunca no chat.

## 1. Google Cloud (console.cloud.google.com), com a conta eldrinonline@gmail.com
1. Criar um projeto: "Eldrin".
2. **APIs e serviços › Tela de consentimento OAuth** (Google Auth Platform):
   - Tipo: **Externo**. Nome do app: Eldrin Online. E-mail de suporte: eldrinonline@gmail.com.
   - Logo: `docs/play-store-imagens/icone-512.png`.
   - Domínios autorizados: `eldrinonline.com.br` e `supabase.co`.
   - Links: https://eldrinonline.com.br, https://eldrinonline.com.br/privacidade/, https://eldrinonline.com.br/termos/
   - Escopos: só os básicos (`email`, `profile`, `openid`).
   - **Publicar o app** (sair do modo "Teste"), senão só os e-mails de teste conseguem entrar.
3. **Credenciais › Criar credenciais › ID do cliente OAuth**:
   - **Aplicativo da Web** ("Eldrin site"):
     - Origens JavaScript autorizadas: `https://eldrinonline.com.br`
     - URIs de redirecionamento autorizados: `https://ayccftokfrzmvgawrkxr.supabase.co/auth/v1/callback`
     - Guardar o **ID do cliente** (termina em `.apps.googleusercontent.com`) e o **segredo do cliente**.
   - **Android** ("Eldrin APK"): pacote `br.com.eldrinonline.app`, SHA-1
     `6F:0E:E8:BF:89:24:F0:7D:E6:F7:FF:01:25:3B:C7:86:36:73:37:AE` (chave do APK e de upload).
   - **Android** ("Eldrin Play"): pacote `br.com.eldrinonline.app`, SHA-1 da **chave de assinatura do app** da Play
     (Play Console › Testar e lançar › Configuração › **Integridade do app** › Assinatura de apps).

## 2. Supabase (projeto ayccftokfrzmvgawrkxr)
1. **Authentication › Sign In / Providers › Google**: ligar; colar o **ID do cliente** e o **segredo do cliente** do
   "Aplicativo da Web". Deixar "Skip nonce checks" DESLIGADO.
2. **Authentication › URL Configuration**:
   - Site URL: `https://eldrinonline.com.br`
   - Redirect URLs: adicionar `https://eldrinonline.com.br/jogar/`
3. Rodar o `supabase/schema.sql` (funções `conta_google_*`).

## 3. Código
Colocar o ID do cliente da Web em `js/config.js` (`googleClientId`) e publicar. No celular, o login do Google precisa
de um APK/AAB novo (plugin `@capgo/capacitor-social-login`); o GitHub monta sozinho ao publicar.
