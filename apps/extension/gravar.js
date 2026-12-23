// A gravação acontece nesta janela, sempre visível, e só começa pelo clique da pessoa.
import {
  Aviso, avisar, chamar, elemento, exigirLigacao, guardarLigacao, irConectar, lembrarEspaco, lerCodigo, mostrar,
  preencherEspacos, relogio, textoDoErro,
} from "./comum.js";
import { abrirChamada, abrirMicrofone, ouvirSilencio } from "./som.js";

const PARTES = ["preparar", "gravando", "guardando", "falhou", "pronta", "sem-dogy"];
// Fala precisa de pouco: uns 22 MB por hora. O Dogy aceita até 100 MB.
const BITS = 48_000;

let ligacao = await exigirLigacao();
/** Som ainda não guardado no Dogy: { audio, titulo, espaco, inicio } */
let pendente = null;
let gravador = null;
let reuniao = null;
/** Outro jeito de abrir o som, depois de uma falha dele. */
let somSimples = false;

const irPara = (parte) => PARTES.forEach((id) => mostrar(id, id === parte));
const avisarAntesDeSair = (evento) => evento.preventDefault();
const emRisco = (sim) =>
  window[sim ? "addEventListener" : "removeEventListener"]("beforeunload", avisarAntesDeSair);

async function comecar() {
  const titulo = elemento("titulo").value.trim();
  const espaco = elemento("espaco").value;
  const fontes = [];
  const mesa = new AudioContext();
  const soltar = () => {
    fontes.forEach((fonte) => fonte.getTracks().forEach((faixa) => faixa.stop()));
    mesa.close();
  };
  try {
    if (!titulo || !espaco) throw new Aviso("Confira o título e o espaço.");
    fontes.push(await abrirChamada(somSimples));
    if (elemento("com-microfone").checked) fontes.push(await abrirMicrofone());
    await mesa.resume();
    const saida = mesa.createMediaStreamDestination();
    const nos = fontes.map((fonte) =>
      mesa.createMediaStreamSource(new MediaStream(fonte.getAudioTracks())),
    );
    nos.forEach((no) => no.connect(saida));
    const semSom = ouvirSilencio(nos[0]);
    const partes = [];
    const inicio = Date.now();
    gravador = new MediaRecorder(saida.stream, { audioBitsPerSecond: BITS });
    gravador.ondataavailable = ({ data }) => partes.push(data);
    gravador.onstop = () => {
      clearInterval(contagem);
      soltar();
      chrome.storage.session.remove("gravandoDesde");
      document.title = "Gravar chamada";
      const audio = new Blob(partes, { type: gravador.mimeType });
      pendente = { audio, titulo, espaco, inicio };
      guardar();
    };
    // Quem para de compartilhar pela barra do navegador também para a gravação.
    fontes[0].getTracks().forEach((faixa) => faixa.addEventListener("ended", parar));
    gravador.start(1000);

    const contar = () => {
      const tempo = relogio(Date.now() - inicio);
      elemento("tempo").textContent = tempo;
      const silencio = semSom();
      mostrar("sem-som", silencio);
      document.title = silencio ? `⚠ ${tempo} Sem som da chamada` : `● ${tempo} Gravando`;
    };
    const contagem = setInterval(contar, 500);
    contar();
    emRisco(true);
    irPara("gravando");
    await chrome.storage.session.set({ gravandoDesde: inicio });
  } catch (erro) {
    if (gravador?.state !== "recording") soltar();
    throw erro;
  }
}

function parar() {
  if (gravador?.state === "recording") gravador.stop();
}

async function guardar() {
  irPara("guardando");
  const { audio, titulo, espaco, inicio } = pendente;
  const corpo = new FormData();
  // Os campos vão antes do arquivo: o servidor lê nesta ordem.
  corpo.append("spaceId", espaco);
  corpo.append("title", titulo);
  corpo.append("startsAt", new Date(inicio).toISOString());
  corpo.append("file", audio, "chamada.webm");
  try {
    ({ id: reuniao } = await chamar(ligacao, "recording", corpo));
    pendente = null;
    emRisco(false);
    await lembrarEspaco(espaco);
    await chrome.storage.session.set({ guardada: { id: reuniao, em: Date.now() } });
    irPara("pronta");
  } catch (erro) {
    elemento("motivo").textContent = textoDoErro(erro);
    mostrar("novo-codigo", !!erro.reconectar);
    irPara("falhou");
  }
}

async function tentarDeNovo() {
  // Uma ligação vencida no meio da chamada não pode custar a gravação.
  const nova = lerCodigo(elemento("codigo").value);
  if (nova) {
    if (nova.endereco !== ligacao.endereco) {
      elemento("motivo").textContent = "Use um código do mesmo Dogy.";
      return;
    }
    ligacao = nova;
    await guardarLigacao(nova);
    elemento("codigo").value = "";
  }
  await guardar();
}

function baixar() {
  const url = URL.createObjectURL(pendente.audio);
  const link = document.createElement("a");
  link.href = url;
  link.download = "chamada.webm";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function preparar() {
  avisar("erro");
  elemento("avisei").checked = false;
  elemento("comecar").disabled = true;
  elemento("comecar").textContent = "Começar a gravar";
  const agora = new Date();
  elemento("titulo").value = `Chamada de ${agora.toLocaleDateString("pt-BR")}, ${agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  try {
    const { spaces } = await chamar(ligacao, "status");
    if (!spaces.length) throw new Aviso("Você não tem espaços onde possa criar.");
    await preencherEspacos(elemento("espaco"), spaces);
    irPara("preparar");
  } catch (erro) {
    elemento("motivo-dogy").textContent = textoDoErro(erro);
    irPara("sem-dogy");
  }
}

elemento("avisei").addEventListener("change", ({ target }) => {
  elemento("comecar").disabled = !target.checked;
});
elemento("formulario").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  if (!elemento("avisei").checked) return;
  avisar("erro");
  elemento("comecar").disabled = true;
  try {
    await comecar();
  } catch (erro) {
    if (erro.somFalhou) somSimples = !somSimples;
    avisar("erro", textoDoErro(erro));
    elemento("comecar").textContent = "Tentar de novo";
    elemento("comecar").disabled = false;
  }
});
elemento("parar").addEventListener("click", parar);
elemento("tentar").addEventListener("click", tentarDeNovo);
elemento("baixar").addEventListener("click", baixar);
elemento("outra").addEventListener("click", preparar);
elemento("recarregar").addEventListener("click", preparar);
elemento("reconectar").addEventListener("click", irConectar);
elemento("abrir").addEventListener("click", () =>
  chrome.runtime.sendMessage({ pedido: "reunioes", id: reuniao }),
);

if (ligacao) await preparar();
