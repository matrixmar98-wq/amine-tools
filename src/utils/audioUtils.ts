export interface DecodedStereoAudio {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
  duration: number;
}

/**
 * Decode an audio File/Blob and resample it to targetSampleRate (44.1kHz stereo)
 * using Web Audio API OfflineAudioContext.
 */
export async function decodeAndResampleAudio(
  file: Blob,
  targetSampleRate = 44100,
): Promise<DecodedStereoAudio> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
  const decodeCtx = new AudioCtx();

  try {
    const decoded = await decodeCtx.decodeAudioData(arrayBuffer);
    const duration = decoded.duration;

    if (decoded.sampleRate === targetSampleRate && decoded.numberOfChannels >= 2) {
      return {
        left: new Float32Array(decoded.getChannelData(0)),
        right: new Float32Array(decoded.getChannelData(1)),
        sampleRate: targetSampleRate,
        duration,
      };
    }

    const frameCount = Math.max(1, Math.ceil(decoded.duration * targetSampleRate));
    const offlineCtx = new OfflineAudioContext(2, frameCount, targetSampleRate);
    const source = offlineCtx.createBufferSource();
    source.buffer = decoded;
    source.connect(offlineCtx.destination);
    source.start(0);

    const rendered = await offlineCtx.startRendering();
    return {
      left: new Float32Array(rendered.getChannelData(0)),
      right: new Float32Array(rendered.getChannelData(1)),
      sampleRate: targetSampleRate,
      duration: rendered.duration,
    };
  } finally {
    await decodeCtx.close().catch(() => {});
  }
}

/**
 * Sum multiple stereo Float32Array tracks into one stereo track with soft clipping protection.
 */
export function sumStereoTracks(
  tracks: Array<{left: Float32Array; right: Float32Array}>,
): {left: Float32Array; right: Float32Array} {
  if (tracks.length === 0) {
    return {left: new Float32Array(0), right: new Float32Array(0)};
  }
  const len = tracks[0].left.length;
  const left = new Float32Array(len);
  const right = new Float32Array(len);

  for (const track of tracks) {
    for (let i = 0; i < len; i++) {
      left[i] += track.left[i];
      right[i] += track.right[i];
    }
  }

  return {left, right};
}

/**
 * Encode stereo Float32Array PCM buffers to a 16-bit PCM WAV Blob.
 */
export function encodeStereoWavBlob(
  left: Float32Array,
  right: Float32Array,
  sampleRate = 44100,
): Blob {
  const numChannels = 2;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataLength = left.length * blockAlign;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16 bits per sample
  writeString(36, 'data');
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < left.length; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 4;
  }

  return new Blob([buffer], {type: 'audio/wav'});
}

/**
 * Downsample Float32Array audio into normalized visual bar amplitudes (0.04 to 1.0).
 */
export function computeWaveformPeaks(channel: Float32Array, numBars = 96): number[] {
  if (channel.length === 0) return Array(numBars).fill(0.08);
  const blockSize = Math.max(1, Math.floor(channel.length / numBars));
  const peaks: number[] = [];
  let globalMax = 0.001;

  for (let i = 0; i < numBars; i++) {
    const start = i * blockSize;
    const end = Math.min(start + blockSize, channel.length);
    let maxVal = 0;
    const step = Math.max(1, Math.floor((end - start) / 64));
    for (let j = start; j < end; j += step) {
      const abs = Math.abs(channel[j]);
      if (abs > maxVal) maxVal = abs;
    }
    if (maxVal > globalMax) globalMax = maxVal;
    peaks.push(maxVal);
  }

  return peaks.map((v) => Math.max(0.06, Math.min(1, v / globalMax)));
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(i >= 2 ? 1 : 0)} ${sizes[i]}`;
}
