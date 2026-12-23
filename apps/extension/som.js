// Abre o som da chamada e do microfone, e explica cada falha. As mesmas regras valem no
// Dogy, em call-recorder.ts.
import { Aviso } from "./comum.js";

/** Ninguém lê e responde à janela de escolha em tão pouco tempo. */
const BLOQUEIO_MS = 300;

/** O código ajuda o suporte. `somFalhou`: vale tentar com `somSimples` trocado. */
export function explicarFalha(erro, demorou) {
  const { name = "Error", message = "" } = erro ?? {};
  const aviso = (texto, somFalhou = false) =>
    Object.assign(new Aviso(`A gravação não começou. ${texto} (código: ${name})`), { somFalhou });
  if (name === "NotAllowedError") {
    if (/system/i.test(message)) {
      return aviso("O Windows bloqueou a captura de tela. Libere o navegador nas configurações de privacidade do Windows e tente de novo.");
    }
    if (/policy/i.test(message) || demorou < BLOQUEIO_MS) {
      return aviso("O navegador bloqueou o compartilhamento. Se o computador é da empresa, peça a liberação à TI.");
    }
    return aviso("O compartilhamento foi cancelado. Tente de novo, escolha a chamada e clique em Compartilhar.");
  }
  if (name === "NotReadableError" && /video/i.test(message)) {
    return aviso("O Windows não deixou abrir essa tela ou janela. Deixe a janela aberta, sem minimizar, ou escolha outra opção.");
  }
  if (name === "NotReadableError") {
    return aviso("O som não abriu neste computador. Tente de novo. Se repetir, escolha a aba da chamada ou a janela do programa.", true);
  }
  if (name === "InvalidStateError") {
    return aviso("O navegador precisa de um novo clique. Tente de novo.");
  }
  return aviso("O navegador não conseguiu abrir a chamada. Tente de novo.");
}

/**
 * `restrictOwnAudio` deixa de fora o som desta janela. Com ele, o Chrome também abre o som da
 * tela de outro jeito: o comum falha em aparelhos de som com muitos canais (NotReadableError).
 * `somSimples` é o jeito comum, para um computador onde este falhe.
 */
export async function abrirChamada(somSimples = false) {
  const pediu = performance.now();
  let som;
  try {
    som = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 1 },
      // Limpeza é para microfone. No som da chamada, ela estraga.
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        ...(!somSimples && { restrictOwnAudio: true }),
      },
      systemAudio: "include",
      // A janela de um programa traz o som daquele programa.
      windowAudio: "window",
      // O áudio já vem ligado na janela de escolha.
      audioSelection: "preferred",
      selfBrowserSurface: "exclude",
    });
  } catch (erro) {
    throw explicarFalha(erro, performance.now() - pediu);
  }
  if (!som.getAudioTracks().length) {
    som.getTracks().forEach((faixa) => faixa.stop());
    throw new Aviso("A gravação não começou. A chamada veio sem som. Tente de novo e deixe ligado o áudio, na parte de baixo da janela de escolha. (código: NoAudioTrack)");
  }
  return som;
}

export async function abrirMicrofone() {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
  } catch (erro) {
    throw new Aviso(`Não consegui usar o microfone. Dê a permissão ou desmarque o microfone. (código: ${erro?.name ?? "Error"})`);
  }
}

/** Uma pausa deste tamanho na chamada merece um aviso. */
const SILENCIO_MS = 15_000;
const NIVEL = 0.001;

/** Diz se faz tempo que nada se ouve da chamada. Pergunte sempre. */
export function ouvirSilencio(no) {
  const medidor = no.context.createAnalyser();
  // Mais de meio segundo de som, para perder pouco entre uma pergunta e outra.
  medidor.fftSize = 32768;
  no.connect(medidor);
  const amostras = new Float32Array(medidor.fftSize);
  let ouviu = Date.now();
  return () => {
    medidor.getFloatTimeDomainData(amostras);
    if (amostras.some((valor) => Math.abs(valor) > NIVEL)) ouviu = Date.now();
    return Date.now() - ouviu > SILENCIO_MS;
  };
}
