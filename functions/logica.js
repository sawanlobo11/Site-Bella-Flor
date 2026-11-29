/*
 * Textos das notificações da Floricultura Bela.
 * Fica separado do index.js para poder ser testado sem o Firebase
 * (estoque/testes/teste-avisos.js).
 */
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const nf = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const PAGAMENTOS = { pix: "Pix", dinheiro: "Dinheiro", debito: "Débito", credito: "Crédito" };

/** Notificação de uma venda nova. */
function avisoVenda(id, v, quem) {
  const linhas = (v.itens || []).map((l) => `${nf.format(Number(l.qtd) || 0)} ${l.nome}`);
  const itens = linhas.slice(0, 3).join(", ") + (linhas.length > 3 ? ` e mais ${linhas.length - 3}` : "");
  const extra = [PAGAMENTOS[v.pagamento], quem ? `por ${quem}` : ""].filter(Boolean).join(", ");
  return {
    titulo: `Venda de ${brl.format(Number(v.total) || 0)}`,
    corpo: [itens, extra].filter(Boolean).join(". ") || "Venda registrada.",
    vista: "vendas",
    tag: "venda-" + id,
  };
}

/**
 * Notificação quando um item chega no mínimo ou zera.
 * Só avisa na hora em que cruza o limite, para não repetir a cada venda.
 */
function avisoEstoque(id, antes, depois) {
  if (!antes || !depois) return null;
  const qa = Number(antes.quantidade) || 0, qd = Number(depois.quantidade) || 0;
  const min = Number(depois.minimo) || 0, un = depois.unidade || "un";
  if (qd >= qa) return null;
  if (qd <= 0 && qa > 0) {
    return { titulo: `Acabou: ${depois.nome}`, corpo: "O estoque zerou. Reponha quando puder.", vista: "estoque", tag: "estoque-" + id };
  }
  if (min > 0 && qd <= min && qa > min) {
    return { titulo: `Estoque baixo: ${depois.nome}`, corpo: `Restam ${nf.format(qd)} ${un} (mínimo ${nf.format(min)}).`, vista: "estoque", tag: "estoque-" + id };
  }
  return null;
}

module.exports = { avisoVenda, avisoEstoque };
