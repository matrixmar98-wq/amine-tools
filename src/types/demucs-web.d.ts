declare module 'demucs-web' {
  import type * as ortType from 'onnxruntime-web';

  export interface DemucsProgressInfo {
    progress: number;
    currentSegment: number;
    totalSegments: number;
  }

  export interface DemucsProcessorOptions {
    ort: typeof ortType;
    modelPath?: string;
    sessionOptions?: ortType.InferenceSession.SessionOptions;
    onProgress?: (info: DemucsProgressInfo) => void;
    onLog?: (phase: string, message: string) => void;
    onDownloadProgress?: (loaded: number, total: number) => void;
  }

  export interface StereoChannelData {
    left: Float32Array;
    right: Float32Array;
  }

  export interface DemucsSeparationResult {
    drums: StereoChannelData;
    bass: StereoChannelData;
    other: StereoChannelData;
    vocals: StereoChannelData;
  }

  export class DemucsProcessor {
    onProgress: (info: DemucsProgressInfo) => void;
    constructor(options?: DemucsProcessorOptions);
    loadModel(modelPathOrBuffer?: string | ArrayBuffer): Promise<ortType.InferenceSession>;
    separate(leftChannel: Float32Array, rightChannel: Float32Array): Promise<DemucsSeparationResult>;
  }

  export const CONSTANTS: {
    SAMPLE_RATE: number;
    FFT_SIZE: number;
    HOP_SIZE: number;
    TRAINING_SAMPLES: number;
    MODEL_SPEC_BINS: number;
    MODEL_SPEC_FRAMES: number;
    SEGMENT_OVERLAP: number;
    TRACKS: readonly ['drums', 'bass', 'other', 'vocals'];
    DEFAULT_MODEL_URL: string;
  };
}
