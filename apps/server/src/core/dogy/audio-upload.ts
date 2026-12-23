import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';

const MAX_AUDIO_BYTES = 100 * 1024 * 1024;
// Some recorders label an audio-only file as video/webm or video/mp4.
const AUDIO_MIME = /^(audio\/[\w.+-]+|video\/(webm|mp4))$/;

/** The audio of a multipart request, and the text fields sent before it. */
export async function readAudioUpload(req: any) {
  let mime = '';
  let data: Buffer;
  let fields: Record<string, any> = {};
  try {
    const file = await req.file({
      limits: { fileSize: MAX_AUDIO_BYTES, files: 1 },
    });
    mime = file?.mimetype?.split(';')[0] ?? '';
    data = await file?.toBuffer();
    fields = file?.fields ?? {};
  } catch (err: any) {
    if (err?.statusCode === 413) {
      throw new PayloadTooLargeException('The audio is larger than 100 MB');
    }
    throw err;
  }
  if (!data?.length || !AUDIO_MIME.test(mime)) {
    throw new BadRequestException('Send an audio file');
  }
  return { mime, data, field: (name: string) => fields[name]?.value };
}
