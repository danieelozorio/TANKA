// Gera dados/balanceamento.json com os números que estão escritos no js/dados.js (Daniel, 10/12/2026).
// Uso: node ferramentas/gerar_balanceamento.js            (só cria se o arquivo ainda não existir)
//      node ferramentas/gerar_balanceamento.js --refazer  (apaga o que o painel salvou e volta aos números do dados.js)
const fs = require('fs'), path = require('path'), vm = require('vm');
const raiz = path.resolve(__dirname, '..'), destino = path.join(raiz, 'dados', 'balanceamento.json');

function numerosDoCodigo() {
  const ctx = { console, Math, Date, Tanka: { balanceamento: {} } };   // {} = sem arquivo: só os números do código
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(raiz, 'js', 'dados.js'), 'utf8'), ctx);
  const D = ctx.Tanka.dados, Mo = D.MONSTRO, chefeVel = D.chefe.velocidade;
  const qual = {}; D.DROPS_CACADA.qualidade.forEach((q) => { qual[q.raridade] = q.chance; });
  return {
    versao: 1,
    geral: {
      velocidadeMonstroPct: Mo.velocidadeHeroi.map((v) => Math.round(v * 100)),
      velocidadeChefePct: Math.round(Mo.velocidadeHeroi[2] * chefeVel * 100),
      qualidadeDrop: { comum: qual.comum, rara: qual.rara, epica: qual.epica, lendaria: qual.lendaria },
    },
    biomas: D.areas.map((a) => ({
      id: a.id, nome: a.nome, nivelMin: a.nivelMin,
      monstros: a.monstros.map((m, i) => {
        const x = D.monstros[m.id], dc = D.DROPS_CACADA.monstros[i];
        return { id: m.id, nome: m.nome, velocidadePct: null, ataque: x.ataqueCacada, ataqueMasmorra: x.ataque, ouro: [x.ouroMin, x.ouroMax],
          chance: { arma: dc.arma, armadura: dc.armadura, pergaminho: dc.pergaminho, material: D.CRAFT.dropMaterial[i] }, dropsCertos: [] };
      }).concat([(() => {
        const x = D.monstros[a.chefe.id];
        return { id: a.chefe.id, nome: a.chefe.nome, chefe: true, velocidadePct: null, ataque: x.ataqueCacada, ataqueMasmorra: x.ataque,
          ouro: [x.ouroMin, x.ouroMax], chance: { material: D.CRAFT.dropChefe }, dropsCertos: [] };
      })()]),
    })),
  };
}
// JSON legível: listas curtas de números numa linha só (ex.: "ataque": [7, 12]).
function formatar(obj) {
  return JSON.stringify(obj, null, 2).replace(/\[\s+([-\d.,\s]+?)\s+\]/g, (t, dentro) => '[' + dentro.split(/,\s*/).join(', ') + ']') + '\n';
}
module.exports = { numerosDoCodigo, formatar, destino };
if (require.main === module) {
  if (fs.existsSync(destino) && !process.argv.includes('--refazer')) { console.log('Já existe:', path.relative(raiz, destino), '(use --refazer para voltar aos números do código)'); process.exit(0); }
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, formatar(numerosDoCodigo()));
  console.log('Gerado:', path.relative(raiz, destino));
}
