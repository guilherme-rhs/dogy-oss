export interface ParsedSegment {
  speaker: string | null;
  startMs: number | null;
  endMs: number | null;
  text: string;
}

const CLOCK = String.raw`(?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?`;
const CUE = new RegExp(`^(${CLOCK})\\s*-->\\s*(${CLOCK})`);
// Neither one passes a second "<": a text full of them would be read again
// from each one to the end.
const VOICE = /<v(?:\.[^\s<>]+)?\s([^<>]+)>/;
const TAG = /<[^<>]*>/g;
// "Ana Souza: text". The name is short and has no sentence punctuation.
const SPEAKER = /^(\p{L}[\p{L}\p{N} .'()_-]{0,48}?):\s+(.+)$/su;
// "[00:05] Ana: text"
const LEADING_CLOCK = new RegExp(
  `^[\\[(]?(${CLOCK})[\\])]?\\s*[-–]?\\s*(.+)$`,
  's',
);
// "Ana (00:12): text", or "Ana 0:12" with the text on the next line.
const TRAILING_CLOCK = new RegExp(
  `^(\\p{L}[^:\\[(]{0,48}?)\\s*(?:[\\[(](${CLOCK})[\\])]\\s*:?\\s*(.*)|\\s(${CLOCK}))$`,
  'su',
);

export function clockToMs(clock: string): number {
  const [time, fraction = '0'] = clock.replace(',', '.').split('.');
  const seconds = time
    .split(':')
    .reduce((total, part) => total * 60 + Number(part), 0);
  return seconds * 1000 + Number(fraction.padEnd(3, '0'));
}

function splitSpeaker(text: string): { speaker: string | null; text: string } {
  const match = text.match(SPEAKER);
  return match
    ? { speaker: match[1].trim(), text: match[2].trim() }
    : { speaker: null, text: text.trim() };
}

/** VTT and SRT differ only in details that this reads in the same way. */
function parseCues(content: string): ParsedSegment[] {
  const segments: ParsedSegment[] = [];
  for (const block of content.split(/\n\s*\n/)) {
    const lines = block.split('\n').map((line) => line.trim());
    const cueIndex = lines.findIndex((line) => CUE.test(line));
    if (cueIndex < 0) continue;
    const [, start, end] = lines[cueIndex].match(CUE);
    const raw = lines.slice(cueIndex + 1).join(' ');
    const voice = raw.match(VOICE);
    const text = raw.replace(TAG, '').trim();
    const parsed = voice?.[1].trim()
      ? { speaker: voice[1].trim(), text }
      : splitSpeaker(text);
    if (!parsed.text) continue;
    segments.push({
      ...parsed,
      startMs: clockToMs(start),
      endMs: clockToMs(end),
    });
  }
  return segments;
}

function parseText(content: string): ParsedSegment[] {
  const segments: (Omit<ParsedSegment, 'text'> & { lines: string[] })[] = [];
  const add = ({ text, ...segment }: ParsedSegment) =>
    segments.push({ ...segment, lines: [text] });
  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    const leading = line.match(LEADING_CLOCK);
    if (leading) {
      add({
        ...splitSpeaker(leading[2]),
        startMs: clockToMs(leading[1]),
        endMs: null,
      });
      continue;
    }
    const trailing = line.match(TRAILING_CLOCK);
    if (trailing) {
      add({
        speaker: trailing[1].trim(),
        startMs: clockToMs(trailing[2] ?? trailing[4]),
        endMs: null,
        text: trailing[3] ?? '',
      });
      continue;
    }
    const named = splitSpeaker(line);
    const previous = segments[segments.length - 1];
    if (!named.speaker && previous) {
      previous.lines.push(line);
      continue;
    }
    add({ ...named, startMs: null, endMs: null });
  }
  return segments
    .map(({ lines, ...segment }) => ({
      ...segment,
      text: lines.join(' ').trim(),
    }))
    .filter((segment) => segment.text);
}

/** Reads the text of a txt, vtt or srt transcript. */
export function parseTranscript(content: string): ParsedSegment[] {
  const text = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const segments = text.includes('-->') ? parseCues(text) : parseText(text);
  // A segment without an end runs until the next one starts.
  return segments.map((segment, index) => ({
    ...segment,
    endMs: segment.endMs ?? segments[index + 1]?.startMs ?? null,
  }));
}
