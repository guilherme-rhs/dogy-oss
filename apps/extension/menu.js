import { desligar, elemento, lerLigacao, mostrar } from "./comum.js";

const pedir = (pedido, extra) => chrome.runtime.sendMessage({ pedido, ...extra });

for (const acao of ["gravar", "tarefa", "reunioes"]) {
  elemento(acao).addEventListener("click", async () => {
    await pedir(acao);
    window.close();
  });
}
// Sem ligação, a tela de gravar leva para a de conectar.
elemento("conectar").addEventListener("click", async () => {
  await pedir("gravar");
  window.close();
});
elemento("silenciar").addEventListener("change", ({ target }) =>
  pedir("silenciar", { valor: target.checked }),
);
elemento("desligar").addEventListener("click", async () => {
  await desligar();
  desenhar();
});

async function desenhar() {
  const ligacao = await lerLigacao();
  mostrar("ligado", !!ligacao);
  mostrar("desligado", !ligacao);
  if (ligacao) elemento("endereco").textContent = new URL(ligacao.endereco).host;
  const { silenciado } = await chrome.storage.local.get("silenciado");
  elemento("silenciar").checked = !!silenciado;
}
desenhar();
