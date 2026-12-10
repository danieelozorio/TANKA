// Confere o dados/balanceamento.json antes de salvar (o painel usa na tela e o servidor do painel usa de novo ao gravar).
// validar(dados, { materiais: ['ferro', ...], monstros: ['lobo', ...] }) -> [{ caminho: 'biomas.0.monstros.1.ouro', msg }]
(function (raiz) {
  var RARIDADES = ['comum', 'rara', 'epica', 'lendaria'];
  function validar(d, ctx) {
    ctx = ctx || {};
    var erros = [];
    function erro(caminho, msg) { erros.push({ caminho: caminho, msg: msg }); }
    function numero(v) { return typeof v === 'number' && isFinite(v); }
    function faixa(caminho, v, min, max, inteiro) {
      if (!numero(v)) return erro(caminho, 'Precisa ser um número.');
      if (inteiro && v % 1) return erro(caminho, 'Use número inteiro.');
      if (v < min || v > max) erro(caminho, 'Entre ' + min + ' e ' + max + '.');
    }
    function minMax(caminho, v, max) {
      if (!Array.isArray(v) || v.length !== 2) return erro(caminho, 'Precisa de mínimo e máximo.');
      faixa(caminho + '.0', v[0], 0, max, true);
      faixa(caminho + '.1', v[1], 0, max, true);
      if (numero(v[0]) && numero(v[1]) && v[0] > v[1]) erro(caminho, 'O mínimo está maior que o máximo.');
    }
    if (!d || typeof d !== 'object') return [{ caminho: '', msg: 'Arquivo vazio ou quebrado.' }];
    var g = d.geral || {};
    if (!Array.isArray(g.velocidadeMonstroPct) || g.velocidadeMonstroPct.length !== 3) erro('geral.velocidadeMonstroPct', 'Precisa de 3 valores (1º, 2º e 3º monstro).');
    else g.velocidadeMonstroPct.forEach(function (v, i) { faixa('geral.velocidadeMonstroPct.' + i, v, 1, 500); });
    faixa('geral.velocidadeChefePct', g.velocidadeChefePct, 1, 500);
    var q = g.qualidadeDrop || {}, soma = 0;
    RARIDADES.forEach(function (r) { faixa('geral.qualidadeDrop.' + r, q[r], 0, 100); soma += numero(q[r]) ? q[r] : 0; });
    if (Math.abs(soma - 100) > 0.001) erro('geral.qualidadeDrop', 'As 4 qualidades precisam somar 100% (está ' + Math.round(soma * 100) / 100 + '%).');
    if (!Array.isArray(d.biomas) || !d.biomas.length) erro('biomas', 'Sem biomas.');
    var vistos = {};
    (d.biomas || []).forEach(function (b, bi) {
      (b.monstros || []).forEach(function (m, mi) {
        var c = 'biomas.' + bi + '.monstros.' + mi;
        if (!m || !m.id) return erro(c, 'Monstro sem id.');
        if (vistos[m.id]) erro(c, 'O monstro "' + m.id + '" aparece duas vezes.');
        vistos[m.id] = true;
        if (ctx.monstros && ctx.monstros.indexOf(m.id) < 0) erro(c, 'O jogo não tem o monstro "' + m.id + '".');
        if (m.velocidadePct !== null && m.velocidadePct !== undefined) faixa(c + '.velocidadePct', m.velocidadePct, 1, 500);
        minMax(c + '.ataque', m.ataque, 1000000);
        minMax(c + '.ataqueMasmorra', m.ataqueMasmorra, 1000000);
        minMax(c + '.ouro', m.ouro, 100000000);
        var ch = m.chance || {};
        (m.chefe ? ['material'] : ['arma', 'armadura', 'pergaminho', 'material']).forEach(function (k) { faixa(c + '.chance.' + k, ch[k], 0, 100); });
        if (!Array.isArray(m.dropsCertos)) erro(c + '.dropsCertos', 'Lista de drops certos quebrada.');
        else m.dropsCertos.forEach(function (x, xi) {
          var cx = c + '.dropsCertos.' + xi;
          if (!x || (x.tipo !== 'material' && x.tipo !== 'pergaminho')) return erro(cx, 'Tipo precisa ser material ou pergaminho.');
          if (x.tipo === 'material' && ctx.materiais && ctx.materiais.indexOf(x.id) < 0) erro(cx, 'Material desconhecido: ' + x.id + '.');
          if (x.tipo === 'pergaminho' && RARIDADES.indexOf(x.raridade) < 0) erro(cx, 'Raridade desconhecida: ' + x.raridade + '.');
          faixa(cx + '.qtd', x.qtd, 1, 99, true);
        });
      });
    });
    return erros;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = validar;
  else raiz.validarBalanceamento = validar;
})(this);
