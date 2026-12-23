import {
  avisar, chamar, elemento, exigirLigacao, irConectar, lembrarEspaco, mostrar, preencherEspacos, textoDoErro,
} from "./comum.js";

const ligacao = await exigirLigacao();

function falhar(erro) {
  avisar("erro", textoDoErro(erro));
  mostrar("reconectar", !!erro.reconectar);
}

elemento("reconectar").addEventListener("click", irConectar);

elemento("formulario").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const title = elemento("titulo").value.trim();
  const spaceId = elemento("espaco").value;
  avisar("erro");
  avisar("criada");
  if (!title) return avisar("erro", "Escreva o que precisa ser feito.");
  if (!spaceId) return avisar("erro", "Escolha um espaço.");
  elemento("criar").disabled = true;
  try {
    const { number } = await chamar(ligacao, "task", {
      spaceId,
      title,
      description: elemento("detalhes").value.trim() || undefined,
    });
    await lembrarEspaco(spaceId);
    evento.target.reset();
    elemento("espaco").value = spaceId;
    avisar("criada", `Tarefa ${number} criada: ${title}`);
    elemento("titulo").focus();
  } catch (erro) {
    falhar(erro);
  } finally {
    elemento("criar").disabled = false;
  }
});

if (ligacao) {
  try {
    const { spaces } = await chamar(ligacao, "status");
    await preencherEspacos(elemento("espaco"), spaces);
    if (!spaces.length) avisar("erro", "Você não tem espaços onde possa criar.");
  } catch (erro) {
    falhar(erro);
  }
}
