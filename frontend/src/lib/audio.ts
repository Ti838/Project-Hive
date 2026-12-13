export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return window.btoa(binary);
}

export async function audioBlobToPcm16Base64(blob: Blob): Promise<string> {
  const AudioContextConstructor = window.AudioContext;
  if (!AudioContextConstructor) {
    throw new Error('Audio conversion is not supported by this browser.');
  }

  const context = new AudioContextConstructor();
  try {
    const audio = await context.decodeAudioData(await blob.arrayBuffer());
    if (audio.duration > 45) {
      throw new Error('Luna voice-note translation supports recordings up to 45 seconds.');
    }

    const outputLength = Math.floor(audio.length * 16000 / audio.sampleRate);
    const pcmBuffer = new ArrayBuffer(outputLength * 2);
    const view = new DataView(pcmBuffer);
    const channels = Array.from({ length: audio.numberOfChannels }, (_, index) =>
      audio.getChannelData(index)
    );

    for (let index = 0; index < outputLength; index += 1) {
      const sourcePosition = index * audio.sampleRate / 16000;
      const sourceIndex = Math.floor(sourcePosition);
      const nextIndex = Math.min(sourceIndex + 1, audio.length - 1);
      const fraction = sourcePosition - sourceIndex;
      let sample = 0;
      channels.forEach((channel) => {
        sample += channel[sourceIndex] * (1 - fraction) + channel[nextIndex] * fraction;
      });
      sample /= channels.length;
      const pcmSample = Math.max(-1, Math.min(1, sample));
      view.setInt16(index * 2, pcmSample < 0 ? pcmSample * 0x8000 : pcmSample * 0x7fff, true);
    }

    return arrayBufferToBase64(pcmBuffer);
  } finally {
    await context.close();
  }
}
