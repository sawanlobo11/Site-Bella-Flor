/*
 * Testa a versão PUBLICADA no GitHub Pages, montada por scripts/montar-site.py,
 * em celulares simulados: largura certa da tela, login, uso do sistema e o site
 * da loja. Usa um Firebase falso (sem internet, sem mexer nos dados reais).
 *
 * Como rodar:  node estoque/testes/teste-publicado.js
 */
const { chromium, devices } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..', '..');
const SAIDA = path.join(__dirname, 'saida');
const SITE = path.join(SAIDA, '_site');
fs.mkdirSync(SAIDA, { recursive: true });
execFileSync('python3', [path.join(RAIZ, 'scripts', 'montar-site.py'), SITE]);

const fonteLocal = fs.readFileSync(path.join(__dirname, 'teste-local.js'), 'utf8');
const mock = fonteLocal.slice(fonteLocal.indexOf('const mock = `') + 14, fonteLocal.indexOf('`;\n(async'));
const fonteFb = fs.readFileSync(path.join(__dirname, 'teste-firebase.js'), 'utf8');
const firebaseFalso = fonteFb.slice(fonteFb.indexOf('const firebaseFalso = `') + 23, fonteFb.indexOf('`;\n\nconst TESTE'));

(async () => {
  const b = await chromium.launch(); const erros = [], falhas = [];
  const confere = (c, m) => { if (!c) falhas.push(m); };
  // Um "</style>" escrito dentro do CSS (num comentário, por exemplo) fecha o bloco de estilos antes da hora
  const fonte = fs.readFileSync(path.join(RAIZ, 'estoque', 'index.html'), 'utf8');
  confere((fonte.match(/<\/style>/g) || []).length === 1, 'o index.html tem mais de um </style>: confira comentários dentro do CSS');
  for (const [nome, ap] of [['iphone', devices['iPhone 13']], ['android', { ...devices['Galaxy S9+'], viewport: { width: 360, height: 740 } }], ['computador', { viewport: { width: 1366, height: 768 } }]]) {
    const ctx = await b.newContext({ ...ap, deviceScaleFactor: 1 });
    await ctx.addInitScript(mock + firebaseFalso);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => erros.push(nome + ': ' + e.message));
    const largura = ap.viewport.width;

    // Sistema de estoque publicado: o painel não pode aparecer antes do login, nem por um instante
    await p.goto('file://' + path.join(SITE, 'estoque', 'index.html'), { waitUntil: 'domcontentloaded' });
    const antes = await p.evaluate(() => ({ trancado: document.documentElement.classList.contains('trancado'), painel: getComputedStyle(document.querySelector('main')).visibility, topo: getComputedStyle(document.querySelector('.topo')).visibility }));
    confere(antes.trancado && antes.painel === 'hidden' && antes.topo === 'hidden', `${nome}: o painel aparece antes do login ${JSON.stringify(antes)}`);
    await p.waitForTimeout(500);
    const info = await p.evaluate(() => ({ largura: innerWidth, modo: document.compatMode, viewport: !!document.querySelector('head meta[name="viewport"]') }));
    confere(info.largura === largura, `${nome}: o celular desenhou a página com ${info.largura}px em vez de ${largura}px`);
    confere(info.modo === 'CSS1Compat', `${nome}: página sem doctype (modo de compatibilidade)`);
    confere(info.viewport, `${nome}: falta a instrução de tela do celular no cabeçalho`);
    confere(await p.isVisible('#lgEmail'), `${nome}: tela de login não apareceu`);
    const caixa = await p.evaluate(() => document.querySelector('.login-card').getBoundingClientRect().width);
    confere(caixa >= Math.min(largura - 40, 380), `${nome}: caixa de login estreita demais (${Math.round(caixa)}px)`);
    await p.screenshot({ path: path.join(SAIDA, `publicado-login-${nome}.png`) });

    // Entra como dono e usa o sistema
    await p.click('[data-modo="criar"]');
    await p.fill('#lgNome', 'Dono'); await p.fill('#lgEmail', 'dono@bela.com'); await p.fill('#lgSenha', 'segredo1'); await p.click('#lgBtn'); await p.waitForTimeout(300);
    await p.click('#btnSouDono'); await p.waitForTimeout(500);
    confere(!(await p.isVisible('#telaEntrada')), `${nome}: sistema não abriu depois do login`);
    confere(await p.evaluate(() => !document.documentElement.classList.contains('trancado') && getComputedStyle(document.querySelector('main')).visibility === 'visible'), `${nome}: painel continuou escondido depois do login`);
    await p.evaluate(async () => { await window.__db.collection('itens').doc('rosa').set({ nome: 'Rosa vermelha', secao: 'fisicos', categoria: 'Vasos', quantidade: 10, unidade: 'un', minimo: 2, preco: 8, custo: 3 }); });
    await p.waitForTimeout(300);
    const sobra = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    confere(sobra <= 0, `${nome}: página ${sobra}px mais larga que a tela`);
    if (nome !== 'computador') {
      const nav = await p.evaluate(() => { const r = document.querySelector('.abas').getBoundingClientRect(); return { baixo: Math.round(r.bottom), alto: innerHeight }; });
      confere(Math.abs(nav.baixo - nav.alto) <= 1, `${nome}: barra de abas fora do pé da tela (${JSON.stringify(nav)})`);
    }
    await p.screenshot({ path: path.join(SAIDA, `publicado-estoque-${nome}.png`) });
    await p.evaluate(() => { location.hash = 'vendas'; }); await p.waitForTimeout(250);
    await p.screenshot({ path: path.join(SAIDA, `publicado-vendas-${nome}.png`) });

    // Site da loja
    await p.goto('file://' + path.join(SITE, 'index.html')); await p.waitForTimeout(600);
    const s = await p.evaluate(() => ({ largura: innerWidth, sobra: document.documentElement.scrollWidth - innerWidth }));
    confere(s.largura === largura && s.sobra <= 0, `${nome}: site da loja fora da proporção ${JSON.stringify(s)}`);
    await p.screenshot({ path: path.join(SAIDA, `publicado-site-${nome}.png`) });
    await ctx.close();
  }
  await b.close();
  console.log('erros', erros);
  console.log(falhas.length ? 'FALHAS:\n- ' + falhas.join('\n- ') : 'tudo certo');
})();
