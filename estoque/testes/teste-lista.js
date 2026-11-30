/*
 * Teste do "Adicionar por lista" (banco falso, não mexe nos dados reais):
 * lê uma lista no estilo WhatsApp, mostra a prévia, cadastra os novos,
 * dá entrada nos que já existem, cria categoria nova e aponta linhas erradas.
 *
 * Como rodar:  node estoque/testes/teste-lista.js
 */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const PAGINA = path.join(__dirname, '..', 'index.html');
const SAIDA = path.join(__dirname, 'saida');
fs.mkdirSync(SAIDA, { recursive: true });
const fonte = fs.readFileSync(path.join(__dirname, 'teste-local.js'), 'utf8');
const mock = fonte.slice(fonte.indexOf('const mock = `') + 14, fonte.indexOf('`;\n(async'));
const TESTE = path.join(__dirname, '..', '_teste-lista.html');

const LISTA = `Produto, valor pago, valor vendido, qtd. estoque
*Vasos:*
- Vaso cerâmica nº 14, 12,50, 25, 10
- Vaso plástico 20cm; 3; 7,90; 30
Adubo:
1. Adubo NPK 10-10-10 - R$ 18,50 - R$ 25 - 5 kg
2. Terra vegetal, pago 6, venda 12, qtd 8 sacos, mín 3
Suculentas:
Echeveria, 4, 10, 12

Rosa vermelha, 3, 8, 20
Vaso quebrado, abc, 5
Vaso cerâmica nº 14, 1, 2, 3`;

(async () => {
  fs.writeFileSync(TESTE, '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script>' + mock + '</script>' + fs.readFileSync(PAGINA, 'utf8') + '</body></html>');
  const b = await chromium.launch(); const erros = [], falhas = [];
  const confere = (c, m) => { if (!c) falhas.push(m); };
  for (const [nome, ap] of [['iphone', devices['iPhone 13']], ['computador', { viewport: { width: 1366, height: 800 } }]]) {
    const ctx = await b.newContext({ ...ap, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => erros.push(nome + ': ' + e.message));
    const toque = (sel) => (ap.hasTouch ? p.tap(sel) : p.click(sel));
    await p.goto('file://' + TESTE); await p.waitForTimeout(300);
    await p.evaluate(async () => {
      const db = await window.claude.use('db');
      await db.doc('config/categorias').set({ fisicos: ['Adubo', 'Vasos'], organicos: [] });
      await db.collection('itens').doc('rosa').set({ nome: 'Rosa Vermelha', secao: 'organicos', categoria: '', quantidade: 5, unidade: 'haste', minimo: 2, preco: 7, custo: 3 });
    });
    await p.waitForTimeout(300);

    confere(await p.isVisible('#btnLista'), `${nome}: botão Adicionar por lista não aparece`);
    await toque('#btnLista'); await p.waitForTimeout(250);
    confere(await p.isVisible('#dlgLista'), `${nome}: janela não abriu`);
    await p.fill('#lsTexto', LISTA); await p.waitForTimeout(300);
    const resumo = await p.textContent('#lsResumo');
    confere(resumo === '5 novos, 1 já existe (entrada), 2 linhas com problema, ficam de fora', `${nome}: resumo errado: ${resumo}`);
    confere((await p.textContent('#btnSalvarLista')) === 'Cadastrar 6 itens', `${nome}: botão errado`);
    const prev = await p.textContent('#lsPrev');
    confere(prev.includes('Suculentas (categoria nova)'), `${nome}: deveria avisar categoria nova`);
    confere(prev.includes('Não entendi "abc"'), `${nome}: deveria apontar o valor errado`);
    confere(prev.includes('repetido'), `${nome}: deveria apontar produto repetido`);
    confere(prev.includes('entrada de 20 haste (fica 25)'), `${nome}: reposição da rosa errada`);
    await p.screenshot({ path: path.join(SAIDA, `lista-${nome}.png`), fullPage: false });
    await p.evaluate(() => document.querySelector('#lsPrev').scrollIntoView());
    await p.screenshot({ path: path.join(SAIDA, `lista-${nome}-previa.png`) });

    await toque('#btnSalvarLista'); await p.waitForTimeout(1200);
    confere(!(await p.isVisible('#dlgLista')), `${nome}: janela não fechou depois de salvar`);
    const r = await p.evaluate(async () => {
      const db = await window.claude.use('db');
      const it = (await new Promise((ok) => db.collection('itens').onSnapshot(ok))).docs.map((d) => d.data());
      const mv = (await new Promise((ok) => db.collection('movimentos').onSnapshot(ok))).docs.map((d) => d.data());
      const cats = (await db.doc('config/categorias').get()).data();
      return { it, mv, cats };
    });
    const acha = (n) => r.it.find((i) => i.nome === n) || {};
    const vaso = acha('Vaso cerâmica nº 14');
    confere(vaso.custo === 12.5 && vaso.preco === 25 && vaso.quantidade === 10 && vaso.categoria === 'Vasos' && vaso.secao === 'fisicos', `${nome}: vaso errado ${JSON.stringify(vaso)}`);
    const plast = acha('Vaso plástico 20cm');
    confere(plast.custo === 3 && plast.preco === 7.9 && plast.quantidade === 30, `${nome}: vaso plástico errado ${JSON.stringify(plast)}`);
    const adubo = acha('Adubo NPK 10-10-10');
    confere(adubo.custo === 18.5 && adubo.preco === 25 && adubo.quantidade === 5 && adubo.unidade === 'kg' && adubo.categoria === 'Adubo', `${nome}: adubo errado ${JSON.stringify(adubo)}`);
    const terra = acha('Terra vegetal');
    confere(terra.custo === 6 && terra.preco === 12 && terra.quantidade === 8 && terra.unidade === 'saco' && terra.minimo === 3, `${nome}: terra errada ${JSON.stringify(terra)}`);
    const eche = acha('Echeveria');
    confere(eche.categoria === 'Suculentas' && eche.secao === 'fisicos' && r.cats.fisicos.includes('Suculentas'), `${nome}: categoria nova não criada ${JSON.stringify(eche)} ${JSON.stringify(r.cats)}`);
    const rosa = acha('Rosa Vermelha');
    confere(rosa.quantidade === 25 && rosa.preco === 8 && rosa.custo === 3, `${nome}: rosa não recebeu a entrada ${JSON.stringify(rosa)}`);
    confere(r.it.length === 6, `${nome}: deveria ter 6 itens, tem ${r.it.length}`);
    confere(r.mv.length === 6 && r.mv.every((m) => m.tipo === 'entrada'), `${nome}: movimentações erradas ${r.mv.length}`);
    confere(r.mv.some((m) => m.motivo === 'Entrada por lista') && r.mv.some((m) => m.motivo === 'Cadastro por lista'), `${nome}: motivos das movimentações errados`);

    // Abrir de novo: caixa vazia
    await toque('#btnLista'); await p.waitForTimeout(200);
    confere((await p.inputValue('#lsTexto')) === '' && (await p.isDisabled('#btnSalvarLista')), `${nome}: caixa deveria abrir vazia`);
    const sobra = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    confere(sobra <= 0, `${nome}: página ${sobra}px mais larga que a tela`);
    await ctx.close();
  }
  await b.close(); fs.unlinkSync(TESTE);
  console.log('erros', erros);
  console.log(falhas.length ? 'FALHAS:\n- ' + falhas.join('\n- ') : 'tudo certo');
})();
