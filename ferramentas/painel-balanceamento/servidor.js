// Painel de balanceamento do Eldrin (Daniel, 10/12/2026): abre no navegador do seu PC e edita dados/balanceamento.json.
// Uso (na pasta do projeto): node ferramentas/painel-balanceamento/servidor.js   →   http://localhost:8130
// Só aceita conexões do próprio PC. Sem npm: só o Node.
const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const { exec } = require('child_process');
const validar = require('./validar.js');
const { formatar, numerosDoCodigo } = require('../gerar_balanceamento.js');

const raiz = path.resolve(__dirname, '..', '..');
const ARQUIVO = path.join(raiz, 'dados', 'balanceamento.json');
const PORTA = Number(process.env.PORTA) || 8130;
const ESTATICOS = {
  '/': [path.join(__dirname, 'index.html'), 'text/html; charset=utf-8'],
  '/validar.js': [path.join(__dirname, 'validar.js'), 'text/javascript; charset=utf-8'],
  '/js/dados.js': [path.join(raiz, 'js', 'dados.js'), 'text/javascript; charset=utf-8'],   // a página calcula vida, velocidade final...
};

function hash(texto) { return crypto.createHash('sha1').update(texto).digest('hex').slice(0, 16); }
function lerArquivo() {
  if (!fs.existsSync(ARQUIVO)) fs.mkdirSync(path.dirname(ARQUIVO), { recursive: true }), fs.writeFileSync(ARQUIVO, formatar(numerosDoCodigo()));
  return fs.readFileSync(ARQUIVO, 'utf8');
}
// Lista de monstros e materiais que existem no jogo (lida do dados.js a cada gravação).
function contexto() {
  const ctx = { console, Math, Date, Tanka: { balanceamento: {} } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(raiz, 'js', 'dados.js'), 'utf8'), ctx);
  const D = ctx.Tanka.dados;
  return { materiais: Object.keys(D.CRAFT.materiais), monstros: Object.keys(D.monstros) };
}
function responder(res, status, corpo, tipo) {
  res.writeHead(status, { 'Content-Type': tipo || 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(typeof corpo === 'string' || Buffer.isBuffer(corpo) ? corpo : JSON.stringify(corpo));
}
// Só o próprio PC (e nada de outro site falando com o painel pelo seu navegador).
function localOk(req) {
  const host = String(req.headers.host || '').replace(/:\d+$/, '');
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

const servidor = http.createServer((req, res) => {
  if (!localOk(req)) return responder(res, 403, { erro: 'Só funciona no próprio PC (localhost).' });
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && ESTATICOS[url.pathname]) {
    const [arq, tipo] = ESTATICOS[url.pathname];
    return responder(res, 200, fs.readFileSync(arq), tipo);
  }
  if (url.pathname === '/api/balanceamento' && req.method === 'GET') {
    try {
      const texto = lerArquivo();
      return responder(res, 200, { dados: JSON.parse(texto), hash: hash(texto), ...contexto() });
    } catch (e) { return responder(res, 500, { erro: 'Não consegui ler o arquivo: ' + e.message }); }
  }
  if (url.pathname === '/api/balanceamento' && req.method === 'PUT') {
    if (req.headers['x-painel'] !== '1') return responder(res, 403, { erro: 'Pedido recusado.' });
    let corpo = '';
    req.on('data', (c) => { corpo += c; if (corpo.length > 2e6) req.destroy(); });
    req.on('end', () => {
      try {
        const pedido = JSON.parse(corpo), atual = lerArquivo();
        if (!pedido.forcar && pedido.hash !== hash(atual)) return responder(res, 409, { erro: 'O arquivo mudou fora do painel desde que você abriu.', hash: hash(atual) });
        const erros = validar(pedido.dados, contexto());
        if (erros.length) return responder(res, 400, { erro: 'Tem números inválidos.', erros });
        const texto = formatar(pedido.dados), tmp = ARQUIVO + '.tmp';
        fs.writeFileSync(tmp, texto);
        fs.renameSync(tmp, ARQUIVO);   // grava inteiro ou nada
        console.log(new Date().toLocaleTimeString('pt-BR'), 'salvo:', path.relative(raiz, ARQUIVO));
        return responder(res, 200, { ok: true, hash: hash(texto) });
      } catch (e) { return responder(res, 400, { erro: 'Pedido inválido: ' + e.message }); }
    });
    return;
  }
  responder(res, 404, { erro: 'Não encontrado.' });
});

servidor.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? 'A porta ' + PORTA + ' já está em uso (o painel já está aberto?). Feche o outro ou use: PORTA=8131' : e.message);
  process.exit(1);
});
servidor.listen(PORTA, '127.0.0.1', () => {
  const endereco = 'http://localhost:' + PORTA;
  console.log('Painel de balanceamento do Eldrin: ' + endereco);
  console.log('Arquivo: ' + path.relative(raiz, ARQUIVO) + '  ·  Para fechar: Ctrl+C');
  if (!process.env.SEM_NAVEGADOR) {
    const abrir = process.platform === 'win32' ? 'start "" "' + endereco + '"' : process.platform === 'darwin' ? 'open "' + endereco + '"' : 'xdg-open "' + endereco + '"';
    exec(abrir, () => {});
  }
});
