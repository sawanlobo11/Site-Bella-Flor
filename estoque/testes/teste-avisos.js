/*
 * Teste das notificações no celular (sem internet e sem o Firebase de verdade):
 * 1. Textos que o servidor manda (functions/logica.js).
 * 2. Botão "Ligar notificações" em Minha conta: liga, grava o aparelho no banco,
 *    muda a preferência e desliga. No iPhone fora da Tela de Início, explica o que fazer.
 *
 * Como rodar:  node estoque/testes/teste-avisos.js
 *              node estoque/testes/teste-avisos.js --so-textos   (só a parte 1, sem navegador)
 */
const path = require('path');
const { avisoVenda, avisoEstoque } = require(path.join(__dirname, '..', '..', 'functions', 'logica.js'));
const falhas = [];
const confere = (c, m) => { if (!c) falhas.push(m); };

// 1. Textos
const v = avisoVenda('abcdO7GE', { total: 85.5, pagamento: 'pix', itens: [{ nome: 'Rosa vermelha', qtd: 3 }, { nome: 'Vaso', qtd: 1 }] }, 'Maria');
confere(v.titulo === 'Venda de R$ 85,50', 'título da venda: ' + v.titulo);
confere(v.corpo === '3 Rosa vermelha, 1 Vaso. Pix, por Maria', 'texto da venda: ' + v.corpo);
const muitos = avisoVenda('x', { total: 10, itens: [1, 2, 3, 4, 5].map((n) => ({ nome: 'P' + n, qtd: 1 })) }, '');
confere(muitos.corpo === '1 P1, 1 P2, 1 P3 e mais 2', 'venda com muitos itens: ' + muitos.corpo);
const item = (q) => ({ nome: 'Adubo 123', quantidade: q, minimo: 5, unidade: 'kg' });
confere(avisoEstoque('a', item(6), item(5)).titulo === 'Estoque baixo: Adubo 123', 'deveria avisar ao chegar no mínimo');
confere(avisoEstoque('a', item(6), item(5)).corpo === 'Restam 5 kg (mínimo 5).', 'texto do estoque baixo');
confere(avisoEstoque('a', item(5), item(4)) === null, 'não deveria repetir o aviso abaixo do mínimo');
confere(avisoEstoque('a', item(4), item(0)).titulo === 'Acabou: Adubo 123', 'deveria avisar ao zerar');
confere(avisoEstoque('a', item(3), item(8)) === null, 'entrada não deveria avisar');
confere(avisoEstoque('a', { nome: 'X', quantidade: 3 }, { nome: 'X', quantidade: 1 }) === null, 'item sem mínimo não deveria avisar');
confere(!JSON.stringify([v, muitos, avisoEstoque('a', item(6), item(5)), avisoEstoque('a', item(4), item(0))]).includes('—'), 'texto com travessão');

if (process.argv.includes('--so-textos')) {
  console.log(falhas.length ? 'FALHAS:\n- ' + falhas.join('\n- ') : 'tudo certo');
  process.exit(falhas.length ? 1 : 0);
}

// 2. Tela
const { chromium, devices } = require('playwright');
const fs = require('fs');
const PAGINA = path.join(__dirname, '..', 'index.html');
const SAIDA = path.join(__dirname, 'saida');
fs.mkdirSync(SAIDA, { recursive: true });
const fl = fs.readFileSync(path.join(__dirname, 'teste-local.js'), 'utf8');
const mock = fl.slice(fl.indexOf('const mock = `') + 14, fl.indexOf('`;\n(async'));
const ff = fs.readFileSync(path.join(__dirname, 'teste-firebase.js'), 'utf8');
const firebaseFalso = ff.slice(ff.indexOf('const firebaseFalso = `') + 23, ff.indexOf('`;\n\nconst TESTE'));
// Celular que aceita notificações: permissão, service worker e mensageiro falsos
const celularFalso = `
  window.__pedidos = 0;
  Object.defineProperty(Notification, 'permission', { get: () => window.__perm || 'default', configurable: true });
  Notification.requestPermission = async () => { window.__pedidos++; window.__perm = 'granted'; return 'granted'; };
  navigator.serviceWorker.register = async (url, op) => { window.__sw = url + '|' + op.scope; return {}; };
  window.firebase.messaging = () => ({ getToken: async (o) => (o && o.serviceWorkerRegistration ? 'aparelho123' : null), onMessage(f) { window.__aoAviso = f; }, deleteToken: async () => true });`;
const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>' + fs.readFileSync(PAGINA, 'utf8') + '</body></html>';

(async () => {
  const b = await chromium.launch(); const erros = [];
  for (const [nome, ap, suporta] of [['android', { ...devices['Pixel 7'] }, true], ['iphone', devices['iPhone 13'], false]]) {
    const ctx = await b.newContext({ ...ap, deviceScaleFactor: 1 });
    await ctx.addInitScript('window.__testeAvisos = true;' + mock + firebaseFalso + (suporta ? celularFalso : 'delete window.PushManager;'));
    await ctx.route('https://bela.teste/**', (r) => r.request().url().endsWith('/estoque/') ? r.fulfill({ contentType: 'text/html', body: html }) : r.fulfill({ status: 404, body: '' }));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => erros.push(nome + ': ' + e.message));
    await p.goto('https://bela.teste/estoque/'); await p.waitForTimeout(400);
    await p.tap('[data-modo="criar"]'); await p.fill('#lgNome', 'Sawan'); await p.fill('#lgEmail', 'dono@bela.com'); await p.fill('#lgSenha', 'segredo1'); await p.tap('#lgBtn'); await p.waitForTimeout(300);
    await p.tap('#btnSouDono'); await p.waitForTimeout(600);
    await p.tap('#btnConta'); await p.waitForTimeout(200);
    confere(await p.isVisible('#notifBloco'), `${nome}: bloco de notificações não aparece em Minha conta`);
    if (!suporta) {
      confere((await p.textContent('#notifEstado')).includes('Tela de Início'), `${nome}: deveria explicar como colocar na Tela de Início`);
      confere(!(await p.isVisible('#btnNotif')), `${nome}: botão não deveria aparecer sem suporte`);
      await p.screenshot({ path: path.join(SAIDA, `avisos-${nome}.png`) });
      await ctx.close(); continue;
    }
    await p.screenshot({ path: path.join(SAIDA, `avisos-${nome}-antes.png`) });
    await p.tap('#btnNotif'); await p.waitForTimeout(400);
    const doc = await p.evaluate(async () => { const d = await window.__db.doc('avisos/aparelho123').get(); return d.exists ? d.data() : null; });
    confere(doc && /^u_dono/.test(doc.uid) && doc.email === 'dono@bela.com' && doc.vendas === true && doc.estoqueBaixo === true && doc.aparelho === 'Android', `${nome}: aparelho não foi gravado certo: ${JSON.stringify(doc)}`);
    confere((await p.evaluate(() => window.__sw)) === 'firebase-messaging-sw.js|./', `${nome}: service worker não registrado`);
    confere((await p.textContent('#btnNotif')).includes('Desligar'), `${nome}: botão deveria virar Desligar`);
    await p.screenshot({ path: path.join(SAIDA, `avisos-${nome}-ligado.png`) });
    // Preferência
    await p.tap('#notifVendas'); await p.waitForTimeout(250);
    confere((await p.evaluate(async () => (await window.__db.doc('avisos/aparelho123').get()).data().vendas)) === false, `${nome}: desmarcar vendas não salvou`);
    // Aviso com o sistema aberto vira mensagem na tela
    await p.evaluate(() => window.__aoAviso({ notification: { title: 'Venda de R$ 10,00', body: '1 Vaso' } })); await p.waitForTimeout(150);
    confere((await p.textContent('body')).includes('Venda de R$ 10,00: 1 Vaso'), `${nome}: aviso com o sistema aberto não apareceu`);
    confere((await p.evaluate(() => localStorage.getItem('bela-aviso'))) === 'aparelho123', `${nome}: aparelho não ficou guardado para a próxima abertura`);
    // Desliga
    await p.tap('#btnNotif'); await p.waitForTimeout(300);
    confere(!(await p.evaluate(async () => (await window.__db.doc('avisos/aparelho123').get()).exists)), `${nome}: desligar não apagou o aparelho`);
    confere((await p.textContent('#btnNotif')).includes('Ligar'), `${nome}: botão deveria voltar para Ligar`);
    const sobra = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    confere(sobra <= 0, `${nome}: página mais larga que a tela`);
    await ctx.close();
  }
  await b.close();
  console.log('erros', erros);
  console.log(falhas.length ? 'FALHAS:\n- ' + falhas.join('\n- ') : 'tudo certo');
})();
