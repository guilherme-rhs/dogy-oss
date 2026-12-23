interface Speech {
  speaker: string | null;
  text: string;
}

export const asLine = ({ speaker, text }: Speech) =>
  speaker ? `${speaker}: ${text}` : text;

/**
 * A text for everybody, without the speech it was made from. A short speech,
 * such as "ok", only leaves when it is a whole line: inside a sentence it is
 * just a word.
 */
export function withoutSpeech(
  text: string | null | undefined,
  picked: Speech[],
): string | null {
  let result = (text ?? '').replace(/\r\n?/g, '\n');
  for (const speech of picked) {
    for (const said of [asLine(speech), speech.text.trim()]) {
      if (!said) continue;
      if (said.length >= 20) result = result.split(said).join('');
      result = result
        .split('\n')
        .filter((line) => line.trim() !== said)
        .join('\n');
    }
  }
  return result.replace(/\n{3,}/g, '\n\n').trim() || null;
}
