/*
 * Recebe as notificações da Floricultura Bela com o sistema fechado.
 * O Firebase mostra sozinho a notificação que chega do servidor (functions/index.js)
 * e, ao tocar nela, abre o sistema na aba certa.
 */
self.window = self; // firebase-config.js grava em window.BELA_FIREBASE
importScripts(
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js",
  "firebase-config.js"
);
firebase.initializeApp(self.BELA_FIREBASE);
firebase.messaging();
