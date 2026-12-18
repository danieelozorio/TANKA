/* Eldrin 3D — protótipo de ARPG isométrico (estilo "diablo-like").
   Projeto SEPARADO do jogo original: não usa conta, servidor nem nada do Eldrin publicado.
   Sem build: HTML + CSS + JS puro, com o Three.js local (three.min.js). */
(function () {
  'use strict';
  var T = window.THREE;
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rndi(a, b) { return Math.floor(rnd(a, b + 1)); }
  function pick(l) { return l[Math.floor(Math.random() * l.length)]; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function dist2(ax, az, bx, bz) { var dx = ax - bx, dz = az - bz; return Math.sqrt(dx * dx + dz * dz); }
  var TOQUE = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (TOQUE) document.body.classList.add('toque');

  // ================= Dados do jogo =================
  // Raridades com os mesmos nomes do Eldrin (comum, rara, épica, lendária).
  var RAR = {
    comum: { nome: 'Comum', cor: '#d8d8d8', hex: 0xd8d8d8, mult: 1, afixos: 1, peso: 70, venda: 1 },
    rara: { nome: 'Rara', cor: '#4a9dff', hex: 0x4a9dff, mult: 1.3, afixos: 2, peso: 24, venda: 4 },
    epica: { nome: 'Épica', cor: '#b45cff', hex: 0xb45cff, mult: 1.7, afixos: 3, peso: 5.2, venda: 12 },
    lendaria: { nome: 'Lendária', cor: '#ff9a2e', hex: 0xff9a2e, mult: 2.2, afixos: 4, peso: 0.8, venda: 30 },
  };
  var ORDEM_RAR = ['comum', 'rara', 'epica', 'lendaria'];
  var SLOTS = {
    arma: { nome: 'Arma', ic: '⚔' }, elmo: { nome: 'Elmo', ic: '⛑' }, peitoral: { nome: 'Peitoral', ic: '🛡' },
    luvas: { nome: 'Luvas', ic: '🧤' }, botas: { nome: 'Botas', ic: '🥾' }, anel: { nome: 'Anel', ic: '💍' }, colar: { nome: 'Colar', ic: '📿' },
  };
  var BASES = {
    arma: ['Espada Curta', 'Espada Longa', 'Machado de Guerra', 'Maça Rúnica', 'Lâmina de Eldrin'],
    elmo: ['Capuz de Couro', 'Elmo de Ferro', 'Elmo Alado'], peitoral: ['Gibão Acolchoado', 'Cota de Malha', 'Couraça de Placas'],
    luvas: ['Luvas de Couro', 'Manoplas de Ferro'], botas: ['Botas de Couro', 'Grevas de Ferro'],
    anel: ['Anel de Prata', 'Anel Rúnico'], colar: ['Amuleto de Osso', 'Colar de Âmbar'],
  };
  var DEF_SLOT = { elmo: 1, peitoral: 1.6, luvas: 0.7, botas: 0.8 };
  // Afixos: atributos sorteados no item. valor = (base + por × nível do item) × multiplicador da raridade.
  var AFIXOS = {
    forca: { nome: '% de dano', base: 4, por: 0.35, suf: 'da Fúria' },
    vida: { nome: ' de vida', base: 10, por: 3, suf: 'do Urso' },
    defesa: { nome: ' de defesa', base: 3, por: 0.9, suf: 'da Muralha' },
    crit: { nome: '% de chance de crítico', base: 2, por: 0.12, suf: 'do Falcão', max: 12 },
    critDano: { nome: '% de dano crítico', base: 10, por: 0.8, suf: 'do Carrasco' },
    velAtaque: { nome: '% de velocidade de ataque', base: 4, por: 0.2, suf: 'do Vendaval', max: 20 },
    velMov: { nome: '% de velocidade de movimento', base: 4, por: 0.15, suf: 'do Vento', max: 15 },
    rouboVida: { nome: '% de roubo de vida', base: 1, por: 0.06, suf: 'do Vampiro', max: 5 },
    mana: { nome: ' de mana', base: 8, por: 1.5, suf: 'do Sábio' },
    giro: { nome: '% de dano do Giro da Lâmina', base: 10, por: 0.6, suf: 'do Redemoinho' },
    investida: { nome: '% de dano da Investida', base: 10, por: 0.6, suf: 'do Aríete' },
    nova: { nome: '% de dano do Selo de Chamas', base: 10, por: 0.6, suf: 'das Brasas' },
    recarga: { nome: '% de redução de recarga', base: 3, por: 0.12, suf: 'do Relógio', max: 15 },
  };
  var LENDA_A = ['Lamento', 'Aurora', 'Juramento', 'Cinzas', 'Eco', 'Fúria', 'Sombra'];
  var LENDA_B = ['Valdren', 'Morgath', 'Eldrin', 'Aryel', 'Thorne', 'Ignaroth'];
  // Habilidades: as 3 ativas começam no posto 1; as passivas no 0. Cada nível dá 1 ponto (máximo 10 por habilidade).
  var HAB = {
    giro: { nome: 'Giro da Lâmina', ic: '🌀', mana: 14, cd: 1.2, mult: 1.3, ativa: true,
      desc: function (r) { return 'Gira a arma e acerta todos em volta: ' + Math.round(multHab('giro', r) * 100) + '% do dano.'; } },
    investida: { nome: 'Investida', ic: '➶', mana: 12, cd: 5, mult: 1.6, ativa: true,
      desc: function (r) { return 'Avança e atordoa quem estiver no caminho: ' + Math.round(multHab('investida', r) * 100) + '% do dano.'; } },
    nova: { nome: 'Selo de Chamas', ic: '🔥', mana: 30, cd: 8, mult: 2.4, ativa: true,
      desc: function (r) { return 'Explosão de fogo que empurra todos: ' + Math.round(multHab('nova', r) * 100) + '% do dano.'; } },
    pele: { nome: 'Pele de Ferro', ic: '🛡', desc: function (r) { return 'Passiva: +' + (r * 8) + '% de defesa.'; } },
    sede: { nome: 'Sede de Sangue', ic: '🩸', desc: function (r) { return 'Passiva: +' + (r * 0.8).toFixed(1) + '% de roubo de vida.'; } },
    precisao: { nome: 'Olho do Falcão', ic: '🎯', desc: function (r) { return 'Passiva: +' + (r * 1.5).toFixed(1) + '% de chance de crítico.'; } },
  };
  function multHab(k, r) { return HAB[k].mult * (1 + 0.22 * (r - 1)); }
  var MONSTROS = {
    lobo: { nome: 'Lobo Sombrio', vida: 20, dano: 4, vel: 4.6, raio: 0.55, xp: 8, cor: 0x55596a, alcance: 1.3, cadencia: 1.0, forma: 'lobo' },
    goblin: { nome: 'Goblin Saqueador', vida: 30, dano: 5, vel: 3.3, raio: 0.5, xp: 10, cor: 0x5d8a3a, alcance: 1.4, cadencia: 1.2, forma: 'goblin' },
    arqueiro: { nome: 'Esqueleto Arqueiro', vida: 24, dano: 6, vel: 2.6, raio: 0.5, xp: 12, cor: 0xd9d2bd, alcance: 10, cadencia: 2.2, forma: 'esqueleto', longe: true },
    ogro: { nome: 'Ogro da Colina', vida: 110, dano: 12, vel: 2.2, raio: 1.0, xp: 40, cor: 0x8a6a4a, alcance: 2.2, cadencia: 2.0, forma: 'ogro' },
    chefe: { nome: 'Guardião Corrompido', vida: 900, dano: 20, vel: 2.7, raio: 1.5, xp: 400, cor: 0x3a2050, alcance: 3, cadencia: 1.8, forma: 'chefe' },
  };
  var MUNDO_R = 94, ACAMP_R = 15, ABATES_CHEFE = 75;
  function xpProx(n) { return Math.round(80 * Math.pow(n, 1.6)); }

  // ================= Salvar =================
  var CHAVE = 'eldrin3d-v1';
  var S = null;
  var idSeq = Date.now();
  function novoSave() {
    var s = { nivel: 1, xp: 0, ouro: 0, pocoes: 3, mochila: [], equip: {}, pontos: 0, abates: 0,
      hab: { giro: 1, investida: 1, nova: 1, pele: 0, sede: 0, precisao: 0 } };
    var arma = gerarItem(1, 'comum', 'arma'); arma.nome = 'Espada Curta'; arma.afixos = {};
    var peito = gerarItem(1, 'comum', 'peitoral'); peito.nome = 'Gibão Acolchoado'; peito.afixos = {};
    s.equip.arma = arma; s.equip.peitoral = peito;
    return s;
  }
  function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify(S)); } catch (e) { /* sem espaço: segue */ } }
  function carregar() { try { var t = localStorage.getItem(CHAVE); return t ? JSON.parse(t) : null; } catch (e) { return null; } }

  // ================= Itens =================
  function sortearRar(bonus) {
    var pesos = ORDEM_RAR.map(function (r) { return r === 'comum' ? RAR[r].peso : RAR[r].peso * bonus; });
    var tot = pesos.reduce(function (a, b) { return a + b; }, 0), x = Math.random() * tot;
    for (var i = 0; i < pesos.length; i++) { x -= pesos[i]; if (x <= 0) return ORDEM_RAR[i]; }
    return 'comum';
  }
  function gerarItem(ilvl, rar, slot) {
    slot = slot || pick(Object.keys(SLOTS));
    rar = rar || sortearRar(1);
    var R = RAR[rar];
    var it = { id: ++idSeq, slot: slot, rar: rar, ilvl: ilvl, base: pick(BASES[slot]), afixos: {} };
    if (slot === 'arma') {
      it.danoMin = Math.max(1, Math.round((3 + ilvl * 1.5) * R.mult * rnd(0.85, 1.1)));
      it.danoMax = Math.round(it.danoMin * rnd(1.5, 2));
    }
    if (DEF_SLOT[slot]) it.defesa = Math.max(1, Math.round((2 + ilvl * 1.1) * DEF_SLOT[slot] * R.mult * rnd(0.85, 1.1)));
    var n = R.afixos + ((slot === 'anel' || slot === 'colar') ? 1 : 0);
    var chaves = Object.keys(AFIXOS).filter(function (k) { return !(slot === 'arma' && k === 'defesa'); });
    for (var i = chaves.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = chaves[i]; chaves[i] = chaves[j]; chaves[j] = t; }
    chaves.slice(0, n).forEach(function (k) {
      var A = AFIXOS[k], v = (A.base + A.por * ilvl) * R.mult * rnd(0.6, 1);
      if (A.max) v = Math.min(v, A.max * R.mult);
      it.afixos[k] = Math.max(1, Math.round(v));
    });
    var k0 = Object.keys(it.afixos)[0];
    it.nome = rar === 'comum' || !k0 ? it.base : it.base + ' ' + AFIXOS[k0].suf;
    if (rar === 'lendaria') it.nome = pick(LENDA_A) + ' de ' + pick(LENDA_B);
    return it;
  }
  function valorVenda(it) { return Math.max(1, Math.round(it.ilvl * 3 * RAR[it.rar].venda)); }
  function precoPocao() { return 20 + S.nivel * 6; }

  // ================= Atributos do herói =================
  var ST = null;
  function calcStats() {
    var n = S.nivel;
    var s = { danoMin: 1, danoMax: 3, base: 4 + n * 1.5, vidaMax: 100 + (n - 1) * 14, manaMax: 60 + (n - 1) * 4, defesa: 0,
      forca: 0, crit: 5, critDano: 50, velAtaque: 0, velMov: 0, rouboVida: 0, giro: 0, investida: 0, nova: 0, recarga: 0,
      regenMana: 5 + n * 0.15 };
    Object.keys(S.equip).forEach(function (sl) {
      var it = S.equip[sl]; if (!it) return;
      if (it.slot === 'arma') { s.danoMin = it.danoMin; s.danoMax = it.danoMax; }
      if (it.defesa) s.defesa += it.defesa;
      Object.keys(it.afixos).forEach(function (k) {
        var v = it.afixos[k];
        if (k === 'vida') s.vidaMax += v; else if (k === 'mana') s.manaMax += v; else s[k] += v;
      });
    });
    s.defesa = Math.round(s.defesa * (1 + S.hab.pele * 0.08));
    s.rouboVida += S.hab.sede * 0.8;
    s.crit += S.hab.precisao * 1.5;
    s.crit = Math.min(s.crit, 75); s.velAtaque = Math.min(s.velAtaque, 100); s.velMov = Math.min(s.velMov, 60);
    s.recarga = Math.min(s.recarga, 50); s.rouboVida = Math.min(s.rouboVida, 20);
    ST = s;
    if (H) { H.vida = Math.min(H.vida, s.vidaMax); H.mana = Math.min(H.mana, s.manaMax); pintarArma(); }
    return s;
  }
  function reducaoDefesa() { return ST.defesa / (ST.defesa + 40 + S.nivel * 8); }

  // ================= Cena 3D =================
  var renderer = new T.WebGLRenderer({ canvas: $('#cena'), antialias: !TOQUE, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, TOQUE ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  var cena = new T.Scene();
  var COR_NEVOA = 0x8a9a7a;
  cena.background = new T.Color(0x55684a);
  cena.fog = new T.Fog(COR_NEVOA, 48, 100);
  var camera = new T.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.5, 240);
  var OFFSET = new T.Vector3(11, 22, 11);
  if (window.innerWidth < window.innerHeight) OFFSET.multiplyScalar(1.15);

  // Luz de dia: céu claro, sol quente com sombras longas.
  cena.add(new T.HemisphereLight(0xe0ecff, 0x5a5030, 1.5));
  var sol = new T.DirectionalLight(0xfff0d2, 3.2);
  sol.castShadow = true;
  sol.shadow.mapSize.set(TOQUE ? 1024 : 2048, TOQUE ? 1024 : 2048);
  var sc = sol.shadow.camera; sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 100;
  sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.02;
  cena.add(sol); cena.add(sol.target);

  // Aleatório com semente: o mapa é sempre o mesmo.
  function semente(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  var srnd = semente(20261218);
  function sr(a, b) { return a + srnd() * (b - a); }
  var PI2 = Math.PI * 2;
  // Ruído suave (para manchas de grama, terra e bosques)
  function hash2(x, y) { var h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); }
  function ruido(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y) { return ruido(x, y) * 0.55 + ruido(x * 2.1 + 5, y * 2.1 + 9) * 0.3 + ruido(x * 4.3 + 11, y * 4.3 + 3) * 0.15; }
  function suave(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  // ---------- Rio (atravessa o mapa ao norte do acampamento) ----------
  var RIO = { larg: 3.6 };
  function rioZ(x) { return 44 + Math.sin(x / 22) * 9 + Math.sin(x * 0.013 + 1) * 6; }
  function rioDer(x) { return (rioZ(x + 0.5) - rioZ(x - 0.5)); }
  function distRio(x, z) { var d = rioDer(x); return Math.abs(z - rioZ(x)) / Math.sqrt(1 + d * d); }
  var PONTES = [-50, 4, 56].map(function (x) {
    var z = rioZ(x), d = rioDer(x), n = Math.sqrt(1 + d * d);
    return { x: x, z: z, dx: 1 / n, dz: d / n, px: -d / n, pz: 1 / n }; // d* = direção do rio, p* = de uma margem à outra
  });
  function naPonte(x, z) {
    return PONTES.some(function (p) {
      var rx = x - p.x, rz = z - p.z;
      return Math.abs(rx * p.dx + rz * p.dz) < 1.5 && Math.abs(rx * p.px + rz * p.pz) < RIO.larg + 2.6;
    });
  }

  // ---------- Ruínas (posições) e trilhas de terra ----------
  var RUINAS = [];
  (function () {
    var tent = 0;
    while (RUINAS.length < 6 && tent++ < 500) {
      var a = srnd() * PI2, d = sr(30, 82), x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (distRio(x, z) < 12 || RUINAS.some(function (r) { return dist2(r.x, r.z, x, z) < 26; })) continue;
      RUINAS.push({ x: x, z: z });
    }
  })();
  var TRILHAS = []; // segmentos { ax, az, bx, bz, larg }
  var TRILHA_ANG = []; // ângulos onde as trilhas saem do acampamento (aberturas da cerca)
  function trilha(pts, larg) {
    var lista = [];
    for (var i = 0; i < pts.length - 1; i++) {
      var A = pts[i], B = pts[i + 1], len = dist2(A[0], A[1], B[0], B[1]), n = Math.max(1, Math.ceil(len / 5));
      var nx = -(B[1] - A[1]) / len, nz = (B[0] - A[0]) / len, sem = srnd() * 50;
      for (var k = 0; k <= n; k++) {
        var t = k / n, cur = Math.sin(t * Math.PI) * (ruido(sem + t * 3, 7) - 0.5) * 7;
        lista.push([A[0] + (B[0] - A[0]) * t + nx * cur, A[1] + (B[1] - A[1]) * t + nz * cur]);
      }
    }
    if (pts[0][0] === 0 && pts[0][1] === 0) {
      for (var q0 = 0; q0 < lista.length; q0++) if (dist2(lista[q0][0], lista[q0][1], 0, 0) > ACAMP_R - 1.2) { TRILHA_ANG.push(Math.atan2(lista[q0][1], lista[q0][0])); break; }
    }
    for (var j = 0; j < lista.length - 1; j++) TRILHAS.push({ ax: lista[j][0], az: lista[j][1], bx: lista[j + 1][0], bz: lista[j + 1][1], larg: larg });
  }
  function distSeg(x, z, s) {
    var vx = s.bx - s.ax, vz = s.bz - s.az, l2 = vx * vx + vz * vz, t = l2 ? clamp(((x - s.ax) * vx + (z - s.az) * vz) / l2, 0, 1) : 0;
    return dist2(x, z, s.ax + vx * t, s.az + vz * t);
  }
  function distTrilha(x, z) { var m = 1e9; for (var i = 0; i < TRILHAS.length; i++) { var d = distSeg(x, z, TRILHAS[i]) - TRILHAS[i].larg; if (d < m) m = d; } return m; }
  PONTES.forEach(function (p) {
    var m = RIO.larg + 2.6;
    trilha([[0, 0], [p.x - p.px * m, p.z - p.pz * m]], 1.5);
    trilha([[p.x - p.px * m, p.z - p.pz * m], [p.x + p.px * m, p.z + p.pz * m]], 1.3);
    trilha([[p.x + p.px * m, p.z + p.pz * m], [p.x + p.px * 30 + sr(-10, 10), p.z + p.pz * 30]], 1.3);
  });
  RUINAS.slice().sort(function (a, b) { return dist2(a.x, a.z, 0, 0) - dist2(b.x, b.z, 0, 0); }).slice(0, 4)
    .forEach(function (r) { if (r.z < rioZ(r.x) - 8) trilha([[0, 0], [r.x, r.z]], 1.3); });

  // ---------- Chão: cores misturadas por vértice + textura de detalhe ----------
  function texturaDetalhe() {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 1400; i++) {
      var v = Math.floor(150 + srnd() * 105); g.strokeStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
      g.globalAlpha = 0.5; g.lineWidth = 1 + srnd();
      var x = srnd() * 256, y = srnd() * 256, a = -Math.PI / 2 + sr(-0.6, 0.6), l = 3 + srnd() * 7;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    g.globalAlpha = 1;
    var t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(70, 70); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  (function criarChao() {
    var seg = TOQUE ? 140 : 190, geo = new T.PlaneGeometry(280, 280, seg, seg);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position, cores = new Float32Array(pos.count * 3), c = new T.Color(), c2 = new T.Color();
    var VERDE = new T.Color(0x4f6c26), DOURADO = new T.Color(0x9c9440), MUSGO = new T.Color(0x3e5a26), CLARO = new T.Color(0x86a03a);
    var TERRA = new T.Color(0x8d6c45), TERRA_E = new T.Color(0x6a5232), LAMA = new T.Color(0x5a4c30), FUNDO = new T.Color(0x2e3a2a), MATA = new T.Color(0x34481f);
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), z = pos.getZ(i);
      var n = fbm(x * 0.035, z * 0.035), n2 = fbm(x * 0.12 + 50, z * 0.12), n3 = ruido(x * 0.3, z * 0.3);
      c.copy(VERDE).lerp(DOURADO, suave(0.45, 0.85, n) * 0.75);
      c.lerp(MUSGO, suave(0.55, 0.8, n2) * 0.7);
      c.lerp(CLARO, suave(0.6, 0.9, n3) * 0.25);
      var dc = dist2(x, z, 0, 0);
      if (dc > MUNDO_R - 2) c.lerp(MATA, suave(MUNDO_R - 2, MUNDO_R + 6, dc));
      // trilhas e acampamento
      var t = distTrilha(x, z) + (n2 - 0.5) * 1.4;
      var acamp = suave(ACAMP_R - 2, ACAMP_R - 5, dc + (n2 - 0.5) * 3);
      var terra = Math.max(suave(1.0, -0.6, t), acamp);
      if (terra > 0) { c2.copy(TERRA).lerp(TERRA_E, suave(0.3, 0.8, n3)); c.lerp(c2, terra); }
      // margem e fundo do rio
      var dr = distRio(x, z);
      if (dr < RIO.larg + 2.4) c.lerp(LAMA, suave(RIO.larg + 2.4, RIO.larg + 0.3, dr + (n3 - 0.5)));
      if (dr < RIO.larg) c.lerp(FUNDO, suave(RIO.larg, RIO.larg - 1.5, dr));
      cores[i * 3] = c.r; cores[i * 3 + 1] = c.g; cores[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new T.BufferAttribute(cores, 3));
    var chao = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, map: texturaDetalhe(), roughness: 1 }));
    chao.receiveShadow = true; cena.add(chao);
  })();

  // ---------- Água do rio ----------
  var aguaTex;
  (function criarRio() {
    function faixa(y, extra) {
      var vs = [], uvs = [], idx = [], k = 0;
      for (var x = -150; x <= 150; x += 2, k++) {
        var zc = rioZ(x), d = rioDer(x), w = (RIO.larg + extra) * Math.sqrt(1 + d * d);
        vs.push(x, y, zc - w, x, y, zc + w); uvs.push(x / 10, 0, x / 10, 1);
        if (k > 0) { var a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(vs, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx); g.computeVertexNormals();
      return g;
    }
    var agua = new T.Mesh(faixa(0.08, 0.5), new T.MeshStandardMaterial({ color: 0x2f6f78, roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.86 }));
    agua.receiveShadow = true; cena.add(agua);
    var c = document.createElement('canvas'); c.width = 256; c.height = 64;
    var g = c.getContext('2d'); g.strokeStyle = '#cfefff';
    for (var i = 0; i < 70; i++) {
      g.globalAlpha = 0.25 + srnd() * 0.4; g.lineWidth = 1 + srnd() * 1.5;
      var x = srnd() * 256, y = 6 + srnd() * 52, l = 6 + srnd() * 14;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 2, x + l, y); g.stroke();
    }
    aguaTex = new T.CanvasTexture(c); aguaTex.wrapS = aguaTex.wrapT = T.RepeatWrapping; aguaTex.colorSpace = T.SRGBColorSpace;
    var brilho = new T.Mesh(faixa(0.1, 0.2), new T.MeshBasicMaterial({ map: aguaTex, transparent: true, opacity: 0.22, depthWrite: false, blending: T.AdditiveBlending }));
    cena.add(brilho);
  })();

  // Obstáculos (colisão em círculo): { x, z, r }
  var OBST = [];
  function livre(x, z, r) {
    if (dist2(x, z, 0, 0) < ACAMP_R + r) return false;
    if (distRio(x, z) < RIO.larg + r + 0.8) return false;
    for (var i = 0; i < OBST.length; i++) if (dist2(x, z, OBST[i].x, OBST[i].z) < OBST[i].r + r + 0.6) return false;
    return true;
  }
  function livreEnfeite(x, z, r) { return livre(x, z, r) && distTrilha(x, z) > r + 0.8 && !naPonte(x, z) && distRio(x, z) > RIO.larg + r + 1.5; }

  // ---------- Peças irregulares (folhas e pedras com cara de feitas à mão) ----------
  function irregular(geo, forca) {
    var p = geo.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      var h = hash2(Math.round(x * 100) + Math.round(z * 37), Math.round(y * 100)) - 0.5;
      var h2 = hash2(Math.round(y * 53), Math.round(x * 71) + Math.round(z * 13)) - 0.5;
      p.setXYZ(i, x * (1 + h * forca), y * (1 + h2 * forca), z * (1 + h * forca));
    }
    geo.computeVertexNormals();
    return geo;
  }
  function troncoTorto() {
    var g = new T.CylinderGeometry(0.2, 0.38, 2.8, 7, 6), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var y = p.getY(i) + 1.4;
      p.setX(i, p.getX(i) + Math.sin(y * 1.2) * 0.22); p.setZ(i, p.getZ(i) + Math.cos(y * 0.9) * 0.15 - 0.15);
    }
    g.translate(0, 1.4, 0); g.computeVertexNormals();
    return g;
  }
  var ARV = null; // árvores: para esconder as copas que ficam na frente do herói
  var mat4 = new T.Matrix4(), q = new T.Quaternion(), q2 = new T.Quaternion(), eul = new T.Euler(), vEsc = new T.Vector3(), vPos = new T.Vector3(), vTmp2 = new T.Vector3(), eixoY = new T.Vector3(0, 1, 0);
  var geoFolha = irregular(new T.IcosahedronGeometry(1, 1), 0.24);
  var geoPedra = irregular(new T.DodecahedronGeometry(1, 1), 0.28);
  function instanciado(geo, cor, n, sombra, extra) {
    var m = new T.InstancedMesh(geo, new T.MeshStandardMaterial(Object.assign({ color: cor, roughness: 0.9, flatShading: true }, extra || {})), Math.max(1, n));
    m.castShadow = !!sombra; m.receiveShadow = true; m.count = n; cena.add(m);
    return m;
  }

  // ---------- Acampamento: fogueira, cabana, placa, barris, cerca ----------
  var fogo, luzFogo;
  (function acampamento() {
    var matPedra = mat(0x6e6a64, { roughness: 1 });
    for (var i = 0; i < 9; i++) {
      var a = i / 9 * PI2, p = new T.Mesh(geoPedra, matPedra);
      p.scale.setScalar(0.26); p.position.set(Math.cos(a) * 0.9, 0.12, Math.sin(a) * 0.9); p.castShadow = true; cena.add(p);
    }
    var matLenha = mat(0x4a3018);
    for (var j = 0; j < 3; j++) {
      var l = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 1.2, 6), matLenha);
      l.rotation.z = Math.PI / 2; l.rotation.y = j * 1.05; l.position.y = 0.15; cena.add(l);
    }
    fogo = new T.Group();
    [[0.45, 1.1, 0xff7a1a, 0], [0.3, 0.8, 0xffc040, 0.05]].forEach(function (f) {
      var m = new T.Mesh(new T.ConeGeometry(f[0], f[1], 7), new T.MeshBasicMaterial({ color: f[2], transparent: true, opacity: 0.9 }));
      m.position.y = f[1] / 2 + 0.1 + f[3]; fogo.add(m);
    });
    cena.add(fogo);
    luzFogo = new T.PointLight(0xff8a3a, 30, 16, 1.6); luzFogo.position.set(0, 1.5, 0); cena.add(luzFogo);
    OBST.push({ x: 0, z: 0, r: 1.1 });
    // troncos para sentar
    [[2.4, 1.2, 0.5], [-2.2, 1.6, -0.6], [0.4, -2.6, 1.4]].forEach(function (b) {
      var t = new T.Mesh(new T.CylinderGeometry(0.28, 0.3, 1.8, 8), mat(0x6a4a2c)); t.rotation.z = Math.PI / 2; t.rotation.y = b[2];
      t.position.set(b[0], 0.28, b[1]); t.castShadow = t.receiveShadow = true; cena.add(t);
    });
    // cabana
    var cab = new T.Group(); cab.position.set(-7.5, 0, -6); cab.rotation.y = 0.7;
    caixa(cab, 3.6, 2.2, 2.8, 0x8a6a44, 0, 1.1, 0, { roughness: 1 });
    caixa(cab, 3.7, 0.25, 2.9, 0x5a4028, 0, 0.12, 0);
    var geoTeto = new T.CylinderGeometry(1.9, 1.9, 4.2, 3); geoTeto.rotateZ(Math.PI / 2); geoTeto.rotateX(-Math.PI / 2);
    var teto = new T.Mesh(geoTeto, mat(0xb08a48, { roughness: 1 })); teto.position.y = 3.15; teto.castShadow = true; cab.add(teto);
    caixa(cab, 0.8, 1.4, 0.08, 0x4a3018, 0.6, 0.7, 1.43);
    caixa(cab, 0.6, 0.5, 0.06, 0xffd27a, -1, 1.3, 1.43, { emissive: 0xffa040, emissiveIntensity: 0.6 });
    var chamine = caixa(cab, 0.5, 1.4, 0.5, 0x6a6660, -1.1, 3.4, -0.5); chamine.castShadow = true;
    cab.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    cena.add(cab);
    OBST.push({ x: -7.5, z: -6, r: 2.3 }, { x: -7.5 + Math.cos(0.7) * 1.4, z: -6 - Math.sin(0.7) * 1.4, r: 1.6 }, { x: -7.5 - Math.cos(0.7) * 1.4, z: -6 + Math.sin(0.7) * 1.4, r: 1.6 });
    // placa de avisos
    var placa = new T.Group(); placa.position.set(6, 0, -4.5); placa.rotation.y = -0.6;
    caixa(placa, 0.14, 2, 0.14, 0x5a4028, -0.9, 1, 0); caixa(placa, 0.14, 2, 0.14, 0x5a4028, 0.9, 1, 0);
    caixa(placa, 2, 1.1, 0.1, 0x8a6a44, 0, 1.3, 0);
    caixa(placa, 0.5, 0.6, 0.02, 0xe8dcc0, -0.4, 1.35, 0.06); caixa(placa, 0.45, 0.5, 0.02, 0xd8c8a0, 0.35, 1.25, 0.06);
    var tp = new T.Mesh(new T.CylinderGeometry(0.4, 0.4, 2.4, 3), mat(0x6a4a2a)); tp.rotation.z = Math.PI / 2; tp.position.y = 2.15; tp.castShadow = true; placa.add(tp);
    cena.add(placa); OBST.push({ x: 6, z: -4.5, r: 1.1 });
    // barris e caixotes
    [[-4.2, -9.5], [-3.4, -10.2], [-4.6, -10.6]].forEach(function (b) {
      var br = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 1, 10), mat(0x7a5530)); br.position.set(b[0], 0.5, b[1]); br.castShadow = true; cena.add(br);
      var aro = new T.Mesh(new T.TorusGeometry(0.43, 0.03, 4, 14), mat(0x3a3a3a, { metalness: 0.6 })); aro.rotation.x = Math.PI / 2; aro.position.set(b[0], 0.75, b[1]); cena.add(aro);
    });
    OBST.push({ x: -4.1, z: -10.1, r: 1.1 });
    [[7.5, 2.5, 0.3], [8.3, 3.3, 0.9]].forEach(function (b) {
      var cx = caixa(cena, 0.9, 0.9, 0.9, 0x9a7444, b[0], 0.45, b[1]); cx.rotation.y = b[2]; cx.receiveShadow = true;
    });
    OBST.push({ x: 7.9, z: 2.9, r: 1.1 });
    // cerca em volta (com aberturas nas trilhas)
    var rc = ACAMP_R - 1.2, nP = 40;
    var postes = instanciado(new T.BoxGeometry(0.16, 1.1, 0.16), 0x6a4a2c, nP, true), ripas = [];
    var nPost = 0;
    for (var k = 0; k < nP; k++) {
      var ang = k / nP * PI2;
      var aberto = TRILHA_ANG.some(function (ta) { var d = Math.abs(Math.atan2(Math.sin(ang - ta), Math.cos(ang - ta))); return d < 0.22; });
      if (aberto) continue;
      var px = Math.cos(ang) * rc, pz = Math.sin(ang) * rc;
      postes.setMatrixAt(nPost++, mat4.compose(vPos.set(px, 0.55, pz), q.setFromAxisAngle(eixoY, -ang), vEsc.set(1, 1, 1)));
      var ang2 = (k + 1) / nP * PI2;
      var aberto2 = TRILHA_ANG.some(function (ta) { var d = Math.abs(Math.atan2(Math.sin(ang2 - ta), Math.cos(ang2 - ta))); return d < 0.22; });
      if (!aberto2) ripas.push([px, pz, Math.cos(ang2) * rc, Math.sin(ang2) * rc]);
    }
    postes.count = nPost;
    var ripa = instanciado(new T.BoxGeometry(1, 0.1, 0.07), 0x7a5a38, ripas.length * 2, true);
    ripas.forEach(function (r, i) {
      var mx = (r[0] + r[2]) / 2, mz = (r[1] + r[3]) / 2, len = dist2(r[0], r[1], r[2], r[3]), a = Math.atan2(r[3] - r[1], r[2] - r[0]);
      q.setFromAxisAngle(eixoY, -a);
      ripa.setMatrixAt(i * 2, mat4.compose(vPos.set(mx, 0.75, mz), q, vEsc.set(len, 1, 1)));
      ripa.setMatrixAt(i * 2 + 1, mat4.compose(vPos.set(mx, 0.4, mz), q, vEsc.set(len, 1, 1)));
    });
  })();

  // ---------- Pontes de madeira ----------
  (function criarPontes() {
    PONTES.forEach(function (p) {
      var g = new T.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = Math.atan2(p.px, p.pz);
      var L = RIO.larg * 2 + 3.6, n = Math.floor(L / 0.42);
      for (var i = 0; i < n; i++) {
        var z = -L / 2 + i * 0.42 + 0.21, t = (z + L / 2) / L, y = 0.12 + Math.sin(t * Math.PI) * 0.35;
        var tab = caixa(g, 3, 0.12, 0.38, i % 3 === 0 ? 0x8a6640 : i % 3 === 1 ? 0x7a5a36 : 0x94704a, 0, y, z, { roughness: 1 });
        tab.rotation.x = Math.cos(t * Math.PI) * -0.25; tab.receiveShadow = true;
      }
      [-1.45, 1.45].forEach(function (x) {
        for (var k = 0; k <= 4; k++) {
          var z = -L / 2 + k * L / 4, t = k / 4, y = Math.sin(t * Math.PI) * 0.35;
          caixa(g, 0.16, 1.2, 0.16, 0x5a4028, x, 0.6 + y, z);
        }
        for (var s = 0; s < 4; s++) {
          var z1 = -L / 2 + s * L / 4, z2 = z1 + L / 4, y1 = Math.sin(s / 4 * Math.PI) * 0.35, y2 = Math.sin((s + 1) / 4 * Math.PI) * 0.35;
          var r = caixa(g, 0.1, 0.1, L / 4 + 0.1, 0x6a4a2c, x, 1.15 + (y1 + y2) / 2, (z1 + z2) / 2);
          r.rotation.x = -Math.atan2(y2 - y1, L / 4);
        }
      });
      cena.add(g);
    });
  })();

  // ---------- Árvores (folhosas tortas e pinheiros) ----------
  (function criarArvores() {
    var lista = [], tent = 0;
    while (lista.length < 240 && tent++ < 9000) {
      var a = srnd() * PI2, d = sr(ACAMP_R + 3, MUNDO_R + 3), x = Math.cos(a) * d, z = Math.sin(a) * d, e = sr(0.85, 1.5);
      if (fbm(x * 0.03 + 20, z * 0.03) < 0.45 && srnd() < 0.75) continue; // mais árvores nos bosques
      if (!livreEnfeite(x, z, 0.9 * e)) continue;
      lista.push({ x: x, z: z, e: e, pinho: srnd() < 0.25 }); OBST.push({ x: x, z: z, r: 0.5 * e });
    }
    for (var i = 0; i < 120; i++) {
      var aa = i / 120 * PI2 + sr(-0.02, 0.02), dd = MUNDO_R + sr(2, 10);
      lista.push({ x: Math.cos(aa) * dd, z: Math.sin(aa) * dd, e: sr(1.3, 2.1), pinho: srnd() < 0.5 });
    }
    var fol = lista.filter(function (t) { return !t.pinho; }), pin = lista.filter(function (t) { return t.pinho; });
    var troncoF = instanciado(troncoTorto(), 0x5e4630, fol.length, true, { roughness: 1 });
    var raiz = instanciado(new T.ConeGeometry(0.6, 0.6, 7), 0x4e3a26, fol.length, true, { roughness: 1 });
    var folhas = instanciado(geoFolha, 0xffffff, fol.length * 5, true, { roughness: 0.85 });
    var CL = [[0, 3.6, 0, 1.6], [1.0, 3.0, 0.3, 1.15], [-0.9, 3.1, -0.4, 1.2], [0.2, 3.0, -1.05, 1.1], [-0.3, 4.4, 0.4, 1.05]];
    var VERDES = [0x5d7f26, 0x6f8f2c, 0x7e9a33, 0x4f7024, 0x8a9c38, 0x667a2a];
    var cor = new T.Color(), base = new T.Color();
    fol.forEach(function (t, i) {
      q.setFromAxisAngle(eixoY, srnd() * PI2);
      troncoF.setMatrixAt(i, mat4.compose(vPos.set(t.x, 0, t.z), q, vEsc.set(t.e, t.e, t.e)));
      raiz.setMatrixAt(i, mat4.compose(vPos.set(t.x, 0.25 * t.e, t.z), q, vEsc.set(t.e, t.e, t.e)));
      base.setHex(VERDES[Math.floor(srnd() * VERDES.length)]);
      t.partes = [];
      CL.forEach(function (c, k) {
        vTmp2.set(c[0], c[1], c[2]).applyQuaternion(q).multiplyScalar(t.e);
        var s = c[3] * t.e * sr(0.9, 1.12);
        q2.setFromEuler(eul.set(srnd() * 6, srnd() * 6, srnd() * 6));
        var m = new T.Matrix4().compose(vPos.set(t.x + vTmp2.x, vTmp2.y, t.z + vTmp2.z), q2, vEsc.set(s, s * 0.82, s));
        var idx = i * 5 + k; folhas.setMatrixAt(idx, m); t.partes.push({ im: folhas, i: idx, m: m });
        cor.copy(base).multiplyScalar(k === 4 ? 1.25 : 0.82 + srnd() * 0.3); folhas.setColorAt(idx, cor);
      });
    });
    var troncoP = instanciado(new T.CylinderGeometry(0.16, 0.3, 2, 6).translate(0, 1, 0), 0x4a3424, pin.length, true);
    var cones = instanciado(irregular(new T.ConeGeometry(1.6, 2.6, 8, 2), 0.12), 0xffffff, pin.length * 3, true);
    var PIN = [[1.9, 1], [3.1, 0.78], [4.2, 0.55]];
    pin.forEach(function (t, i) {
      q.setFromAxisAngle(eixoY, srnd() * PI2);
      troncoP.setMatrixAt(i, mat4.compose(vPos.set(t.x, 0, t.z), q, vEsc.set(t.e, t.e, t.e)));
      base.setHex([0x2f5a2e, 0x355f30, 0x3a6434][i % 3]);
      t.partes = [];
      PIN.forEach(function (p, k) {
        var s = p[1] * t.e, m = new T.Matrix4().compose(vPos.set(t.x, p[0] * t.e, t.z), q, vEsc.set(s, s, s));
        var idx = i * 3 + k; cones.setMatrixAt(idx, m); t.partes.push({ im: cones, i: idx, m: m });
        cor.copy(base).multiplyScalar(1 + k * 0.12); cones.setColorAt(idx, cor);
      });
    });
    ARV = { lista: lista, meshes: [folhas, cones] };
  })();

  // ---------- Pedras com musgo, tocos, troncos caídos ----------
  (function criarPedras() {
    var pedras = [], tent = 0;
    while (pedras.length < 90 && tent++ < 5000) {
      var a = srnd() * PI2, d = sr(ACAMP_R + 3, MUNDO_R), x = Math.cos(a) * d, z = Math.sin(a) * d, e = sr(0.45, 1.8);
      if (!livreEnfeite(x, z, e)) continue;
      pedras.push({ x: x, z: z, e: e }); OBST.push({ x: x, z: z, r: 0.85 * e });
    }
    var pedra = instanciado(geoPedra, 0xffffff, pedras.length, true, { roughness: 0.95 });
    var musgo = instanciado(geoPedra, 0x5f7a2c, pedras.length, false, { roughness: 1 });
    var cor = new T.Color();
    pedras.forEach(function (p, i) {
      q.setFromAxisAngle(eixoY, srnd() * PI2);
      pedra.setMatrixAt(i, mat4.compose(vPos.set(p.x, 0.22 * p.e, p.z), q, vEsc.set(p.e, p.e * 0.62, p.e * 0.9)));
      musgo.setMatrixAt(i, mat4.compose(vPos.set(p.x, 0.42 * p.e, p.z), q, vEsc.set(p.e * 0.9, p.e * 0.45, p.e * 0.8)));
      var g = sr(0.48, 0.62); cor.setRGB(g, g * 0.98, g * 0.92); pedra.setColorAt(i, cor);
    });
    var tocos = [];
    tent = 0;
    while (tocos.length < 26 && tent++ < 2000) {
      var a2 = srnd() * PI2, d2 = sr(ACAMP_R + 4, MUNDO_R - 3), x2 = Math.cos(a2) * d2, z2 = Math.sin(a2) * d2;
      if (!livreEnfeite(x2, z2, 0.6)) continue;
      tocos.push({ x: x2, z: z2, deitado: srnd() < 0.4, a: srnd() * PI2 });
    }
    var toco = instanciado(new T.CylinderGeometry(0.34, 0.44, 0.55, 8), 0x5e4630, tocos.length, true);
    var topo = instanciado(new T.CylinderGeometry(0.3, 0.3, 0.02, 8), 0xc8a870, tocos.length, false);
    var tronco = instanciado(new T.CylinderGeometry(0.3, 0.32, 2.8, 8), 0x5a4230, tocos.length, true);
    var nT = 0, nD = 0;
    tocos.forEach(function (t) {
      if (t.deitado) {
        q.setFromEuler(eul.set(0, t.a, Math.PI / 2));
        tronco.setMatrixAt(nD++, mat4.compose(vPos.set(t.x, 0.3, t.z), q, vEsc.set(1, 1, 1)));
        OBST.push({ x: t.x + Math.cos(t.a) * 0.8, z: t.z - Math.sin(t.a) * 0.8, r: 0.55 }, { x: t.x - Math.cos(t.a) * 0.8, z: t.z + Math.sin(t.a) * 0.8, r: 0.55 });
      } else {
        toco.setMatrixAt(nT, mat4.compose(vPos.set(t.x, 0.27, t.z), q.identity(), vEsc.set(1, 1, 1)));
        topo.setMatrixAt(nT++, mat4.compose(vPos.set(t.x, 0.56, t.z), q, vEsc.set(1, 1, 1)));
        OBST.push({ x: t.x, z: t.z, r: 0.5 });
      }
    });
    toco.count = topo.count = nT; tronco.count = nD;
  })();

  // ---------- Ruínas antigas ----------
  (function criarRuinas() {
    var piso = instanciado(new T.BoxGeometry(1.85, 0.16, 1.85), 0xffffff, RUINAS.length * 25, false, { roughness: 1 });
    var cor = new T.Color(), nPiso = 0, matRuina = mat(0xa09a8a, { roughness: 0.95 });
    RUINAS.forEach(function (r) {
      for (var i = -2; i <= 2; i++) for (var j = -2; j <= 2; j++) {
        if (srnd() < 0.18) continue;
        q.setFromAxisAngle(eixoY, sr(-0.06, 0.06));
        piso.setMatrixAt(nPiso, mat4.compose(vPos.set(r.x + i * 1.95, 0.06 + srnd() * 0.04, r.z + j * 1.95), q, vEsc.set(1, 1, 1)));
        var g = sr(0.5, 0.68); cor.setRGB(g, g * 0.97, g * 0.9); piso.setColorAt(nPiso++, cor);
      }
      for (var c = 0; c < 6; c++) {
        var ac = c / 6 * PI2 + 0.3, px = r.x + Math.cos(ac) * 4.6, pz = r.z + Math.sin(ac) * 4.6;
        var h = srnd() < 0.4 ? sr(0.8, 1.8) : sr(3.4, 4.6);
        var col = new T.Group(); col.position.set(px, 0, pz);
        caixa(col, 1.2, 0.35, 1.2, 0x8f8a7c, 0, 0.17, 0);
        var fuste = new T.Mesh(new T.CylinderGeometry(0.42, 0.48, h, 10), matRuina); fuste.position.y = h / 2 + 0.3; fuste.castShadow = fuste.receiveShadow = true; col.add(fuste);
        if (h > 3) caixa(col, 1.1, 0.3, 1.1, 0x8f8a7c, 0, h + 0.4, 0);
        else { var lasc = new T.Mesh(geoPedra, matRuina); lasc.scale.set(0.45, 0.25, 0.45); lasc.position.y = h + 0.3; col.add(lasc); }
        cena.add(col); OBST.push({ x: px, z: pz, r: 0.75 });
      }
      // coluna caída
      var ca = srnd() * PI2, caida = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 3.2, 10), matRuina);
      caida.rotation.set(0, ca, Math.PI / 2); caida.position.set(r.x + 1, 0.42, r.z - 1); caida.castShadow = caida.receiveShadow = true; cena.add(caida);
      OBST.push({ x: r.x + 1 + Math.cos(ca) * 1, z: r.z - 1 - Math.sin(ca) * 1, r: 0.6 }, { x: r.x + 1 - Math.cos(ca) * 1, z: r.z - 1 + Math.sin(ca) * 1, r: 0.6 });
    });
    piso.count = nPiso;
  })();

  // ---------- Arbustos, grama, flores e juncos (só enfeite) ----------
  (function criarEnfeites() {
    var cor = new T.Color();
    var nA = 300, arb = instanciado(geoFolha, 0xffffff, nA, true, { roughness: 0.9 }), k = 0, tent = 0;
    while (k < nA && tent++ < 6000) {
      var a = srnd() * PI2, d = sr(ACAMP_R, MUNDO_R + 2), x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (distTrilha(x, z) < 1 || distRio(x, z) < RIO.larg + 1 || dist2(x, z, 0, 0) < ACAMP_R - 1) continue;
      var s = sr(0.45, 0.95);
      q2.setFromEuler(eul.set(srnd() * 6, srnd() * 6, srnd() * 6));
      arb.setMatrixAt(k, mat4.compose(vPos.set(x, s * 0.45, z), q2, vEsc.set(s * 1.2, s * 0.8, s * 1.1)));
      cor.setHex([0x4a6a22, 0x557a26, 0x3e5e20, 0x66822c][k % 4]); arb.setColorAt(k++, cor);
    }
    arb.count = k;
    var nG = TOQUE ? 2200 : 5000, grama = instanciado(new T.ConeGeometry(0.06, 0.45, 3), 0xffffff, nG, false, { roughness: 1 });
    k = 0; tent = 0;
    while (k < nG && tent++ < nG * 3) {
      var ag = srnd() * PI2, dg = sr(ACAMP_R - 3, MUNDO_R), xg = Math.cos(ag) * dg, zg = Math.sin(ag) * dg;
      if (distRio(xg, zg) < RIO.larg + 0.4 || distTrilha(xg, zg) < -0.3) continue;
      var eg = sr(0.6, 1.5);
      for (var t = 0; t < 3 && k < nG; t++) {
        q2.setFromEuler(eul.set(sr(-0.35, 0.35), srnd() * 6, sr(-0.35, 0.35)));
        grama.setMatrixAt(k, mat4.compose(vPos.set(xg + sr(-0.15, 0.15), 0.22 * eg, zg + sr(-0.15, 0.15)), q2, vEsc.set(eg, eg, eg)));
        cor.setHSL(0.19 + srnd() * 0.07, 0.55, 0.16 + srnd() * 0.09); grama.setColorAt(k++, cor);
      }
    }
    grama.count = k;
    var nF = 900, flor = instanciado(new T.IcosahedronGeometry(0.09, 0), 0xffffff, nF, false, { roughness: 0.7 });
    var CORES_F = [0xf4f0e0, 0xf2d24a, 0xb48ce0, 0xe0603a, 0xf4f0e0];
    k = 0; tent = 0;
    while (k < nF && tent++ < 800) {
      var af = srnd() * PI2, df = sr(ACAMP_R - 2, MUNDO_R - 2), xf = Math.cos(af) * df, zf = Math.sin(af) * df;
      if (distRio(xf, zf) < RIO.larg + 0.5 || distTrilha(xf, zf) < 0) continue;
      var cf = CORES_F[Math.floor(srnd() * CORES_F.length)], qt = 5 + Math.floor(srnd() * 8);
      for (var f = 0; f < qt && k < nF; f++) {
        flor.setMatrixAt(k, mat4.compose(vPos.set(xf + sr(-1.3, 1.3), 0.3, zf + sr(-1.3, 1.3)), q.identity(), vEsc.set(1, 1, 1)));
        cor.setHex(cf); flor.setColorAt(k++, cor);
      }
    }
    flor.count = k;
    var nJ = 500, junco = instanciado(new T.ConeGeometry(0.05, 1.1, 3), 0xffffff, nJ, false, { roughness: 1 });
    k = 0; tent = 0;
    while (k < nJ && tent++ < 5000) {
      var xj = sr(-140, 140), lado = srnd() < 0.5 ? -1 : 1, zj = rioZ(xj) + lado * (RIO.larg + sr(-0.4, 1.2));
      if (naPonte(xj, zj)) continue;
      var ej = sr(0.6, 1.3);
      q2.setFromEuler(eul.set(sr(-0.2, 0.2), 0, sr(-0.2, 0.2)));
      junco.setMatrixAt(k, mat4.compose(vPos.set(xj, 0.5 * ej, zj), q2, vEsc.set(ej, ej, ej)));
      cor.setHSL(0.16 + srnd() * 0.06, 0.5, 0.2 + srnd() * 0.1); junco.setColorAt(k++, cor);
    }
    junco.count = k;
  })();

  var matZero = new T.Matrix4().makeScale(0, 0, 0), arvT = 0;
  function atualizarArvores(x, z) {
    var l = Math.sqrt(OFFSET.x * OFFSET.x + OFFSET.z * OFFSET.z), dx = OFFSET.x / l, dz = OFFSET.z / l, mudou = false;
    ARV.lista.forEach(function (t) {
      var rx = t.x - x, rz = t.z - z, ao = rx * dx + rz * dz, lado = Math.abs(rx * dz - rz * dx);
      var esconder = ao > -1 && ao < 16 && lado < 2.2 * t.e + 0.4;
      if (esconder === !!t.oculta) return;
      t.oculta = esconder; mudou = true;
      t.partes.forEach(function (p) { p.im.setMatrixAt(p.i, esconder ? matZero : p.m); });
    });
    if (mudou) ARV.meshes.forEach(function (m) { m.instanceMatrix.needsUpdate = true; });
  }

  // ================= Peças de modelo =================
  function mat(cor, extra) { var m = new T.MeshStandardMaterial(Object.assign({ color: cor, roughness: 0.8, flatShading: true }, extra || {})); return m; }
  function caixa(g, w, h, d, cor, x, y, z, ex) { var m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(cor, ex)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; }
  function bola(g, r, cor, x, y, z, ex) { var m = new T.Mesh(new T.SphereGeometry(r, 10, 8), mat(cor, ex)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; }
  function membro(g, x, y, z, w, h, d, cor) { var p = new T.Group(); p.position.set(x, y, z); g.add(p); caixa(p, w, h, d, cor, 0, -h / 2, 0); return p; }
  function olhos(g, y, z, sep, cor) {
    var m = new T.MeshBasicMaterial({ color: cor || 0xff3020 });
    [-1, 1].forEach(function (s) { var o = new T.Mesh(new T.SphereGeometry(0.045, 6, 4), m); o.position.set(s * sep, y, z); g.add(o); });
  }

  // ================= Herói =================
  var H = null, heroiM = null;
  function criarHeroiMesh() {
    var g = new T.Group(), corpo = new T.Group(); g.add(corpo);
    var ACO = 0x8d96a3, COURO = 0x5a3d26, PELE = 0xe0b48a;
    var pe = membro(corpo, -0.15, 0.8, 0, 0.22, 0.8, 0.24, 0x3a3a44), pd = membro(corpo, 0.15, 0.8, 0, 0.22, 0.8, 0.24, 0x3a3a44);
    caixa(corpo, 0.62, 0.72, 0.38, ACO, 0, 1.2, 0, { metalness: 0.6, roughness: 0.45 });
    caixa(corpo, 0.66, 0.12, 0.4, COURO, 0, 0.88, 0);
    bola(corpo, 0.2, PELE, 0, 1.76, 0);
    var elmo = bola(corpo, 0.235, ACO, 0, 1.82, -0.02, { metalness: 0.6, roughness: 0.4 }); elmo.scale.set(1, 0.8, 1.05);
    caixa(corpo, 0.06, 0.3, 0.06, 0xb02020, 0, 2.05, -0.02);
    bola(corpo, 0.17, ACO, -0.39, 1.5, 0, { metalness: 0.6, roughness: 0.4 });
    bola(corpo, 0.17, ACO, 0.39, 1.5, 0, { metalness: 0.6, roughness: 0.4 });
    var be = membro(corpo, -0.39, 1.5, 0, 0.15, 0.6, 0.15, COURO), bd = membro(corpo, 0.39, 1.5, 0, 0.15, 0.6, 0.15, COURO);
    var capa = new T.Mesh(new T.PlaneGeometry(0.62, 1.05), mat(0x7a1f1f, { side: T.DoubleSide }));
    capa.position.set(0, 1.05, -0.22); capa.rotation.x = 0.12; capa.castShadow = true; corpo.add(capa);
    // espada na mão direita
    var esp = new T.Group(); esp.position.set(0, -0.55, 0.05); bd.add(esp);
    caixa(esp, 0.05, 0.22, 0.05, COURO, 0, 0, 0);
    caixa(esp, 0.32, 0.05, 0.07, 0xb8a060, 0, 0.12, 0, { metalness: 0.7 });
    var lamina = caixa(esp, 0.08, 1.05, 0.025, 0xd8dde6, 0, 0.66, 0, { metalness: 0.85, roughness: 0.25 });
    esp.rotation.x = Math.PI / 2;
    // escudo no braço esquerdo
    var esc = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.06, 10), mat(0x6a4a2a));
    esc.rotation.z = Math.PI / 2; esc.position.set(-0.1, -0.35, 0.05); esc.castShadow = true; be.add(esc);
    // anel de seleção no chão
    var aro = new T.Mesh(new T.RingGeometry(0.55, 0.68, 32), new T.MeshBasicMaterial({ color: 0xd4af37, transparent: true, opacity: 0.5 }));
    aro.rotation.x = -Math.PI / 2; aro.position.y = 0.03; g.add(aro);
    cena.add(g);
    return { g: g, corpo: corpo, pe: pe, pd: pd, be: be, bd: bd, lamina: lamina, capa: capa };
  }
  function pintarArma() {
    if (!heroiM) return;
    var a = S.equip.arma, m = heroiM.lamina.material;
    if (a && a.rar !== 'comum') { m.emissive.setHex(RAR[a.rar].hex); m.emissiveIntensity = a.rar === 'lendaria' ? 0.9 : 0.5; }
    else { m.emissive.setHex(0); m.emissiveIntensity = 0; }
  }
  function novoHeroi() {
    if (!heroiM) heroiM = criarHeroiMesh();
    calcStats();
    H = { x: 0, z: 3, rot: 0, vida: ST.vidaMax, mana: ST.manaMax, atkCd: 0, golpe: 0, giro: 0, passo: 0,
      cd: { giro: 0, investida: 0, nova: 0, pocao: 0 }, dash: null, morto: false, combate: 0 };
    pintarArma();
  }

  // ================= Monstros =================
  var monstros = [];
  function criarMonstroMesh(tipo, elite) {
    var D = MONSTROS[tipo], g = new T.Group(), corpo = new T.Group(); g.add(corpo);
    var pernas = [];
    if (D.forma === 'lobo') {
      caixa(corpo, 0.5, 0.45, 1.1, D.cor, 0, 0.62, 0);
      caixa(corpo, 0.36, 0.34, 0.46, D.cor, 0, 0.82, 0.68);
      caixa(corpo, 0.2, 0.16, 0.3, 0x3a3d48, 0, 0.74, 0.98);
      [-0.11, 0.11].forEach(function (x) { var o = new T.Mesh(new T.ConeGeometry(0.07, 0.18, 4), mat(D.cor)); o.position.set(x, 1.05, 0.6); corpo.add(o); });
      olhos(corpo, 0.88, 0.92, 0.09);
      var cauda = caixa(corpo, 0.1, 0.1, 0.5, D.cor, 0, 0.75, -0.7); cauda.rotation.x = -0.6;
      [[-0.17, 0.38], [0.17, 0.38], [-0.17, -0.38], [0.17, -0.38]].forEach(function (p) { pernas.push(membro(corpo, p[0], 0.45, p[1], 0.12, 0.45, 0.12, 0x3a3d48)); });
    } else if (D.forma === 'goblin' || D.forma === 'esqueleto') {
      var esq = D.forma === 'esqueleto';
      pernas.push(membro(corpo, -0.11, 0.55, 0, esq ? 0.08 : 0.15, 0.55, esq ? 0.08 : 0.15, esq ? D.cor : 0x4a3520));
      pernas.push(membro(corpo, 0.11, 0.55, 0, esq ? 0.08 : 0.15, 0.55, esq ? 0.08 : 0.15, esq ? D.cor : 0x4a3520));
      caixa(corpo, esq ? 0.34 : 0.42, 0.45, 0.26, esq ? D.cor : 0x6a4a2a, 0, 0.8, 0);
      bola(corpo, esq ? 0.17 : 0.24, D.cor, 0, 1.2, 0.02);
      if (!esq) [-1, 1].forEach(function (s) { var o = new T.Mesh(new T.ConeGeometry(0.07, 0.3, 4), mat(D.cor)); o.rotation.z = -s * 1.3; o.position.set(s * 0.3, 1.25, 0); corpo.add(o); });
      olhos(corpo, 1.22, esq ? 0.15 : 0.21, 0.08, esq ? 0x40c0ff : 0xffd020);
      var bd = membro(corpo, 0.27, 1.0, 0, 0.09, 0.45, 0.09, D.cor);
      pernas.push(membro(corpo, -0.27, 1.0, 0, 0.09, 0.45, 0.09, D.cor));
      if (esq) { var arco = new T.Mesh(new T.TorusGeometry(0.35, 0.025, 4, 12, Math.PI), mat(0x5a3d26)); arco.position.set(0, -0.45, 0.05); arco.rotation.y = Math.PI / 2; bd.add(arco); }
      else caixa(bd, 0.05, 0.4, 0.05, 0xaaaaaa, 0, -0.55, 0.1, { metalness: 0.7 });
    } else if (D.forma === 'ogro') {
      pernas.push(membro(corpo, -0.3, 0.9, 0, 0.32, 0.9, 0.34, 0x5a4030));
      pernas.push(membro(corpo, 0.3, 0.9, 0, 0.32, 0.9, 0.34, 0x5a4030));
      caixa(corpo, 1.1, 1.0, 0.75, D.cor, 0, 1.45, 0);
      bola(corpo, 0.45, D.cor, 0, 1.3, 0.25);
      bola(corpo, 0.28, D.cor, 0, 2.15, 0.15);
      olhos(corpo, 2.2, 0.4, 0.1);
      var bdo = membro(corpo, 0.7, 1.85, 0, 0.26, 0.9, 0.26, D.cor);
      pernas.push(membro(corpo, -0.7, 1.85, 0, 0.26, 0.9, 0.26, D.cor));
      var clava = new T.Mesh(new T.CylinderGeometry(0.16, 0.07, 1.2, 6), mat(0x4a3018)); clava.position.set(0, -1.1, 0.3); clava.rotation.x = 1.2; clava.castShadow = true; bdo.add(clava);
    } else { // chefe
      pernas.push(membro(corpo, -0.32, 1.1, 0, 0.3, 1.1, 0.32, 0x1c1424));
      pernas.push(membro(corpo, 0.32, 1.1, 0, 0.3, 1.1, 0.32, 0x1c1424));
      caixa(corpo, 1.1, 1.2, 0.7, D.cor, 0, 1.75, 0, { metalness: 0.6, roughness: 0.4 });
      bola(corpo, 0.32, 0x241830, 0, 2.6, 0.05, { metalness: 0.5 });
      [-1, 1].forEach(function (s) { var c = new T.Mesh(new T.ConeGeometry(0.1, 0.6, 5), mat(0xd8d0c0)); c.position.set(s * 0.28, 2.95, 0); c.rotation.z = -s * 0.5; corpo.add(c); });
      olhos(corpo, 2.63, 0.3, 0.11, 0xc050ff);
      bola(corpo, 0.3, D.cor, -0.7, 2.25, 0, { metalness: 0.6 }); bola(corpo, 0.3, D.cor, 0.7, 2.25, 0, { metalness: 0.6 });
      var bdc = membro(corpo, 0.72, 2.2, 0, 0.24, 0.9, 0.24, 0x241830);
      pernas.push(membro(corpo, -0.72, 2.2, 0, 0.24, 0.9, 0.24, 0x241830));
      caixa(bdc, 0.14, 2.0, 0.05, 0x9a7ac8, 0, -1.6, 0.3, { emissive: 0x6a2aa0, emissiveIntensity: 0.8, metalness: 0.8 }).rotation.x = 0.4;
      var luz = new T.PointLight(0xa040ff, 12, 9, 1.5); luz.position.y = 2.5; g.add(luz);
    }
    if (elite) {
      var aura = new T.Mesh(new T.RingGeometry(D.raio * 1.1, D.raio * 1.35, 28), new T.MeshBasicMaterial({ color: 0xffc030, transparent: true, opacity: 0.75 }));
      aura.rotation.x = -Math.PI / 2; aura.position.y = 0.04; g.add(aura);
    }
    var mats = [];
    g.traverse(function (o) { if (o.isMesh && o.material.emissive) { mats.push({ m: o.material, e: o.material.emissive.getHex(), i: o.material.emissiveIntensity }); } });
    cena.add(g);
    return { g: g, corpo: corpo, pernas: pernas, mats: mats };
  }
  function criarMonstro(tipo, x, z, nivel, elite, grupo) {
    var D = MONSTROS[tipo], esc = elite ? 1.25 : 1;
    var mult = 1 + 0.32 * (nivel - 1);
    var m = { tipo: tipo, D: D, x: x, z: z, rot: Math.random() * 6, nivel: nivel, elite: elite, grupo: grupo,
      vidaMax: Math.round(D.vida * mult * (elite ? 3.5 : 1)), dano: D.dano * (1 + 0.2 * (nivel - 1)) * (elite ? 1.5 : 1),
      xp: Math.round(D.xp * (1 + 0.15 * (nivel - 1)) * (elite ? 4 : 1)), raio: D.raio * esc,
      vel: D.vel * (elite ? 1.1 : 1) * rnd(0.9, 1.1), atk: rnd(0.2, 1), atacando: 0, stun: 0, kbx: 0, kbz: 0, flash: 0,
      alerta: false, morto: false, tMorte: 0, passo: Math.random() * 6, golpeChefe: 4, vagar: null };
    m.vida = m.vidaMax;
    m.nome = (elite ? 'Campeão ' : '') + D.nome;
    m.mesh = criarMonstroMesh(tipo, elite);
    m.mesh.g.scale.setScalar(esc);
    m.mesh.g.position.set(x, 0, z);
    monstros.push(m);
    return m;
  }
  function removerMonstro(m) {
    cena.remove(m.mesh.g);
    m.mesh.g.traverse(function (o) { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  }
  var grupoSeq = 0, spawnT = 0, chefeVivo = null;
  function tipoAleatorio() {
    var n = S.nivel, l = ['lobo', 'lobo', 'goblin', 'goblin'];
    if (n >= 2) l.push('arqueiro', 'arqueiro');
    if (n >= 4) l.push('ogro');
    return pick(l);
  }
  function gerarBando() {
    for (var t = 0; t < 20; t++) {
      var a = Math.random() * Math.PI * 2, d = rnd(24, 34), cx = H.x + Math.cos(a) * d, cz = H.z + Math.sin(a) * d;
      if (dist2(cx, cz, 0, 0) > MUNDO_R - 4 || dist2(cx, cz, 0, 0) < ACAMP_R + 4) continue;
      if (!livre(cx, cz, 1.5)) continue;
      var tipo = tipoAleatorio(), qtd = tipo === 'ogro' ? rndi(1, 2) : rndi(3, 6), g = ++grupoSeq;
      var eliteIdx = Math.random() < 0.1 ? 0 : -1;
      for (var i = 0; i < qtd; i++) {
        var tp = (i > 0 && Math.random() < 0.3) ? tipoAleatorio() : tipo;
        if (tp === 'ogro' && i > 0) tp = 'goblin';
        criarMonstro(tp, cx + rnd(-2.5, 2.5), cz + rnd(-2.5, 2.5), S.nivel + (Math.random() < 0.25 ? 1 : 0), i === eliteIdx, g);
      }
      return;
    }
  }
  function chamarChefe() {
    for (var t = 0; t < 30; t++) {
      var a = Math.random() * Math.PI * 2, x = H.x + Math.cos(a) * 15, z = H.z + Math.sin(a) * 15;
      if (dist2(x, z, 0, 0) > MUNDO_R - 6 || dist2(x, z, 0, 0) < ACAMP_R + 2 || !livre(x, z, 2)) continue;
      chefeVivo = criarMonstro('chefe', x, z, S.nivel + 2, false, ++grupoSeq);
      chefeVivo.alerta = true;
      aviso('O Guardião Corrompido despertou!', 3);
      tremer(0.5);
      return;
    }
  }

  // ================= Itens no chão, partículas e efeitos =================
  var chaoItens = [], particulas = [], efeitos = [], textos = [], projeteis = [], marcas = [];
  var geoCubo = new T.BoxGeometry(1, 1, 1), matsPart = {};
  function matPart(cor) { if (!matsPart[cor]) matsPart[cor] = new T.MeshBasicMaterial({ color: cor, transparent: true }); return matsPart[cor]; }
  function particulasEm(x, y, z, cor, n, forca, tam) {
    for (var i = 0; i < n; i++) {
      if (particulas.length > 260) break;
      var m = new T.Mesh(geoCubo, matPart(cor)); var s = (tam || 0.14) * rnd(0.6, 1.3);
      m.scale.setScalar(s); m.position.set(x, y, z); cena.add(m);
      particulas.push({ m: m, vx: rnd(-1, 1) * forca, vy: rnd(0.3, 1.3) * forca, vz: rnd(-1, 1) * forca, vida: rnd(0.4, 0.9), s: s });
    }
  }
  function anel(x, z, r0, r1, cor, dur, alt) {
    var m = new T.Mesh(new T.RingGeometry(0.85, 1, 48), new T.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0.9, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, alt || 0.15, z); cena.add(m);
    efeitos.push({ m: m, t: 0, dur: dur, r0: r0, r1: r1 });
  }
  function texto(x, y, z, txt, cor, grande) { textos.push({ x: x, y: y, z: z, txt: txt, cor: cor, t: 0, dur: 0.9, grande: grande, dx: rnd(-14, 14) }); }
  var tremor = 0;
  function tremer(v) { tremor = Math.max(tremor, v); }

  function largarItem(it, x, z) {
    var g = new T.Group(), R = RAR[it.rar];
    var corpo = new T.Mesh(new T.BoxGeometry(0.42, 0.14, 0.62), new T.MeshStandardMaterial({ color: R.hex, emissive: R.hex, emissiveIntensity: 0.35, metalness: 0.5 }));
    corpo.position.y = 0.12; corpo.castShadow = true; g.add(corpo);
    if (it.rar !== 'comum') {
      var feixe = new T.Mesh(new T.CylinderGeometry(it.rar === 'lendaria' ? 0.16 : 0.09, 0.2, 7, 10, 1, true),
        new T.MeshBasicMaterial({ color: R.hex, transparent: true, opacity: it.rar === 'lendaria' ? 0.45 : 0.3, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
      feixe.position.y = 3.5; g.add(feixe);
    }
    g.position.set(x, 0, z); cena.add(g);
    chaoItens.push({ tipo: 'item', it: it, g: g, corpo: corpo, x: x, z: z, t: 0 });
    if (it.rar === 'lendaria') { aviso('Item lendário!', 2); particulasEm(x, 1, z, 0xff9a2e, 24, 4); }
  }
  function largarOuro(qtd, x, z) {
    var g = new T.Group();
    var m = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 0.05, 10), new T.MeshStandardMaterial({ color: 0xffcc33, emissive: 0x8a6a00, metalness: 0.9, roughness: 0.3 }));
    m.position.y = 0.1; g.add(m);
    var m2 = m.clone(); m2.position.set(0.12, 0.15, 0.05); g.add(m2);
    g.position.set(x, 0, z); cena.add(g);
    chaoItens.push({ tipo: 'ouro', qtd: qtd, g: g, x: x, z: z, t: 0 });
  }
  function largarPocao(x, z) {
    var g = new T.Group();
    var m = new T.Mesh(new T.SphereGeometry(0.16, 10, 8), new T.MeshStandardMaterial({ color: 0xd01a1a, emissive: 0x700000 }));
    m.position.y = 0.2; g.add(m);
    var n = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.14, 6), mat(0xc8b890)); n.position.y = 0.38; g.add(n);
    g.position.set(x, 0, z); cena.add(g);
    chaoItens.push({ tipo: 'pocao', g: g, x: x, z: z, t: 0 });
  }
  function tirarDoChao(ci) {
    cena.remove(ci.g);
    ci.g.traverse(function (o) { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    chaoItens.splice(chaoItens.indexOf(ci), 1);
  }
  function pegar(ci) {
    if (ci.tipo === 'item') {
      if (S.mochila.length >= 30) { aviso('Mochila cheia', 1.2); return false; }
      S.mochila.push(ci.it);
      texto(H.x, 2.4, H.z, ci.it.nome, RAR[ci.it.rar].cor);
    } else if (ci.tipo === 'ouro') { S.ouro += ci.qtd; texto(H.x, 2.2, H.z, '+' + ci.qtd + ' ouro', '#ffd76a'); }
    else if (ci.tipo === 'pocao') { if (S.pocoes >= 10) return false; S.pocoes++; texto(H.x, 2.2, H.z, '+1 poção', '#ff6b6b'); }
    tirarDoChao(ci);
    salvarDepois();
    return true;
  }

  // ================= Combate =================
  function rolarDano(mult, bonusPct) {
    var d = rnd(ST.danoMin, ST.danoMax) + ST.base;
    d *= (1 + ST.forca / 100) * (1 + (bonusPct || 0) / 100) * mult;
    var crit = Math.random() * 100 < ST.crit;
    if (crit) d *= 1.5 + ST.critDano / 100;
    return { d: Math.max(1, Math.round(d)), crit: crit };
  }
  function ferir(m, r, op) {
    if (m.morto) return;
    op = op || {};
    m.vida -= r.d; m.flash = 0.12; m.alerta = true;
    var alt = m.tipo === 'chefe' ? 4.5 : m.tipo === 'ogro' ? 3 : 2;
    texto(m.x, alt, m.z, r.crit ? r.d + '!' : String(r.d), r.crit ? '#ffcf40' : '#ffffff', r.crit);
    if (r.crit) tremer(0.12);
    if (ST.rouboVida > 0) H.vida = Math.min(ST.vidaMax, H.vida + r.d * ST.rouboVida / 100);
    var resist = m.tipo === 'chefe' ? 0.15 : m.tipo === 'ogro' ? 0.4 : 1;
    if (op.kb) {
      var dx = m.x - (op.ox !== undefined ? op.ox : H.x), dz = m.z - (op.oz !== undefined ? op.oz : H.z), l = Math.sqrt(dx * dx + dz * dz) || 1;
      m.kbx += dx / l * op.kb * resist; m.kbz += dz / l * op.kb * resist;
    }
    if (op.stun) m.stun = Math.max(m.stun, op.stun * resist);
    particulasEm(m.x, 1, m.z, m.tipo === 'arqueiro' ? 0xe8e0c8 : 0x8a1010, 3, 2.2, 0.1);
    H.combate = 4;
    if (m.vida <= 0) matar(m);
  }
  function matar(m) {
    m.morto = true; m.tMorte = 0;
    particulasEm(m.x, 1, m.z, m.D.cor, m.tipo === 'chefe' ? 40 : 12, 3.5, 0.16);
    ganharXp(m.xp);
    S.abates++;
    // saque
    var bonus = m.elite ? 3 : 1, nItens = 0;
    if (m.tipo === 'chefe') { bonus = 7; nItens = 4; }
    else if (m.elite) nItens = 2;
    else if (Math.random() < (m.tipo === 'ogro' ? 0.35 : 0.12)) nItens = 1;
    for (var i = 0; i < nItens; i++) {
      var rar = sortearRar(bonus);
      if (m.tipo === 'chefe' && rar === 'comum') rar = 'rara';
      var it = gerarItem(m.nivel, rar);
      largarItem(it, m.x + rnd(-1.6, 1.6), m.z + rnd(-1.6, 1.6));
    }
    if (Math.random() < (m.elite || m.tipo === 'chefe' ? 1 : 0.55)) largarOuro(Math.round(rndi(2, 6) * m.nivel * (m.elite ? 3 : 1) * (m.tipo === 'chefe' ? 10 : 1)), m.x + rnd(-1, 1), m.z + rnd(-1, 1));
    if (Math.random() < (m.elite ? 0.4 : 0.06)) largarPocao(m.x + rnd(-1, 1), m.z + rnd(-1, 1));
    if (m === chefeVivo) { chefeVivo = null; aviso('Guardião derrotado!', 3); tremer(0.6); }
    if (S.abates % ABATES_CHEFE === 0 && !chefeVivo) setTimeout(function () { if (jogando && !H.morto) chamarChefe(); }, 2500);
  }
  function ganharXp(v) {
    S.xp += v;
    while (S.xp >= xpProx(S.nivel)) {
      S.xp -= xpProx(S.nivel); S.nivel++; S.pontos++;
      calcStats(); H.vida = ST.vidaMax; H.mana = ST.manaMax;
      aviso('Nível ' + S.nivel + '!  +1 ponto de habilidade', 2.5);
      anel(H.x, H.z, 0.5, 5, 0xffd76a, 0.8); particulasEm(H.x, 1, H.z, 0xffd76a, 30, 3);
      salvar();
    }
  }
  function ferirHeroi(d, fonte) {
    if (H.morto) return;
    var dano = Math.max(1, Math.round(d * (1 - reducaoDefesa()) * rnd(0.9, 1.1)));
    H.vida -= dano; H.combate = 4;
    texto(H.x, 2.4, H.z, '-' + dano, '#ff5a4a');
    vinheta = Math.min(1, vinheta + 0.35);
    if (H.vida <= 0) morrer();
  }
  function morrer() {
    H.morto = true; H.vida = 0; H.dash = null;
    var perda = Math.floor(S.ouro * 0.1); S.ouro -= perda; salvar();
    heroiM.corpo.rotation.x = -Math.PI / 2; heroiM.corpo.position.y = 0.3;
    setTimeout(function () {
      $('#morte-txt').textContent = perda > 0 ? 'Você perdeu ' + perda + ' de ouro.' : 'Levante-se, herói.';
      $('#morte').classList.remove('oculto');
    }, 1200);
  }
  function renascer() {
    $('#morte').classList.add('oculto');
    monstros.forEach(removerMonstro); monstros.length = 0; chefeVivo = null;
    projeteis.forEach(function (p) { cena.remove(p.m); }); projeteis.length = 0;
    marcas.forEach(function (mk) { cena.remove(mk.m); }); marcas.length = 0;
    heroiM.corpo.rotation.set(0, 0, 0); heroiM.corpo.position.y = 0;
    H.morto = false; H.x = 0; H.z = 3; H.vida = ST.vidaMax; H.mana = ST.manaMax;
    alvoM = alvoI = destino = null;
  }

  // Monstros perto do herói num arco à frente
  function noArco(m, alcance, angulo) {
    var dx = m.x - H.x, dz = m.z - H.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d > alcance + m.raio) return false;
    if (d < 0.8) return true;
    var a = Math.atan2(dx, dz) - H.rot;
    while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2;
    return Math.abs(a) <= angulo / 2;
  }
  function ataqueBasico(alvo) {
    H.atkCd = 0.7 / (1 + ST.velAtaque / 100);
    H.golpe = 0.28;
    if (alvo) H.rot = Math.atan2(alvo.x - H.x, alvo.z - H.z);
    var acertou = false;
    monstros.forEach(function (m) {
      if (m.morto) return;
      if (m === alvo || noArco(m, 2.1, 1.9)) { ferir(m, rolarDano(m === alvo ? 1 : 0.6), { kb: 1.2 }); acertou = true; }
    });
    if (acertou) H.mana = Math.min(ST.manaMax, H.mana + 4); // o ataque normal recupera mana
    if (acertou) particulasEm(H.x + Math.sin(H.rot) * 1.3, 1.1, H.z + Math.cos(H.rot) * 1.3, 0xffffff, 3, 2, 0.08);
  }
  function maisPerto(raio) {
    var melhor = null, md = raio;
    monstros.forEach(function (m) { if (m.morto) return; var d = dist2(m.x, m.z, H.x, H.z) - m.raio; if (d < md) { md = d; melhor = m; } });
    return melhor;
  }
  function usarHab(k) {
    if (!jogando || pausado || H.morto) return;
    if (k === 'ataque') { var a = maisPerto(9); if (a) { alvoM = a; } else if (H.atkCd <= 0) ataqueBasico(null); return; }
    if (k === 'pocao') {
      if (H.cd.pocao > 0 || S.pocoes <= 0 || H.vida >= ST.vidaMax) return;
      S.pocoes--; H.cd.pocao = 1.5; var cura = Math.round(ST.vidaMax * 0.45);
      H.vida = Math.min(ST.vidaMax, H.vida + cura); texto(H.x, 2.4, H.z, '+' + cura, '#6ee06e');
      particulasEm(H.x, 1, H.z, 0xff4040, 12, 2); salvarDepois(); return;
    }
    var h = HAB[k], r = S.hab[k];
    if (H.cd[k] > 0 || H.dash) return;
    if (H.mana < h.mana) { texto(H.x, 2.6, H.z, 'Sem mana', '#6aa0ff'); return; }
    H.mana -= h.mana; H.cd[k] = h.cd * (1 - ST.recarga / 100);
    var mult = multHab(k, r);
    if (k === 'giro') {
      H.giro = 0.35;
      anel(H.x, H.z, 1, 3.8, 0xcfe0ff, 0.3, 1);
      monstros.forEach(function (m) { if (!m.morto && dist2(m.x, m.z, H.x, H.z) < 3.4 + m.raio) ferir(m, rolarDano(mult, ST.giro), { kb: 4 }); });
    } else if (k === 'investida') {
      var dir = direcaoMira(), alc = clamp(dir.d, 4, 9);
      H.rot = Math.atan2(dir.x, dir.z);
      H.dash = { dx: dir.x, dz: dir.z, resta: alc, hit: [], mult: mult };
      alvoM = alvoI = destino = null;
    } else if (k === 'nova') {
      anel(H.x, H.z, 0.5, 7, 0xff7a20, 0.45); anel(H.x, H.z, 0.3, 5, 0xffd040, 0.35);
      particulasEm(H.x, 0.5, H.z, 0xff7a20, 40, 6, 0.18); particulasEm(H.x, 0.5, H.z, 0xffd040, 20, 5, 0.14);
      flashFogo = 1; tremer(0.35);
      monstros.forEach(function (m) { if (!m.morto && dist2(m.x, m.z, H.x, H.z) < 6.5 + m.raio) ferir(m, rolarDano(mult, ST.nova), { kb: 9 }); });
    }
  }
  // Para onde mirar: cursor (computador), controle (celular), monstro mais perto, ou para frente.
  function direcaoMira() {
    var px, pz;
    if (joy.ativo && joy.mag > 0.2) { px = joy.wx; pz = joy.wz; return { x: px, z: pz, d: 8 }; }
    if (!TOQUE && mouse.dentro) { var p = pontoChao(mouse.x, mouse.y); if (p) { px = p.x - H.x; pz = p.z - H.z; } }
    if (px === undefined) { var m = maisPerto(10); if (m) { px = m.x - H.x; pz = m.z - H.z; } }
    if (px === undefined) { px = Math.sin(H.rot); pz = Math.cos(H.rot); return { x: px, z: pz, d: 7 }; }
    var l = Math.sqrt(px * px + pz * pz) || 1;
    return { x: px / l, z: pz / l, d: l };
  }

  // ================= Movimento e colisão =================
  function empurrarObst(o, r) {
    for (var i = 0; i < OBST.length; i++) {
      var b = OBST[i], dx = o.x - b.x, dz = o.z - b.z, d = Math.sqrt(dx * dx + dz * dz), min = b.r + r;
      if (d < min && d > 0.0001) { o.x = b.x + dx / d * min; o.z = b.z + dz / d * min; }
    }
    var mr = RIO.larg - 0.2 + r * 0.5;
    if (distRio(o.x, o.z) < mr && !naPonte(o.x, o.z)) {
      var zc = rioZ(o.x), dv = rioDer(o.x); o.z = zc + (o.z >= zc ? 1 : -1) * mr * Math.sqrt(1 + dv * dv);
    }
    var dc = Math.sqrt(o.x * o.x + o.z * o.z);
    if (dc > MUNDO_R) { o.x *= MUNDO_R / dc; o.z *= MUNDO_R / dc; }
  }
  function andar(o, tx, tz, vel, dt, r) {
    var dx = tx - o.x, dz = tz - o.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d < 0.01) return 0;
    var passo = Math.min(d, vel * dt);
    o.x += dx / d * passo; o.z += dz / d * passo;
    o.rot = viraPara(o.rot, Math.atan2(dx, dz), dt * 14);
    empurrarObst(o, r);
    return passo;
  }
  function viraPara(a, b, k) {
    var d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    return a + d * Math.min(1, k);
  }

  // ================= Entrada (mouse, teclado, toque) =================
  var mouse = { x: 0, y: 0, apertado: false, dentro: false };
  var alvoM = null, alvoI = null, destino = null, hoverM = null, rotulos = [];
  var raycaster = new T.Raycaster(), planoChao = new T.Plane(new T.Vector3(0, 1, 0), 0), ndc = new T.Vector2(), vTmp = new T.Vector3();
  function pontoChao(sx, sy) {
    ndc.set(sx / window.innerWidth * 2 - 1, -(sy / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.ray.intersectPlane(planoChao, vTmp) ? { x: vTmp.x, z: vTmp.z } : null;
  }
  function projetar(x, y, z) { vTmp.set(x, y, z).project(camera); return { x: (vTmp.x * 0.5 + 0.5) * window.innerWidth, y: (-vTmp.y * 0.5 + 0.5) * window.innerHeight, ok: vTmp.z < 1 }; }
  function monstroSob(sx, sy) {
    var melhor = null, md = 1e9;
    monstros.forEach(function (m) {
      if (m.morto) return;
      var alt = m.tipo === 'chefe' ? 2.2 : m.tipo === 'ogro' ? 1.5 : 0.8;
      var p = projetar(m.x, alt * (m.elite ? 1.25 : 1), m.z), lim = 26 + m.raio * 30, d = dist2(p.x, p.y, sx, sy);
      if (d < lim && d < md) { md = d; melhor = m; }
    });
    return melhor;
  }
  function rotuloSob(sx, sy) {
    for (var i = rotulos.length - 1; i >= 0; i--) { var r = rotulos[i]; if (sx >= r.x && sx <= r.x + r.w && sy >= r.y && sy <= r.y + r.h) return r.ci; }
    return null;
  }
  function cliqueMundo(sx, sy) {
    var ci = rotuloSob(sx, sy);
    if (ci) { alvoI = ci; alvoM = null; destino = null; return; }
    var m = monstroSob(sx, sy);
    if (m) { alvoM = m; alvoI = null; destino = null; return; }
    alvoM = alvoI = null;
    var p = pontoChao(sx, sy); if (p) destino = p;
  }
  var tela = $('#cena');
  tela.addEventListener('pointerdown', function (e) {
    if (!jogando || pausado) return;
    if (e.pointerType === 'mouse' && e.button === 2) { usarHab('giro'); return; }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.dentro = true;
    if (e.pointerType === 'mouse') mouse.apertado = true;
    cliqueMundo(e.clientX, e.clientY);
  });
  tela.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.dentro = true; } });
  window.addEventListener('pointerup', function (e) { if (e.pointerType === 'mouse') mouse.apertado = false; });
  window.addEventListener('blur', function () { mouse.apertado = false; teclas = {}; });
  var teclas = {};
  window.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    if (k === 'escape') { if (!$('#mochila').classList.contains('oculto') || !$('#habilidades').classList.contains('oculto')) fecharPaineis(); else if (jogando) alternarPausa(); return; }
    if (!jogando) return;
    if (k === 'i') { alternarPainel('mochila'); return; }
    if (k === 'k') { alternarPainel('habilidades'); return; }
    if (pausado) return;
    if (k === '1') usarHab('giro'); else if (k === '2') usarHab('investida'); else if (k === '3') usarHab('nova'); else if (k === 'q') usarHab('pocao');
    else if (k === ' ') { usarHab('ataque'); e.preventDefault(); }
    teclas[k] = true;
  });
  window.addEventListener('keyup', function (e) { teclas[e.key.toLowerCase()] = false; });

  // controle virtual (celular)
  var joy = { ativo: false, id: null, mag: 0, wx: 0, wz: 0, cx: 0, cy: 0 };
  var joyEl = $('#joy'), joyBola = $('#joy-bola');
  joyEl.addEventListener('pointerdown', function (e) {
    var r = joyEl.getBoundingClientRect(); joy.cx = r.left + r.width / 2; joy.cy = r.top + r.height / 2;
    joy.ativo = true; joy.id = e.pointerId; joyEl.setPointerCapture(e.pointerId); moverJoy(e); e.preventDefault();
  });
  joyEl.addEventListener('pointermove', function (e) { if (joy.ativo && e.pointerId === joy.id) moverJoy(e); });
  function soltarJoy(e) { if (e.pointerId !== joy.id) return; joy.ativo = false; joy.mag = 0; joyBola.style.transform = ''; }
  joyEl.addEventListener('pointerup', soltarJoy); joyEl.addEventListener('pointercancel', soltarJoy);
  function moverJoy(e) {
    var dx = e.clientX - joy.cx, dy = e.clientY - joy.cy, l = Math.sqrt(dx * dx + dy * dy), max = 50;
    if (l > max) { dx *= max / l; dy *= max / l; l = max; }
    joyBola.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    joy.mag = l / max;
    var jx = dx / (l || 1), jy = dy / (l || 1), s = Math.SQRT1_2;
    // a câmera olha na diagonal: "para cima" na tela é (-1, -1) no mundo
    joy.wx = (jx + jy) * s; joy.wz = (-jx + jy) * s;
  }
  var ataqueSegurado = false;
  $$('#toque-botoes button, #barra-hab .hab').forEach(function (b) {
    b.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      var h = b.dataset.h;
      if (h === 'ataque') { ataqueSegurado = true; }
      usarHab(h);
    });
    b.addEventListener('pointerup', function () { if (b.dataset.h === 'ataque') ataqueSegurado = false; });
    b.addEventListener('pointercancel', function () { if (b.dataset.h === 'ataque') ataqueSegurado = false; });
  });

  // ================= Atualização =================
  var vinheta = 0, flashFogo = 0;
  function atualizarHeroi(dt) {
    var c = H.cd; Object.keys(c).forEach(function (k) { c[k] = Math.max(0, c[k] - dt); });
    H.atkCd = Math.max(0, H.atkCd - dt);
    H.golpe = Math.max(0, H.golpe - dt); H.giro = Math.max(0, H.giro - dt);
    H.combate = Math.max(0, H.combate - dt);
    if (H.morto) return;
    H.mana = Math.min(ST.manaMax, H.mana + ST.regenMana * dt);
    H.vida = Math.min(ST.vidaMax, H.vida + ST.vidaMax * (H.combate > 0 ? 0.004 : 0.03) * dt);
    if (dist2(H.x, H.z, 0, 0) < ACAMP_R - 3) { H.vida = Math.min(ST.vidaMax, H.vida + ST.vidaMax * 0.15 * dt); H.mana = Math.min(ST.manaMax, H.mana + ST.manaMax * 0.15 * dt); }

    if (H.dash) {
      var p = Math.min(H.dash.resta, 28 * dt), ox = H.x, oz = H.z;
      H.x += H.dash.dx * p; H.z += H.dash.dz * p; H.dash.resta -= p;
      empurrarObst(H, 0.45);
      particulasEm(H.x, 0.6, H.z, 0xcfe0ff, 1, 0.5, 0.12);
      monstros.forEach(function (m) {
        if (m.morto || H.dash.hit.indexOf(m) >= 0) return;
        if (dist2(m.x, m.z, H.x, H.z) < 1.4 + m.raio) { H.dash.hit.push(m); ferir(m, rolarDano(H.dash.mult, ST.investida), { kb: 5, stun: 1.2 }); }
      });
      var bloqueado = dist2(ox, oz, H.x, H.z) < p * 0.3;
      if (H.dash.resta <= 0.01 || bloqueado) { anel(H.x, H.z, 0.5, 2.5, 0xcfe0ff, 0.25); tremer(0.15); H.dash = null; }
      return;
    }

    var vel = 6.2 * (1 + ST.velMov / 100), andou = 0;
    // teclado WASD (opcional)
    var kx = (teclas.d ? 1 : 0) - (teclas.a ? 1 : 0), ky = (teclas.s ? 1 : 0) - (teclas.w ? 1 : 0);
    if (kx || ky) { var kl = Math.sqrt(kx * kx + ky * ky), s = Math.SQRT1_2; joyTeclado(kx / kl, ky / kl, s); }
    else if (!joy.ativo) joy.teclado = false;

    if (joy.ativo && joy.mag > 0.15 || joy.teclado) {
      alvoM = alvoI = destino = null;
      andou = andar(H, H.x + joy.wx * 3, H.z + joy.wz * 3, vel * (joy.teclado ? 1 : clamp(joy.mag * 1.3, 0.4, 1)), dt, 0.45);
    } else {
      if (mouse.apertado && !alvoI && (!alvoM || alvoM.morto)) {
        alvoM = null;
        var m = monstroSob(mouse.x, mouse.y);
        if (m) alvoM = m; else { var pc = pontoChao(mouse.x, mouse.y); if (pc) destino = pc; }
      }
      if (ataqueSegurado && (!alvoM || alvoM.morto)) { alvoM = maisPerto(9); }
      if (alvoM && alvoM.morto) alvoM = null;
      if (alvoI && chaoItens.indexOf(alvoI) < 0) alvoI = null;
      if (alvoI) {
        if (dist2(H.x, H.z, alvoI.x, alvoI.z) < 1.3) { pegar(alvoI); alvoI = null; }
        else andou = andar(H, alvoI.x, alvoI.z, vel, dt, 0.45);
      } else if (alvoM) {
        var d = dist2(H.x, H.z, alvoM.x, alvoM.z);
        if (d <= 1.9 + alvoM.raio) {
          H.rot = viraPara(H.rot, Math.atan2(alvoM.x - H.x, alvoM.z - H.z), dt * 20);
          if (H.atkCd <= 0) ataqueBasico(alvoM);
        } else andou = andar(H, alvoM.x, alvoM.z, vel, dt, 0.45);
      } else if (destino) {
        if (dist2(H.x, H.z, destino.x, destino.z) < 0.25) destino = null;
        else andou = andar(H, destino.x, destino.z, vel, dt, 0.45);
      }
    }
    // pegar ouro e poção automaticamente
    for (var i = chaoItens.length - 1; i >= 0; i--) {
      var ci = chaoItens[i];
      if (ci.tipo !== 'item' && ci.t > 0.4 && dist2(ci.x, ci.z, H.x, H.z) < 1.7) pegar(ci);
    }
    // animação
    if (andou > 0) H.passo += andou * 2.4;
    var balanco = andou > 0 ? Math.sin(H.passo) : 0;
    heroiM.pe.rotation.x = balanco * 0.7; heroiM.pd.rotation.x = -balanco * 0.7;
    heroiM.be.rotation.x = -balanco * 0.5;
    heroiM.capa.rotation.x = 0.12 + (andou > 0 ? 0.35 : 0) + Math.sin(agora * 3) * 0.04;
    if (H.golpe > 0) { var t = 1 - H.golpe / 0.28; heroiM.bd.rotation.x = -2.4 + t * 3.2; heroiM.bd.rotation.z = -0.3 + t * 0.6; }
    else { heroiM.bd.rotation.x = balanco * 0.5 - 0.2; heroiM.bd.rotation.z = 0; }
  }
  function joyTeclado(kx, ky, s) { joy.teclado = true; joy.wx = (kx + ky) * s; joy.wz = (-kx + ky) * s; joy.mag = 1; }

  function atualizarMonstros(dt) {
    var vivos = 0;
    for (var i = monstros.length - 1; i >= 0; i--) {
      var m = monstros[i], g = m.mesh.g;
      if (m.morto) {
        m.tMorte += dt;
        g.rotation.z = Math.min(1.5, m.tMorte * 5); g.position.y = -m.tMorte * 0.8;
        if (m.tMorte > 0.9) { removerMonstro(m); monstros.splice(i, 1); }
        continue;
      }
      vivos++;
      // brilho branco ao levar dano
      if (m.flash > 0 || m.flashAtivo) {
        m.flash = Math.max(0, m.flash - dt); var f = m.flash > 0 ? 1 : 0;
        m.mesh.mats.forEach(function (o) { if (f) { o.m.emissive.setHex(0xffffff); o.m.emissiveIntensity = 0.6; } else { o.m.emissive.setHex(o.e); o.m.emissiveIntensity = o.i; } });
        m.flashAtivo = f > 0;
      }
      // empurrão
      if (Math.abs(m.kbx) + Math.abs(m.kbz) > 0.01) {
        m.x += m.kbx * dt; m.z += m.kbz * dt;
        var amort = Math.pow(0.0015, dt); m.kbx *= amort; m.kbz *= amort;
        empurrarObst(m, m.raio);
      }
      var d = dist2(m.x, m.z, H.x, H.z), andou = 0;
      if (!m.alerta && d > 60) { removerMonstro(m); monstros.splice(i, 1); continue; }
      if (m.stun > 0) { m.stun -= dt; m.mesh.corpo.rotation.y = Math.sin(agora * 20) * 0.15; posicionarMonstro(m, 0); continue; }
      m.mesh.corpo.rotation.y = 0;
      if (!m.alerta) {
        if (d < 15 && !H.morto && dist2(H.x, H.z, 0, 0) > ACAMP_R - 2) {
          m.alerta = true;
          monstros.forEach(function (o) { if (o.grupo === m.grupo) o.alerta = true; });
        } else {
          if (!m.vagar || Math.random() < dt * 0.3) m.vagar = { x: m.x + rnd(-4, 4), z: m.z + rnd(-4, 4) };
          andou = andar(m, m.vagar.x, m.vagar.z, m.vel * 0.3, dt, m.raio);
          posicionarMonstro(m, andou); continue;
        }
      }
      // monstros não entram no acampamento e esquecem o herói morto
      var heroiSeguro = H.morto || dist2(H.x, H.z, 0, 0) < ACAMP_R - 2;
      if (m.atacando > 0) {
        m.atacando -= dt;
        var t = 1 - m.atacando / 0.45;
        m.mesh.corpo.position.z = Math.sin(t * Math.PI) * 0.45;
        if (m.atacando <= 0) {
          m.mesh.corpo.position.z = 0;
          if (m.D.longe) dispararFlecha(m);
          else if (d <= m.D.alcance + m.raio + 0.9 && !heroiSeguro) ferirHeroi(m.dano, m);
        }
        posicionarMonstro(m, 0); continue;
      }
      if (heroiSeguro) {
        if (dist2(m.x, m.z, 0, 0) < ACAMP_R + 3) andou = andar(m, m.x * 1.2, m.z * 1.2, m.vel, dt, m.raio);
        posicionarMonstro(m, andou); continue;
      }
      m.atk -= dt;
      // golpe do chefe: círculo vermelho e depois explosão
      if (m.tipo === 'chefe') {
        m.golpeChefe -= dt;
        if (m.golpeChefe <= 0) { m.golpeChefe = rnd(5, 7); marcaChao(H.x, H.z, 4.2, 1.2, m.dano * 1.8); }
      }
      var alc = m.D.alcance + m.raio + 0.45;
      if (d <= alc) {
        m.rot = viraPara(m.rot, Math.atan2(H.x - m.x, H.z - m.z), dt * 10);
        if (m.atk <= 0) { m.atacando = 0.45; m.atk = m.D.cadencia * rnd(0.85, 1.15); }
        if (m.D.longe && d < 5) andou = andar(m, m.x - (H.x - m.x), m.z - (H.z - m.z), m.vel * 0.7, dt, m.raio);
      } else {
        andou = andar(m, H.x, H.z, m.vel, dt, m.raio);
        if (dist2(m.x, m.z, 0, 0) < ACAMP_R) { var dc = dist2(m.x, m.z, 0, 0) || 1; m.x *= ACAMP_R / dc; m.z *= ACAMP_R / dc; }
      }
      posicionarMonstro(m, andou);
    }
    // separação entre monstros (e do herói)
    for (var a = 0; a < monstros.length; a++) {
      var A = monstros[a]; if (A.morto) continue;
      for (var b = a + 1; b < monstros.length; b++) {
        var B = monstros[b]; if (B.morto) continue;
        var dx = B.x - A.x, dz = B.z - A.z, dd = Math.sqrt(dx * dx + dz * dz), min = A.raio + B.raio;
        if (dd < min && dd > 0.0001) { var e = (min - dd) / 2; dx /= dd; dz /= dd; A.x -= dx * e; A.z -= dz * e; B.x += dx * e; B.z += dz * e; }
      }
      if (!H.morto) {
        var hx = A.x - H.x, hz = A.z - H.z, hd = Math.sqrt(hx * hx + hz * hz), hm = A.raio + 0.45;
        if (hd < hm && hd > 0.0001) { A.x = H.x + hx / hd * hm; A.z = H.z + hz / hd * hm; }
      }
    }
    // novos bandos
    spawnT -= dt;
    var limite = 16 + Math.min(14, S.nivel);
    if (spawnT <= 0 && vivos < limite && !H.morto) { spawnT = 1.4; gerarBando(); }
  }
  function posicionarMonstro(m, andou) {
    var g = m.mesh.g; g.position.x = m.x; g.position.z = m.z; g.rotation.y = m.rot;
    if (andou > 0) m.passo += andou * (m.tipo === 'lobo' ? 3.2 : 2.4);
    var s = andou > 0 ? Math.sin(m.passo) : 0;
    m.mesh.pernas.forEach(function (p, i) { p.rotation.x = (i % 2 ? -s : s) * 0.6; });
    m.mesh.corpo.position.y = andou > 0 ? Math.abs(s) * 0.06 : 0;
  }
  var geoFlecha = new T.CylinderGeometry(0.03, 0.03, 0.7, 5), matFlecha = new T.MeshBasicMaterial({ color: 0xe8e0c8 });
  function dispararFlecha(m) {
    var dx = H.x - m.x, dz = H.z - m.z, l = Math.sqrt(dx * dx + dz * dz) || 1;
    var f = new T.Mesh(geoFlecha, matFlecha); f.rotation.x = Math.PI / 2; f.rotation.order = 'YXZ'; f.rotation.y = Math.atan2(dx, dz);
    f.position.set(m.x, 1.2, m.z); cena.add(f);
    projeteis.push({ m: f, x: m.x, z: m.z, vx: dx / l * 13, vz: dz / l * 13, vida: 1.6, dano: m.dano });
  }
  function marcaChao(x, z, r, tempo, dano) {
    var mk = new T.Mesh(new T.RingGeometry(0.05, 1, 40), new T.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.35, depthWrite: false }));
    mk.rotation.x = -Math.PI / 2; mk.position.set(x, 0.05, z); mk.scale.setScalar(r); cena.add(mk);
    marcas.push({ m: mk, x: x, z: z, r: r, t: tempo, dur: tempo, dano: dano });
  }
  function atualizarCoisas(dt) {
    for (var i = projeteis.length - 1; i >= 0; i--) {
      var p = projeteis[i]; p.x += p.vx * dt; p.z += p.vz * dt; p.vida -= dt;
      p.m.position.set(p.x, 1.2, p.z);
      var acertou = !H.morto && !H.dash && dist2(p.x, p.z, H.x, H.z) < 0.6;
      if (acertou) ferirHeroi(p.dano);
      if (acertou || p.vida <= 0) { cena.remove(p.m); projeteis.splice(i, 1); }
    }
    for (i = marcas.length - 1; i >= 0; i--) {
      var mk = marcas[i]; mk.t -= dt;
      mk.m.material.opacity = 0.25 + (1 - mk.t / mk.dur) * 0.45;
      if (mk.t <= 0) {
        if (!H.morto && dist2(mk.x, mk.z, H.x, H.z) < mk.r) ferirHeroi(mk.dano);
        anel(mk.x, mk.z, 0.5, mk.r, 0xa040ff, 0.35); particulasEm(mk.x, 0.3, mk.z, 0xa040ff, 24, 5); tremer(0.4);
        cena.remove(mk.m); mk.m.geometry.dispose(); mk.m.material.dispose(); marcas.splice(i, 1);
      }
    }
    for (i = particulas.length - 1; i >= 0; i--) {
      var q2 = particulas[i]; q2.vida -= dt; q2.vy -= 9 * dt;
      q2.m.position.x += q2.vx * dt; q2.m.position.y = Math.max(0.05, q2.m.position.y + q2.vy * dt); q2.m.position.z += q2.vz * dt;
      q2.m.scale.setScalar(q2.s * Math.max(0, q2.vida * 1.5));
      if (q2.vida <= 0) { cena.remove(q2.m); particulas.splice(i, 1); }
    }
    for (i = efeitos.length - 1; i >= 0; i--) {
      var e = efeitos[i]; e.t += dt; var k = e.t / e.dur;
      e.m.scale.setScalar(e.r0 + (e.r1 - e.r0) * k); e.m.material.opacity = 0.9 * (1 - k);
      if (k >= 1) { cena.remove(e.m); e.m.geometry.dispose(); e.m.material.dispose(); efeitos.splice(i, 1); }
    }
    for (i = textos.length - 1; i >= 0; i--) { textos[i].t += dt; if (textos[i].t > textos[i].dur) textos.splice(i, 1); }
    chaoItens.forEach(function (ci) {
      ci.t += dt;
      var pulo = ci.t < 0.5 ? Math.sin(ci.t / 0.5 * Math.PI) * 1.2 : 0;
      ci.g.position.y = pulo;
      if (ci.corpo) ci.corpo.rotation.y += dt * 0.8;
    });
    // fogueira
    var fl = 1 + Math.sin(agora * 13) * 0.08 + Math.sin(agora * 7.3) * 0.06;
    fogo.scale.set(fl, fl * (1 + Math.sin(agora * 9) * 0.1), fl);
    luzFogo.intensity = 26 * fl + flashFogo * 60;
    flashFogo = Math.max(0, flashFogo - dt * 3);
    aguaTex.offset.x -= dt * 0.12;
    vinheta = Math.max(0, vinheta - dt * 1.5);
    var baixa = H.vida / ST.vidaMax < 0.3 ? 0.35 + Math.sin(agora * 5) * 0.1 : 0;
    $('#vinheta').style.opacity = Math.max(vinheta, baixa).toFixed(2);
  }

  // ================= Desenho por cima (barras, nomes, números) =================
  var sobre = $('#sobre'), ctx = sobre.getContext('2d'), DPR = Math.min(window.devicePixelRatio || 1, 2);
  function ajustarTela() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    sobre.width = w * DPR; sobre.height = h * DPR;
  }
  window.addEventListener('resize', ajustarTela);
  function barra(x, y, w, h, frac, cor) {
    ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = cor; ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  }
  function desenharSobre() {
    var w = window.innerWidth, h = window.innerHeight;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!jogando) return;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // barras de vida dos monstros
    monstros.forEach(function (m) {
      if (m.morto || m.tipo === 'chefe') return;
      if (m.vida >= m.vidaMax && !m.elite && m !== hoverM) return;
      var alt = (m.tipo === 'ogro' ? 2.7 : m.tipo === 'lobo' ? 1.4 : 1.7) * (m.elite ? 1.25 : 1);
      var p = projetar(m.x, alt, m.z); if (!p.ok) return;
      var bw = m.elite ? 54 : 38;
      barra(p.x - bw / 2, p.y, bw, 4, m.vida / m.vidaMax, m.elite ? '#ffb020' : '#d03030');
    });
    // rótulos dos itens no chão (clicáveis)
    rotulos = [];
    ctx.font = '13px Georgia, serif';
    var lista = chaoItens.filter(function (ci) { return ci.tipo === 'item'; }).map(function (ci) {
      var p = projetar(ci.x, 0.6, ci.z); return { ci: ci, p: p };
    }).filter(function (o) { return o.p.ok && o.p.x > -50 && o.p.x < w + 50 && o.p.y > -20 && o.p.y < h + 20; });
    lista.sort(function (a, b) { return b.p.y - a.p.y; });
    lista.forEach(function (o) {
      var txt = o.ci.it.nome, tw = ctx.measureText(txt).width + 12, r = { x: o.p.x - tw / 2, y: o.p.y - 22, w: tw, h: 18, ci: o.ci };
      for (var tent = 0; tent < 8; tent++) {
        var bate = rotulos.some(function (q) { return r.x < q.x + q.w && r.x + r.w > q.x && r.y < q.y + q.h && r.y + r.h > q.y; });
        if (!bate) break; r.y -= 20;
      }
      rotulos.push(r);
      var sob = mouse.dentro && mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h;
      ctx.fillStyle = sob ? 'rgba(60,50,30,.92)' : 'rgba(0,0,0,.72)'; ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = RAR[o.ci.it.rar].cor; ctx.globalAlpha = 0.6; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1); ctx.globalAlpha = 1;
      ctx.fillStyle = RAR[o.ci.it.rar].cor; ctx.fillText(txt, o.p.x, r.y + 9.5);
    });
    // números de dano
    textos.forEach(function (t) {
      var p = projetar(t.x, t.y, t.z); if (!p.ok) return;
      var k = t.t / t.dur;
      ctx.globalAlpha = 1 - k * k;
      ctx.font = (t.grande ? 'bold 24px' : 'bold 16px') + ' Georgia, serif';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)';
      var y = p.y - k * 40 - (t.grande ? Math.sin(k * Math.PI) * 10 : 0);
      ctx.strokeText(t.txt, p.x + t.dx * k, y); ctx.fillStyle = t.cor; ctx.fillText(t.txt, p.x + t.dx * k, y);
    });
    ctx.globalAlpha = 1;
    // alvo sob o cursor (topo da tela) e barra do chefe
    var topo = 18;
    if (chefeVivo && !chefeVivo.morto) {
      var bw = Math.min(460, w * 0.7);
      ctx.font = 'bold 16px Georgia, serif'; ctx.fillStyle = '#e0c0ff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
      ctx.strokeText(chefeVivo.nome + ' · Nv ' + chefeVivo.nivel, w / 2, topo + 6); ctx.fillText(chefeVivo.nome + ' · Nv ' + chefeVivo.nivel, w / 2, topo + 6);
      barra(w / 2 - bw / 2, topo + 18, bw, 12, chefeVivo.vida / chefeVivo.vidaMax, '#8a2ad0');
      topo += 46;
    }
    var mostrar = hoverM || (alvoM && !alvoM.morto ? alvoM : null);
    if (mostrar && mostrar !== chefeVivo) {
      ctx.font = '14px Georgia, serif'; ctx.fillStyle = mostrar.elite ? '#ffc040' : '#f0e0c0'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
      var nm = mostrar.nome + ' · Nv ' + mostrar.nivel;
      ctx.strokeText(nm, w / 2, topo + 6); ctx.fillText(nm, w / 2, topo + 6);
      barra(w / 2 - 90, topo + 16, 180, 6, mostrar.vida / mostrar.vidaMax, '#d03030');
    }
  }

  // ================= HUD =================
  var hudCache = {};
  function setTxt(sel, v) { if (hudCache[sel] !== v) { hudCache[sel] = v; $$(sel).forEach(function (e) { e.textContent = v; }); } }
  function setAlt(el, frac, chave) { var v = Math.round(clamp(frac, 0, 1) * 1000) / 10 + '%'; if (hudCache[chave] !== v) { hudCache[chave] = v; el.style.height = v; } }
  function setLarg(el, frac, chave) { var v = Math.round(clamp(frac, 0, 1) * 1000) / 10 + '%'; if (hudCache[chave] !== v) { hudCache[chave] = v; el.style.width = v; } }
  var elVida = $('#barra-vida .enche'), elMana = $('#barra-mana .enche'), elXp = $('#barra-xp .enche');
  function atualizarHud() {
    setLarg(elVida, H.vida / ST.vidaMax, 'v'); setLarg(elMana, H.mana / ST.manaMax, 'm');
    setTxt('#vida-num', String(Math.ceil(H.vida))); setTxt('#vida-max', '/ ' + ST.vidaMax);
    setTxt('#mana-num', Math.floor(H.mana) + ' / ' + ST.manaMax);
    var xf = S.xp / xpProx(S.nivel); setLarg(elXp, xf, 'xp'); setTxt('#xp-num', Math.floor(xf * 100) + '% XP');
    setTxt('#nivel', 'Nível ' + S.nivel);
    setTxt('#ouro', S.ouro + ' ouro');
    setTxt('#area', 'Bosque Sombrio · ' + S.abates + ' abates' + (chefeVivo ? '' : ' · chefe em ' + (ABATES_CHEFE - S.abates % ABATES_CHEFE)));
    setTxt('.n-pocoes', String(S.pocoes));
    ['giro', 'investida', 'nova', 'pocao'].forEach(function (k) {
      var tot = k === 'pocao' ? 1.5 : HAB[k].cd * (1 - ST.recarga / 100);
      var frac = H.cd[k] / tot, v = Math.round(frac * 100) + '%';
      if (hudCache['cd' + k] !== v) { hudCache['cd' + k] = v; $$('[data-h=' + k + '] .recarga').forEach(function (e) { e.style.height = v; }); }
      var semMana = k !== 'pocao' && H.mana < HAB[k].mana;
      if (hudCache['sm' + k] !== semMana) { hudCache['sm' + k] = semMana; $$('[data-h=' + k + ']').forEach(function (e) { e.classList.toggle('sem-mana', semMana); }); }
    });
    $('#pontos-aviso').classList.toggle('oculto', S.pontos <= 0);
  }
  var avisoT = 0;
  function aviso(txt, seg) { var a = $('#aviso'); a.textContent = txt; a.classList.add('ver'); avisoT = seg || 2; }

  // ================= Painéis: mochila e habilidades =================
  var pausado = false, jogando = false, sel = null;
  function alternarPainel(qual) {
    var el = $('#' + qual), abrir = el.classList.contains('oculto');
    fecharPaineis();
    if (abrir) { el.classList.remove('oculto'); pausado = true; if (qual === 'mochila') { sel = null; renderMochila(); } else renderHab(); }
  }
  function fecharPaineis() {
    $('#mochila').classList.add('oculto'); $('#habilidades').classList.add('oculto');
    pausado = !$('#pausa').classList.contains('oculto');
    mouse.apertado = false;
  }
  function alternarPausa() {
    var p = $('#pausa'); p.classList.toggle('oculto'); pausado = !p.classList.contains('oculto'); mouse.apertado = false;
  }
  $$('.painel .fechar').forEach(function (b) { b.addEventListener('click', fecharPaineis); });
  $('#b-mochila').addEventListener('click', function () { alternarPainel('mochila'); });
  $('#b-hab').addEventListener('click', function () { alternarPainel('habilidades'); });
  $('#b-pausa').addEventListener('click', alternarPausa);
  $('#b-voltar-jogo').addEventListener('click', alternarPausa);
  $('#b-sair').addEventListener('click', function () { salvar(); location.reload(); });

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function cardItem(it, rotulo, botoes) {
    var R = RAR[it.rar], h = '<div class="card" style="--cor:' + R.cor + '">';
    if (rotulo) h += '<div class="rotulo">' + rotulo + '</div>';
    h += '<b class="nome">' + esc(it.nome) + '</b><small>' + R.nome + ' · ' + SLOTS[it.slot].nome + ' · Nv ' + it.ilvl + (it.rar === 'lendaria' ? ' · ' + esc(it.base) : '') + '</small>';
    if (it.slot === 'arma') h += '<div>Dano ' + it.danoMin + '–' + it.danoMax + '</div>';
    if (it.defesa) h += '<div>Defesa ' + it.defesa + '</div>';
    var ks = Object.keys(it.afixos);
    if (ks.length) h += '<ul>' + ks.map(function (k) { return '<li>+' + it.afixos[k] + AFIXOS[k].nome + '</li>'; }).join('') + '</ul>';
    if (botoes) h += '<div class="botoes">' + botoes + '</div>';
    return h + '</div>';
  }
  function comparar(novo, velho) {
    if (!velho) return '<div class="melhor">Espaço vazio: só ganha.</div>';
    var l = [];
    if (novo.slot === 'arma') { var dn = (novo.danoMin + novo.danoMax) / 2 - (velho.danoMin + velho.danoMax) / 2; l.push(sinal(dn, 'dano médio')); }
    if (novo.defesa || velho.defesa) l.push(sinal((novo.defesa || 0) - (velho.defesa || 0), 'defesa'));
    return l.join(' ');
  }
  function sinal(v, nome) { v = Math.round(v * 10) / 10; if (!v) return '<span>= ' + nome + '</span>'; return '<span class="' + (v > 0 ? 'melhor' : 'pior') + '">' + (v > 0 ? '▲ +' : '▼ ') + v + ' ' + nome + '</span>'; }
  function renderMochila() {
    var eq = $('#equipados');
    eq.innerHTML = Object.keys(SLOTS).map(function (sl) {
      var it = S.equip[sl], R = it ? RAR[it.rar] : null;
      return '<div class="slot' + (sel && sel.de === 'equip' && sel.slot === sl ? ' sel' : '') + '" data-slot="' + sl + '"><small>' + SLOTS[sl].ic + ' ' + SLOTS[sl].nome + '</small>' +
        (it ? '<span style="color:' + R.cor + '">' + esc(it.nome) + '</span>' : '<span style="opacity:.4">vazio</span>') + '</div>';
    }).join('');
    var gr = $('#grade'), h = '';
    for (var i = 0; i < 30; i++) {
      var it = S.mochila[i];
      h += it ? '<div class="cel' + (sel && sel.de === 'mochila' && sel.i === i ? ' sel' : '') + '" data-i="' + i + '" style="border-color:' + RAR[it.rar].cor + '">' + SLOTS[it.slot].ic + '</div>' : '<div class="cel"></div>';
    }
    gr.innerHTML = h;
    $('#m-ouro').textContent = S.ouro + ' ouro · ' + S.pocoes + '/10 poções';
    var bp = $('#b-comprar-pocao'); bp.textContent = 'Comprar poção (' + precoPocao() + ')'; bp.disabled = S.ouro < precoPocao() || S.pocoes >= 10;
    $('#b-vender-comuns').disabled = !S.mochila.some(function (x) { return x.rar === 'comum'; });
    // detalhe
    var det = $('#detalhe');
    if (sel && sel.de === 'mochila' && S.mochila[sel.i]) {
      var novo = S.mochila[sel.i], atual = S.equip[novo.slot];
      det.innerHTML = cardItem(novo, 'Na mochila · ' + comparar(novo, atual), '<button data-ac="equipar">Equipar</button><button data-ac="vender">Vender (' + valorVenda(novo) + ')</button>') +
        (atual ? cardItem(atual, 'Equipado agora') : '');
    } else if (sel && sel.de === 'equip' && S.equip[sel.slot]) {
      det.innerHTML = cardItem(S.equip[sel.slot], 'Equipado', sel.slot !== 'arma' ? '<button data-ac="tirar">Tirar</button>' : '');
    } else det.innerHTML = '<p class="dica">Toque num item para ver os detalhes.</p>';
    if (sel && det.scrollIntoView) det.scrollIntoView({ block: 'nearest' });
    // resumo
    var s = ST;
    $('#resumo').innerHTML = [
      'Dano: ' + Math.round((s.danoMin + s.base) * (1 + s.forca / 100)) + '–' + Math.round((s.danoMax + s.base) * (1 + s.forca / 100)),
      'Vida: ' + s.vidaMax, 'Mana: ' + s.manaMax, 'Defesa: ' + s.defesa + ' (−' + Math.round(reducaoDefesa() * 100) + '% de dano)',
      'Crítico: ' + s.crit.toFixed(1) + '% · +' + (50 + s.critDano) + '%', 'Vel. de ataque: +' + s.velAtaque + '%',
      'Vel. de movimento: +' + s.velMov + '%', 'Roubo de vida: ' + s.rouboVida.toFixed(1) + '%', 'Redução de recarga: ' + s.recarga + '%',
      'Bônus: Giro +' + s.giro + '% · Investida +' + s.investida + '% · Selo +' + s.nova + '%',
    ].map(function (t) { return '<div>' + t + '</div>'; }).join('');
  }
  $('#equipados').addEventListener('click', function (e) { var d = e.target.closest('.slot'); if (!d) return; sel = { de: 'equip', slot: d.dataset.slot }; renderMochila(); });
  $('#grade').addEventListener('click', function (e) { var d = e.target.closest('.cel'); if (!d || d.dataset.i === undefined) return; sel = { de: 'mochila', i: +d.dataset.i }; renderMochila(); });
  $('#detalhe').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !sel) return;
    var ac = b.dataset.ac;
    if (ac === 'equipar') {
      var it = S.mochila[sel.i], velho = S.equip[it.slot];
      S.equip[it.slot] = it; S.mochila.splice(sel.i, 1); if (velho) S.mochila.splice(sel.i, 0, velho);
      calcStats(); sel = velho ? { de: 'mochila', i: sel.i } : null;
    } else if (ac === 'vender') {
      S.ouro += valorVenda(S.mochila[sel.i]); S.mochila.splice(sel.i, 1); sel = null;
    } else if (ac === 'tirar') {
      if (S.mochila.length >= 30) { aviso('Mochila cheia', 1.2); return; }
      S.mochila.push(S.equip[sel.slot]); delete S.equip[sel.slot]; calcStats(); sel = null;
    }
    salvar(); renderMochila();
  });
  $('#b-vender-comuns').addEventListener('click', function () {
    var ganho = 0; S.mochila = S.mochila.filter(function (it) { if (it.rar === 'comum') { ganho += valorVenda(it); return false; } return true; });
    S.ouro += ganho; sel = null; salvar(); renderMochila();
  });
  $('#b-comprar-pocao').addEventListener('click', function () {
    if (S.ouro < precoPocao() || S.pocoes >= 10) return; S.ouro -= precoPocao(); S.pocoes++; salvar(); renderMochila();
  });
  function renderHab() {
    $('#pontos-txt').textContent = S.pontos > 0 ? 'Você tem ' + S.pontos + ' ponto(s) para gastar.' : 'Sem pontos agora. Cada nível dá 1 ponto.';
    $('#lista-hab').innerHTML = Object.keys(HAB).map(function (k) {
      var h = HAB[k], r = S.hab[k], pode = S.pontos > 0 && r < 10;
      var info = h.ativa ? ' · ' + h.mana + ' mana · recarga ' + (h.cd * (1 - ST.recarga / 100)).toFixed(1) + 's' : '';
      return '<div class="hab-linha"><div class="ic">' + h.ic + '</div><div class="txt"><b>' + h.nome + '</b>' + info +
        '<small>' + h.desc(Math.max(r, 1)) + (r < 10 ? ' Próximo posto: ' + h.desc(r + 1).replace(/^[^:]*: /, '') : '') + '</small></div>' +
        '<div class="rank">' + r + '/10</div><button data-k="' + k + '"' + (pode ? '' : ' disabled') + '>+</button></div>';
    }).join('');
  }
  $('#lista-hab').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || S.pontos <= 0) return;
    var k = b.dataset.k; if (S.hab[k] >= 10) return;
    S.hab[k]++; S.pontos--; calcStats(); salvar(); renderHab();
  });

  // ================= Início =================
  var salvarT = 0, salvarPendente = false;
  function salvarDepois() { salvarPendente = true; }
  function comecar(novo) {
    S = novo ? novoSave() : carregar();
    if (!S) S = novoSave();
    novoHeroi(); salvar();
    $('#titulo').classList.add('oculto'); $('#hud').classList.remove('oculto');
    if (TOQUE) $('#toque').classList.remove('oculto');
    jogando = true;
    aviso('Bosque Sombrio', 2);
  }
  if (carregar()) $('#b-continuar').classList.remove('oculto');
  $('#b-continuar').addEventListener('click', function () { comecar(false); });
  $('#b-novo').addEventListener('click', function () {
    if (carregar() && !window.confirm('Começar um herói novo apaga o atual. Continuar?')) return;
    comecar(true);
  });
  $('#b-renascer').addEventListener('click', renascer);

  // ================= Laço principal =================
  var agora = 0, ultimo = performance.now();
  var alvoCam = new T.Vector3(), camPos = new T.Vector3();
  function quadro(t) {
    requestAnimationFrame(quadro);
    var dt = Math.min(0.05, (t - ultimo) / 1000); ultimo = t;
    if (jogando && !pausado) {
      agora += dt;
      atualizarHeroi(dt);
      atualizarMonstros(dt);
      atualizarCoisas(dt);
      hoverM = (!TOQUE && mouse.dentro) ? monstroSob(mouse.x, mouse.y) : null;
      tela.style.cursor = hoverM ? 'crosshair' : (rotuloSob(mouse.x, mouse.y) ? 'pointer' : 'default');
      salvarT += dt;
      if (salvarT > 10 || (salvarPendente && salvarT > 2)) { salvarT = 0; salvarPendente = false; salvar(); }
      if (avisoT > 0) { avisoT -= dt; if (avisoT <= 0) $('#aviso').classList.remove('ver'); }
      atualizarHud();
    }
    if (H) {
      heroiM.g.position.set(H.x, 0, H.z);
      heroiM.g.rotation.y = H.rot + (H.giro > 0 ? (1 - H.giro / 0.35) * Math.PI * 2 : 0);
      alvoCam.set(H.x, 0, H.z);
      arvT -= dt; if (arvT <= 0) { arvT = 0.1; atualizarArvores(H.x, H.z); }
    } else {
      agora += dt; alvoCam.set(Math.sin(agora * 0.1) * 6, 0, Math.cos(agora * 0.1) * 6);
      var fl = 1 + Math.sin(agora * 13) * 0.08; fogo.scale.set(fl, fl, fl);
    }
    camPos.copy(alvoCam).add(OFFSET);
    camera.position.lerp(camPos, H ? 0.15 : 0.05);
    if (tremor > 0) { camera.position.x += rnd(-1, 1) * tremor; camera.position.y += rnd(-1, 1) * tremor; tremor = Math.max(0, tremor - dt * 1.8); }
    camera.lookAt(alvoCam.x, alvoCam.y + 1, alvoCam.z);
    sol.position.set(alvoCam.x + 18, 32, alvoCam.z + 8); sol.target.position.copy(alvoCam);
    renderer.render(cena, camera);
    desenharSobre();
  }
  // para testes no navegador
  window.Eldrin3D = { estado: function () { return { H: H, S: S, monstros: monstros, chao: chaoItens.length }; }, gerarItem: gerarItem };
  ajustarTela();
  camera.position.copy(OFFSET);
  requestAnimationFrame(quadro);
})();
