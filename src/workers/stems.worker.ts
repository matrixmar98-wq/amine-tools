import * as ort from 'onnxruntime-web';
import {CONSTANTS, DemucsProcessor} from 'demucs-web';
import {fetchModelWithCache} from '../utils/modelCache';
import {sumStereoTracks} from '../utils/audioUtils';

export const STEMS_MODEL_CACHE_KEY = 'htdemucs-embedded-v1';

interface WorkerSeparateMessage {
  type: 'separate';
  left: Float32Array;
  right: Float32Array;
  origin: string;
  preferWebGpu: boolean;
}

let cachedProcessor: DemucsProcessor | null = null;
let cachedBackend: 'webgpu' | 'wasm' = 'wasm';

async function detectWorkerBackend(preferWebGpu: boolean): Promise<'webgpu' | 'wasm'> {
  if (!preferWebGpu) return 'wasm';
  try {
    const nav = navigator as Navigator & {gpu?: {requestAdapter: () => Promise<unknown>}};
    if ('gpu' in nav && nav.gpu) {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return 'webgpu';
    }
  } catch {
    // Fallback to WASM
  }
  return 'wasm';
}

self.onmessage = async (event: MessageEvent<WorkerSeparateMessage>) => {
  const msg = event.data;
  if (msg.type !== 'separate') return;

  try {
    const origin = msg.origin;
    ort.env.wasm.wasmPaths = `${origin}/ort/`;
    const isIsolated = typeof self.crossOriginIsolated !== 'undefined' && self.crossOriginIsolated;
    ort.env.wasm.numThreads = isIsolated ? Math.min(navigator.hardwareConcurrency || 4, 8) : 1;

    const backend = await detectWorkerBackend(msg.preferWebGpu);

    if (!cachedProcessor || cachedBackend !== backend) {
      cachedBackend = backend;

      self.postMessage({
        type: 'status',
        stage: 'downloading',
        progress: 0,
        backend,
      });

      const {buffer, fromCache} = await fetchModelWithCache(
        CONSTANTS.DEFAULT_MODEL_URL,
        STEMS_MODEL_CACHE_KEY,
        (loaded, total, cachedHit) => {
          self.postMessage({
            type: 'download-progress',
            loaded,
            total,
            fromCache: cachedHit,
          });
        },
      );

      self.postMessage({
        type: 'status',
        stage: 'initializing',
        progress: 0,
        fromCache,
        backend,
      });

      const processor = new DemucsProcessor({
        ort,
        sessionOptions: {
          executionProviders: backend === 'webgpu' ? ['webgpu', 'wasm'] : ['wasm'],
          enableCpuMemArena: false,
          enableMemPattern: false,
        },
        onProgress: ({progress, currentSegment, totalSegments}) => {
          self.postMessage({
            type: 'separation-progress',
            progress,
            currentSegment,
            totalSegments,
          });
        },
      });

      try {
        await processor.loadModel(buffer);
      } catch {
        // Retry with pure WASM if WebGPU session creation fails on a driver
        if (backend === 'webgpu') {
          cachedBackend = 'wasm';
          const wasmProcessor = new DemucsProcessor({
            ort,
            sessionOptions: {
              executionProviders: ['wasm'],
              enableCpuMemArena: false,
              enableMemPattern: false,
            },
            onProgress: ({progress, currentSegment, totalSegments}) => {
              self.postMessage({
                type: 'separation-progress',
                progress,
                currentSegment,
                totalSegments,
              });
            },
          });
          await wasmProcessor.loadModel(buffer);
          cachedProcessor = wasmProcessor;
        } else {
          throw new Error('تعذر تهيئة جلسة ONNX Runtime داخل المتصفح.');
        }
      }

      if (!cachedProcessor) {
        cachedProcessor = processor;
      }
    } else {
      // Re-bind progress callback for subsequent runs
      cachedProcessor.onProgress = ({progress, currentSegment, totalSegments}) => {
        self.postMessage({
          type: 'separation-progress',
          progress,
          currentSegment,
          totalSegments,
        });
      };
    }

    self.postMessage({
      type: 'status',
      stage: 'separating',
      progress: 0,
      backend: cachedBackend,
    });

    const result = await cachedProcessor.separate(msg.left, msg.right);
    const instrumental = sumStereoTracks([result.drums, result.bass, result.other]);

    const transferList: Transferable[] = [
      result.vocals.left.buffer,
      result.vocals.right.buffer,
      instrumental.left.buffer,
      instrumental.right.buffer,
      result.drums.left.buffer,
      result.drums.right.buffer,
      result.bass.left.buffer,
      result.bass.right.buffer,
      result.other.left.buffer,
      result.other.right.buffer,
    ];

    self.postMessage(
      {
        type: 'complete',
        backend: cachedBackend,
        stems: {
          vocals: result.vocals,
          instrumental,
          drums: result.drums,
          bass: result.bass,
          other: result.other,
        },
      },
      {transfer: transferList},
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء فصل المسارات الصوتية';
    self.postMessage({type: 'error', message});
  }
};
