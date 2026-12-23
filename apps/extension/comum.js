// Ligação com o Dogy, usada pelas telas da extensão. Os sites não enxergam nada daqui.

const CODIGO = /^(https?:\/\/[^/#\s]+)#(dogy_pat_[\w-]{43})$/;

/** Mensagem pronta para a pessoa. `reconectar`: a ligação não vale mais. */
export class Aviso extends Error {
  constructor(texto, reconectar = false) {
    super(texto);
    this.reconectar = reconectar;
  }
}

/** O código criado no Dogy junta o endereço e o token: https://endereco#token */
export function lerCodigo(texto) {
  const partes = texto.trim().match(CODIGO);
  return partes && { endereco: partes[1], token: partes[2] };
}

/** Só o endereço do Dogy da pessoa. A regra do navegador não separa portas. */
export function permissaoDe(endereco) {
  const { protocol, hostname } = new URL(endereco);
  return { origins: [`${protocol}//${hostname}/*`] };
}

export async function lerLigacao() {
  const { ligacao } = await chrome.storage.local.get("ligacao");
  return ligacao ?? null;
}

export async function guardarLigacao(ligacao) {
  await chrome.storage.local.set({ ligacao });
}

export async function desligar() {
  const ligacao = await lerLigacao();
  await chrome.storage.local.remove(["ligacao", "ultimoEspaco"]);
  if (ligacao) {
    await chrome.permissions.remove(permissaoDe(ligacao.endereco)).catch(() => {});
  }
}

/** Uma chamada ao Dogy. A extensão só conhece estas: status, task e recording. */
export async function chamar(ligacao, acao, corpo) {
  const emArquivo = corpo instanceof FormData;
  let resposta;
  try {
    resposta = await fetch(`${ligacao.endereco}/api/dogy/extension/${acao}`, {
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      headers: {
        Authorization: `Bearer ${ligacao.token}`,
        ...(!emArquivo && { "Content-Type": "application/json" }),
      },
      body: emArquivo ? corpo : JSON.stringify(corpo ?? {}),
    });
  } catch {
    throw new Aviso("Não consegui falar com o Dogy. Confira se ele está ligado e se há internet.");
  }
  if (resposta.ok) return (await resposta.json()).data;
  switch (resposta.status) {
    case 401:
      throw new Aviso("A ligação com o Dogy venceu ou foi revogada. Conecte de novo.", true);
    case 403:
      throw new Aviso("Você não pode criar neste espaço.");
    case 413:
      throw new Aviso("A gravação passou do tamanho que o Dogy aceita. Baixe o arquivo.");
    case 429:
      throw new Aviso("Muitas chamadas seguidas. Espere um minuto e tente de novo.");
    case 404:
      throw new Aviso("Este Dogy ainda não aceita a extensão. Peça para atualizar.");
    default:
      throw new Aviso("O Dogy não conseguiu guardar. Tente de novo.");
  }
}

export const textoDoErro = (erro) =>
  erro instanceof Aviso ? erro.message : "Algo deu errado. Tente de novo.";

export const elemento = (id) => document.getElementById(id);

export function mostrar(id, visivel = true) {
  elemento(id).hidden = !visivel;
}

export function avisar(id, texto) {
  elemento(id).textContent = texto ?? "";
  mostrar(id, !!texto);
}

export async function preencherEspacos(select, espacos) {
  const { ultimoEspaco } = await chrome.storage.local.get("ultimoEspaco");
  select.replaceChildren(
    ...espacos.map(({ id, name }) => new Option(name, id, false, id === ultimoEspaco)),
  );
}

export const lembrarEspaco = (id) => chrome.storage.local.set({ ultimoEspaco: id });

/** Leva para a tela de conectar quem ainda não conectou, e volta depois. */
export async function exigirLigacao() {
  const ligacao = await lerLigacao();
  if (!ligacao) irConectar();
  return ligacao;
}

export function irConectar() {
  const volta = location.pathname.slice(1);
  location.replace(`conectar.html?volta=${encodeURIComponent(volta)}`);
}

export const relogio = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const par = (n) => String(n).padStart(2, "0");
  const horas = Math.floor(s / 3600);
  return `${horas ? `${horas}:` : ""}${par(Math.floor(s / 60) % 60)}:${par(s % 60)}`;
};
