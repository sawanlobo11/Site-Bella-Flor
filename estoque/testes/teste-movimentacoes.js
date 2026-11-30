/*
 * Teste da área Movimentações (banco falso, não mexe nos dados reais):
 * todas as movimentações, lista de produtos, histórico de um produto,
 * filtros por tipo e período, totais, atalhos a partir do Estoque e planilha.
 *
 * Como rodar:  node estoque/testes/teste-movimentacoes.js
 */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const PAGINA = path.join(__dirname, '..', 'index.html');
const SAIDA = path.join(__dirname, 'saida');
fs.mkdirSync(SAIDA, { recursive: true });
const fonte = fs.readFileSync(path.join(__dirname, 'teste-local.js'), 'utf8');
const mock = fonte.slice(fonte.indexOf('const mock = `') + 14, fonte.indexOf('`;\n(async'));
const mockDownloads = `
  const usoOriginal = window.claude.use; window.__arquivos = [];
  window.claude.use = async (n) => n === 'downloads' ? { save: async (r) => { window.__arquivos.push(r); return { status: 'saved' }; } } : usoOriginal(n);`;
const TESTE = path.join(__dirname, '..', '_teste-movs.html');

(async () => {
  fs.writeFileSync(TESTE, '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script>' + mock + mockDownloads + '</script>' + fs.readFileSync(PAGINA, 'utf8') + '</body></html>');
  const b = await chromium.launch(); const erros = [], falhas = [];
  const confere = (c, m) => { if (!c) falhas.push(m); };
  for (const [nome, ap] of [['computador', { viewport: { width: 1366, height: 800 } }], ['iphone', devices['iPhone 13']], ['android', { ...devices['Galaxy S9+'], viewport: { width: 360, height: 740 } }]]) {
    const ctx = await b.newContext({ ...ap, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => erros.push(nome + ': ' + e.message));
    const toque = (sel) => (ap.hasTouch ? p.tap(sel) : p.click(sel));
    await p.goto('file://' + TESTE); await p.waitForTimeout(300);
    await p.evaluate(async () => {
      const db = await window.claude.use('db');
      await db.collection('itens').doc('vaso').set({ nome: 'Vaso polietileno', secao: 'fisicos', categoria: 'Vasos', quantidade: 3, unidade: 'un', minimo: 1, preco: 20, custo: 8 });
      await db.collection('itens').doc('rosa').set({ nome: 'Rosa vermelha', secao: 'organicos', categoria: '', quantidade: 30, unidade: 'haste', minimo: 5, preco: 8, custo: 3 });
      const agora = Date.now(), min = 6e4;
      const movs = [
        ['vaso', 'Vaso polietileno', 'un', 'entrada', 5, 5, 'Cadastro inicial', 50],
        ['vaso', 'Vaso polietileno', 'un', 'entrada', 1, 6, '', 40],
        ['vaso', 'Vaso polietileno', 'un', 'saida', 1, 5, '', 30],
        ['vaso', 'Vaso polietileno', 'un', 'perda', 1, 4, 'Quebrou no transporte', 20],
        ['vaso', 'Vaso polietileno', 'un', 'saida', 1, 3, 'Venda #O7GE', 10],
        ['rosa', 'Rosa vermelha', 'haste', 'entrada', 30, 30, 'Cadastro inicial', 60 * 24 * 12],
        ['rosa', 'Rosa vermelha', 'haste', 'saida', 2, 28, 'Venda #AB12', 60 * 24 * 11],
        ['rosa', 'Rosa vermelha', 'haste', 'entrada', 2, 30, 'Venda #AB12 cancelada', 60 * 24 * 11 - 5],
        ['antigo', 'Cachepô antigo', 'un', 'entrada', 2, 2, 'Cadastro inicial', 60 * 24 * 40],
      ];
      for (const [itemId, itemNome, unidade, tipo, qtd, saldoApos, motivo, minutos] of movs)
        await db.collection('movimentos').add({ itemId, itemNome, unidade, tipo, qtd, saldoApos, motivo, em: new Date(agora - minutos * min).toISOString(), por: 'u_teste' });
    });
    await p.waitForTimeout(300);

    // 1. Aba nova na navegação
    await toque('.abas a[data-vista="movimentacoes"]'); await p.waitForTimeout(300);
    confere(await p.isVisible('#vista-movimentacoes'), `${nome}: área Movimentações não abriu`);
    const linhas = await p.$$eval('#movLista li:not(.dia-sep)', (l) => l.length);
    confere(linhas === 9, `${nome}: deveria mostrar 9 movimentações de todos os produtos, mostrou ${linhas}`);
    confere((await p.textContent('#movLista')).includes('Hoje'), `${nome}: faltam os separadores por dia`);
    await p.screenshot({ path: path.join(SAIDA, `movs-todas-${nome}.png`) });

    // 2. Escolher um produto (lista lateral no computador, janela no celular)
    if (await p.isVisible('#btnEscolherProd')) {
      await toque('#btnEscolherProd'); await p.waitForTimeout(250);
      confere(await p.isVisible('#dlgProdLista'), `${nome}: janela de produtos não abriu`);
      confere((await p.textContent('#dlgProdLista')).includes('excluído'), `${nome}: produto excluído deveria aparecer na lista`);
      await p.screenshot({ path: path.join(SAIDA, `movs-escolher-${nome}.png`) });
      await toque('#dlgProdLista [data-prod="vaso"]');
    } else {
      await toque('#movProdLista [data-prod="vaso"]');
    }
    await p.waitForTimeout(300);
    confere((await p.textContent('#tMovSel')) === 'Vaso polietileno', `${nome}: produto escolhido não aparece no título`);
    confere((await p.textContent('#movSaldo')).includes('3'), `${nome}: saldo atual do produto errado`);
    const resumo = await p.$$eval('#movResumo .tile', (t) => t.map((x) => x.querySelector('small').textContent + '=' + x.querySelector('strong').textContent));
    confere(resumo.join('|') === 'Entradas=6 un|Vendas=1 un|Saídas=1 un|Perdas=1 un', `${nome}: totais do produto errados: ${resumo.join('|')}`);
    const linhasProd = await p.$$eval('#movLista li:not(.dia-sep)', (l) => l.length);
    confere(linhasProd === 5, `${nome}: histórico do vaso deveria ter 5 movimentações, tem ${linhasProd}`);
    await p.screenshot({ path: path.join(SAIDA, `movs-produto-${nome}.png`), fullPage: true });

    // 3. Filtros
    await toque('#movTipos [data-tipo="perda"]'); await p.waitForTimeout(150);
    confere((await p.$$eval('#movLista li:not(.dia-sep)', (l) => l.length)) === 1 && (await p.textContent('#movLista')).includes('Quebrou'), `${nome}: filtro de perdas errado`);
    await toque('#movTipos [data-tipo="venda"]'); await p.waitForTimeout(150);
    confere((await p.textContent('#movLista')).includes('Venda #O7GE'), `${nome}: filtro de vendas errado`);
    await toque('#movTipos [data-tipo="todos"]');
    // volta para todos os produtos e testa o período
    if (await p.isVisible('#btnEscolherProd')) { await toque('#btnEscolherProd'); await p.waitForTimeout(200); await toque('#dlgProdLista [data-prod=""]'); }
    else await toque('#movProdLista [data-prod=""]');
    await p.waitForTimeout(200);
    await toque('#movPeriodos [data-mper="7"]'); await p.waitForTimeout(150);
    confere((await p.$$eval('#movLista li:not(.dia-sep)', (l) => l.length)) === 5, `${nome}: período de 7 dias deveria mostrar só as 5 do vaso`);
    await toque('#movPeriodos [data-mper="30"]'); await p.waitForTimeout(150);
    confere((await p.$$eval('#movLista li:not(.dia-sep)', (l) => l.length)) === 8, `${nome}: período de 30 dias deveria mostrar 8`);
    await toque('#movPeriodos [data-mper="tudo"]');
    // venda cancelada conta como entrada
    await toque('#movTipos [data-tipo="entrada"]'); await p.waitForTimeout(150);
    confere((await p.textContent('#movLista')).includes('Venda cancelada'), `${nome}: venda cancelada deveria aparecer nas entradas`);
    await toque('#movTipos [data-tipo="todos"]');

    // 4. Planilha
    if (nome === 'computador') {
      await p.click('#btnCsvMovs'); await p.waitForTimeout(200);
      const arq = await p.evaluate(() => window.__arquivos[window.__arquivos.length - 1]);
      confere(arq && arq.filename.startsWith('movimentacoes-bela-todos') && arq.data.includes('Quebrou no transporte') && arq.data.includes('Venda cancelada'), `${nome}: planilha das movimentações errada`);
    }

    // 5. Do Estoque para o histórico do produto
    await p.evaluate(() => { location.hash = 'estoque'; }); await p.waitForTimeout(250);
    await p.evaluate(() => document.querySelector('#historico [data-ir-prod="vaso"]').scrollIntoView({ block: 'center' }));
    await toque('#historico [data-ir-prod="vaso"]'); await p.waitForTimeout(300);
    confere(await p.isVisible('#vista-movimentacoes') && (await p.textContent('#tMovSel')) === 'Vaso polietileno', `${nome}: tocar no nome no painel do Estoque não abriu o histórico do produto`);
    // pela janela de editar o item
    await p.evaluate(() => { location.hash = 'estoque'; }); await p.waitForTimeout(250);
    await p.evaluate(() => document.querySelector('.seg-btn[data-secao="organicos"]').click()); await p.waitForTimeout(150);
    await p.evaluate(() => document.querySelector('#lista [data-editar="rosa"]').click()); await p.waitForTimeout(200);
    await toque('#btnHistItem'); await p.waitForTimeout(300);
    confere((await p.textContent('#tMovSel')) === 'Rosa vermelha', `${nome}: botão Histórico da janela do item não funcionou`);

    const sobra = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    confere(sobra <= 0, `${nome}: página ${sobra}px mais larga que a tela`);
    if (ap.hasTouch) {
      const nav = await p.$$eval('.abas a', (as) => as.map((a) => a.scrollWidth <= a.clientWidth + 1));
      confere(nav.every(Boolean), `${nome}: texto das abas não cabe`);
    }
    await ctx.close();
  }
  await b.close(); fs.unlinkSync(TESTE);
  console.log('erros', erros);
  console.log(falhas.length ? 'FALHAS:\n- ' + falhas.join('\n- ') : 'tudo certo');
})();
