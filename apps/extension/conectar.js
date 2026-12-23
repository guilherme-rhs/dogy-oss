import { chamar, elemento, avisar, guardarLigacao, lerCodigo, mostrar, permissaoDe, textoDoErro } from "./comum.js";

const VOLTAS = ["gravar.html", "tarefa.html"];

elemento("codigo").addEventListener("input", ({ target }) => {
  const endereco = lerCodigo(target.value)?.endereco;
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(endereco ?? "");
  mostrar("sem-cadeado", !!endereco?.startsWith("http:") && !local);
});

elemento("formulario").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  avisar("erro");
  const ligacao = lerCodigo(elemento("codigo").value);
  if (!ligacao) return avisar("erro", "Este código não parece completo. Copie de novo no Dogy.");
  // O navegador só aceita o pedido logo depois do clique.
  const aceito = await chrome.permissions.request(permissaoDe(ligacao.endereco)).catch(() => false);
  if (!aceito) return avisar("erro", "Sem essa permissão, a extensão não alcança o seu Dogy.");

  elemento("conectar").disabled = true;
  try {
    await chamar(ligacao, "status");
    await guardarLigacao(ligacao);
    const volta = new URLSearchParams(location.search).get("volta");
    location.replace(VOLTAS.includes(volta) ? volta : "gravar.html");
  } catch (erro) {
    avisar("erro", erro.reconectar ? "Este código venceu ou foi revogado. Crie outro no Dogy." : textoDoErro(erro));
    elemento("conectar").disabled = false;
  }
});
