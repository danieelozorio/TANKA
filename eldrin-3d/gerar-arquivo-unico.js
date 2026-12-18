// Junta index.html + estilo.css + three.min.js + jogo.js num arquivo só (para abrir sem servidor).
// Uso: node eldrin-3d/gerar-arquivo-unico.js [saida.html]
const fs = require('fs'), path = require('path');
const d = __dirname, ler = (f) => fs.readFileSync(path.join(d, f), 'utf8');
const saida = process.argv[2] || path.join(d, 'eldrin-3d-arquivo-unico.html');
let html = ler('index.html');
function troca(alvo, novo) {
  const i = html.indexOf(alvo);
  if (i < 0) throw new Error('não achei ' + alvo);
  html = html.slice(0, i) + novo + html.slice(i + alvo.length);
}
const js = (f) => '<script>\n' + ler(f).replace(/<\/script/gi, '<\\/script') + '\n</script>';
troca('<link rel="stylesheet" href="estilo.css">', '<style>\n' + ler('estilo.css') + '</style>');
troca('<script src="three.min.js"></script>', js('three.min.js'));
troca('<script src="jogo.js"></script>', js('jogo.js'));
fs.writeFileSync(saida, html);
console.log('gerado:', saida, Math.round(html.length / 1024) + ' KB');
