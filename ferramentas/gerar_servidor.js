// Empacota as regras do jogo para as Edge Functions do Supabase (Deno): junta dados.js, historia.js, regras.js e
// servidor-cacada.js e servidor-acoes.js num módulo só (supabase/functions/_shared/tanka.js) que exporta o objeto Tanka.
// Rodar depois de mudar qualquer um desses arquivos: node ferramentas/gerar_servidor.js
// (o envio automático pelo GitHub roda isto antes de publicar; o teste de regras confere se está em dia).
const fs = require('fs'), path = require('path');
const raiz = path.resolve(__dirname, '..');
const ARQUIVOS = ['js/dados.js', 'js/historia.js', 'js/regras.js', 'js/servidor-cacada.js', 'js/servidor-acoes.js'];
function gerar() {
  // Painel de balanceamento (10/12/2026): os números de dados/balanceamento.json entram antes do dados.js (o servidor não tem XHR).
  const bal = path.join(raiz, 'dados', 'balanceamento.json');
  const balJs = fs.existsSync(bal) ? 'var Tanka = { balanceamento: ' + JSON.stringify(JSON.parse(fs.readFileSync(bal, 'utf8'))) + ' };\n' : '';
  return '// GERADO por ferramentas/gerar_servidor.js a partir de dados/balanceamento.json, ' + ARQUIVOS.join(', ') + '. Não edite aqui.\n'
    + balJs
    + ARQUIVOS.map((f) => '// ---- ' + f + ' ----\n' + fs.readFileSync(path.join(raiz, f), 'utf8')).join('\n')
    + '\nexport default Tanka;\n';
}
module.exports = { gerar, destino: path.join(raiz, 'supabase/functions/_shared/tanka.js') };
if (require.main === module) {
  fs.mkdirSync(path.dirname(module.exports.destino), { recursive: true });
  fs.writeFileSync(module.exports.destino, gerar());
  console.log('Gerado:', path.relative(raiz, module.exports.destino));
}
