// Tanka — cadastro, login e gravação de personagens no servidor (Supabase).
// Fala direto com a API REST do Supabase (Auth + PostgREST), sem biblioteca externa.
// O login é por nome de usuário: por baixo, o Auth recebe um e-mail interno
// <usuario>@jogador.tankaarena.com. O e-mail real fica na tabela `contas`.
var Tanka = typeof Tanka !== 'undefined' ? Tanka : {};

Tanka.contas = (function () {
  var CFG = Tanka.config;
  var CHAVE_SESSAO = 'tanka.sessao';
  var sessao = null;        // { access_token, refresh_token, expires_at, user }
  var conta = null;         // { usuario, email, admin, personagens: [...] }
  var diferencaRelogio = 0; // servidor - aparelho (ms)
  var fila = Promise.resolve();

  function emailInterno(usuario) { return String(usuario).toLowerCase() + '@jogador.tankaarena.com'; }

  function guardarSessao(s) {
    sessao = s;
    try {
      if (s) localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s)); else localStorage.removeItem(CHAVE_SESSAO);
    } catch (e) { /* sem armazenamento: a sessão vale só nesta aba */ }
  }
  function lerSessao() {
    try { return JSON.parse(localStorage.getItem(CHAVE_SESSAO)); } catch (e) { return null; }
  }

  // "JWT expired": o passe de login venceu (celular dormindo, relógio do aparelho errado). Renova e tenta de novo, uma vez.
  function passeVencido(e) {
    return e.status === 401 || /jwt/i.test(e.message || '') || e.codigo === 'PGRST301' || e.codigo === 'PGRST303';
  }
  async function pedir(caminho, opcoes) {
    opcoes = opcoes || {};
    if (opcoes.logado === false || !sessao || !sessao.refresh_token || opcoes.repetindo) return pedirUmaVez(caminho, opcoes);
    try { return await pedirUmaVez(caminho, opcoes); } catch (e) {
      if (!passeVencido(e)) throw e;
      if (!(await renovarSessao())) throw new Error('Sua sessão expirou. Entre novamente.');
      return pedirUmaVez(caminho, Object.assign({}, opcoes, { repetindo: true }));
    }
  }
  var renovando = null;   // vários pedidos ao mesmo tempo esperam a mesma renovação
  function renovarSessao() {
    if (!renovando) {
      var velha = sessao;
      renovando = pedirUmaVez('/auth/v1/token?grant_type=refresh_token', {
        metodo: 'POST', logado: false, corpo: { refresh_token: velha.refresh_token },
      }).then(function (nova) { guardarSessao(nova); return true; }, function (e) {
        if (e.status >= 400 && e.status < 500 && sessao === velha) guardarSessao(null);
        return false;
      }).then(function (ok) { renovando = null; return ok; });
    }
    return renovando;
  }
  async function pedirUmaVez(caminho, opcoes) {
    var cab = { apikey: CFG.supabaseChave, 'Content-Type': 'application/json' };
    if (opcoes.logado !== false && sessao) cab.Authorization = 'Bearer ' + sessao.access_token;
    Object.assign(cab, opcoes.cabecalhos || {});
    var resp;
    try {
      resp = await fetch(CFG.supabaseUrl + caminho, {
        method: opcoes.metodo || 'GET', headers: cab, keepalive: !!opcoes.keepalive,
        body: opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
      });
    } catch (e) {
      throw new Error('Sem conexão com o servidor. Verifique sua internet.');
    }
    var texto = await resp.text();
    var dados = null;
    try { dados = texto ? JSON.parse(texto) : null; } catch (e) { dados = texto; }
    if (!resp.ok) {
      var erro = new Error((dados && (dados.msg || dados.message || dados.error_description || dados.error)) || 'Erro no servidor (' + resp.status + ').');
      erro.status = resp.status;
      erro.codigo = dados && (dados.code || dados.error_code);
      throw erro;
    }
    return dados;
  }
  function rpc(nome, args) {
    return pedir('/rest/v1/rpc/' + nome, { metodo: 'POST', corpo: args || {} });
  }
  // Métricas e erros (js/metricas.js). Saindo da aba: keepalive, para o pedido terminar mesmo com a página fechando.
  function metricas(lista, saindo) {
    return pedir('/rest/v1/rpc/registrar_metricas', { metodo: 'POST', corpo: { lista: lista }, keepalive: !!saindo });
  }

  // Renova o token se faltar menos de 1 minuto para vencer.
  async function sessaoValida() {
    if (!sessao) return false;
    // Relógio do servidor (o do celular pode estar adiantado ou atrasado); renova com 5 min de folga.
    if (sessao.expires_at && sessao.expires_at * 1000 - agora() > 300000) return true;
    if (!sessao.refresh_token) return false;
    await renovarSessao();
    return !!sessao;
  }

  async function sincronizarRelogio() {
    try {
      var antes = Date.now();
      var servidor = Date.parse(await rpc('agora'));
      diferencaRelogio = servidor - (antes + Date.now()) / 2;
    } catch (e) { diferencaRelogio = 0; }
  }
  function agora() { return Date.now() + diferencaRelogio; }

  async function carregarConta() {
    if (!(await sessaoValida())) { conta = null; return null; }
    var linhas = await pedir('/rest/v1/contas?select=usuario,email,admin,trocar_senha');
    googlePendente = null;
    if (!linhas || !linhas.length) {
      // Entrou pelo Google e ainda não tem conta: o jogo pede o nome de usuário (ou liga a uma conta antiga).
      var est = null;
      try { est = await rpc('conta_google_estado'); } catch (e) { /* schema antigo */ }
      if (est && est.google && !est.conta) { googlePendente = est; conta = null; return null; }
      guardarSessao(null); conta = null; return null;
    }
    var pers = await pedir('/rest/v1/personagens?select=dados&order=criado_em');
    versaoNoServidor = {};   // o que veio do servidor agora é a versão certa
    emConflito = false;
    conta = Object.assign(linhas[0], { personagens: pers.map(function (x) { return x.dados; }) });
    return conta;
  }

  // Ao abrir a página: retoma a sessão salva e acerta o relógio.
  async function iniciar() {
    sessao = lerSessao();
    var volta = voltaDoGoogle();
    if (volta) guardarSessao(volta);
    await sincronizarRelogio();
    try { return await carregarConta(); } catch (e) { return null; }
  }

  function validarCadastro(d) {
    if (!/^[A-Za-z0-9_]{3,16}$/.test(d.usuario)) return 'Usuário deve ter de 3 a 16 caracteres (letras, números ou _).';
    if (d.senha.length < 6) return 'A senha precisa ter pelo menos 6 caracteres.';
    if (d.senha !== d.confirmar) return 'As senhas não conferem.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return 'E-mail inválido.';
    return null;
  }

  async function registrar(d) {
    var erro = validarCadastro(d);
    if (erro) throw new Error(erro);
    if (!(await rpc('usuario_livre', { u: d.usuario }))) throw new Error('Esse nome de usuário já existe.');
    if (!(await rpc('email_livre', { e: d.email }))) throw new Error('Esse e-mail já está cadastrado.');
    try {
      await pedir('/auth/v1/signup', {
        metodo: 'POST', logado: false,
        corpo: { email: emailInterno(d.usuario), password: d.senha,
          data: { usuario: d.usuario, email: d.email.toLowerCase() } },
      });
    } catch (e) {
      if (e.codigo === 'user_already_exists' || /already/i.test(e.message)) throw new Error('Esse nome de usuário já existe.');
      if (e.codigo === 'weak_password') throw new Error('Senha fraca. Use pelo menos 6 caracteres.');
      if (e.status === 429) throw new Error('Muitos cadastros seguidos. Tente de novo em alguns minutos.');
      throw new Error('Não foi possível criar a conta: ' + e.message);
    }
    // O cadastro já entra na conta; o jogo pede o login em seguida, então saímos.
    guardarSessao(null);
  }

  async function entrar(usuario, senha) {
    try {
      guardarSessao(await pedir('/auth/v1/token?grant_type=password', {
        metodo: 'POST', logado: false, corpo: { email: emailInterno(usuario), password: senha },
      }));
    } catch (e) {
      if (e.codigo === 'email_not_confirmed') throw new Error('Conta ainda não confirmada. No Supabase, desligue "Confirm email" (Authentication > Sign In / Providers > Email).');
      if (e.status === 400) throw new Error('Usuário ou senha incorretos.');
      throw e;
    }
    await sincronizarRelogio();
    var c = await carregarConta();
    if (!c) throw new Error('Conta não encontrada. Fale com o administrador.');
    // Uma sessão por conta (Henri, 13/11/2026): este aparelho passa a ser o da conta; o outro sai sozinho.
    try { await rpc('sessao_assumir', { ap: idAparelho() }); } catch (e) { /* schema antigo: segue sem a regra */ }
    return c;
  }

  // Código deste navegador (o mesmo em todas as abas: várias contas no mesmo PC continuam juntas).
  var aparelhoMemoria = null;
  function idAparelho() {
    try {
      var id = localStorage.getItem('eldrin.aparelho');
      if (!id) { id = Date.now().toString(36) + Math.random().toString(36).slice(2, 12); localStorage.setItem('eldrin.aparelho', id); }
      return id;
    } catch (e) {
      return aparelhoMemoria || (aparelhoMemoria = Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
    }
  }
  // false = a conta foi aberta em outro aparelho depois deste (o jogo faz logout). Sem resposta: considera válida.
  async function sessaoVale() {
    if (!sessao) return true;
    try { return (await rpc('sessao_vale', { ap: idAparelho() })) !== false; } catch (e) { return true; }
  }

  // ---------- Entrar com o Google (Daniel, 11/12/2026) ----------
  // Site: o Supabase manda para o Google e volta para esta página com o passe no fim do endereço (#access_token=...).
  // App: a janela de contas do próprio celular (plugin SocialLogin) devolve um "id_token", trocado pelo passe no Supabase.
  var googlePendente = null, erroGoogle = null;
  function plugin() { return window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() && Capacitor.Plugins && Capacitor.Plugins.SocialLogin; }
  function googleDisponivel() { return !!CFG.googleClientId && (!!plugin() || !(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform())); }
  function voltaDoGoogle() {
    var h = location.hash || '';
    if (h.indexOf('access_token=') < 0 && h.indexOf('error') < 0) return null;
    var q = new URLSearchParams(h.slice(1));
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* segue */ }
    if (!q.get('access_token')) {
      if (q.get('error')) erroGoogle = 'Não deu para entrar com o Google: ' + (q.get('error_description') || q.get('error')).replace(/\+/g, ' ');
      return null;
    }
    var expira = Number(q.get('expires_in')) || 3600;
    return { access_token: q.get('access_token'), refresh_token: q.get('refresh_token'), token_type: 'bearer',
      expires_in: expira, expires_at: Number(q.get('expires_at')) || Math.floor(Date.now() / 1000) + expira };
  }
  function paraHex(buf) { return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join(''); }
  var pluginPronto = null;
  async function entrarGoogleNativo() {
    var SL = plugin();
    if (!pluginPronto) pluginPronto = SL.initialize({ google: { webClientId: CFG.googleClientId } });
    await pluginPronto;
    var cru = paraHex(crypto.getRandomValues(new Uint8Array(16)));
    var hash = paraHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cru)));
    var r;
    try { r = await SL.login({ provider: 'google', options: { nonce: hash } }); }
    catch (e) { if (/cancel/i.test((e && e.message) || '')) return null; throw new Error('Não deu para entrar com o Google: ' + ((e && e.message) || e)); }
    var token = r && r.result && r.result.idToken;
    if (!token) throw new Error('O Google não devolveu o login. Tente de novo.');
    guardarSessao(await pedir('/auth/v1/token?grant_type=id_token', {
      metodo: 'POST', logado: false, corpo: { provider: 'google', id_token: token, nonce: cru },
    }));
    return true;
  }
  // Devolve a conta (já existia), null (Google novo: pedir o nome, ver googlePendente()) ou false (cancelou / foi para o Google).
  async function entrarGoogle() {
    if (!CFG.googleClientId) throw new Error('O login com Google ainda não foi ligado.');
    if (plugin()) {
      if (!(await entrarGoogleNativo())) return false;
      return depoisDoGoogle();
    }
    location.href = CFG.supabaseUrl + '/auth/v1/authorize?provider=google&redirect_to='
      + encodeURIComponent(location.origin + location.pathname);
    return false;
  }
  async function depoisDoGoogle() {
    await sincronizarRelogio();
    var c = await carregarConta();
    if (c) { try { await rpc('sessao_assumir', { ap: idAparelho() }); } catch (e) { /* segue */ } }
    return c;
  }
  async function criarContaGoogle(usuario) {
    await rpc('conta_google_criar', { nome: usuario });
    return depoisDoGoogle();
  }
  // Liga o Google a uma conta antiga (usuário + senha). O usuário vazio do Google some e o login do Google passa para ela.
  async function ligarGoogle(usuario, senha) {
    await rpc('conta_google_ligar', { nome: usuario, senha: senha });
    guardarSessao(null);
    googlePendente = null;
    return entrar(usuario, senha);   // desta vez com a senha; das próximas, o Google já cai nesta conta
  }

  function sair() {
    var s = sessao;
    guardarSessao(null);
    conta = null;
    if (s) fetch(CFG.supabaseUrl + '/auth/v1/logout', { method: 'POST',
      headers: { apikey: CFG.supabaseChave, Authorization: 'Bearer ' + s.access_token } }).catch(function () {});
  }

  function contaAtual() { return conta; }

  function nomePersonagemLivre(nome) { return rpc('nome_personagem_livre', { n: nome }); }

  async function criarPersonagem(p) {
    await sessaoValida();
    try {
      await pedir('/rest/v1/personagens', { metodo: 'POST', cabecalhos: { Prefer: 'return=minimal' },
        corpo: { id: p.id, nome: p.nome, dados: p } });
    } catch (e) {
      if (e.codigo === '23505') throw new Error('Esse nome já está em uso em Eldrin.');
      if (/Limite/.test(e.message)) throw new Error('Limite de 3 personagens por conta.');
      throw e;
    }
    conta.personagens.push(p);
  }

  // Apaga o personagem do servidor (amizades vão junto).
  async function excluirPersonagem(id) {
    await logado();
    await fila.catch(function () {});   // espera gravações pendentes desse personagem
    await pedir('/rest/v1/personagens?id=eq.' + encodeURIComponent(id), { metodo: 'DELETE', cabecalhos: { Prefer: 'return=minimal' } });
    conta.personagens = conta.personagens.filter(function (x) { return x.id !== id; });
  }

  // Grava o personagem. As gravações saem em fila, na ordem em que foram pedidas.
  // Proteção contra cópia velha: cada gravação leva um número de versão (dados.versao) e só é aceita se a versão
  // no servidor for a mesma que esta aba conhece. Se outra aba/aparelho gravou antes, nada é sobrescrito:
  // a gravação falha com erro.conflito e o jogo recarrega o personagem do servidor.
  var versaoNoServidor = {};   // id do personagem -> última versão que esta aba gravou/leu
  var emConflito = false;
  var aoConflito = null;       // o jogo avisa o jogador e recarrega
  function erroConflito() {
    var e = new Error('Este personagem foi jogado em outra aba ou aparelho. Carregando o progresso mais novo...');
    e.conflito = true;
    return e;
  }
  function salvarPersonagem(p) {
    var i = conta ? conta.personagens.findIndex(function (x) { return x.id === p.id; }) : -1;
    if (i >= 0) conta.personagens[i] = p;
    fila = fila.catch(function () {}).then(async function () {
      // A cópia é feita na hora de gravar (e não ao pedir): se a caçada do servidor rodou antes na fila, grava o
      // personagem já com o resultado dela.
      var copia = JSON.parse(JSON.stringify(p));
      if (emConflito) throw erroConflito();
      if (!(await sessaoValida())) throw new Error('Sessão expirada. Entre novamente.');
      var antes = versaoNoServidor[copia.id] !== undefined ? versaoNoServidor[copia.id] : (Number(copia.versao) || 0);
      copia.versao = antes + 1;
      var filtro = antes ? 'dados->>versao=eq.' + antes : 'dados->>versao=is.null';
      var linhas = await pedir('/rest/v1/personagens?id=eq.' + encodeURIComponent(copia.id) + '&' + filtro + '&select=id', {
        metodo: 'PATCH', cabecalhos: { Prefer: 'return=representation' }, corpo: { dados: copia } });
      if (!linhas || !linhas.length) {
        emConflito = true;
        if (aoConflito) aoConflito();
        throw erroConflito();
      }
      versaoNoServidor[copia.id] = copia.versao;
      p.versao = copia.versao;
    });
    return fila;
  }

  // Caçada decidida pelo servidor (função `cacada`, plano anti-trapaça). Entra na mesma fila das gravações: espera o
  // que estava pendente, e a versão que a função gravou passa a ser a desta aba. Devolve a resposta da função
  // ({ erro } quando a regra recusou; o personagem novo vem em `personagem`).
  function cacada(acao, corpo) { return funcaoServidor('cacada', Object.assign({ acao: acao }, corpo || {})); }
  // Ação do herói decidida pelo servidor (função `acao`, plano "tudo no servidor"): { erro } se a regra recusou;
  // em todo caso vem o personagem como ficou no banco.
  function acao(personagemId, nome, args) { return funcaoServidor('acao', { personagem: personagemId, acao: nome, args: args }); }
  // Ficha resumida (21/11/2026): baseServidor[id] é a última ficha que veio do servidor, intacta. Mandando a versão
  // dela, o servidor devolve só o que mudou (R.aplicarFicha monta a ficha inteira de novo e confere o hash).
  var baseServidor = {};
  function funcaoServidor(funcao, pedido) {
    var feito = fila.catch(function () {}).then(async function () {
      if (emConflito) throw erroConflito();
      if (!(await sessaoValida())) throw new Error('Sessão expirada. Entre novamente.');
      var r, pid = pedido.personagem, base = pid && baseServidor[pid];
      if (base && base.versao) pedido.versaoCliente = base.versao;
      try {
        r = await pedir('/functions/v1/' + funcao, { metodo: 'POST', corpo: pedido });
      } catch (e) {
        if (e.status === 409) { emConflito = true; if (aoConflito) aoConflito(); throw erroConflito(); }
        throw e;
      }
      var montada = null;
      if (r && r.mudou && base) {
        montada = Tanka.regras.aplicarFicha(base, r);
        r.personagem = montada.ficha;
        delete r.mudou; delete r.removidas; delete r.hash; delete r.versao;
      }
      if (r && r.personagem && r.personagem.id) {
        // não bateu: o próximo pedido traz a ficha inteira
        if (montada && !montada.ok) delete baseServidor[r.personagem.id];
        else baseServidor[r.personagem.id] = JSON.parse(JSON.stringify(r.personagem));
      }
      if (r && r.personagem) {
        versaoNoServidor[r.personagem.id] = r.personagem.versao;
        // Troca o conteúdo do personagem que o jogo está usando (o mesmo objeto), antes de qualquer outra gravação
        // da fila: assim nenhuma gravação velha passa por cima do resultado da caçada.
        var i = conta ? conta.personagens.findIndex(function (x) { return x.id === r.personagem.id; }) : -1;
        if (i >= 0) {
          var vivo = conta.personagens[i];
          Object.keys(vivo).forEach(function (k) { delete vivo[k]; });
          r.personagem = Object.assign(vivo, r.personagem);
        }
      }
      if (r && r.agora) r.diferenca = r.agora - Date.now();   // relógio da função - relógio do aparelho
      return r;
    });
    fila = feito.catch(function () {});
    return feito;
  }

  // ---------- Chat global ----------
  var CAMPOS_CHAT = 'select=id,personagem,classe,classe2,sexo,nivel,texto,criado_em,sigla,admin';
  var CAMPOS_CHAT_ANTIGOS = 'select=id,personagem,classe,nivel,texto,criado_em,sigla';
  // Se o banco ainda não tem as colunas novas (schema não rodado), lê só as antigas em vez de quebrar o chat.
  async function lerMensagens(resto) {
    try { return await pedir('/rest/v1/mensagens?' + CAMPOS_CHAT + resto); }
    catch (e) { return pedir('/rest/v1/mensagens?' + CAMPOS_CHAT_ANTIGOS + resto); }
  }
  async function logado() {
    if (!(await sessaoValida())) throw new Error('Sessão expirada. Entre novamente.');
  }
  var chat = {
    // Últimas 100 mensagens (da mais antiga para a mais nova).
    recentes: async function () {
      await logado();
      return (await lerMensagens('&order=id.desc&limit=100')).reverse();
    },
    novas: async function (desdeId) {
      await logado();
      return lerMensagens('&id=gt.' + Number(desdeId) + '&order=id.asc&limit=100');
    },
    // O servidor confere flood, silêncio e preenche classe/level a partir do personagem salvo.
    enviar: async function (personagem, texto) {
      await logado();
      await pedir('/rest/v1/mensagens', { metodo: 'POST', cabecalhos: { Prefer: 'return=minimal' },
        corpo: { personagem: personagem, texto: texto, classe: '-', nivel: 0 } });
    },
    apagar: async function (id) {
      await logado();
      await pedir('/rest/v1/mensagens?id=eq.' + Number(id), { metodo: 'DELETE', cabecalhos: { Prefer: 'return=minimal' } });
    },
    silenciar: async function (personagem, horas) {
      await logado();
      await rpc('silenciar', { nome_personagem: personagem, horas: horas });
    },
  };

  // Top 100 por 'nivel' ou 'poder' (o servidor junta os personagens de todas as contas).
  async function ranking(tipo) {
    await sessaoValida();
    return rpc('ranking', { tipo: tipo });
  }
  // Os 50 melhores clãs (level, exp, poder somado dos membros).
  async function rankingClas() {
    await sessaoValida();
    return rpc('ranking_clas');
  }

  // ---------- Amigos (sempre do ponto de vista do personagem "meu") ----------
  var amigos = {
    listar: async function (meu) { await logado(); return rpc('amigos_listar', { meu: meu }); },
    pedir: async function (meu, nome) { await logado(); return rpc('amigo_pedir', { meu: meu, nome_amigo: nome }); },
    responder: async function (meu, pedido, aceitar) { await logado(); await rpc('amigo_responder', { meu: meu, pedido: pedido, aceitar: aceitar }); },
    remover: async function (meu, pedido) { await logado(); await rpc('amigo_remover', { meu: meu, pedido: pedido }); },
  };

  // ---------- Grupo e masmorras ----------
  function chamar(nome, args) { return logado().then(function () { return rpc(nome, args); }); }
  var grupo = {
    estado: function (meu) { return chamar('grupo_estado', { meu: meu }); },
    convidar: function (meu, amigo) { return chamar('grupo_convidar', { meu: meu, amigo: amigo }); },
    responder: function (meu, convite, aceitar) { return chamar('grupo_responder', { meu: meu, convite: convite, aceitar: aceitar }); },
    sair: function (meu) { return chamar('grupo_sair', { meu: meu }); },
    expulsar: function (meu, alvo) { return chamar('grupo_expulsar', { meu: meu, alvo: alvo }); },
    pronto: function (meu, pronto) { return chamar('grupo_pronto', { meu: meu, pronto: pronto }); },
    escolher: function (meu, masmorra) { return chamar('grupo_escolher', { meu: meu, masmorra: masmorra }); },
    objetivo: function (meu, objetivo) { return chamar('grupo_objetivo', { meu: meu, objetivo: objetivo || null }); },
    iniciar: function (meu) { return chamar('masmorra_iniciar', { meu: meu }); },
    concluir: function (meu, run, vitoria) { return chamar('masmorra_concluir', { meu: meu, run_id: run, vitoria: vitoria }); },
    votar: function (meu, run, opcao) { return chamar('masmorra_votar', { meu: meu, run_id: run, opcao: opcao }); },
    resgatar: function (meu, id) { return chamar('recompensa_resgatar', { meu: meu, recompensa: id }); },
    adminRecarregar: function (meu) { return chamar('masmorra_admin_recarregar', { meu: meu }); },
    // Fila sem grupo: 3 jogadores na mesma masmorra entram juntos; em 30 s sem completar, bots completam.
    filaEntrar: function (meu, masmorra) { return chamar('fila_entrar', { meu: meu, masmorra: masmorra }); },
    filaPing: function (meu) { return chamar('fila_ping', { meu: meu }); },
    filaSair: function (meu) { return chamar('fila_sair', { meu: meu }); },
  };

  // ---------- Torre do Eclipse (Daniel, nov/2026): grupo de 4, turnos ----------
  // O turno é resolvido pelo servidor: C.acao(id, 'torreAvancar', { run }) (função `acao`). Aqui só o que é do banco.
  var torre = {
    estado: function (meu) { return chamar('torre_estado', { meu: meu }); },
    iniciar: function (meu, pos) { return chamar('torre_iniciar', { meu: meu, pos: typeof pos === 'number' ? pos : null }); },
    escolher: function (meu, run, escolha) { return chamar('torre_escolher', { meu: meu, run_id: run, escolha: escolha }); },
    desistir: function (meu, run) { return chamar('torre_desistir', { meu: meu, run_id: run }); },
    posicao: function (meu, pos) { return chamar('torre_posicao', { meu: meu, pos: pos }); },
  };

  // ---------- Chefe Mundial (Ignaroth): todo dia às 20h, vida de todos ----------
  var boss = {
    estado: function (meu) { return chamar('boss_estado', { meu: meu }); },
    atacar: function (meu, dano, chefe) { return chamar('boss_atacar', { meu: meu, dano: dano, chefe: chefe }); },
    adminInvocar: function (meu, vida, minutos) { return chamar('admin_boss_invocar', { meu: meu, vida: vida || null, minutos: minutos || 60 }); },
    adminInvocarChefe: function (meu, chefe, vida, minutos) { return chamar('admin_boss_invocar_chefe', { meu: meu, chefe: chefe, vida: vida || null, minutos: minutos || 60 }); },
  };

  // ---------- Arena (a luta roda no servidor) ----------
  // ---------- Alianças ----------
  // Oficinas dos Anões (serviços entre jogadores; a sorte é jogada no servidor)
  var oficina = {
    estado: function (meu) { return chamar('oficina_estado', { meu: meu }); },
    configurar: function (meu, servicos, bonus, sorte) { return chamar('oficina_configurar', { meu: meu, servicos: servicos, bonus: bonus, sorte: sorte }); },
    pedir: function (meu, artesao, tipo, itemId, opcoes) { return chamar('oficina_pedir', { meu: meu, artesao: artesao, tipo: tipo, item_id: itemId || null, opcoes: opcoes || {} }); },
    cancelar: function (meu, pedido) { return chamar('oficina_cancelar', { meu: meu, pedido: pedido }); },
    fazer: function (meu, pedido) { return chamar('oficina_fazer', { meu: meu, pedido: pedido }); },
  };
  // Notificações do app (Henri, 19/11/2026): token do aparelho (Firebase) na conta.
  var push = {
    registrar: function (token) { return chamar('push_registrar', { token: token }); },
    remover: function (token) { return chamar('push_remover', { token: token }); },
  };
  // Baú da conta (Henri, 18/11/2026): guardar é pela função `acao` (bauDepositar); ver e retirar, por aqui.
  var bau = {
    estado: function (meu) { return chamar('bau_estado', { meu: meu }); },
    retirar: function (meu, ouro, item, qtd) { return chamar('bau_retirar', { meu: meu, ouro: ouro || 0, item: item || null, qtd: qtd || 0 }); },
  };
  // Loja de Éter (Henri, 19/11/2026): saldo, VIP e boosts ficam no servidor, por conta.
  var loja = {
    estado: function (meu) { return chamar('loja_estado', { meu: meu }); },
    comprar: function (meu, item) { return chamar('loja_comprar', { meu: meu, item: item }); },
    usarBoost: function (meu, tipo) { return chamar('loja_usar_boost', { meu: meu, tipo: tipo }); },
    vips: function () { return chamar('loja_vips', {}); },
    darEter: function (nome, valor, motivo) { return chamar('admin_dar_eter', { nome: nome, valor: valor, motivo: motivo || null }); },
    online: function () { return chamar('admin_online', {}); },   // admin: jogadores online (26/11/2026)
    // Compra de Éter no site (Mercado Pago, 22/11/2026): devolve { url } da página de pagamento.
    pagar: function (pacote) { return funcaoServidor('pagamento', { pacote: pacote }); },
  };
  var alianca = {
    estado: function (meu, busca) { return chamar('alianca_estado', { meu: meu, busca: busca || null }); },
    criar: function (meu, nome, sigla, brasao) { return chamar('alianca_criar', { meu: meu, nome: nome, sigla: sigla, brasao: brasao }); },
    convidar: function (meu, nome) { return chamar('alianca_convidar', { meu: meu, nome_alvo: nome }); },
    responder: function (meu, convite, aceitar) { return chamar('alianca_responder', { meu: meu, convite: convite, aceitar: aceitar }); },
    pedir: function (meu, id) { return chamar('alianca_pedir', { meu: meu, aid: id }); },
    decidir: function (meu, pedido, aceitar) { return chamar('alianca_decidir', { meu: meu, pedido: pedido, aceitar: aceitar }); },
    sair: function (meu) { return chamar('alianca_sair', { meu: meu }); },
    expulsar: function (meu, alvo) { return chamar('alianca_expulsar', { meu: meu, alvo: alvo }); },
    cargo: function (meu, alvo, cargo) { return chamar('alianca_cargo', { meu: meu, alvo: alvo, cargo: cargo }); },
    desfazer: function (meu) { return chamar('alianca_desfazer', { meu: meu }); },
    mural: function (meu, texto) { return chamar('alianca_mural', { meu: meu, texto: texto }); },
    brasao: function (meu, brasao) { return chamar('alianca_brasao', { meu: meu, brasao: brasao }); },
    doar: function (meu, valor) { return chamar('alianca_doar', { meu: meu, valor: valor }); },
    bonus: function (meu, tipo) { return chamar('alianca_bonus', { meu: meu, tipo: tipo }); },
    chat: function (meu, depois) { return chamar('alianca_chat', { meu: meu, depois: depois || 0 }); },
    chatEnviar: function (meu, texto) { return chamar('alianca_chat_enviar', { meu: meu, texto: texto }); },
    admin: function (meu, id, acao, valor) { return chamar('alianca_admin', { meu: meu, aid: id, acao: acao, valor: valor == null ? null : String(valor) }); },
    skillComprar: function (meu, skill) { return chamar('alianca_skill_comprar', { meu: meu, skill: skill }); },
    missaoRegistrar: function (meu, tipo, qtd) { return chamar('alianca_missao_registrar', { meu: meu, tipo: tipo, qtd: qtd }); },
    // Boss da aliança
    boss: {
      estado: function (meu) { return chamar('alianca_boss_estado', { meu: meu }); },
      hora: function (meu, hora) { return chamar('alianca_boss_hora', { meu: meu, hora: hora }); },
      salaCriar: function (meu) { return chamar('alianca_boss_sala_criar', { meu: meu }); },
      salaEntrar: function (meu, sala) { return chamar('alianca_boss_sala_entrar', { meu: meu, sala: sala }); },
      salaSair: function (meu) { return chamar('alianca_boss_sala_sair', { meu: meu }); },
      atacar: function (meu) { return chamar('alianca_boss_atacar', { meu: meu }); },
      concluir: function (meu, run, danos) { return chamar('alianca_boss_concluir', { meu: meu, run_id: run, danos: danos }); },
    },
  };

  var arena = {
    estado: function (meu, ver) { return chamar('arena_estado', { meu: meu, ver: ver || null }); },
    perfil: function (meu, alvo) { return chamar('arena_perfil', { meu: meu, alvo: alvo }); },
    desafiar: function (meu, alvo) { return chamar('arena_desafiar', { meu: meu, alvo: alvo }); },
    revanche: function (meu, luta) { return chamar('arena_revanche', { meu: meu, luta: luta }); },
    resumo: function (meu, luta) { return chamar('arena_resumo', { meu: meu, luta: luta }); },
    atacar: function (meu, alvo) { return chamar('arena_atacar', { meu: meu, alvo: alvo }); },
    rolar: function (meu, luta, rolar) { return chamar('arena_rolar', { meu: meu, luta: luta, rolar: rolar }); },
    aplicarCredito: function (meu, id) { return chamar('credito_aplicar', { meu: meu, credito: id }); },
    adminRecarregar: function (meu) { return chamar('arena_admin_recarregar', { meu: meu }); },
  };

  var leilao = {
    estado: function (meu) { return chamar('leilao_estado', { meu: meu }); },
    lance: function (meu, lote, valor) { return chamar('leilao_lance', { meu: meu, lote: lote, valor: valor }); },
  };

  // Mercado entre jogadores: anunciar (item da mochila ou pergaminhos), comprar, cancelar.
  var mercado = {
    // filtro (só o que a classe usa) vai só quando ligado: sem ele a chamada é igual à antiga.
    estado: function (meu, categoria, ordem, pagina, filtro) {
      var a = { meu: meu, categoria: categoria || null, ordem: ordem || null, pagina: pagina || 0 };
      if (filtro) a.filtro = filtro;
      return chamar('mercado_estado', a);
    },
    anunciar: function (meu, itemId, pergaminho, qtd, preco) { return chamar('mercado_anunciar', { meu: meu, item_id: itemId, pergaminho: pergaminho, qtd: qtd, preco: preco }); },
    comprar: function (meu, id) { return chamar('mercado_comprar', { meu: meu, anuncio: Number(id) }); },
    cancelar: function (meu, id) { return chamar('mercado_cancelar', { meu: meu, anuncio: Number(id) }); },
  };

  // Trade entre jogadores (Henri, 25/11/2026): tudo decidido no servidor (trade_* no schema.sql).
  var trade = {
    estado: function (meu) { return chamar('trade_estado', { meu: meu }); },
    pedir: function (meu, nome) { return chamar('trade_pedir', { meu: meu, nome_alvo: nome }); },
    responder: function (meu, id, sim) { return chamar('trade_responder', { meu: meu, trade: Number(id), aceitar: !!sim }); },
    por: function (meu, id, itemId, consumivel, qtd, ouro) {
      return chamar('trade_por', { meu: meu, trade: Number(id), item_id: itemId || null, consumivel: consumivel || null, qtd: qtd || 1, ouro: ouro || 0 });
    },
    tirar: function (meu, id, k) { return chamar('trade_tirar', { meu: meu, trade: Number(id), k: k }); },
    aceitar: function (meu, id, sim) { return chamar('trade_aceitar', { meu: meu, trade: Number(id), sim: sim !== false }); },
    cancelar: function (meu, id) { return chamar('trade_cancelar', { meu: meu, trade: Number(id) }); },
  };

  // Esqueci a senha: o pedido vai para o painel do admin, que manda uma senha temporária para o e-mail do cadastro.
  var senha = {
    pedir: function (usuario, email) { return pedir('/rest/v1/rpc/senha_pedir', { metodo: 'POST', logado: false, corpo: { u: usuario, e: email } }); },
    trocar: async function (nova) {
      if (!(await sessaoValida())) throw new Error('Sessão expirada. Entre de novo.');
      await pedir('/auth/v1/user', { metodo: 'PUT', corpo: { password: nova } });
      await rpc('senha_trocada');
      if (conta) conta.trocar_senha = false;
    },
    adminPedidos: function () { return rpc('admin_pedidos_senha'); },
    adminInspecionar: function (pid) { return rpc('admin_inspecionar', { pid: pid }); },
    adminGerar: function (id) { return rpc('admin_senha_temporaria', { pedido: id }); },
    adminRecusar: function (id) { return rpc('admin_recusar_pedido_senha', { pedido: id }); },
  };

  return {
    senha: senha,
    leilao: leilao,
    arena: arena,
    alianca: alianca,
    bau: bau,
    loja: loja,
    push: push,
    oficina: oficina,
    grupo: grupo,
    torre: torre,
    // Eventos (Daniel, 18/11/2026): a partida é jogada pela função `acao` (altarEntrar, altarPagar...); aqui o resto.
    evento: {
      atual: function () { return chamar('evento_atual', {}); },
      ranking: function (meu) { return chamar('evento_ranking', { meu: meu }); },
      admin: function (meu, acao, dias) { return chamar('evento_admin', { meu: meu, acao: acao, dias: dias == null ? null : dias }); },
    },
    // Festival do Solstício (Daniel, 07/12/2026): ranking dos Cristais de Gelo (a loja vai pela função `acao`).
    festival: {
      ranking: function (meu, fest) { return chamar('festival_ranking', { meu: meu, fest: fest }); },
    },
    boss: boss,
    mercado: mercado,
    trade: trade,
    amigos: amigos,
    ranking: ranking,
    resetRodada: function () { return rpc('reset_rodada'); },   // aviso/execução do reset da rodada de teste (25/11/2026)
    rankingClas: rankingClas,
    chat: chat,
    sussurro: {
      listar: function (meu, nome) { return chamar('sussurro_listar', { meu: meu, nome_alvo: nome }); },
      enviar: function (meu, nome, texto) { return chamar('sussurro_enviar', { meu: meu, nome_alvo: nome, mensagem: texto }); },
      conversas: function (meu) { return chamar('sussurro_conversas', { meu: meu }); },
    },
    privado: {
      listar: function (meu, alvo) { return chamar('privado_listar', { meu: meu, alvo: alvo }); },
      enviar: function (meu, alvo, texto) { return chamar('privado_enviar', { meu: meu, alvo: alvo, mensagem: texto }); },
    },
    iniciar: iniciar,
    agora: agora,
    registrar: registrar,
    entrar: entrar,
    sair: sair,
    // Excluir a conta inteira (11/12/2026, Play Store): confirma com o nome de usuário; depois, sai.
    google: {
      disponivel: googleDisponivel,
      entrar: entrarGoogle,
      pendente: function () { return googlePendente; },
      erro: function () { var e = erroGoogle; erroGoogle = null; return e; },
      criarConta: criarContaGoogle,
      ligar: ligarGoogle,
    },
    excluirConta: function (usuario) { return chamar('conta_excluir', { confirmacao: usuario }).then(function (r) { sair(); return r; }); },
    contaAtual: contaAtual,
    nomePersonagemLivre: nomePersonagemLivre,
    criarPersonagem: criarPersonagem,
    excluirPersonagem: excluirPersonagem,
    salvarPersonagem: salvarPersonagem,
    cacada: cacada,
    acao: acao,
    sessaoVale: sessaoVale,
    metricas: metricas,
    aoConflito: function (f) { aoConflito = f; },
  };
})();
