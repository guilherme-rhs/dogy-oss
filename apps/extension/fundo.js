// Abre as telas da extensão e conta ao botão flutuante o que está acontecendo.
import { lerLigacao } from "./comum.js";

// O token fica fora do alcance dos sites e do botão flutuante.
const pronto = Promise.all([
  chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }),
  // O botão lê daqui só: gravando desde quando, silenciado e última gravação.
  chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" }),
]).then(async () => {
  const { silenciado = false } = await chrome.storage.local.get("silenciado");
  await chrome.storage.session.set({ silenciado });
});

const TELAS = { gravar: "gravar.html", tarefa: "tarefa.html" };

async function abrirTela(tela) {
  const { janelas = {} } = await chrome.storage.session.get("janelas");
  if (janelas[tela]) {
    const aberta = await chrome.windows
      .update(janelas[tela], { focused: true, state: "normal" })
      .catch(() => null);
    if (aberta) return;
  }
  const { id } = await chrome.windows.create({
    url: TELAS[tela],
    type: "popup",
    width: 440,
    height: 680,
  });
  const atual = (await chrome.storage.session.get("janelas")).janelas ?? {};
  await chrome.storage.session.set({ janelas: { ...atual, [tela]: id } });
}

/** Abre no Dogy com o login da própria pessoa. A extensão não lê reuniões. */
async function abrirReunioes(id) {
  const ligacao = await lerLigacao();
  if (!ligacao) return abrirTela("gravar");
  const fim = /^[\w-]{36}$/.test(id ?? "") ? `/${id}` : "";
  await chrome.tabs.create({ url: `${ligacao.endereco}/reunioes${fim}` });
}

chrome.runtime.onMessage.addListener((mensagem, remetente, responder) => {
  if (remetente.id !== chrome.runtime.id) return;
  const { pedido } = mensagem ?? {};
  const acoes = {
    acordar: () => {},
    gravar: () => abrirTela("gravar"),
    tarefa: () => abrirTela("tarefa"),
    reunioes: () => abrirReunioes(mensagem.id),
    silenciar: async () => {
      const silenciado = mensagem.valor === true;
      await chrome.storage.local.set({ silenciado });
      await chrome.storage.session.set({ silenciado });
    },
  };
  if (!Object.hasOwn(acoes, pedido)) return;
  pronto.then(acoes[pedido]).then(
    () => responder({ ok: true }),
    () => responder({ ok: false }),
  );
  return true;
});

// Fechar a janela da gravação encerra a gravação: o botão não pode dizer o contrário.
chrome.windows.onRemoved.addListener(async (id) => {
  const { janelas = {} } = await chrome.storage.session.get("janelas");
  if (janelas.gravar === id) await chrome.storage.session.remove("gravandoDesde");
});

chrome.runtime.onStartup.addListener(() => pronto);
chrome.runtime.onInstalled.addListener(() => pronto);
