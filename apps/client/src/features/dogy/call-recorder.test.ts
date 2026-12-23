import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openRecording, RecordingError } from "./call-recorder";
import { abrirChamada, ouvirSilencio } from "../../../../extension/som.js";

const getDisplayMedia = vi.fn();
const getUserMedia = vi.fn();

function fakeStream(kinds: string[]) {
  const tracks = kinds.map((kind) => ({
    kind,
    stop: vi.fn(),
    addEventListener: vi.fn(),
  }));
  return {
    getTracks: () => tracks,
    getAudioTracks: () => tracks.filter((track) => track.kind === "audio"),
  };
}

let level = 0;
const source = () => ({
  connect: vi.fn(),
  context: {
    createAnalyser: () => ({
      fftSize: 0,
      getFloatTimeDomainData: (samples: Float32Array) => samples.fill(level),
    }),
  },
});

const recorderStarted = vi.fn();
const contextClosed = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  level = 0;
  vi.stubGlobal("navigator", {
    mediaDevices: { getDisplayMedia, getUserMedia },
  });
  vi.stubGlobal(
    "AudioContext",
    class {
      resume = async () => {};
      close = contextClosed;
      createMediaStreamDestination = () => ({ stream: {} });
      createMediaStreamSource = source;
    },
  );
  vi.stubGlobal("MediaStream", class {});
  vi.stubGlobal(
    "MediaRecorder",
    class {
      constructor() {
        recorderStarted();
      }
    },
  );
  getUserMedia.mockResolvedValue(fakeStream(["audio"]));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

/** The person takes `ms` to answer the share window. */
const refuse = (name: string, message: string, ms = 2000) =>
  getDisplayMedia.mockImplementation(async () => {
    vi.advanceTimersByTime(ms);
    throw new DOMException(message, name);
  });

const FAILURES = [
  ["cancelled", "NotAllowedError", "Permission denied", 2000, /cancelado/],
  [
    "Windows",
    "NotAllowedError",
    "Permission denied by system",
    2000,
    /O Windows bloqueou/,
  ],
  [
    "browser",
    "NotAllowedError",
    "Permission denied",
    5,
    /O navegador bloqueou/,
  ],
  [
    "policy",
    "NotAllowedError",
    "Disallowed by permissions policy",
    2000,
    /O navegador bloqueou/,
  ],
  [
    "sound",
    "NotReadableError",
    "Could not start audio source",
    2000,
    /O som não abriu/,
  ],
  [
    "image",
    "NotReadableError",
    "Could not start video source",
    2000,
    /essa tela ou janela/,
  ],
  [
    "no click",
    "InvalidStateError",
    "Must be handling a user gesture",
    5,
    /novo clique/,
  ],
  ["other", "AbortError", "Failed", 2000, /não conseguiu abrir/],
] as const;

describe.each([
  ["Dogy", (simple?: boolean) => openRecording("chamada", vi.fn(), simple)],
  ["extension", (simple?: boolean) => abrirChamada(simple)],
])("call sound in the %s", (_name, open) => {
  it.each(FAILURES)("explains: %s", async (_case, name, message, ms, text) => {
    refuse(name, message, ms);
    const err = await open().catch((e: Error) => e);
    expect(err.message).toMatch(text);
    expect(err.message).toContain(`(código: ${name})`);
    expect(!!(err.soundFailed ?? err.somFalhou)).toBe(
      /O som/.test(err.message),
    );
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(recorderStarted).not.toHaveBeenCalled();
  });

  it("refuses a call without sound and turns the share off", async () => {
    const stream = fakeStream(["video"]);
    getDisplayMedia.mockResolvedValue(stream);
    const err = await open().catch((e: Error) => e);
    expect(err.message).toMatch(/veio sem som.*\(código: NoAudioTrack\)/);
    expect(stream.getTracks()[0].stop).toHaveBeenCalled();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it("asks for the sound in the way that works, and in the usual way on a retry", async () => {
    getDisplayMedia.mockResolvedValue(fakeStream(["video", "audio"]));
    await open();
    await open(true);
    const [first, second] = getDisplayMedia.mock.calls.map(
      ([options]) => options,
    );
    expect(first).toMatchObject({
      audio: { restrictOwnAudio: true },
      systemAudio: "include",
      windowAudio: "window",
      audioSelection: "preferred",
    });
    expect(second.audio).not.toHaveProperty("restrictOwnAudio");
  });
});

describe("call without sound while recording", () => {
  it.each([
    [
      "Dogy",
      async () => {
        getDisplayMedia.mockResolvedValue(fakeStream(["video", "audio"]));
        return (await openRecording("chamada", vi.fn())).callIsSilent;
      },
    ],
    ["extension", async () => ouvirSilencio(source()) as () => boolean],
  ])(
    "warns after a while in the %s, and stops when it hears",
    async (_n, listen) => {
      const silent = await listen();
      expect(silent()).toBe(false);
      vi.advanceTimersByTime(16_000);
      expect(silent()).toBe(true);
      level = 0.1;
      expect(silent()).toBe(false);
    },
  );

  it("turns the call off when the microphone fails", async () => {
    const call = fakeStream(["video", "audio"]);
    getDisplayMedia.mockResolvedValue(call);
    getUserMedia.mockRejectedValue(new DOMException("x", "NotFoundError"));
    const err = await openRecording("chamada", vi.fn()).catch((e) => e);
    expect(err).toBeInstanceOf(RecordingError);
    expect(err.message).toMatch(/microfone.*NotFoundError/);
    call.getTracks().forEach((t) => expect(t.stop).toHaveBeenCalled());
  });
});
