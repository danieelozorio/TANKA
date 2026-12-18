// Tanka — batalha em 3D (Daniel, dez/2026; etapa 1 do "Eldrin em 3D").
// Um palco 3D em cima da luta: o herói (raça + classe) e o monstro, no cenário da região. As contas da luta não mudam:
// o app.js manda cada evento do turno (ataque, erro, crítico, poção, morte) e aqui só se anima.
// Os bonecos são feitos de formas simples (caixas, cones, esferas) no estilo "low poly": é o boneco de teste.
// Depois dá para trocar por modelos .glb de verdade sem mexer no app.js.
// Sem WebGL, sem internet para o Three.js ou desligado na ⚙: a luta continua em 2D, como sempre.
var Tanka = typeof Tanka !== 'undefined' ? Tanka : {};

Tanka.batalha3d = (function () {
  var URL_THREE = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
  var CHAVE = 'eldrin.batalha3d';
  var carregando = null, falhou = false;
  var T = null;          // THREE
  var palco = null;      // renderer, cena, câmera e bonecos (criado uma vez, reaproveitado entre telas)
  var pedido = null;     // o que a tela quer mostrar agora (região, monstro, luta...)

  function celular() { return !!(window.matchMedia && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 820); }
  function temWebgl() {
    try { var c = document.createElement('canvas'); return !!(c.getContext('webgl') || c.getContext('experimental-webgl')); } catch (e) { return false; }
  }
  var webgl = null;
  function ligado() {
    if (falhou) return false;
    var v = null;
    try { v = localStorage.getItem(CHAVE); } catch (e) { /* sem armazenamento */ }
    if (v === 'off') return false;
    if (webgl === null) webgl = temWebgl();
    return webgl;
  }
  function ligar(sim) { try { localStorage.setItem(CHAVE, sim ? 'on' : 'off'); } catch (e) { /* ok */ } }
  function preferencia() { try { return localStorage.getItem(CHAVE) !== 'off'; } catch (e) { return true; } }

  function carregar() {
    if (window.THREE) return Promise.resolve(true);
    if (carregando) return carregando;
    carregando = new Promise(function (ok) {
      var s = document.createElement('script');
      s.src = URL_THREE;
      s.onload = function () { ok(!!window.THREE); };
      s.onerror = function () { ok(false); };
      document.head.appendChild(s);
    });
    return carregando;
  }

  function sorteio(semente) {
    return function () { semente = (semente * 16807) % 2147483647; return (semente - 1) / 2147483646; };
  }
  function hash(txt) { var h = 7; for (var i = 0; i < txt.length; i++) h = (h * 31 + txt.charCodeAt(i)) % 2147483647; return h || 1; }
  function suave(k) { return k * k * (3 - 2 * k); }
  function limitar(k) { return k < 0 ? 0 : k > 1 ? 1 : k; }

  // ---------------- Materiais ----------------
  // Cada boneco tem os próprios materiais (para piscar de branco no golpe e sumir na morte sem afetar o outro).
  function fabrica() {
    var lista = [];
    function m(cor, o) {
      o = o || {};
      var mat = new T.MeshStandardMaterial({
        color: cor, flatShading: true, roughness: o.rug != null ? Math.max(o.rug, 0.45) : 0.85, metalness: Math.min(o.metal || 0, 0.3),
        emissive: o.brilho ? new T.Color(o.brilho) : new T.Color(0), emissiveIntensity: o.brilho ? (o.forca || 1) : 1,
        transparent: !!o.transp, opacity: o.transp || 1,
      });
      mat.userData.emissivo = mat.emissive.clone();
      mat.userData.intensidade = mat.emissiveIntensity;
      mat.userData.opacidade = mat.opacity;
      lista.push(mat);
      return mat;
    }
    m.lista = lista;
    return m;
  }
  function malha(geo, mat, x, y, z, sombra) {
    var me = new T.Mesh(geo, mat);
    me.position.set(x || 0, y || 0, z || 0);
    if (sombra !== false) { me.castShadow = true; }
    return me;
  }

  // ---------------- Humanoide (herói e monstros de duas pernas) ----------------
  // Feito virado para +x. Partes com "pivô" (ombro, quadril, pescoço) para animar.
  function humanoide(o) {
    var M = fabrica();
    var g = new T.Group(), corpo = new T.Group();
    g.add(corpo);
    var larg = o.largo || 1, magro = o.magro ? 0.6 : 1;
    var pele = M(o.pele || '#e2b48c', { rug: 0.7, brilho: o.peleBrilho, forca: 0.22 });
    var roupa = M(o.roupa || '#7a5a3a', { metal: o.metal ? 0.65 : 0, rug: o.metal ? 0.35 : 0.9 });
    var calca = M(o.calca || o.roupa || '#4a3a2a', { metal: o.metal ? 0.5 : 0, rug: o.metal ? 0.4 : 0.9 });
    var couro = M(o.couro || '#3a2a1c');
    var pedra = o.pedra;

    // Pernas
    var pernas = [];
    [-1, 1].forEach(function (lado) {
      var piv = new T.Group();
      piv.position.set(0, 0.9, lado * 0.13 * larg);
      var perna = pedra ? malha(new T.BoxGeometry(0.32, 0.9, 0.3), calca, 0, -0.45, 0) : malha(new T.BoxGeometry(0.2 * magro, 0.86, 0.2 * magro), calca, 0, -0.43, 0);
      piv.add(perna);
      piv.add(malha(new T.BoxGeometry(0.3, 0.12, 0.22), couro, 0.05, -0.84, 0));
      corpo.add(piv);
      pernas.push(piv);
    });
    if (o.robe) {
      var robe = malha(new T.ConeGeometry(0.46 * larg, 1.05, 8, 1, true), roupa, 0, 0.5, 0);
      robe.material = roupa; roupa.side = T.DoubleSide;
      corpo.add(robe);
      pernas.forEach(function (p) { p.visible = false; });
    }
    // Tronco
    var tronco = new T.Group();
    tronco.position.y = 0.9;
    corpo.add(tronco);
    var peito = pedra ? malha(new T.DodecahedronGeometry(0.42, 0), roupa, 0, 0.38, 0) : malha(new T.BoxGeometry(0.34 * magro + 0.04, 0.62, 0.48 * larg * magro), roupa, 0, 0.32, 0);
    if (pedra) peito.scale.set(0.9, 1.05, 1.15 * larg);
    tronco.add(peito);
    if (!pedra && !o.robe) tronco.add(malha(new T.BoxGeometry(0.38, 0.08, 0.5 * larg * magro), couro, 0, 0.03, 0));
    if (o.bandagem) [0.12, 0.3, 0.48].forEach(function (y, i) {
      var faixa = malha(new T.BoxGeometry(0.4, 0.04, 0.52), M('#efe6cc'), 0, y, 0); faixa.rotation.x = (i - 1) * 0.15; tronco.add(faixa);
    });
    if (o.capa) {
      var capa = malha(new T.BoxGeometry(0.04, 0.95, 0.5 * larg), M(o.capa, { rug: 1 }), -0.2, 0.1, 0);
      capa.rotation.z = -0.08;
      tronco.add(capa);
    }
    if (o.avental) tronco.add(malha(new T.BoxGeometry(0.04, 0.7, 0.34), M(o.avental), 0.19, 0.12, 0));
    if (o.aljava) { var alj = malha(new T.CylinderGeometry(0.08, 0.07, 0.55, 6), couro, -0.22, 0.4, 0.08); alj.rotation.x = 0.5; tronco.add(alj); }
    // Cabeça
    var pescoco = new T.Group();
    pescoco.position.y = 0.68;
    tronco.add(pescoco);
    var cabeca = new T.Group();
    cabeca.position.y = 0.2;
    pescoco.add(cabeca);
    var cranio = o.cabeca === 'cranio';
    var rosto = pedra ? malha(new T.BoxGeometry(0.36, 0.32, 0.36), pele) : malha(new T.SphereGeometry(0.2, 10, 8), pele);
    if (o.focinho) { rosto.scale.set(1.1, 0.9, 0.9); cabeca.add(malha(new T.BoxGeometry(0.22, 0.12, 0.16), pele, 0.2, -0.05, 0)); }
    cabeca.add(rosto);
    var corOlho = o.olhos || '#1a1a1a';
    [-1, 1].forEach(function (lado) {
      var olho = malha(new T.BoxGeometry(0.03, 0.045, 0.05), M(corOlho, { brilho: o.olhos ? corOlho : null, forca: 1.6 }), pedra ? 0.18 : 0.18, 0.03, lado * 0.075, false);
      cabeca.add(olho);
    });
    if (o.orelhas) [-1, 1].forEach(function (lado) {
      var orelha = malha(new T.ConeGeometry(0.045, 0.22, 4), pele, -0.02, 0.06, lado * 0.21);
      orelha.rotation.x = lado * -1.2; cabeca.add(orelha);
    });
    if (o.presas) [-1, 1].forEach(function (lado) { cabeca.add(malha(new T.ConeGeometry(0.02, 0.08, 4), M('#f4ecd8'), 0.17, -0.1, lado * 0.06)); });
    if (o.barba) { var barba = malha(new T.ConeGeometry(0.17, 0.42, 6), M(o.barba), 0.1, -0.26, 0); barba.rotation.z = Math.PI + 0.25; cabeca.add(barba); }
    if (o.cabelo) {
      var cab = malha(new T.SphereGeometry(0.215, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(o.cabelo), -0.01, 0.02, 0);
      cabeca.add(cab);
      if (o.cabeloLongo) cabeca.add(malha(new T.BoxGeometry(0.1, 0.45, 0.34), M(o.cabelo), -0.15, -0.2, 0));
    }
    // Chapéus e afins
    var c = o.cabeca;
    if (c === 'elmo') {
      cabeca.add(malha(new T.SphereGeometry(0.235, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), roupa, 0, 0.01, 0));
      cabeca.add(malha(new T.BoxGeometry(0.03, 0.04, 0.3), M('#111'), 0.215, 0.02, 0, false));
      if (o.pluma) { var pl = malha(new T.BoxGeometry(0.28, 0.12, 0.04), M(o.pluma), -0.04, 0.27, 0); cabeca.add(pl); }
    } else if (c === 'chapeu') {
      cabeca.add(malha(new T.CylinderGeometry(0.36, 0.36, 0.03, 12), M(o.corChapeu || o.roupa), 0, 0.13, 0));
      var ponta = malha(new T.ConeGeometry(0.2, 0.55, 10), M(o.corChapeu || o.roupa), -0.04, 0.42, 0); ponta.rotation.z = 0.25; cabeca.add(ponta);
    } else if (c === 'capuz') {
      var capuz = malha(new T.ConeGeometry(0.27, 0.55, 8), roupa, -0.03, 0.08, 0); capuz.rotation.z = 0.35; cabeca.add(capuz);
      rosto.scale.set(0.9, 0.9, 0.9);
    } else if (c === 'coroa') {
      var coroa = malha(new T.CylinderGeometry(0.2, 0.2, 0.09, 8, 1, true), M('#e0b545', { metal: 0.8, rug: 0.3, brilho: o.aura, forca: 0.3 }), 0, 0.17, 0);
      coroa.material.side = T.DoubleSide; cabeca.add(coroa);
      for (var k = 0; k < 6; k++) { var pt = malha(new T.ConeGeometry(0.03, 0.1, 4), coroa.material, Math.cos(k) * 0.19, 0.25, Math.sin(k) * 0.19); cabeca.add(pt); }
    } else if (c === 'nemes') {
      var nem = malha(new T.ConeGeometry(0.3, 0.5, 4), M('#d8b040', { metal: 0.6, rug: 0.4 }), -0.04, -0.02, 0); nem.rotation.y = Math.PI / 4; cabeca.add(nem);
      cabeca.add(malha(new T.BoxGeometry(0.06, 0.16, 0.06), M('#2a5ab0'), 0.17, 0.2, 0));
    }
    if (o.chifres) [-1, 1].forEach(function (lado) {
      var ch = malha(new T.ConeGeometry(0.05, 0.3, 5), M(o.corChifre || '#e8dcc0'), 0, 0.22, lado * 0.13);
      ch.rotation.x = lado * -0.6; ch.rotation.z = -0.3; cabeca.add(ch);
    });
    if (o.galhos) for (var gx = 0; gx < 5; gx++) {
      var galho = malha(new T.CylinderGeometry(0.015, 0.035, 0.45, 4), M('#4a3622'), -0.05, 0.3, (gx - 2) * 0.08);
      galho.rotation.x = (gx - 2) * 0.35; galho.rotation.z = 0.2; cabeca.add(galho);
    }
    // Braços: o de perto da câmera (+z) leva a arma; o de longe, o escudo/arco
    function braco(lado) {
      var piv = new T.Group();
      piv.position.set(0, 0.56, lado * (0.3 * larg * magro + 0.02));
      var b = pedra ? malha(new T.BoxGeometry(0.26, 0.7, 0.26), roupa, 0, -0.33, 0) : malha(new T.BoxGeometry(0.14 * magro + 0.02, 0.62, 0.14 * magro + 0.02), o.mangaCurta ? pele : roupa, 0, -0.3, 0);
      piv.add(b);
      var mao = new T.Group();
      mao.position.y = pedra ? -0.72 : -0.64;
      mao.add(malha(new T.SphereGeometry(pedra ? 0.15 : 0.075, 6, 5), pele));
      piv.add(mao);
      tronco.add(piv);
      return { piv: piv, mao: mao };
    }
    var bD = braco(1), bE = braco(-1);
    if (o.bracosFrente) { bD.piv.rotation.z = 1.4; bE.piv.rotation.z = 1.4; }
    if (o.cauda) {
      var cauda = malha(new T.ConeGeometry(0.12, 0.9, 6), pele, -0.45, 0.1, 0); cauda.rotation.z = 1.9; corpo.add(cauda);
    }
    var arma = armaPara(o.arma, M, o);
    if (arma) bD.mao.add(arma);
    if (o.escudo) {
      var esc = malha(new T.CylinderGeometry(0.3, 0.3, 0.05, 10), M(o.corEscudo || '#7a1f24', { metal: 0.3 }), 0.12, 0, -0.04);
      esc.rotation.x = Math.PI / 2;
      esc.add(malha(new T.CylinderGeometry(0.1, 0.1, 0.06, 8), M('#d8b040', { metal: 0.8, rug: 0.3 }), 0, 0.02, 0));
      bE.mao.add(esc);
      bE.piv.rotation.z = 0.5;
    }
    if (o.arco) {
      var arco = malha(new T.TorusGeometry(0.45, 0.025, 5, 14, Math.PI), M('#6b4a2a'), 0, 0, 0);
      arco.rotation.z = -Math.PI / 2;
      arco.add(malha(new T.CylinderGeometry(0.004, 0.004, 0.9, 3), M('#eee'), 0, 0, 0, false));
      bE.mao.add(arco);
      bE.piv.rotation.z = 1.35;
    }
    var escala = o.escala || 1;
    g.scale.setScalar(escala);
    var aura = null;
    if (o.aura) aura = anelAura(o.aura, 0.7 * larg, g);
    return {
      raiz: g, corpo: corpo, tronco: tronco, cabeca: cabeca, pernas: pernas, bD: bD.piv, bE: bE.piv, arma: arma, M: M,
      altura: 1.9 * escala, largura: 0.5 * larg * escala, voa: false, tipo: 'humanoide', base: { bD: bD.piv.rotation.z, bE: bE.piv.rotation.z },
      ponta: arma && arma.userData.ponta, aura: aura, magico: o.magico,
    };
  }

  function armaPara(tipo, M, o) {
    if (!tipo) return null;
    var g = new T.Group(), aco = M('#c9ced6', { metal: 0.8, rug: 0.3 }), madeira = M('#6b4a2a');
    if (tipo === 'espada') {
      g.add(malha(new T.BoxGeometry(0.05, 0.85, 0.018), aco, 0, 0.55, 0));
      g.add(malha(new T.BoxGeometry(0.07, 0.04, 0.24), M('#d8b040', { metal: 0.8, rug: 0.3 }), 0, 0.12, 0));
      g.add(malha(new T.BoxGeometry(0.04, 0.16, 0.04), M('#3a2a1c'), 0, 0.03, 0));
      g.rotation.z = -1.1;
    } else if (tipo === 'adaga') {
      g.add(malha(new T.BoxGeometry(0.04, 0.32, 0.015), aco, 0, 0.22, 0));
      g.rotation.z = -1.3;
    } else if (tipo === 'clava') {
      g.add(malha(new T.CylinderGeometry(0.05, 0.035, 0.8, 6), madeira, 0, 0.35, 0));
      g.add(malha(new T.DodecahedronGeometry(0.16, 0), madeira, 0, 0.78, 0));
      g.rotation.z = -1.0;
    } else if (tipo === 'martelo') {
      g.add(malha(new T.CylinderGeometry(0.03, 0.03, 0.6, 6), madeira, 0, 0.25, 0));
      g.add(malha(new T.BoxGeometry(0.14, 0.14, 0.28), M('#8a8f98', { metal: 0.7, rug: 0.35 }), 0, 0.55, 0));
      g.rotation.z = -1.0;
    } else if (tipo === 'lanca') {
      g.add(malha(new T.CylinderGeometry(0.025, 0.025, 1.6, 5), madeira, 0, 0.5, 0));
      g.add(malha(new T.ConeGeometry(0.05, 0.22, 4), aco, 0, 1.4, 0));
      g.rotation.z = -1.4;
    } else if (tipo === 'foice') {
      g.add(malha(new T.CylinderGeometry(0.025, 0.025, 1.5, 5), M('#2a2420'), 0, 0.5, 0));
      var lam = malha(new T.TorusGeometry(0.3, 0.035, 4, 10, Math.PI * 0.8), M('#9aa0aa', { metal: 0.8, rug: 0.3, brilho: o.olhos, forca: 0.25 }), -0.28, 1.2, 0);
      lam.rotation.z = 0.2; g.add(lam);
      g.rotation.z = -0.4;
    } else if (tipo === 'cajado') {
      g.add(malha(new T.CylinderGeometry(0.03, 0.03, 1.45, 6), madeira, 0, 0.4, 0));
      var orbe = malha(new T.IcosahedronGeometry(0.09, 0), M(o.orbe || o.olhos || '#7ad0ff', { brilho: o.orbe || o.olhos || '#7ad0ff', forca: 1.4 }), 0, 1.18, 0);
      g.add(orbe);
      g.userData.ponta = orbe;
      g.rotation.z = -0.15;
    } else if (tipo === 'garras') {
      [-1, 0, 1].forEach(function (i) { var gr = malha(new T.ConeGeometry(0.025, 0.2, 4), M('#f0e0c0'), 0.06, -0.08, i * 0.04); gr.rotation.z = 2.4; g.add(gr); });
    }
    return g;
  }

  function anelAura(cor, raio, pai) {
    var anel = new T.Mesh(new T.RingGeometry(raio * 0.7, raio * 1.25, 28), new T.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0.45, side: T.DoubleSide, depthWrite: false }));
    anel.rotation.x = -Math.PI / 2;
    anel.position.y = 0.03;
    pai.add(anel);
    return anel;
  }

  // ---------------- Bichos ----------------
  function quadrupede(o) {
    var M = fabrica(), g = new T.Group(), corpo = new T.Group();
    g.add(corpo);
    var pelo = M(o.cor, { brilho: o.brilho, forca: 0.35 }), pelo2 = M(o.cor2 || o.cor);
    var baixo = o.baixo ? 0.55 : 1, urso = o.urso;
    var tronco = new T.Group();
    tronco.position.y = 0.68 * baixo;
    corpo.add(tronco);
    var lombo = malha(urso ? new T.SphereGeometry(0.5, 10, 8) : new T.BoxGeometry(1.05, 0.42, 0.42), pelo, 0, 0, 0);
    if (urso) lombo.scale.set(1.35, 0.95, 0.9);
    if (o.baixo) lombo.scale.set(1.3, 0.8, 1);
    tronco.add(lombo);
    tronco.add(malha(new T.BoxGeometry(0.6, 0.2, 0.36), pelo2, 0.05, -0.15, 0));
    var pescoco = new T.Group();
    pescoco.position.set(urso ? 0.62 : 0.5, 0.1, 0);
    tronco.add(pescoco);
    var cabeca = new T.Group();
    cabeca.position.set(0.18, 0.12, 0);
    pescoco.add(cabeca);
    cabeca.add(malha(urso ? new T.SphereGeometry(0.26, 8, 7) : new T.BoxGeometry(0.36, 0.3, 0.3), pelo, 0, 0, 0));
    cabeca.add(malha(new T.BoxGeometry(0.26, 0.15, 0.18), pelo2, 0.24, -0.06, 0));
    cabeca.add(malha(new T.BoxGeometry(0.05, 0.05, 0.08), M('#151515'), 0.38, -0.02, 0));
    [-1, 1].forEach(function (lado) {
      cabeca.add(malha(new T.BoxGeometry(0.04, 0.05, 0.05), M(o.olhos || '#1a1a1a', { brilho: o.olhos, forca: 1.5 }), 0.16, 0.06, lado * 0.1, false));
      var orelha = malha(urso ? new T.SphereGeometry(0.07, 6, 5) : new T.ConeGeometry(0.06, 0.16, 4), pelo, -0.04, 0.19, lado * 0.1);
      cabeca.add(orelha);
    });
    if (!urso) [-1, 1].forEach(function (lado) { cabeca.add(malha(new T.ConeGeometry(0.018, 0.07, 4), M('#f4ecd8'), 0.32, -0.15, lado * 0.05)); });
    var pernas = [];
    [[0.36, 1], [0.36, -1], [-0.36, 1], [-0.36, -1]].forEach(function (p) {
      var piv = new T.Group();
      piv.position.set(p[0], -0.1, p[1] * 0.16);
      piv.add(malha(new T.BoxGeometry(0.14 * (urso ? 1.5 : 1), 0.58 * baixo, 0.14 * (urso ? 1.4 : 1)), pelo2, 0, -0.27 * baixo, 0));
      tronco.add(piv);
      pernas.push(piv);
    });
    var cauda = malha(new T.ConeGeometry(o.baixo ? 0.12 : 0.07, o.baixo ? 0.9 : 0.5, 5), pelo, urso ? -0.65 : -0.68, o.baixo ? -0.05 : 0.08, 0);
    cauda.rotation.z = o.baixo ? 1.6 : 2.2;
    tronco.add(cauda);
    if (o.manchas) for (var i = 0; i < 5; i++) tronco.add(malha(new T.SphereGeometry(0.06, 5, 4), M(o.manchas, { brilho: o.manchas, forca: 1.2 }), -0.4 + i * 0.2, 0.17, (i % 2 ? 1 : -1) * 0.1, false));
    g.scale.setScalar(o.escala || 1);
    return { raiz: g, corpo: corpo, tronco: tronco, cabeca: pescoco, pernas: pernas, M: M, altura: 1.2 * (o.escala || 1) * baixo, largura: 0.6 * (o.escala || 1), tipo: 'quad', aura: o.aura ? anelAura(o.aura, 0.8, g) : null };
  }

  function aranha(o) {
    var M = fabrica(), g = new T.Group(), corpo = new T.Group();
    g.add(corpo);
    var casca = M(o.cor, { rug: 0.5, metal: 0.1 }), casca2 = M(o.cor2 || o.cor);
    var tronco = new T.Group();
    tronco.position.y = 0.55;
    corpo.add(tronco);
    var abd = malha(new T.SphereGeometry(0.42, 10, 8), casca, -0.42, 0.12, 0); abd.scale.set(1.15, 0.85, 0.95);
    if (!o.escorpiao) tronco.add(abd);
    tronco.add(malha(new T.SphereGeometry(0.26, 8, 7), casca2, 0.12, 0, 0));
    var cabeca = new T.Group();
    cabeca.position.set(0.36, 0.02, 0);
    tronco.add(cabeca);
    cabeca.add(malha(new T.SphereGeometry(0.15, 8, 6), casca, 0, 0, 0));
    for (var i = 0; i < (o.escorpiao ? 2 : 6); i++) cabeca.add(malha(new T.SphereGeometry(0.03, 5, 4), M(o.olhos || '#ff3030', { brilho: o.olhos || '#ff3030', forca: 1.8 }), 0.12, 0.06 + (i % 2) * 0.04, (Math.floor(i / 2) - 1) * 0.05, false));
    var pernas = [];
    var n = o.escorpiao ? 3 : 4;
    for (var k = 0; k < n; k++) [-1, 1].forEach(function (lado) {
      var piv = new T.Group();
      piv.position.set(0.25 - k * 0.17, 0, lado * 0.16);
      var a = malha(new T.BoxGeometry(0.05, 0.05, 0.5), casca2, 0, 0.12, lado * 0.22); a.rotation.x = lado * -0.5; piv.add(a);
      var b = malha(new T.BoxGeometry(0.045, 0.6, 0.045), casca2, 0, -0.18, lado * 0.46); b.rotation.x = lado * 0.25; piv.add(b);
      piv.rotation.y = (k - (n - 1) / 2) * -0.35 * lado;
      tronco.add(piv);
      pernas.push(piv);
    });
    var ferrao = null;
    if (o.escorpiao) {
      var cara = malha(new T.SphereGeometry(0.3, 8, 6), casca, -0.2, 0, 0); cara.scale.set(1.5, 0.6, 0.9); tronco.add(cara);
      // pinças
      [-1, 1].forEach(function (lado) {
        var pin = malha(new T.BoxGeometry(0.35, 0.08, 0.08), casca2, 0.5, -0.02, lado * 0.22); pin.rotation.y = lado * 0.3; tronco.add(pin);
        var garra = malha(new T.ConeGeometry(0.1, 0.25, 4), casca, 0.72, 0, lado * 0.28); garra.rotation.z = -Math.PI / 2; tronco.add(garra);
      });
      // cauda em arco por cima
      ferrao = new T.Group(); ferrao.position.set(-0.55, 0.05, 0); tronco.add(ferrao);
      var pai = ferrao;
      for (var s = 0; s < 5; s++) {
        var seg = new T.Group(); seg.position.set(s ? -0.2 : 0, s ? 0.06 : 0, 0); seg.rotation.z = -0.55; pai.add(seg);
        seg.add(malha(new T.SphereGeometry(0.1 - s * 0.008, 6, 5), casca, -0.1, 0, 0));
        pai = seg;
      }
      var pf = malha(new T.ConeGeometry(0.05, 0.2, 5), M('#2a1a0a', { brilho: '#7a3', forca: 0.4 }), -0.18, -0.05, 0); pf.rotation.z = 2.4; pai.add(pf);
    }
    g.scale.setScalar(o.escala || 1);
    return { raiz: g, corpo: corpo, tronco: tronco, cabeca: cabeca, pernas: pernas, ferrao: ferrao, M: M, altura: 1.1 * (o.escala || 1), largura: 0.7 * (o.escala || 1), tipo: 'aranha', aura: o.aura ? anelAura(o.aura, 0.9, g) : null };
  }

  function serpente(o) {
    var M = fabrica(), g = new T.Group(), corpo = new T.Group();
    g.add(corpo);
    var esc = M(o.cor, { rug: 0.55 }), barriga = M(o.cor2 || o.cor);
    // corpo enrolado no chão
    for (var i = 0; i < 14; i++) {
      var a = i * 0.55, r = 0.55 - i * 0.025;
      corpo.add(malha(new T.SphereGeometry(0.17 - i * 0.004, 7, 6), i % 3 ? esc : barriga, -0.2 + Math.cos(a) * r, 0.14, Math.sin(a) * r));
    }
    var pescocos = [], cabecas = [], n = o.cabecas || 1;
    for (var h = 0; h < n; h++) {
      var pesc = new T.Group();
      pesc.position.set(0.05, 0.15, (h - (n - 1) / 2) * 0.35);
      corpo.add(pesc);
      var pai = pesc;
      for (var s = 0; s < 6; s++) {
        var seg = new T.Group(); seg.position.set(0.02, 0.17, 0); seg.rotation.z = s < 3 ? -0.12 : -0.22; pai.add(seg);
        seg.add(malha(new T.SphereGeometry(0.14 - s * 0.006, 7, 6), s % 2 ? esc : barriga, 0, 0, 0));
        pai = seg;
      }
      var cab = new T.Group(); cab.position.set(0.12, 0.06, 0); pai.add(cab); cab.rotation.z = 1.1;
      cab.add(malha(new T.BoxGeometry(0.3, 0.13, 0.2), esc, 0.08, 0, 0));
      [-1, 1].forEach(function (lado) { cab.add(malha(new T.SphereGeometry(0.03, 5, 4), M(o.olhos || '#ffd23a', { brilho: o.olhos || '#ffd23a', forca: 1.5 }), 0.06, 0.07, lado * 0.08, false)); });
      var lingua = malha(new T.BoxGeometry(0.16, 0.01, 0.02), M('#c0303a'), 0.28, -0.03, 0, false); cab.add(lingua);
      pescocos.push(pesc); cabecas.push(cab);
    }
    g.scale.setScalar(o.escala || 1);
    return { raiz: g, corpo: corpo, tronco: corpo, cabeca: pescocos[0], pescocos: pescocos, pernas: [], M: M, altura: 1.3 * (o.escala || 1), largura: 0.6 * (o.escala || 1), tipo: 'serpente', aura: o.aura ? anelAura(o.aura, 0.9, g) : null };
  }

  function sapo(o) {
    var M = fabrica(), g = new T.Group(), corpo = new T.Group();
    g.add(corpo);
    var pele = M(o.cor, { rug: 0.5 }), barriga = M(o.cor2 || o.cor);
    var tronco = new T.Group(); tronco.position.y = 0.45; corpo.add(tronco);
    var b = malha(new T.SphereGeometry(0.5, 10, 8), pele, 0, 0, 0); b.scale.set(1.1, 0.75, 0.95); tronco.add(b);
    var bb = malha(new T.SphereGeometry(0.42, 10, 8), barriga, 0.12, -0.1, 0); bb.scale.set(1, 0.6, 0.85); tronco.add(bb);
    var cabeca = new T.Group(); cabeca.position.set(0.3, 0.15, 0); tronco.add(cabeca);
    [-1, 1].forEach(function (lado) {
      cabeca.add(malha(new T.SphereGeometry(0.12, 8, 6), pele, 0, 0.18, lado * 0.2));
      cabeca.add(malha(new T.SphereGeometry(0.07, 6, 5), M(o.olhos || '#f5d040', { brilho: o.olhos || '#f5d040', forca: 0.8 }), 0.07, 0.22, lado * 0.22, false));
      cabeca.add(malha(new T.BoxGeometry(0.03, 0.06, 0.03), M('#111'), 0.13, 0.22, lado * 0.22, false));
    });
    var lingua = malha(new T.CylinderGeometry(0.035, 0.035, 1, 6), M('#e0607a'), 0, 0, 0, false);
    lingua.rotation.z = -Math.PI / 2; lingua.position.set(0.3, -0.02, 0); lingua.scale.y = 0.01; lingua.visible = false;
    cabeca.add(lingua);
    var pernas = [];
    [[-0.3, 1], [-0.3, -1], [0.3, 1], [0.3, -1]].forEach(function (p) {
      var piv = new T.Group(); piv.position.set(p[0], -0.2, p[1] * 0.35); tronco.add(piv);
      var pe = malha(new T.SphereGeometry(p[0] < 0 ? 0.2 : 0.11, 7, 5), pele, 0, -0.08, 0); pe.scale.set(1.4, 0.6, 1); piv.add(pe);
      pernas.push(piv);
    });
    g.scale.setScalar(o.escala || 1);
    return { raiz: g, corpo: corpo, tronco: tronco, cabeca: cabeca, lingua: lingua, pernas: pernas, M: M, altura: 1 * (o.escala || 1), largura: 0.6 * (o.escala || 1), tipo: 'sapo' };
  }

  function alado(o) {
    var M = fabrica(), g = new T.Group(), corpo = new T.Group();
    g.add(corpo);
    var esc = M(o.cor, { rug: o.pedra ? 1 : 0.6, brilho: o.brilho, forca: 0.25 }), esc2 = M(o.cor2 || o.cor), membrana = M(o.cor2 || o.cor, { rug: 0.9 });
    membrana.side = T.DoubleSide;
    var tronco = new T.Group(); tronco.position.y = o.voa ? 1.25 : 0.9; corpo.add(tronco);
    var barr = malha(new T.SphereGeometry(0.45, 10, 8), esc, 0, 0, 0); barr.scale.set(1.35, 0.85, 0.85); tronco.add(barr);
    var pescoco = new T.Group(); pescoco.position.set(0.48, 0.15, 0); tronco.add(pescoco);
    var pai = pescoco;
    for (var s = 0; s < 3; s++) {
      var seg = new T.Group(); seg.position.set(0.16, 0.08, 0); seg.rotation.z = 0.15; pai.add(seg);
      seg.add(malha(new T.SphereGeometry(0.16 - s * 0.015, 7, 6), s % 2 ? esc2 : esc, 0, 0, 0));
      pai = seg;
    }
    var cabeca = new T.Group(); cabeca.position.set(0.18, 0.04, 0); cabeca.rotation.z = -0.5; pai.add(cabeca);
    cabeca.add(malha(new T.BoxGeometry(0.32, 0.2, 0.24), esc, 0, 0, 0));
    var boca = malha(new T.BoxGeometry(0.28, 0.08, 0.18), esc2, 0.22, -0.07, 0); cabeca.add(boca);
    [-1, 1].forEach(function (lado) {
      cabeca.add(malha(new T.BoxGeometry(0.05, 0.04, 0.05), M(o.olhos || '#ffcf3a', { brilho: o.olhos || '#ffcf3a', forca: 1.8 }), 0.1, 0.08, lado * 0.11, false));
      if (o.chifres !== false) { var ch = malha(new T.ConeGeometry(0.04, 0.3, 5), M('#e8dcc0'), -0.12, 0.16, lado * 0.08); ch.rotation.z = 1.2; ch.rotation.x = lado * -0.3; cabeca.add(ch); }
    });
    var asas = [];
    if (o.asas !== false) [-1, 1].forEach(function (lado) {
      var piv = new T.Group(); piv.position.set(0.05, 0.3, lado * 0.25); tronco.add(piv);
      var forma = new T.Shape();
      forma.moveTo(0, 0); forma.lineTo(0.3, 1.3); forma.lineTo(-0.2, 1.15); forma.lineTo(-0.5, 0.95); forma.lineTo(-0.85, 0.7); forma.lineTo(-0.4, 0.1); forma.lineTo(0, 0);
      var asa = new T.Mesh(new T.ShapeGeometry(forma), membrana);
      asa.castShadow = true;
      asa.rotation.x = lado * (Math.PI / 2 - 0.35);
      asa.scale.setScalar(o.asaPequena ? 0.7 : 1);
      piv.add(asa);
      var osso = malha(new T.CylinderGeometry(0.025, 0.035, 1.35, 4), esc2, 0.15, 0.65, 0); osso.rotation.z = -0.22;
      asa.add(osso);
      asas.push({ piv: piv, lado: lado });
    });
    var pernas = [];
    (o.voa ? [[0.15, 1], [0.15, -1]] : [[0.3, 1], [0.3, -1], [-0.3, 1], [-0.3, -1]]).forEach(function (p) {
      var piv = new T.Group(); piv.position.set(p[0], -0.25, p[1] * 0.22); tronco.add(piv);
      piv.add(malha(new T.BoxGeometry(0.16, 0.6, 0.16), esc, 0, -0.3, 0));
      pernas.push(piv);
    });
    var cauda = new T.Group(); cauda.position.set(-0.55, -0.05, 0); tronco.add(cauda);
    var pc = cauda;
    for (var c = 0; c < 5; c++) {
      var sc = new T.Group(); sc.position.set(-0.16, 0, 0); sc.rotation.z = 0.12; pc.add(sc);
      sc.add(malha(new T.SphereGeometry(0.13 - c * 0.02, 6, 5), esc, 0, 0, 0));
      pc = sc;
    }
    var pontaC = malha(new T.ConeGeometry(0.08, 0.2, 4), esc2, -0.12, 0, 0); pontaC.rotation.z = Math.PI / 2; pc.add(pontaC);
    g.scale.setScalar(o.escala || 1);
    return {
      raiz: g, corpo: corpo, tronco: tronco, cabeca: pescoco, boca: cabeca, asas: asas, pernas: pernas, cauda: cauda, M: M,
      altura: (o.voa ? 1.9 : 1.6) * (o.escala || 1), largura: 0.8 * (o.escala || 1), tipo: 'alado', voa: !!o.voa, fogo: o.fogo, aura: o.aura ? anelAura(o.aura, 1, g) : null,
    };
  }

  function espectro(o) {
    var M = fabrica(), g = new T.Group(), corpo = new T.Group();
    g.add(corpo);
    var veu = M(o.cor, { transp: 0.72, brilho: o.cor, forca: o.fogo ? 1.1 : 0.35, rug: 1 });
    veu.side = T.DoubleSide;
    var tronco = new T.Group(); tronco.position.y = 0.95; corpo.add(tronco);
    var manto = malha(new T.ConeGeometry(0.45, 1.3, o.fogo ? 7 : 9, 1, true), veu, 0, 0, 0); manto.rotation.x = Math.PI; manto.position.y = 0.05; tronco.add(manto);
    var cabeca = new T.Group(); cabeca.position.y = 0.75; tronco.add(cabeca);
    if (o.fogo) {
      cabeca.add(malha(new T.IcosahedronGeometry(0.28, 0), M('#ffd27a', { brilho: '#ffb040', forca: 1.6 }), 0, 0, 0));
      for (var f = 0; f < 5; f++) { var ch = malha(new T.ConeGeometry(0.1, 0.45, 5), veu, Math.cos(f * 1.3) * 0.15, 0.3, Math.sin(f * 1.3) * 0.15); cabeca.add(ch); }
    } else {
      var capuz = malha(new T.SphereGeometry(0.27, 9, 7), veu, 0, 0, 0); capuz.scale.set(1, 1.15, 1); cabeca.add(capuz);
    }
    [-1, 1].forEach(function (lado) { cabeca.add(malha(new T.SphereGeometry(0.045, 6, 5), M(o.olhos || '#bfffff', { brilho: o.olhos || '#bfffff', forca: 2 }), 0.2, 0.02, lado * 0.09, false)); });
    var bD = new T.Group(); bD.position.set(0, 0.45, 0.35); tronco.add(bD);
    var mD = malha(new T.ConeGeometry(0.08, 0.7, 5), veu, 0, -0.3, 0); mD.rotation.x = Math.PI; bD.add(mD);
    var bE = new T.Group(); bE.position.set(0, 0.45, -0.35); tronco.add(bE);
    var mE = malha(new T.ConeGeometry(0.08, 0.7, 5), veu, 0, -0.3, 0); mE.rotation.x = Math.PI; bE.add(mE);
    var luz = null;
    if (o.fogo) { luz = new T.PointLight('#ff8a2a', 1.4, 5); luz.position.set(0, 1.4, 0.6); g.add(luz); }
    g.scale.setScalar(o.escala || 1);
    return { raiz: g, corpo: corpo, tronco: tronco, cabeca: cabeca, bD: bD, bE: bE, base: { bD: 0, bE: 0 }, pernas: [], M: M, altura: 1.9 * (o.escala || 1), largura: 0.5 * (o.escala || 1), tipo: 'espectro', voa: true, luz: luz, magico: true };
  }

  // Que boneco cada monstro usa. Os "Pesadelo" e os Chefes Mundiais herdam do monstro base (mais escuros, com aura).
  var MODELOS = {
    lobo: ['quad', { cor: '#7d7f86', cor2: '#5a5c62', olhos: '#ffcc33' }],
    cobra: ['serpente', { cor: '#4c8a3a', cor2: '#c7c45a', escala: 1.3 }],
    urso: ['quad', { cor: '#6b4a2e', cor2: '#4a321e', escala: 1.3, urso: true }],
    velgrath: ['humanoide', { pele: '#5a4a35', roupa: '#3f5a30', calca: '#4a3622', escala: 1.45, galhos: true, arma: 'clava', olhos: '#9cff5a', largo: 1.2, pedra: false }],
    sapo: ['sapo', { cor: '#5f8f3a', cor2: '#c9d67a', escala: 1.15 }],
    aranha: ['aranha', { cor: '#2d2a26', cor2: '#6b4f2a', olhos: '#ff3030' }],
    troll: ['humanoide', { pele: '#5e7d4a', roupa: '#4a3a2a', mangaCurta: true, escala: 1.4, largo: 1.3, arma: 'clava', presas: true, orelhas: true, olhos: '#ffd23a' }],
    morgath: ['humanoide', { pele: '#7fa070', roupa: '#2c3a2a', robe: true, cabeca: 'chapeu', arma: 'cajado', olhos: '#a6ff4d', escala: 1.25, cabelo: '#c8c8b0', cabeloLongo: true, magico: true }],
    esqueleto: ['humanoide', { pele: '#e8e2cf', roupa: '#d8d2bf', calca: '#d8d2bf', magro: true, arma: 'espada', escudo: true, corEscudo: '#5a4a3a', olhos: '#7fd4ff' }],
    goblin: ['humanoide', { pele: '#7e9a3e', roupa: '#5a3d22', mangaCurta: true, escala: 0.75, arma: 'adaga', orelhas: true, olhos: '#ffd23a' }],
    gargula: ['alado', { cor: '#7a7a80', cor2: '#5c5c62', pedra: true, voa: true, escala: 0.9 }],
    varnok: ['humanoide', { pele: '#cfd3c4', roupa: '#2a2040', robe: true, cabeca: 'coroa', arma: 'cajado', olhos: '#5affd0', escala: 1.3, aura: '#5affd0', magro: true, magico: true }],
    golem: ['humanoide', { pele: '#8a8478', roupa: '#8a8478', calca: '#77726a', pedra: true, escala: 1.4, largo: 1.35, olhos: '#ffb040' }],
    cultista: ['humanoide', { pele: '#c9a888', roupa: '#3a1f4a', robe: true, cabeca: 'capuz', arma: 'cajado', olhos: '#d07aff', magico: true }],
    espectro: ['espectro', { cor: '#a9c4ff', olhos: '#d8ffff' }],
    guardiao: ['humanoide', { pele: '#b8933a', roupa: '#8a7030', calca: '#6b5520', metal: true, cabeca: 'elmo', pluma: '#7a1f24', arma: 'espada', escudo: true, escala: 1.55, olhos: '#7fd4ff' }],
    escorpiao: ['aranha', { cor: '#8a5a2a', cor2: '#5c3a18', escorpiao: true, escala: 1.15, olhos: '#111' }],
    lagarto: ['humanoide', { pele: '#4f8a4a', roupa: '#6b4a2a', mangaCurta: true, cauda: true, focinho: true, arma: 'lanca', olhos: '#ffe14a' }],
    mumia: ['humanoide', { pele: '#d8ccae', roupa: '#c9bb98', calca: '#c9bb98', bandagem: true, olhos: '#4affc8', bracosFrente: true }],
    farao: ['humanoide', { pele: '#c7a06a', roupa: '#d8b040', calca: '#efe6cc', metal: true, cabeca: 'nemes', arma: 'cajado', orbe: '#4affc8', escala: 1.45, olhos: '#4affc8', magico: true }],
    drake: ['alado', { cor: '#4f7a3a', cor2: '#c9b26a', asaPequena: true }],
    wyvern: ['alado', { cor: '#3a6a7a', cor2: '#9ac0c8', voa: true }],
    cavaleiroDraconico: ['humanoide', { pele: '#3a2a2a', roupa: '#4a1a1a', calca: '#2a1a1a', metal: true, cabeca: 'elmo', chifres: true, corChifre: '#1a1a1a', arma: 'espada', escudo: true, corEscudo: '#2a1a1a', escala: 1.25, olhos: '#ff5a2a', capa: '#5a1010' }],
    vharkesh: ['alado', { cor: '#8a1f1a', cor2: '#d8a040', escala: 1.6, fogo: true }],
    salamandra: ['quad', { cor: '#d8561e', cor2: '#a8380e', baixo: true, manchas: '#ffcf3a', olhos: '#ffcf3a', brilho: '#ff5a1a' }],
    demonio: ['humanoide', { pele: '#8a2216', roupa: '#2a1410', mangaCurta: true, chifres: true, corChifre: '#2a1a1a', escala: 1.5, largo: 1.2, arma: 'garras', olhos: '#ffd040', cauda: true, peleBrilho: '#ff3a0a' }],
    elemental: ['espectro', { cor: '#ff7a1a', olhos: '#fff2a0', fogo: true, escala: 1.1 }],
    ignaroth: ['alado', { cor: '#2a1a18', cor2: '#ff6a1a', escala: 1.75, fogo: true, brilho: '#ff3a0a', olhos: '#ffe14a' }],
    'boss-thalgor': ['humanoide', { pele: '#6a6e76', roupa: '#4a4e56', calca: '#3a3e46', metal: true, cabeca: 'elmo', arma: 'clava', escala: 1.65, largo: 1.3, olhos: '#ff8a2a' }],
    'boss-nyxara': ['aranha', { cor: '#2a1838', cor2: '#4a2a5a', olhos: '#d050ff', escala: 1.7, aura: '#a040ff' }],
    'boss-sylvaris': ['serpente', { cor: '#3a6a8a', cor2: '#9ad0e0', cabecas: 3, escala: 1.5, olhos: '#d8ffff' }],
    'boss-korvath': ['humanoide', { pele: '#bfbcb0', roupa: '#1a1614', robe: true, cabeca: 'capuz', arma: 'foice', escala: 1.55, olhos: '#ff6a2a', aura: '#ff6a2a' }],
    'boss-azhgar': ['humanoide', { pele: '#2a3048', roupa: '#1a2034', mangaCurta: true, chifres: true, escala: 1.95, largo: 1.4, olhos: '#4ac8ff', arma: 'clava', aura: '#4ac8ff' }],
    kharzul: ['humanoide', { pele: '#4a4440', roupa: '#2a2420', robe: true, cabeca: 'coroa', arma: 'cajado', orbe: '#ff8a2a', escala: 1.75, olhos: '#ff8a2a', aura: '#ff6a2a', magico: true }],
    ysolde: ['humanoide', { pele: '#9ab88a', roupa: '#203a24', robe: true, cabeca: 'chapeu', arma: 'cajado', orbe: '#9cff5a', escala: 1.5, olhos: '#9cff5a', cabelo: '#1a2a1a', cabeloLongo: true, aura: '#6aff3a', magico: true }],
    gorrak: ['humanoide', { pele: '#6a6e76', roupa: '#55595f', calca: '#4a4e56', pedra: true, metal: true, escala: 1.9, largo: 1.4, olhos: '#ff4a2a' }],
  };

  function modeloDoMonstro(id, chefe) {
    var base = String(id || '').replace(/-(pesadelo|mundial)$/, '');
    var def = MODELOS[base];
    if (!def) {   // monstro novo sem boneco: humanoide com cor tirada do nome
      var h = hash(base), cores = ['#7a5a3a', '#5a6a7a', '#6a4a6a', '#4a6a4a', '#8a6a3a'];
      def = ['humanoide', { pele: cores[h % cores.length], roupa: cores[(h >> 3) % cores.length], arma: 'clava', olhos: '#ffcf3a' }];
    }
    var o = Object.assign({}, def[1]);
    if (/-pesadelo$/.test(id)) {
      ['cor', 'cor2', 'pele', 'roupa', 'calca'].forEach(function (k) { if (o[k]) o[k] = escurecer(o[k], 0.55); });
      o.olhos = '#ff3aa0'; o.aura = '#b03aff';
      o.escala = (o.escala || 1) * 1.1;
    }
    if (/-mundial$/.test(id)) o.escala = Math.max(o.escala || 1, 1.8);
    if (chefe && !/^(boss-|.*-mundial)/.test(id) && !o.aura) o.aura = '#f0c040';
    if (def[0] === 'quad') return quadrupede(o);
    if (def[0] === 'aranha') return aranha(o);
    if (def[0] === 'serpente') return serpente(o);
    if (def[0] === 'sapo') return sapo(o);
    if (def[0] === 'alado') return alado(o);
    if (def[0] === 'espectro') return espectro(o);
    var b = humanoide(o);
    return b;
  }
  function escurecer(cor, k) { var c = new T.Color(cor); c.multiplyScalar(k); return '#' + c.getHexString(); }

  // ---------------- Herói ----------------
  var PELES = { humano: '#e2b48c', elfo: '#f1d2ae', elfoNegro: '#7a6f96', orc: '#7aa055', anao: '#d9a27c' };
  var CABELOS = { humano: '#4a2e1a', elfo: '#e8d08a', elfoNegro: '#eeeef4', orc: '#1a1a1a', anao: '#a0401a' };
  var CLASSES = {
    cavaleiro: { roupa: '#b8c0ca', calca: '#5a606a', metal: true, cabeca: 'elmo', pluma: '#b02a2a', arma: 'espada', escudo: true, capa: '#7a1f24' },
    arqueiro: { roupa: '#3f6b35', calca: '#4b3a26', cabeca: 'capuz', arco: true, aljava: true, arma: null, capa: '#2e4a28' },
    mago: { roupa: '#3b3d8f', robe: true, cabeca: 'chapeu', corChapeu: '#2a2c70', arma: 'cajado', orbe: '#7ad0ff', magico: true },
    artesao: { roupa: '#8a5a32', calca: '#4a3a2a', avental: '#5a3a1e', arma: 'martelo', mangaCurta: true },
  };
  function montarHeroi(raca, classe, sexo) {
    var c = CLASSES[classe] || CLASSES.cavaleiro;
    var o = Object.assign({}, c, { pele: PELES[raca] || PELES.humano });
    if (raca === 'elfo' || raca === 'elfoNegro') o.orelhas = true;
    if (raca === 'orc') { o.presas = true; o.escala = 1.1; o.largo = 1.15; }
    if (raca === 'anao') { o.escala = 0.82; o.largo = 1.3; if (sexo !== 'feminino') o.barba = CABELOS.anao; }
    if (o.cabeca !== 'elmo' && o.cabeca !== 'capuz' && o.cabeca !== 'chapeu') o.cabelo = CABELOS[raca] || CABELOS.humano;
    if (sexo === 'feminino') { o.cabelo = CABELOS[raca] || CABELOS.humano; o.cabeloLongo = o.cabeca !== 'elmo'; }
    var h = humanoide(o);
    h.classe = classe;
    return h;
  }

  // ---------------- Cenários ----------------
  var BIOMAS = {
    floresta: { chao: '#3f6a34', chao2: '#2f5228', ceu: '#9cc4a8', neblina: '#7fa58a', luz: '#fff2d0', props: 'arvores' },
    pantano: { chao: '#3a4a34', chao2: '#2a3a2a', ceu: '#7a948a', neblina: '#5f7a70', luz: '#d8e8c8', props: 'pantano', agua: '#2a4a48' },
    ruinas: { chao: '#7a705c', chao2: '#5a5244', ceu: '#c8b898', neblina: '#a8987a', luz: '#ffe8c0', props: 'ruinas' },
    torre: { chao: '#3a3048', chao2: '#2a2238', ceu: '#3a2a4a', neblina: '#2a2038', luz: '#d8c0ff', props: 'cristais' },
    areias: { chao: '#d8b070', chao2: '#c09858', ceu: '#f0d8a8', neblina: '#e8c890', luz: '#fff0c8', props: 'deserto' },
    vale: { chao: '#5a6470', chao2: '#4a525c', ceu: '#9ab0c8', neblina: '#7a8aa0', luz: '#e8f0ff', props: 'rochas' },
    cume: { chao: '#3a2420', chao2: '#2a1814', ceu: '#4a1a10', neblina: '#3a1a12', luz: '#ffb880', props: 'lava', lava: '#ff5a1a' },
    escuro: { chao: '#3a3430', chao2: '#2a2420', ceu: '#1a1614', neblina: '#1a1614', luz: '#ffd8a0', props: 'tochas' },
  };

  function montarCenario(nome) {
    var b = BIOMAS[nome] || BIOMAS.escuro, M = fabrica(), g = new T.Group(), movel = new T.Group(), rnd = sorteio(hash(nome));
    g.add(movel);
    var chao = new T.Mesh(new T.CircleGeometry(16, 40), M(b.chao, { rug: 1 }));
    chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true;
    g.add(chao);
    // manchas no chão (dão a sensação de andar quando o cenário corre)
    for (var i = 0; i < 26; i++) {
      var mancha = new T.Mesh(new T.CircleGeometry(0.4 + rnd() * 0.9, 7), M(rnd() > 0.5 ? b.chao2 : b.chao, { rug: 1 }));
      mancha.rotation.x = -Math.PI / 2; mancha.position.set(-12 + rnd() * 24, 0.005, -6 + rnd() * 9); mancha.receiveShadow = true;
      movel.add(mancha);
    }
    if (b.agua) for (var w = 0; w < 4; w++) {
      var poca = new T.Mesh(new T.CircleGeometry(0.8 + rnd() * 1.2, 12), new T.MeshStandardMaterial({ color: b.agua, roughness: 0.15, metalness: 0.3 }));
      poca.rotation.x = -Math.PI / 2; poca.position.set(-10 + w * 6 + rnd() * 2, 0.01, -2.5 - rnd() * 3); poca.scale.y = 0.5;
      movel.add(poca);
    }
    if (b.lava) for (var l = 0; l < 3; l++) {
      var rio = new T.Mesh(new T.PlaneGeometry(4 + rnd() * 4, 0.6 + rnd() * 0.5), new T.MeshBasicMaterial({ color: b.lava }));
      rio.rotation.x = -Math.PI / 2; rio.rotation.z = rnd() - 0.5; rio.position.set(-10 + l * 8, 0.01, -3.5 - rnd() * 3);
      movel.add(rio);
    }
    // enfeites atrás e dos lados (deixa livre o centro, onde se luta)
    var feitos = 0;
    function lugar() {
      var x = -12 + rnd() * 24, z = -10 + rnd() * 7;
      if (z > -3.2 && Math.abs(x) < 5) z -= 2.5;
      return [x, z];
    }
    for (var k = 0; k < 24; k++) {
      var p = lugar(), e = enfeite(b.props, M, rnd);
      if (!e) continue;
      e.position.set(p[0], 0, p[1]);
      e.rotation.y = rnd() * Math.PI * 2;
      movel.add(e);
      feitos++;
    }
    // uns poucos na frente, bem nos cantos (profundidade)
    for (var f = 0; f < 4; f++) {
      var e2 = enfeite(b.props, M, rnd, true);
      if (!e2) continue;
      e2.position.set((f % 2 ? 1 : -1) * (6 + rnd() * 4), 0, 1.5 + rnd() * 1.5);
      movel.add(e2);
    }
    var brasas = null;
    if (b.props === 'lava' || b.props === 'tochas' || b.props === 'cristais') {
      var n = 70, pos = new Float32Array(n * 3);
      for (var j = 0; j < n; j++) { pos[j * 3] = -7 + rnd() * 14; pos[j * 3 + 1] = rnd() * 5; pos[j * 3 + 2] = -5 + rnd() * 6; }
      var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      brasas = new T.Points(geo, new T.PointsMaterial({ color: b.props === 'cristais' ? '#c8a0ff' : '#ffa040', size: 0.07, transparent: true, opacity: 0.85, depthWrite: false }));
      g.add(brasas);
    }
    return { grupo: g, movel: movel, bioma: b, brasas: brasas };
  }

  function enfeite(tipo, M, rnd, frente) {
    var g = new T.Group(), s = 0.7 + rnd() * 0.7;
    if (tipo === 'arvores') {
      if (rnd() < 0.25) { var arb = malha(new T.IcosahedronGeometry(0.4, 0), M(rnd() > 0.5 ? '#3f7a3a' : '#4f8a3a'), 0, 0.3, 0); g.add(arb); g.scale.setScalar(s); return g; }
      g.add(malha(new T.CylinderGeometry(0.12, 0.18, 1.2, 6), M('#5a3e26'), 0, 0.6, 0));
      var verde = M(['#2f6a34', '#3a7a3a', '#28583a'][Math.floor(rnd() * 3)]);
      for (var i = 0; i < 3; i++) g.add(malha(new T.ConeGeometry(1 - i * 0.22, 1.2, 7), verde, 0, 1.4 + i * 0.6, 0));
      g.scale.setScalar(s * 1.3);
    } else if (tipo === 'pantano') {
      if (rnd() < 0.5) {
        for (var j = 0; j < 6; j++) { var j2 = malha(new T.CylinderGeometry(0.02, 0.03, 0.8 + rnd() * 0.6, 4), M('#6a7a4a'), (rnd() - 0.5) * 0.5, 0.4, (rnd() - 0.5) * 0.5); j2.rotation.z = (rnd() - 0.5) * 0.4; g.add(j2); }
      } else {
        var tronco = malha(new T.CylinderGeometry(0.1, 0.22, 2.2, 5), M('#3a3226'), 0, 1.1, 0); tronco.rotation.z = (rnd() - 0.5) * 0.3; g.add(tronco);
        for (var r = 0; r < 3; r++) { var gal = malha(new T.CylinderGeometry(0.03, 0.06, 0.9, 4), M('#3a3226'), 0.25, 1.5 + r * 0.25, 0); gal.rotation.z = -0.9 + r * 0.6; gal.rotation.y = r * 2; g.add(gal); }
      }
      g.scale.setScalar(s);
    } else if (tipo === 'ruinas') {
      var pedra = M(['#9a9078', '#8a8068', '#a8a088'][Math.floor(rnd() * 3)]);
      if (rnd() < 0.55) {
        var alt = 0.8 + rnd() * 2.2;
        g.add(malha(new T.CylinderGeometry(0.28, 0.32, alt, 8), pedra, 0, alt / 2, 0));
        g.add(malha(new T.BoxGeometry(0.75, 0.18, 0.75), pedra, 0, 0.09, 0));
        if (alt > 2.2) g.add(malha(new T.BoxGeometry(0.7, 0.16, 0.7), pedra, 0, alt + 0.08, 0));
      } else {
        var bl = malha(new T.BoxGeometry(0.8, 0.45, 0.5), pedra, 0, 0.22, 0); bl.rotation.y = rnd(); g.add(bl);
      }
      g.scale.setScalar(s);
    } else if (tipo === 'cristais') {
      if (rnd() < 0.4) { var pil = malha(new T.BoxGeometry(0.6, 3 + rnd() * 2, 0.6), M('#4a3e5a'), 0, 2, 0); g.add(pil); }
      else for (var c = 0; c < 3; c++) {
        var cr = malha(new T.OctahedronGeometry(0.25, 0), M('#b080ff', { brilho: '#8040ff', forca: 0.9, rug: 0.2 }), (rnd() - 0.5) * 0.5, 0.35, (rnd() - 0.5) * 0.5);
        cr.scale.y = 2 + rnd() * 1.5; cr.rotation.z = (rnd() - 0.5) * 0.6; g.add(cr);
      }
      g.scale.setScalar(s);
    } else if (tipo === 'deserto') {
      if (rnd() < 0.4) {
        var cac = M('#5a8a4a');
        g.add(malha(new T.CylinderGeometry(0.14, 0.16, 1.4, 7), cac, 0, 0.7, 0));
        var b1 = malha(new T.CylinderGeometry(0.09, 0.09, 0.5, 6), cac, 0.25, 0.9, 0); b1.rotation.z = -0.3; g.add(b1);
      } else {
        var duna = malha(new T.SphereGeometry(1.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M('#d0a868', { rug: 1 }), 0, 0, 0); duna.scale.set(1.6, 0.35, 1); duna.castShadow = false; duna.receiveShadow = true; g.add(duna);
      }
      g.scale.setScalar(s);
    } else if (tipo === 'rochas') {
      var ro = malha(new T.DodecahedronGeometry(0.6, 0), M(['#6a7480', '#5a6470', '#7a8490'][Math.floor(rnd() * 3)]), 0, 0.35, 0);
      ro.scale.set(1 + rnd(), 0.6 + rnd() * 0.8, 1); g.add(ro);
      if (!frente && rnd() < 0.3) { var mt = malha(new T.ConeGeometry(2, 4 + rnd() * 3, 6), M('#4a5868'), 0, 2.5, 0); g.add(mt); }
      g.scale.setScalar(s);
    } else if (tipo === 'lava') {
      var rl = malha(new T.DodecahedronGeometry(0.55, 0), M('#2a1a16'), 0, 0.3, 0); rl.scale.set(1 + rnd(), 0.7 + rnd(), 1); g.add(rl);
      if (rnd() < 0.4) g.add(malha(new T.OctahedronGeometry(0.12, 0), M('#ff7a2a', { brilho: '#ff5a1a', forca: 1.5 }), 0.3, 0.55, 0.2, false));
      g.scale.setScalar(s);
    } else {   // tochas (arena escura dos chefes)
      if (rnd() < 0.35) {
        g.add(malha(new T.CylinderGeometry(0.06, 0.08, 1.6, 6), M('#4a3626'), 0, 0.8, 0));
        g.add(malha(new T.ConeGeometry(0.12, 0.3, 6), M('#ffb040', { brilho: '#ff8a1a', forca: 2 }), 0, 1.75, 0, false));
      } else { var pd = malha(new T.BoxGeometry(0.7, 1.2 + rnd(), 0.7), M('#3a3430'), 0, 0.6, 0); g.add(pd); }
      g.scale.setScalar(s);
    }
    return g;
  }

  // ---------------- Palco ----------------
  function criarPalco() {
    var cel = celular();
    var renderer = new T.WebGLRenderer({ antialias: !cel, alpha: false, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cel ? 1.5 : 2));
    renderer.shadowMap.enabled = !cel;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    var cena = new T.Scene();
    var camera = new T.PerspectiveCamera(34, 2, 0.1, 80);
    var hemi = new T.HemisphereLight('#ffffff', '#443322', 0.75);
    cena.add(hemi);
    var sol = new T.DirectionalLight('#ffffff', 1.15);
    sol.position.set(-4, 8, 6);
    sol.castShadow = true;
    sol.shadow.mapSize.set(1024, 1024);
    sol.shadow.camera.left = -7; sol.shadow.camera.right = 7; sol.shadow.camera.top = 6; sol.shadow.camera.bottom = -3;
    sol.shadow.bias = -0.0015;
    cena.add(sol);
    var contra = new T.DirectionalLight('#9ab8ff', 0.45);
    contra.position.set(3, 4, -6);
    cena.add(contra);
    var tela = document.createElement('div');
    tela.className = 'cena3d-tela';
    tela.appendChild(renderer.domElement);
    var numeros = document.createElement('div');
    numeros.className = 'cena3d-numeros';
    tela.appendChild(numeros);
    return {
      renderer: renderer, cena: cena, camera: camera, sol: sol, hemi: hemi, contra: contra, tela: tela, numeros: numeros, cel: cel,
      tweens: [], efeitos: [], tremor: 0, rodando: false, ultimo: 0, relogio: 0,
      cenario: null, nomeCenario: null, heroi: null, chaveHeroi: null, monstro: null, idMonstro: null, luta: null,
      camAlvo: { dist: 9, alt: 2.2, olhar: 1 }, cam: { dist: 9, alt: 2.2, olhar: 1 },
      andando: false, velocidade: 1,
    };
  }

  // Põe o palco dentro do lugar #cena3d da tela (a tela é redesenhada inteira várias vezes; o palco é o mesmo).
  function encaixar(desc) {
    pedido = desc || null;
    if (!desc || !ligado()) { pausar(); return; }
    var lugar = document.getElementById('cena3d');
    if (!lugar) { pausar(); return; }
    if (!T) {
      lugar.classList.add('carregando');
      carregar().then(function (ok) {
        if (!ok) { falhou = true; voltar2d(); return; }
        T = window.THREE;
        encaixar(pedido);
      });
      return;
    }
    lugar.classList.remove('carregando');
    try {
      if (!palco) palco = criarPalco();
      if (palco.tela.parentNode !== lugar) lugar.appendChild(palco.tela);
      atualizar(desc);
      tamanho();
      if (!palco.rodando) { palco.rodando = true; palco.ultimo = performance.now(); requestAnimationFrame(quadro); }
    } catch (e) {
      falhou = true;
      if (window.console) console.warn('batalha3d:', e);
      voltar2d();
    }
  }

  // Sem 3D: tira o palco e mostra de novo as imagens dos lutadores.
  function voltar2d() {
    var l = document.getElementById('cena3d'); if (l) l.remove();
    document.querySelectorAll('.arena.com-3d').forEach(function (a) { a.classList.remove('com-3d'); });
  }

  function pausar() { if (palco) palco.rodando = false; }

  function tamanho() {
    var el = palco.tela.parentNode;
    if (!el) return;
    var w = el.clientWidth || 600, h = el.clientHeight || 260;
    if (palco.w === w && palco.h === h) return;
    palco.w = w; palco.h = h;
    palco.renderer.setSize(w, h, false);
    palco.renderer.domElement.style.width = '100%';
    palco.renderer.domElement.style.height = '100%';
    palco.camera.aspect = w / h;
    palco.camera.updateProjectionMatrix();
  }

  function atualizar(d) {
    var P = palco;
    P.velocidade = d.rapido ? 2 : 1;
    // cenário
    var nome = BIOMAS[d.area] ? d.area : 'escuro';
    if (P.nomeCenario !== nome) {
      if (P.cenario) { P.cena.remove(P.cenario.grupo); descartar(P.cenario.grupo); }
      P.cenario = montarCenario(nome);
      P.cena.add(P.cenario.grupo);
      P.nomeCenario = nome;
      var b = P.cenario.bioma;
      P.cena.background = new T.Color(b.ceu);
      P.cena.fog = new T.Fog(b.neblina, 10, 26);
      P.sol.color.set(b.luz);
      P.hemi.color.set(b.ceu);
      P.hemi.groundColor.set(b.chao2);
    }
    // herói
    var chave = d.raca + '|' + d.classe + '|' + d.sexo;
    if (P.chaveHeroi !== chave) {
      if (P.heroi) { P.cena.remove(P.heroi.raiz); descartar(P.heroi.raiz); }
      P.heroi = montarHeroi(d.raca, d.classe, d.sexo);
      P.heroi.raiz.position.set(-1.7, 0, 0.3);
      P.heroi.lado = 1;
      P.heroi.casa = new T.Vector3(-1.7, 0, 0.3);
      P.cena.add(P.heroi.raiz);
      P.chaveHeroi = chave;
    }
    // monstro
    var idM = d.monstro || null;
    var novaLuta = d.luta && d.luta !== P.luta;
    if (idM !== P.idMonstro || (novaLuta && P.monstro && P.monstro.morto)) {
      if (P.monstro) sumir(P.monstro);
      P.monstro = null;
      if (idM) {
        var m = modeloDoMonstro(idM, d.chefe);
        m.raiz.rotation.y = Math.PI;
        var x = 1.5 + m.largura * 0.6;
        m.casa = new T.Vector3(x, 0, 0.3);
        m.raiz.position.copy(m.casa);
        m.lado = -1;
        P.cena.add(m.raiz);
        surgir(m);
        P.monstro = m;
      }
      P.idMonstro = idM;
    }
    if (novaLuta) {
      P.luta = d.luta;
      reviver(P.heroi);
    } else if (!d.luta) P.luta = null;
    if (d.fase === 'buscando' && P.heroi.morto) reviver(P.heroi);
    P.andando = d.fase === 'buscando';
    // câmera: abre mais para monstro grande
    var alt = P.monstro ? P.monstro.altura : 1.8;
    P.camAlvo.dist = Math.max(6.4, 4.3 + alt * 1.5);
    P.camAlvo.alt = 1.3 + alt * 0.42;
    P.camAlvo.olhar = Math.min(alt * 0.45 + 0.4, 1.9);
  }

  function descartar(obj) {
    obj.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { m.dispose(); });
    });
  }

  // ---------------- Animação ----------------
  function tween(dur, fn, fim, atraso) {
    palco.tweens.push({ t: -(atraso || 0), dur: dur, fn: fn, fim: fim });
  }
  function opacidade(b, k) {
    b.M.lista.forEach(function (m) { m.transparent = k < 1 || m.userData.opacidade < 1; m.opacity = m.userData.opacidade * k; });
    if (b.aura) b.aura.material.opacity = 0.45 * k;
  }
  function surgir(b) {
    opacidade(b, 0);
    b.raiz.position.y = -0.4;
    tween(600, function (k) { opacidade(b, k); b.raiz.position.y = -0.4 * (1 - suave(k)); });
  }
  function sumir(b) {
    var P = palco;
    tween(450, function (k) { opacidade(b, 1 - k); }, function () { P.cena.remove(b.raiz); descartar(b.raiz); });
  }
  function reviver(b) {
    if (!b) return;
    b.morto = false;
    b.raiz.rotation.z = 0;
    b.raiz.position.copy(b.casa);
    opacidade(b, 1);
  }
  function piscar(b, cor) {
    b.M.lista.forEach(function (m) { m.emissive.set(cor || '#ffffff'); m.emissiveIntensity = 0.85; });
    tween(180, function (k) {
      b.M.lista.forEach(function (m) {
        m.emissive.copy(m.userData.emissivo).lerp(new T.Color(cor || '#ffffff'), 1 - k);
        m.emissiveIntensity = m.userData.intensidade + (0.85 - m.userData.intensidade) * (1 - k);
      });
    });
  }
  function dur(ms) { return ms / palco.velocidade; }

  // Ataque: chega perto, golpeia e volta. `aoAcertar` roda no meio (é quando sai o número e o outro pisca).
  function atacar(atk, alvo, aoAcertar, forte) {
    if (!atk || atk.morto) { if (aoAcertar) aoAcertar(); return; }
    var magico = atk.magico || (atk.classe === 'arqueiro') || (atk.tipo === 'alado' && atk.fogo);
    var D0 = dur(forte ? 560 : 460);
    if (magico) {
      // conjura no lugar e lança um projétil
      tween(D0, function (k) {
        var s = Math.sin(k * Math.PI);
        if (atk.bD && atk.classe !== 'arqueiro') atk.bD.rotation.z = atk.base.bD + s * 2.2;
        if (atk.classe === 'arqueiro' && atk.bD) atk.bD.rotation.z = atk.base.bD + s * 1.3;
        if (atk.cabeca && atk.tipo === 'alado') atk.cabeca.rotation.z = s * 0.4;
        atk.raiz.position.x = atk.casa.x - atk.lado * s * 0.15;
      });
      tween(dur(280), null, function () { projetil(atk, alvo, aoAcertar, forte); }, D0 * 0.4);
      return;
    }
    var alcance = Math.max(0.4, Math.abs((alvo ? alvo.casa.x : 0) - atk.casa.x) - (alvo ? alvo.largura : 0.5) - atk.largura - 0.15);
    var acertou = false;
    tween(D0, function (k) {
      var ida = k < 0.45 ? suave(k / 0.45) : 1 - suave((k - 0.45) / 0.55);
      atk.raiz.position.x = atk.casa.x + atk.lado * ida * alcance;
      atk.raiz.position.y = Math.sin(Math.min(1, k / 0.45) * Math.PI) * 0.15 * (k < 0.45 ? 1 : 0);
      // golpe do braço / mordida / bote
      var golpe = k < 0.3 ? -suave(k / 0.3) : k < 0.55 ? -1 + 2.2 * suave((k - 0.3) / 0.25) : 1.2 * (1 - suave((k - 0.55) / 0.45));
      if (atk.bD && atk.tipo === 'humanoide') { atk.bD.rotation.z = atk.base.bD + (golpe < 0 ? -golpe * 2.6 : 2.6 - golpe * 2.2); }
      if (atk.tipo === 'quad' || atk.tipo === 'alado') atk.cabeca.rotation.z = golpe * -0.35;
      if (atk.tipo === 'serpente') (atk.pescocos || []).forEach(function (p) { p.rotation.z = -golpe * 0.5; });
      if (atk.tipo === 'aranha' && atk.ferrao) atk.ferrao.rotation.z = golpe * 0.5;
      if (atk.tipo === 'sapo' && atk.lingua) { var lk = Math.max(0, Math.sin(Math.min(1, Math.max(0, (k - 0.25) / 0.5)) * Math.PI)); atk.lingua.visible = lk > 0.01; atk.lingua.scale.y = lk * 1.6; atk.lingua.position.x = 0.3 + lk * 0.8; }
      if (atk.tipo === 'espectro' && atk.bD) { atk.bD.rotation.z = -golpe * 1.2; atk.bE.rotation.z = -golpe * 1.2; }
      if (!acertou && k >= 0.5) { acertou = true; if (aoAcertar) aoAcertar(); }
    }, function () { atk.raiz.position.copy(atk.casa); if (atk.lingua) atk.lingua.visible = false; if (atk.bD && atk.base) atk.bD.rotation.z = atk.base.bD; if (!acertou && aoAcertar) aoAcertar(); });
  }

  function projetil(atk, alvo, aoAcertar, forte) {
    var P = palco;
    var cor = atk.classe === 'arqueiro' ? '#e8d8b0' : atk.fogo || (atk.M && atk.tipo === 'alado') ? '#ff8a2a' : corProjetil(atk);
    var geo = atk.classe === 'arqueiro' ? new T.CylinderGeometry(0.015, 0.015, 0.6, 4) : new T.IcosahedronGeometry(forte ? 0.22 : 0.15, 0);
    var bola = new T.Mesh(geo, new T.MeshBasicMaterial({ color: cor }));
    if (atk.classe === 'arqueiro') bola.rotation.z = Math.PI / 2;
    var brilho = new T.Mesh(new T.SphereGeometry(forte ? 0.45 : 0.3, 10, 8), new T.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0.35, depthWrite: false, blending: T.AdditiveBlending }));
    if (atk.classe !== 'arqueiro') bola.add(brilho);
    var de = new T.Vector3();
    if (atk.ponta) atk.ponta.getWorldPosition(de); else de.set(atk.casa.x + atk.lado * 0.5, atk.altura * 0.7, atk.casa.z);
    var para = new T.Vector3(alvo ? alvo.casa.x : 0, alvo ? alvo.altura * 0.5 : 1, alvo ? alvo.casa.z : 0);
    bola.position.copy(de);
    P.cena.add(bola);
    tween(dur(300), function (k) {
      bola.position.lerpVectors(de, para, k);
      bola.position.y += Math.sin(k * Math.PI) * 0.35;
      bola.rotation.x += 0.3;
    }, function () {
      P.cena.remove(bola); geo.dispose(); bola.material.dispose(); brilho.geometry.dispose(); brilho.material.dispose();
      explosao(para, cor, forte);
      if (aoAcertar) aoAcertar();
    });
  }
  function corProjetil(atk) {
    var c = '#7ad0ff';
    atk.M.lista.forEach(function (m) { if (m.userData.intensidade > 1 && m.userData.emissivo.getHex()) c = '#' + m.userData.emissivo.getHexString(); });
    return c;
  }

  function explosao(onde, cor, forte) {
    var P = palco, n = forte ? 14 : 8, pedacos = [];
    for (var i = 0; i < n; i++) {
      var p = new T.Mesh(new T.OctahedronGeometry(0.06, 0), new T.MeshBasicMaterial({ color: cor, transparent: true }));
      p.position.copy(onde);
      p.userData.v = new T.Vector3((Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 3);
      P.cena.add(p); pedacos.push(p);
    }
    tween(450, function (k) {
      pedacos.forEach(function (p) {
        p.position.addScaledVector(p.userData.v, 0.016);
        p.userData.v.y -= 0.12;
        p.material.opacity = 1 - k;
      });
    }, function () { pedacos.forEach(function (p) { P.cena.remove(p); p.geometry.dispose(); p.material.dispose(); }); });
  }

  function apanhar(b, dano, critico) {
    if (!b) return;
    piscar(b, critico ? '#ffe070' : '#ffffff');
    var empurra = critico ? 0.45 : 0.22;
    tween(dur(260), function (k) {
      var s = Math.sin(k * Math.PI);
      b.raiz.position.x = b.casa.x - b.lado * s * empurra;
      b.corpo.rotation.z = b.lado * s * 0.18;
    }, function () { b.corpo.rotation.z = 0; if (!b.morto) b.raiz.position.x = b.casa.x; });
    if (critico) palco.tremor = 0.18;
  }

  function desviar(b) {
    if (!b) return;
    tween(dur(320), function (k) {
      var s = Math.sin(k * Math.PI);
      b.raiz.position.z = b.casa.z - s * 0.5;
      b.raiz.position.x = b.casa.x - b.lado * s * 0.15;
    }, function () { b.raiz.position.copy(b.casa); });
  }

  function brilhoCura(b) {
    var P = palco, pedacos = [];
    for (var i = 0; i < 12; i++) {
      var p = new T.Mesh(new T.OctahedronGeometry(0.05, 0), new T.MeshBasicMaterial({ color: '#7dff8a', transparent: true }));
      var a = Math.random() * Math.PI * 2, r = 0.4 + Math.random() * 0.2;
      p.position.set(b.casa.x + Math.cos(a) * r, Math.random() * 0.5, b.casa.z + Math.sin(a) * r);
      p.userData.s = 1 + Math.random();
      P.cena.add(p); pedacos.push(p);
    }
    piscar(b, '#5aff7a');
    tween(900, function (k) {
      pedacos.forEach(function (p) { p.position.y += 0.025 * p.userData.s; p.material.opacity = 1 - k; p.rotation.y += 0.1; });
    }, function () { pedacos.forEach(function (p) { P.cena.remove(p); p.geometry.dispose(); p.material.dispose(); }); });
  }

  function estrelas(b) {
    var P = palco, g = new T.Group(), alt = b.altura + 0.15;
    for (var i = 0; i < 3; i++) {
      var e = new T.Mesh(new T.OctahedronGeometry(0.07, 0), new T.MeshBasicMaterial({ color: '#ffe14a' }));
      e.position.set(Math.cos(i * 2.1) * 0.3, 0, Math.sin(i * 2.1) * 0.3);
      g.add(e);
    }
    g.position.set(b.casa.x, alt, b.casa.z);
    P.cena.add(g);
    tween(1100, function (k) { g.rotation.y = k * 9; }, function () { P.cena.remove(g); g.children.forEach(function (e) { e.geometry.dispose(); e.material.dispose(); }); });
  }

  function cair(b) {
    if (!b || b.morto) return;
    b.morto = true;
    var x0 = b.raiz.position.x;
    tween(dur(700), function (k) {
      var s = suave(k);
      b.raiz.rotation.z = b.lado * s * 1.45;
      b.raiz.position.x = x0 - b.lado * s * 0.5;
      b.raiz.position.y = -s * 0.1 * (b.voa ? 3 : 1);
    }, function () {
      if (b !== palco.heroi) tween(700, function (k) { opacidade(b, 1 - k * 0.85); }, null, 300);
    });
  }

  function fugir(b) {
    if (!b) return;
    tween(dur(700), function (k) { b.raiz.position.x = b.casa.x - k * 5; opacidade(b, 1 - k); }, function () { b.raiz.position.copy(b.casa); tween(400, function (k) { opacidade(b, k); }); });
  }

  // Números que sobem (dano, crítico, cura, "Errou")
  function numero(b, texto, classe) {
    if (!b || !palco.w) return;
    var v = new T.Vector3(b.casa.x, b.altura + 0.25, b.casa.z).project(palco.camera);
    var el = document.createElement('span');
    el.className = 'cena3d-num ' + (classe || '');
    el.textContent = texto;
    el.style.left = ((v.x + 1) / 2 * 100) + '%';
    el.style.top = Math.max(12, (1 - v.y) / 2 * 100) + '%';
    palco.numeros.appendChild(el);
    setTimeout(function () { el.remove(); }, 1100);
  }
  function fmt(n) { return Number(n || 0).toLocaleString('pt-BR'); }

  // Um evento do turno, igual ao que o app.js escreve no registro.
  function evento(ev) {
    if (!palco || !palco.rodando || !ev) return;
    var H = palco.heroi, Mo = palco.monstro;
    if (!H) return;
    if (ev.pocao) { brilhoCura(H); numero(H, '+' + fmt(ev.cura), 'cura'); return; }
    if (ev.queimou) { apanhar(Mo, ev.queimou); numero(Mo, '-' + fmt(ev.queimou), 'fogo'); }
    if (ev.dot) { apanhar(Mo, ev.dano); numero(Mo, '-' + fmt(ev.dano), 'veneno'); return; }
    if (ev.habilidade) {
      atacar(H, Mo, function () {
        if (!ev.acerto) { desviar(Mo); numero(Mo, 'Errou', 'errou'); return; }
        apanhar(Mo, ev.dano, true);
        numero(Mo, '-' + fmt(ev.dano), 'critico');
        if (ev.atordoou) estrelas(Mo);
        if (ev.curou) { brilhoCura(H); numero(H, '+' + fmt(ev.curou), 'cura'); }
      }, true);
      return;
    }
    if (ev.cego || ev.atordoado || (ev.ator === 'monstro' && ev.silenciado)) { if (ev.atordoado) estrelas(Mo); numero(Mo, ev.atordoado ? 'Atordoado' : ev.cego ? 'Cego' : 'Silêncio', 'errou'); return; }
    if (ev.sombra || (ev.ator === 'monstro' && ev.invulneravel)) { atacar(Mo, H, function () { numero(H, 'Imune', 'errou'); }); return; }
    if (ev.ator === 'jogador') {
      atacar(H, Mo, function () {
        if (!ev.acerto) { desviar(Mo); numero(Mo, 'Errou', 'errou'); return; }
        apanhar(Mo, ev.dano, ev.critico);
        numero(Mo, '-' + fmt(ev.dano), ev.critico ? 'critico' : 'dano');
        if (ev.vampiro) numero(H, '+' + fmt(ev.vampiro), 'cura');
      }, ev.critico);
      return;
    }
    atacar(Mo, H, function () {
      if (!ev.acerto) { desviar(H); numero(H, 'Esquivou', 'errou'); return; }
      apanhar(H, ev.dano, false);
      numero(H, '-' + fmt(ev.dano), 'recebido');
      if (ev.veneno) numero(H, '-' + fmt(ev.veneno), 'veneno');
      if (ev.bolso || ev.milagre) brilhoCura(H);
    });
  }

  // Fim da luta: 'vitoria', 'derrota', 'fuga' (ou 'tempo' no Chefe Mundial).
  function fim(resultado) {
    if (!palco || !palco.rodando) return;
    var atraso = dur(500);
    setTimeout(function () {
      if (!palco) return;
      if (resultado === 'vitoria') { cair(palco.monstro); comemorar(palco.heroi); }
      else if (resultado === 'derrota') cair(palco.heroi);
      else if (resultado === 'fuga') fugir(palco.heroi);
    }, atraso);
  }
  function comemorar(b) {
    if (!b || !b.bD) return;
    tween(900, function (k) { var s = Math.sin(k * Math.PI); b.bD.rotation.z = b.base.bD + s * 2.8; b.raiz.position.y = Math.abs(Math.sin(k * Math.PI * 2)) * 0.2; }, function () { b.bD.rotation.z = b.base.bD; b.raiz.position.y = 0; }, 700);
  }

  // Parado: respira, balança, bate asa. Andando: pernas e braços e o cenário corre.
  function ocioso(b, t, andando) {
    if (!b || b.morto) return;
    var r = Math.sin(t * 2.2);
    if (b.tronco && b.tipo === 'humanoide') b.tronco.scale.y = 1 + r * 0.012;
    if (andando && b.pernas.length) {
      var a = Math.sin(t * 9);
      b.pernas.forEach(function (p, i) { p.rotation.z = (i % 2 ? a : -a) * 0.6; });
      if (b.bD && b.tipo === 'humanoide') { b.bD.rotation.z = b.base.bD - a * 0.4; if (!b.base.bE) b.bE.rotation.z = a * 0.4; }
      b.corpo.position.y = Math.abs(Math.cos(t * 9)) * 0.06;
    } else {
      b.pernas.forEach(function (p, i) { p.rotation.z *= 0.85; if (b.tipo === 'aranha') p.rotation.x = Math.sin(t * 3 + i) * 0.04; });
      b.corpo.position.y = 0;
      if (b.tipo === 'humanoide' && b.bE && !b.base.bE) b.bE.rotation.z = Math.sin(t * 1.6) * 0.05;
    }
    if (b.voa) b.corpo.position.y = 0.12 + Math.sin(t * 2.4) * 0.12;
    if (b.asas) b.asas.forEach(function (a) { a.piv.rotation.x = a.lado * Math.sin(t * (b.voa ? 7 : 2.2)) * (b.voa ? 0.55 : 0.15); });
    if (b.cauda) b.cauda.rotation.y = Math.sin(t * 1.3) * 0.3;
    if (b.tipo === 'serpente') (b.pescocos || []).forEach(function (p, i) { p.rotation.x = Math.sin(t * 1.8 + i) * 0.12; });
    if (b.tipo === 'espectro') { b.corpo.rotation.y = Math.sin(t * 0.9) * 0.15; if (b.luz) b.luz.intensity = 1.2 + Math.sin(t * 13) * 0.25 + Math.sin(t * 7) * 0.2; }
    if (b.aura) { b.aura.rotation.z = t * 0.5; b.aura.scale.setScalar(1 + Math.sin(t * 3) * 0.06); }
  }

  function quadro(agora) {
    var P = palco;
    if (!P || !P.rodando) return;
    if (!P.tela.isConnected) { P.rodando = false; return; }
    requestAnimationFrame(quadro);
    if (document.hidden) return;
    var dt = Math.min(64, agora - P.ultimo);
    if (P.cel && dt < 30) return;   // celular: até 30 quadros por segundo
    P.ultimo = agora;
    P.relogio += dt / 1000;
    tamanho();
    // animações em andamento
    var vivos = [], lista = P.tweens;
    P.tweens = [];   // os que nascerem agora entram na próxima volta
    lista.forEach(function (tw) {
      tw.t += dt;
      if (tw.t < 0) { vivos.push(tw); return; }
      var k = limitar(tw.t / tw.dur);
      if (tw.fn) tw.fn(k);
      if (k < 1) vivos.push(tw); else if (tw.fim) tw.fim();
    });
    P.tweens = vivos.concat(P.tweens);
    var t = P.relogio;
    ocioso(P.heroi, t, P.andando);
    ocioso(P.monstro, t + 1.3, false);
    if (P.cenario) {
      if (P.andando) {
        P.cenario.movel.position.x -= dt * 0.0012;
        if (P.cenario.movel.position.x < -6) P.cenario.movel.position.x += 12;
      }
      if (P.cenario.brasas) {
        var pos = P.cenario.brasas.geometry.attributes.position;
        for (var i = 0; i < pos.count; i++) { var y = pos.getY(i) + dt * 0.0006; pos.setY(i, y > 5 ? 0 : y); }
        pos.needsUpdate = true;
      }
    }
    // câmera vai devagar até o enquadramento certo, com tremor no crítico
    ['dist', 'alt', 'olhar'].forEach(function (k) { P.cam[k] += (P.camAlvo[k] - P.cam[k]) * 0.06; });
    var tx = (P.tremor > 0 ? (Math.random() - 0.5) * P.tremor : 0), ty = (P.tremor > 0 ? (Math.random() - 0.5) * P.tremor : 0);
    P.tremor = Math.max(0, P.tremor - dt * 0.0006);
    var cx = P.monstro ? (P.monstro.casa.x - 1.7) / 2 : 0;
    P.camera.position.set(cx + Math.sin(t * 0.15) * 0.25 + tx, P.cam.alt + ty, P.cam.dist);
    P.camera.lookAt(cx, P.cam.olhar, 0);
    P.renderer.render(P.cena, P.camera);
  }

  return { ligado: ligado, preferencia: preferencia, ligar: ligar, encaixar: encaixar, evento: evento, fim: fim, pausar: pausar };
})();
