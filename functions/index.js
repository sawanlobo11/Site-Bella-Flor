/*
 * Notificações no celular da Floricultura Bela (Firebase Cloud Functions).
 *
 * - avisarVenda:   cada venda nova avisa quem ligou "Cada venda" (menos quem vendeu).
 * - avisarEstoque: item que chegou no mínimo ou zerou avisa quem ligou "Estoque baixo".
 *
 * Os aparelhos ficam em avisos/<código do aparelho>, gravados pela página do estoque
 * em Minha conta, Notificações. Só recebem os aparelhos de quem ainda é dono ou da equipe.
 * Publicado pelo GitHub (.github/workflows/funcoes.yml).
 */
const functions = require("firebase-functions/v1");
const admin = require("firebase-admin");
const { avisoVenda, avisoEstoque } = require("./logica");

admin.initializeApp();
const SITE = "https://floricultura-bela.web.app/estoque/";
const ICONE = SITE + "img/icone-192.png";
const INVALIDOS = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
  "messaging/invalid-argument",
]);

async function enviar(preferencia, aviso, exceto) {
  const db = admin.firestore();
  const [aparelhos, dono, equipe] = await Promise.all([
    db.collection("avisos").where(preferencia, "==", true).get(),
    db.doc("config/dono").get(),
    db.collection("equipe").get(),
  ]);
  const donoUid = dono.exists ? dono.data().uid : null;
  const emails = new Set(equipe.docs.map((d) => d.id.toLowerCase()));
  const alvos = aparelhos.docs.filter((d) => {
    const a = d.data();
    if (exceto && a.uid === exceto) return false;
    return a.uid === donoUid || emails.has(String(a.email || "").toLowerCase());
  });
  if (!alvos.length) return;
  const resp = await admin.messaging().sendEachForMulticast({
    tokens: alvos.map((d) => d.id),
    notification: { title: aviso.titulo, body: aviso.corpo },
    webpush: {
      notification: { icon: ICONE, badge: ICONE, tag: aviso.tag, lang: "pt-BR" },
      fcmOptions: { link: SITE + "#" + aviso.vista },
    },
  });
  // Aparelho que desinstalou ou bloqueou: sai da lista
  await Promise.all(resp.responses.map((r, i) =>
    !r.success && r.error && INVALIDOS.has(r.error.code) ? alvos[i].ref.delete().catch(() => {}) : null));
}

exports.avisarVenda = functions.firestore.document("vendas/{id}").onCreate(async (snap, ctx) => {
  const v = snap.data();
  let quem = "";
  if (v.por) {
    const p = await admin.firestore().doc("pessoas/" + v.por).get().catch(() => null);
    quem = p && p.exists ? String(p.data().nome || "").split(" ")[0] : "";
  }
  await enviar("vendas", avisoVenda(ctx.params.id, v, quem), v.por);
});

exports.avisarEstoque = functions.firestore.document("itens/{id}").onUpdate(async (mudanca, ctx) => {
  const aviso = avisoEstoque(ctx.params.id, mudanca.before.data(), mudanca.after.data());
  if (aviso) await enviar("estoqueBaixo", aviso, null);
});
