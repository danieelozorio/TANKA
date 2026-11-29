// Lista dos arquivos do jogo para a atualização "só o que mudou" do app (Henri, 28/11/2026).
// Lê app-android/www (montado por ferramentas/montar_app.js) e grava o manifesto no formato do @capgo/capacitor-updater:
//   [{ file_name: 'js/app.js', file_hash: '<sha256 hex>', download_url: '...' }, ...]
// O app compara cada SHA-256 com o que já tem (arquivos de dentro do APK ou baixados antes) e só baixa os diferentes.
// Endereços: os arquivos que vêm do repositório saem do raw.githubusercontent.com no commit exato (nunca mudam depois);
// o index.html é gerado na montagem, então vai junto no release (URL_INDEX).
// Uso: COMMIT=<sha> URL_INDEX=<url do index.html> node ferramentas/manifesto_app.js saida.json
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const raiz = path.join(__dirname, '..'), www = path.join(raiz, 'app-android', 'www');
const commit = process.env.COMMIT, urlIndex = process.env.URL_INDEX;
const repo = process.env.REPO || 'danieelozorio/TANKA';
const saida = process.argv[2] || 'manifesto.json';
if (!commit || !urlIndex) throw new Error('manifesto_app: falta COMMIT ou URL_INDEX');

const arquivos = [];
(function anda(d) {
  fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const f = path.join(d, e.name);
    if (e.isDirectory()) return anda(f);
    const rel = path.relative(www, f).split(path.sep).join('/');
    const conteudo = fs.readFileSync(f);
    const hash = crypto.createHash('sha256').update(conteudo).digest('hex');
    let url;
    if (rel === 'index.html') url = urlIndex;
    else {
      // tem que ser o mesmo arquivo do repositório, byte a byte (senão o app recusa e baixa o pacote inteiro)
      const noRepo = path.join(raiz, rel);
      if (!fs.existsSync(noRepo) || !fs.readFileSync(noRepo).equals(conteudo)) throw new Error('manifesto_app: ' + rel + ' não é igual ao do repositório');
      url = 'https://raw.githubusercontent.com/' + repo + '/' + commit + '/' + rel.split('/').map(encodeURIComponent).join('/');
    }
    arquivos.push({ file_name: rel, file_hash: hash, download_url: url });
  });
})(www);
arquivos.sort((a, b) => (a.file_name < b.file_name ? -1 : 1));
fs.writeFileSync(saida, JSON.stringify(arquivos));
console.log('manifesto: ' + arquivos.length + ' arquivos → ' + saida);
