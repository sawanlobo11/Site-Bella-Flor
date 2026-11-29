# Como ligar o sistema ao Firebase (uma vez só)

Isso faz o estoque e as vendas funcionarem no celular **sem conta do Claude**, com login por e-mail e senha. Leva uns 10 minutos. O Firebase é do Google e é gratuito para o tamanho da loja.

## 1. Criar o projeto

1. Abra **console.firebase.google.com** e entre com uma conta Google (pode ser a da loja).
2. Toque em **Criar um projeto** (ou "Adicionar projeto"). Nome: `floricultura-bela`. Pode desligar o Google Analytics. Toque em **Criar projeto**.

## 2. Ligar o login por e-mail e senha

1. No menu da esquerda: **Criação** (ou "Build"), depois **Authentication**, depois **Vamos começar**.
2. Na aba **Método de login**, escolha **E-mail/senha**, ligue a primeira chave e toque em **Salvar**.

## 3. Criar o banco de dados

1. No menu: **Criação**, depois **Firestore Database**, depois **Criar banco de dados**.
2. Local: **southamerica-east1 (São Paulo)**. Escolha **Iniciar no modo de produção** e toque em **Criar**.
3. Abra a aba **Regras**, apague tudo que estiver lá, cole o conteúdo inteiro do arquivo `estoque/firebase/firestore.rules` e toque em **Publicar**.

## 4. Pegar o código de configuração

1. Toque na engrenagem ao lado de "Visão geral do projeto", depois **Configurações do projeto**.
2. Em **Seus apps**, toque no ícone **</>** (Web). Apelido: `Bela`. Não marque o Hosting. Toque em **Registrar app**.
3. Vai aparecer um bloco parecido com este:

   ```
   const firebaseConfig = {
     apiKey: "AIza...",
     authDomain: "floricultura-bela.firebaseapp.com",
     projectId: "floricultura-bela",
     storageBucket: "...",
     messagingSenderId: "...",
     appId: "..."
   };
   ```

4. **Copie esse bloco e mande para o Claude.** Esses dados podem ficar públicos: quem protege as informações da loja são as regras do passo 3 e o login.

## 5. Liberar o domínio do site no login

1. Em **Authentication**, aba **Configurações**, depois **Domínios autorizados**.
2. Toque em **Adicionar domínio** e coloque `sawanlobo11.github.io`.

## 6. Ligar o GitHub Pages (hospedagem gratuita)

1. No GitHub, abra o repositório **Site-Bella-Flor**, depois **Settings**, depois **Pages**.
2. Em **Source**, escolha **GitHub Actions**.

Pronto. A cada atualização, o GitHub publica sozinho:
- Sistema: **https://sawanlobo11.github.io/Site-Bella-Flor/estoque/**
- Site da loja: **https://sawanlobo11.github.io/Site-Bella-Flor/**

## Primeiro uso

1. Abra o link do sistema, toque em **Primeiro acesso** e crie a sua senha com o seu e-mail.
2. Na tela "Configurar a loja", toque em **Sou o dono, configurar**. Faça isso logo, antes de mandar o link para alguém: quem confirmar primeiro vira o dono.
3. Para liberar um funcionário: **Minha conta** (ícone de pessoa no topo), **Equipe**, nome e e-mail, **Liberar acesso**. A pessoa abre o link, toca em **Primeiro acesso** e cria a própria senha com aquele e-mail.
4. Para tirar o acesso de alguém: **Equipe**, **Tirar acesso**, **Confirmar**.

## Como funciona a segurança

- Sem login, ninguém vê nem altera nada.
- Com login, só entram o dono e os e-mails liberados em **Equipe**. Qualquer outra pessoa que criar senha vê a tela "Acesso ainda não liberado".
- Só o dono libera e tira acesso.
- O histórico mostra quem fez cada movimentação e cada venda.

## 7. Endereço sem o nome do dono (Firebase Hosting)

Endereços finais: **https://floricultura-bela.web.app/** (site da loja) e **https://floricultura-bela.web.app/estoque/** (sistema). O login já funciona nesse domínio sem configuração extra.

A publicação automática já está pronta no repositório (`firebase.json`, `.firebaserc` e a etapa `firebase` em `.github/workflows/publicar.yml`). Falta só dar ao GitHub uma chave para publicar no Firebase, uma vez, num computador:

1. No terminal, dentro da pasta do repositório: `npx firebase-tools login` e entre com a conta Google do projeto.
2. `npx firebase-tools init hosting:github`
   - Repositório: `sawanlobo11/Site-Bella-Flor`.
   - "Set up the workflow to run a build script before every deploy?": **No**.
   - "Set up automatic deployment to your site's live channel when a PR is merged?": **No**.
   - Se perguntar sobre sobrescrever `firebase.json`, responda **No**.
   Isso cria a chave e salva o segredo `FIREBASE_SERVICE_ACCOUNT_FLORICULTURA_BELA` no GitHub.
3. Se o comando criar arquivos novos em `.github/workflows/` (como `firebase-hosting-*.yml`), apague esses arquivos: a publicação já está em `publicar.yml`.
4. Faça qualquer atualização no repositório (ou rode a publicação manualmente em Actions, "Publicar no GitHub Pages", "Run workflow"). A etapa `firebase` publica sozinha.

## 8. Notificações no celular (vendas e estoque baixo)

Avisa no celular, mesmo com o sistema fechado, quando sai uma venda e quando um item chega no mínimo ou acaba. Funciona no Android (Chrome) e no iPhone (iOS 16.4 ou mais novo, com o sistema na Tela de Início). Só na versão do Firebase.

**Situação: adiado.** O botão está escondido (`NOTIF_ATIVAS = false` no `estoque/index.html`). O Google pediu pré-pagamento de R$ 200 para ativar o Blaze; uma alternativa grátis é o app ntfy.

O código já está pronto (`functions/`, `estoque/firebase-messaging-sw.js` e `.github/workflows/funcoes.yml`). Para ligar, uma vez só:

1. **Plano Blaze.** No Firebase (console.firebase.google.com), projeto floricultura-bela, menu da esquerda embaixo, **Spark, Fazer upgrade**, escolha **Blaze** e cadastre o cartão. O Google cobra só o que passar da cota gratuita; com o movimento da loja, a conta deve ficar em R$ 0.
2. **Alerta de gasto.** Na mesma tela do upgrade, ou em console.cloud.google.com/billing, **Orçamentos e alertas**, **Criar orçamento**: valor de R$ 5, avisos em 50%, 90% e 100%. Se algum dia passar disso, chega um e-mail.
3. **Permissão para o GitHub publicar.** Em console.cloud.google.com/iam-admin/iam?project=floricultura-bela, ache a conta que começa com `github-action-`, toque no lápis, **Adicionar outro papel** e coloque **Editor** e **Usuário da conta de serviço**. Salve.
4. **Publicar.** No GitHub, aba **Actions**, **Publicar notificações e regras**, **Run workflow**. Rode de novo sempre que o código das notificações ou as regras mudarem.
5. **Em cada celular.** Abra o sistema, toque no ícone da conta (canto de cima), **Ligar notificações** e **Permitir**. No iPhone, antes, coloque o sistema na Tela de Início (Safari, Compartilhar, Adicionar à Tela de Início) e abra pelo ícone.

Cada pessoa escolhe no próprio celular se quer receber **cada venda** e **estoque baixo**. Quem fez a venda não recebe o aviso da própria venda. Quem sai da equipe para de receber.

A etapa 4 também publica as regras do banco (`firestore.rules`), então não é mais preciso colar as regras à mão.
