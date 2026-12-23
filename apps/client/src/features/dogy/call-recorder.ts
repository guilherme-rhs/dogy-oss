export type RecordingSource = "microfone" | "chamada";

/** With a message for the person. */
export class RecordingError extends Error {
  /** `soundFailed`: worth another try with `simpleSound` changed. */
  constructor(
    message: string,
    readonly soundFailed = false,
  ) {
    super(message);
  }
}

export interface CallRecording {
  recorder: MediaRecorder;
  release: () => void;
  /** Only the microphone is being heard, not the call. */
  callIsSilent: () => boolean;
}

/**
 * Speech needs little: about 22 MB an hour, so a long call fits in the 100 MB
 * that the server takes.
 */
const BITS = 48_000;

async function openMicrophone(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
  } catch (err) {
    throw new RecordingError(
      `Não consegui usar o microfone. Confira se há um ligado e se o navegador tem permissão. (código: ${(err as Error)?.name ?? "Error"})`,
    );
  }
}

/** Nobody reads the share window and answers it this fast. */
const BLOCKED_MS = 300;

/** Why the call did not open, and what to do. The code helps support. */
export function explainCallError(err: unknown, elapsedMs: number) {
  const { name = "Error", message = "" } = (err ?? {}) as Error;
  const fail = (text: string, soundFailed = false) =>
    new RecordingError(
      `A gravação não começou. ${text} (código: ${name})`,
      soundFailed,
    );
  if (name === "NotAllowedError") {
    if (/system/i.test(message)) {
      return fail(
        "O Windows bloqueou a captura de tela. Libere o navegador nas configurações de privacidade do Windows e tente de novo.",
      );
    }
    if (/policy/i.test(message) || elapsedMs < BLOCKED_MS) {
      return fail(
        "O navegador bloqueou o compartilhamento. Se o computador é da empresa, peça a liberação à TI.",
      );
    }
    return fail(
      "O compartilhamento foi cancelado. Tente de novo, escolha a chamada e clique em Compartilhar.",
    );
  }
  if (name === "NotReadableError" && /video/i.test(message)) {
    return fail(
      "O Windows não deixou abrir essa tela ou janela. Deixe a janela aberta, sem minimizar, ou escolha outra opção.",
    );
  }
  if (name === "NotReadableError") {
    return fail(
      "O som não abriu neste computador. Tente de novo. Se repetir, escolha a aba da chamada ou a janela do programa.",
      true,
    );
  }
  if (name === "InvalidStateError") {
    return fail("O navegador precisa de um novo clique. Tente de novo.");
  }
  return fail("O navegador não conseguiu abrir a chamada. Tente de novo.");
}

/**
 * The browser asks which tab, window or screen to share, and shows a bar while
 * it lasts. Dogy takes only its sound: the image is not recorded.
 *
 * `restrictOwnAudio` leaves out the sound of this page. It also makes Chrome
 * open the sound of the screen in another way. The usual way fails on sound
 * devices with many channels (NotReadableError). `simpleSound` is the usual
 * way, for a computer where this one fails.
 */
async function openCall(simpleSound: boolean): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new RecordingError(
      "Este navegador não grava o som de outra aba. Use o Chrome ou o Edge no computador.",
    );
  }
  const askedAt = performance.now();
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 1 },
      // Cleaning is for a microphone. It spoils the sound of a call.
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        ...(!simpleSound && { restrictOwnAudio: true }),
      },
      systemAudio: "include",
      // The window of a program brings the sound of that program.
      windowAudio: "window",
      // The sound switch of the share window starts on.
      audioSelection: "preferred",
      selfBrowserSurface: "exclude",
    } as DisplayMediaStreamOptions);
  } catch (err) {
    throw explainCallError(err, performance.now() - askedAt);
  }
  if (stream.getAudioTracks().length === 0) {
    stream.getTracks().forEach((track) => track.stop());
    throw new RecordingError(
      "A gravação não começou. A chamada veio sem som. Tente de novo e deixe ligado o áudio, na parte de baixo da janela de escolha. (código: NoAudioTrack)",
    );
  }
  return stream;
}

/** A pause this long in a call is worth a warning. */
const SILENCE_MS = 15_000;
const SOUND_LEVEL = 0.001;

/** Tells if nothing is heard from the call for a while. Ask it often. */
function listenForSilence(source: MediaStreamAudioSourceNode) {
  const analyser = source.context.createAnalyser();
  // More than half a second of sound, so that few sounds are missed.
  analyser.fftSize = 32768;
  source.connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  let heardAt = Date.now();
  return () => {
    analyser.getFloatTimeDomainData(samples);
    if (samples.some((value) => Math.abs(value) > SOUND_LEVEL)) {
      heardAt = Date.now();
    }
    return Date.now() - heardAt > SILENCE_MS;
  };
}

export async function openRecording(
  source: RecordingSource,
  onCallEnd: () => void,
  simpleSound = false,
): Promise<CallRecording> {
  const streams: MediaStream[] = [];
  let context: AudioContext | null = null;
  let callIsSilent = () => false;
  const release = () => {
    streams.forEach((stream) =>
      stream.getTracks().forEach((track) => track.stop()),
    );
    void context?.close();
  };
  try {
    // The call first: the browser only asks for it right after the click.
    if (source === "chamada") streams.push(await openCall(simpleSound));
    streams.push(await openMicrophone());

    let sound = streams[0];
    if (source === "chamada") {
      context = new AudioContext();
      await context.resume();
      const mixed = context.createMediaStreamDestination();
      for (const stream of streams) {
        const node = context.createMediaStreamSource(
          new MediaStream(stream.getAudioTracks()),
        );
        node.connect(mixed);
        if (stream === streams[0]) callIsSilent = listenForSilence(node);
      }
      sound = mixed.stream;
      streams[0]
        .getTracks()
        .forEach((track) => track.addEventListener("ended", onCallEnd));
    }
    return {
      recorder: new MediaRecorder(sound, { audioBitsPerSecond: BITS }),
      release,
      callIsSilent,
    };
  } catch (err) {
    release();
    throw err;
  }
}
