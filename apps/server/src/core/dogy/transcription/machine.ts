import { execFile } from 'node:child_process';
import * as os from 'node:os';

const GB = 1024 ** 3;

export interface Machine {
  ramGb: number;
  cpu: string;
  threads: number;
  /** Only an NVIDIA card can run the local transcription for now. */
  gpu: { name: string; memoryGb: number } | null;
}

export interface WhisperModel {
  id: string;
  label: string;
  quality: string;
  bytes: number;
  sha256: string;
}

/**
 * The models of whisper.cpp (MIT), from its own page at Hugging Face, from the
 * lightest to the best. The hash is checked after each download.
 */
export const WHISPER_MODELS: WhisperModel[] = [
  {
    id: 'tiny-q5_1',
    label: 'Mínimo',
    quality: 'Erra bastante. Só para PC muito fraco.',
    bytes: 32_152_673,
    sha256: '818710568da3ca15689e31a743197b520007872ff9576237bda97bd1b469c3d7',
  },
  {
    id: 'base-q5_1',
    label: 'Leve',
    quality: 'Entende o geral, troca palavras.',
    bytes: 59_707_625,
    sha256: '422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898',
  },
  {
    id: 'small-q5_1',
    label: 'Médio',
    quality: 'Bom para áudio limpo.',
    bytes: 190_085_487,
    sha256: 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb',
  },
  {
    id: 'large-v3-turbo-q5_0',
    label: 'Completo',
    quality: 'O melhor daqui. Pede placa de vídeo NVIDIA.',
    bytes: 574_041_195,
    sha256: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2',
  },
];

export interface Recommendation {
  model: string;
  weak: boolean;
  reason: string;
}

export function recommend(machine: Machine): Recommendation {
  if (machine.gpu && machine.gpu.memoryGb >= 4) {
    return {
      model: 'large-v3-turbo-q5_0',
      weak: false,
      reason: `A placa ${machine.gpu.name} dá conta do modelo completo.`,
    };
  }
  if (machine.ramGb >= 7.5 && machine.threads >= 8) {
    return {
      model: 'small-q5_1',
      weak: false,
      reason:
        'Sem placa de vídeo compatível, o processador dá conta do modelo médio.',
    };
  }
  if (machine.ramGb >= 3.5 && machine.threads >= 4) {
    return {
      model: 'base-q5_1',
      weak: true,
      reason:
        'Esta máquina é fraca para transcrever. O modelo leve funciona, mas demora e erra mais.',
    };
  }
  return {
    model: 'tiny-q5_1',
    weak: true,
    reason:
      'Esta máquina é muito fraca para transcrever. Pode travar durante a transcrição e o texto vai sair com muitos erros.',
  };
}

export const isHeavier = (model: string, than: string) =>
  WHISPER_MODELS.findIndex(({ id }) => id === model) >
  WHISPER_MODELS.findIndex(({ id }) => id === than);

/** Reads the answer of nvidia-smi: one "name, MiB" for each card. */
export function parseGpus(output: string): Machine['gpu'] {
  const cards = output
    .split('\n')
    .map((line) => line.trim().match(/^(.+),\s*(\d+)$/))
    .filter(Boolean)
    .map(([, name, mib]) => ({
      name,
      memoryGb: Math.round((Number(mib) / 1024) * 10) / 10,
    }));
  return cards.sort((a, b) => b.memoryGb - a.memoryGb)[0] ?? null;
}

const readGpu = () =>
  new Promise<Machine['gpu']>((resolve) => {
    execFile(
      'nvidia-smi',
      ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits'],
      { timeout: 5_000, windowsHide: true },
      (err, stdout) => resolve(err ? null : parseGpus(stdout)),
    );
  });

let known: Promise<Machine> | undefined;

/** The computer where the Dogy server runs, not the one with the browser. */
export function readMachine(): Promise<Machine> {
  known ??= readGpu().then((gpu) => ({
    ramGb: Math.round((os.totalmem() / GB) * 10) / 10,
    cpu: os.cpus()[0]?.model.trim() ?? 'desconhecido',
    threads: os.availableParallelism(),
    gpu,
  }));
  return known;
}
