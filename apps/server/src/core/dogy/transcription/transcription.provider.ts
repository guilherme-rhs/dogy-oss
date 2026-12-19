import { ParsedSegment } from './transcript-parser';

export const TRANSCRIPTION_PROVIDER = 'DOGY_TRANSCRIPTION_PROVIDER';

/**
 * Integration point for automatic transcription. To turn it on, write a class
 * that sends the audio to the chosen service and returns the segments, then
 * register it in DogyModule in place of NoTranscriptionProvider. Its key must
 * come from an environment variable. Nothing here calls a paid service.
 */
export interface TranscriptionProvider {
  readonly name: string;
  readonly configured: boolean;
  transcribe(audio: Buffer, mime: string): Promise<ParsedSegment[]>;
}

export class NoTranscriptionProvider implements TranscriptionProvider {
  readonly name = 'nenhum';
  readonly configured = false;

  async transcribe(): Promise<ParsedSegment[]> {
    throw new Error('No transcription provider is configured');
  }
}
