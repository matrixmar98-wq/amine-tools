import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AudioWaveform,
  Cpu,
  Download,
  HardDrive,
  Music,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  computeWaveformPeaks,
  decodeAndResampleAudio,
  encodeStereoWavBlob,
  formatBytes,
  formatDuration,
} from '../../utils/audioUtils';
import {clearCachedModel, getCachedModelInfo} from '../../utils/modelCache';
import {STEMS_MODEL_CACHE_KEY} from '../../workers/stems.worker';
import type {Locale} from '../catalog';

export type Language = Locale;

interface StemBufferSet {
  vocals: {left: Float32Array; right: Float32Array};
  instrumental: {left: Float32Array; right: Float32Array};
  drums: {left: Float32Array; right: Float32Array};
  bass: {left: Float32Array; right: Float32Array};
  other: {left: Float32Array; right: Float32Array};
}

type ProcessingPhase = 'idle' | 'decoding' | 'downloading' | 'initializing' | 'separating' | 'ready' | 'error';

interface StemsToolProps {
  lang: Locale;
}

export const StemsTool: React.FC<StemsToolProps> = ({lang}) => {
  const isAr = lang === 'ar';

  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [phase, setPhase] = useState<ProcessingPhase>('idle');
  const [progress, setProgress] = useState(0);
  const [downloadStats, setDownloadStats] = useState<{loaded: number; total: number; fromCache: boolean}>({
    loaded: 0,
    total: 0,
    fromCache: false,
  });
  const [segmentInfo, setSegmentInfo] = useState<{current: number; total: number}>({current: 0, total: 0});
  const [activeBackend, setActiveBackend] = useState<'webgpu' | 'wasm'>('wasm');
  const [preferWebGpu, setPreferWebGpu] = useState(true);
  const [webGpuSupported, setWebGpuSupported] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cacheInfo, setCacheInfo] = useState<{exists: boolean; sizeBytes: number}>({exists: false, sizeBytes: 0});

  // Separated audio buffers & playback state
  const [stems, setStems] = useState<StemBufferSet | null>(null);
  const [duration, setDuration] = useState(0);
  const [peaks, setPeaks] = useState<{vocals: number[]; instrumental: number[]}>({vocals: [], instrumental: []});
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  // Dual player mixer state
  const [vocalsGain, setVocalsGain] = useState(1);
  const [instGain, setInstGain] = useState(1);
  const [vocalsMuted, setVocalsMuted] = useState(false);
  const [instMuted, setInstMuted] = useState(false);
  const [balance, setBalance] = useState(0); // -1 = Vocals only, 0 = 50/50, +1 = Inst only
  const [showProStems, setShowProStems] = useState(false);
  const [downloadingStem, setDownloadingStem] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const workerRef = useRef<Worker | null>(null);

  // Web Audio API synchronized playback refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const vocalsSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const instSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const vocalsGainNodeRef = useRef<GainNode | null>(null);
  const instGainNodeRef = useRef<GainNode | null>(null);
  const audioBuffersRef = useRef<{vocals: AudioBuffer; instrumental: AudioBuffer} | null>(null);
  const playbackOffsetRef = useRef(0);
  const playbackStartCtxTimeRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const refreshCacheInfo = useCallback(async () => {
    const info = await getCachedModelInfo(STEMS_MODEL_CACHE_KEY);
    setCacheInfo(info);
  }, []);

  useEffect(() => {
    refreshCacheInfo();
    const checkGpu = async () => {
      try {
        const nav = navigator as Navigator & {gpu?: {requestAdapter: () => Promise<unknown>}};
        if ('gpu' in nav && nav.gpu) {
          const adapter = await nav.gpu.requestAdapter();
          setWebGpuSupported(Boolean(adapter));
        }
      } catch {
        setWebGpuSupported(false);
      }
    };
    checkGpu();
  }, [refreshCacheInfo]);

  const stopPlaybackNodes = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    try {
      vocalsSourceRef.current?.stop();
    } catch {
      // Ignore already stopped
    }
    try {
      instSourceRef.current?.stop();
    } catch {
      // Ignore already stopped
    }
    vocalsSourceRef.current?.disconnect();
    instSourceRef.current?.disconnect();
    vocalsSourceRef.current = null;
    instSourceRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      stopPlaybackNodes();
      workerRef.current?.terminate();
      audioCtxRef.current?.close().catch(() => {});
    };
  }, [stopPlaybackNodes]);

  // Compute effective gains combining slider, mute, and balance crossfader
  const effectiveGains = useMemo(() => {
    const balanceVocals = balance <= 0 ? 1 : Math.max(0, 1 - balance);
    const balanceInst = balance >= 0 ? 1 : Math.max(0, 1 + balance);
    return {
      vocals: vocalsMuted ? 0 : vocalsGain * balanceVocals,
      instrumental: instMuted ? 0 : instGain * balanceInst,
    };
  }, [vocalsGain, instGain, vocalsMuted, instMuted, balance]);

  // Apply real-time gain updates smoothly without audio clicks
  useEffect(() => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    if (vocalsGainNodeRef.current) {
      vocalsGainNodeRef.current.gain.setTargetAtTime(effectiveGains.vocals, ctx.currentTime, 0.015);
    }
    if (instGainNodeRef.current) {
      instGainNodeRef.current.gain.setTargetAtTime(effectiveGains.instrumental, ctx.currentTime, 0.015);
    }
  }, [effectiveGains]);

  const buildAudioBuffers = useCallback((result: StemBufferSet) => {
    const AudioCtx =
      window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioCtx({sampleRate: 44100});
    }
    const ctx = audioCtxRef.current;

    const toBuffer = (stereo: {left: Float32Array; right: Float32Array}) => {
      const buf = ctx.createBuffer(2, stereo.left.length, 44100);
      buf.copyToChannel(new Float32Array(stereo.left), 0);
      buf.copyToChannel(new Float32Array(stereo.right), 1);
      return buf;
    };

    const vocalsBuf = toBuffer(result.vocals);
    const instBuf = toBuffer(result.instrumental);
    audioBuffersRef.current = {vocals: vocalsBuf, instrumental: instBuf};
    setDuration(vocalsBuf.duration);
    playbackOffsetRef.current = 0;
    setCurrentTime(0);
  }, []);

  const startPlaybackAt = useCallback(
    async (offsetSec: number) => {
      const buffers = audioBuffersRef.current;
      const ctx = audioCtxRef.current;
      if (!buffers || !ctx) return;

      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      stopPlaybackNodes();

      const safeOffset = Math.max(0, Math.min(offsetSec, buffers.vocals.duration - 0.01));
      playbackOffsetRef.current = safeOffset;
      playbackStartCtxTimeRef.current = ctx.currentTime;

      const vSource = ctx.createBufferSource();
      const iSource = ctx.createBufferSource();
      vSource.buffer = buffers.vocals;
      iSource.buffer = buffers.instrumental;

      const vGain = ctx.createGain();
      const iGain = ctx.createGain();
      vGain.gain.value = effectiveGains.vocals;
      iGain.gain.value = effectiveGains.instrumental;

      vSource.connect(vGain).connect(ctx.destination);
      iSource.connect(iGain).connect(ctx.destination);

      vocalsSourceRef.current = vSource;
      instSourceRef.current = iSource;
      vocalsGainNodeRef.current = vGain;
      instGainNodeRef.current = iGain;

      const startTime = ctx.currentTime + 0.02;
      vSource.start(startTime, safeOffset);
      iSource.start(startTime, safeOffset);
      setIsPlaying(true);

      const tick = () => {
        if (!audioCtxRef.current) return;
        const elapsed = Math.max(0, audioCtxRef.current.currentTime - startTime);
        const pos = safeOffset + elapsed;
        if (pos >= buffers.vocals.duration) {
          stopPlaybackNodes();
          playbackOffsetRef.current = 0;
          setCurrentTime(0);
          setIsPlaying(false);
          return;
        }
        setCurrentTime(pos);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [effectiveGains, stopPlaybackNodes],
  );

  const togglePlayPause = useCallback(async () => {
    if (!audioBuffersRef.current) return;
    if (isPlaying) {
      const ctx = audioCtxRef.current;
      if (ctx) {
        const elapsed = Math.max(0, ctx.currentTime - playbackStartCtxTimeRef.current);
        playbackOffsetRef.current = Math.min(duration, playbackOffsetRef.current + elapsed);
      }
      stopPlaybackNodes();
      setIsPlaying(false);
    } else {
      await startPlaybackAt(playbackOffsetRef.current);
    }
  }, [duration, isPlaying, startPlaybackAt, stopPlaybackNodes]);

  const handleStop = useCallback(() => {
    stopPlaybackNodes();
    playbackOffsetRef.current = 0;
    setCurrentTime(0);
    setIsPlaying(false);
  }, [stopPlaybackNodes]);

  const handleSeek = useCallback(
    (nextTime: number) => {
      const clamped = Math.max(0, Math.min(nextTime, duration));
      playbackOffsetRef.current = clamped;
      setCurrentTime(clamped);
      if (isPlaying) {
        startPlaybackAt(clamped);
      }
    },
    [duration, isPlaying, startPlaybackAt],
  );

  const handleFileSelect = useCallback(
    async (selectedFile: File) => {
      const validTypes = ['audio/', 'video/mp4', 'video/webm'];
      const validExts = ['.mp3', '.wav', '.ogg', '.flac', '.m4a', '.aac', '.webm'];
      const lower = selectedFile.name.toLowerCase();
      const isValid =
        validTypes.some((t) => selectedFile.type.startsWith(t)) || validExts.some((ext) => lower.endsWith(ext));

      if (!isValid) {
        setErrorMessage(
          isAr
            ? 'يرجى اختيار ملف صوتي مدعوم (MP3, WAV, OGG, FLAC, M4A).'
            : 'Please select a supported audio file (MP3, WAV, OGG, FLAC, M4A).',
        );
        return;
      }

      stopPlaybackNodes();
      setIsPlaying(false);
      setStems(null);
      setErrorMessage(null);
      setFile(selectedFile);
      setPhase('decoding');
      setProgress(0);
      setSegmentInfo({current: 0, total: 0});

      try {
        const decoded = await decodeAndResampleAudio(selectedFile, 44100);

        if (!workerRef.current) {
          workerRef.current = new Worker(new URL('../../workers/stems.worker.ts', import.meta.url), {
            type: 'module',
          });
        }

        const worker = workerRef.current;

        worker.onmessage = (e: MessageEvent) => {
          const data = e.data;
          if (data.type === 'status') {
            setPhase(data.stage);
            if (data.backend) setActiveBackend(data.backend);
            if (data.stage === 'initializing') {
              setProgress(100);
              refreshCacheInfo();
            } else if (data.stage === 'separating') {
              setProgress(0);
            }
          } else if (data.type === 'download-progress') {
            setPhase('downloading');
            setDownloadStats({loaded: data.loaded, total: data.total, fromCache: Boolean(data.fromCache)});
            const pct = data.total > 0 ? Math.min(100, (data.loaded / data.total) * 100) : 0;
            setProgress(pct);
          } else if (data.type === 'separation-progress') {
            setPhase('separating');
            setProgress(Math.min(100, (data.progress || 0) * 100));
            setSegmentInfo({current: data.currentSegment || 0, total: data.totalSegments || 0});
          } else if (data.type === 'complete') {
            const separated: StemBufferSet = data.stems;
            setActiveBackend(data.backend);
            setStems(separated);
            setPeaks({
              vocals: computeWaveformPeaks(separated.vocals.left, 88),
              instrumental: computeWaveformPeaks(separated.instrumental.left, 88),
            });
            buildAudioBuffers(separated);
            setPhase('ready');
            setProgress(100);
            refreshCacheInfo();
          } else if (data.type === 'error') {
            setErrorMessage(data.message);
            setPhase('error');
          }
        };

        worker.onerror = (err) => {
          setErrorMessage(err.message || (isAr ? 'حدث خطأ في خيط المعالجة الخلفي.' : 'Background worker error.'));
          setPhase('error');
        };

        const leftCopy = new Float32Array(decoded.left);
        const rightCopy = new Float32Array(decoded.right);
        worker.postMessage(
          {
            type: 'separate',
            left: leftCopy,
            right: rightCopy,
            origin: window.location.origin,
            preferWebGpu: preferWebGpu && webGpuSupported,
          },
          [leftCopy.buffer, rightCopy.buffer],
        );
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : isAr
              ? 'تعذر فك ترميز الملف الصوتي داخل المتصفح.'
              : 'Could not decode audio file in browser.',
        );
        setPhase('error');
      }
    },
    [buildAudioBuffers, isAr, preferWebGpu, refreshCacheInfo, stopPlaybackNodes, webGpuSupported],
  );

  const handleDownloadStem = useCallback(
    async (stemKey: keyof StemBufferSet) => {
      if (!stems || !file) return;
      setDownloadingStem(stemKey);
      // Yield a frame so spinner/disabled feedback renders cleanly
      await new Promise((r) => setTimeout(r, 16));
      try {
        const track = stems[stemKey];
        const wavBlob = encodeStereoWavBlob(track.left, track.right, 44100);
        const url = URL.createObjectURL(wavBlob);
        const baseName = file.name.replace(/\.[^/.]+$/, '');
        const a = document.createElement('a');
        a.href = url;
        a.download = `${baseName}_${stemKey}.wav`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      } finally {
        setDownloadingStem(null);
      }
    },
    [file, stems],
  );

  const handleClearCache = useCallback(async () => {
    await clearCachedModel(STEMS_MODEL_CACHE_KEY);
    await refreshCacheInfo();
  }, [refreshCacheInfo]);

  const resetAll = useCallback(() => {
    stopPlaybackNodes();
    setIsPlaying(false);
    setFile(null);
    setStems(null);
    setPhase('idle');
    setProgress(0);
    setErrorMessage(null);
    setCurrentTime(0);
    setDuration(0);
    setBalance(0);
    setVocalsGain(1);
    setInstGain(1);
    setVocalsMuted(false);
    setInstMuted(false);
  }, [stopPlaybackNodes]);

  const isBusy = phase === 'decoding' || phase === 'downloading' || phase === 'initializing' || phase === 'separating';

  const statusLabel = useMemo(() => {
    switch (phase) {
      case 'decoding':
        return isAr ? 'جاري فك ترميز الصوت وتحويل التردد إلى 44.1kHz...' : 'Decoding & resampling audio to 44.1kHz...';
      case 'downloading':
        return downloadStats.fromCache
          ? isAr
            ? 'جاري استرجاع النموذج من الذاكرة المحلية (Offline Cache)...'
            : 'Loading AI model from browser cache...'
          : isAr
            ? `جاري تحميل نموذج الفصل الصوتي لأول مرة (${formatBytes(downloadStats.loaded)} / ${formatBytes(downloadStats.total)})...`
            : `Downloading AI model for first-time setup (${formatBytes(downloadStats.loaded)} / ${formatBytes(downloadStats.total)})...`;
      case 'initializing':
        return isAr
          ? `جاري تهيئة محرك ${activeBackend === 'webgpu' ? 'WebGPU' : 'WASM'} داخل المتصفح...`
          : `Initializing ${activeBackend === 'webgpu' ? 'WebGPU' : 'WASM'} inference session...`;
      case 'separating':
        return isAr
          ? `جاري فصل الصوت والموسيقى بالذكاء الاصطناعي (الجزء ${segmentInfo.current} من ${segmentInfo.total})...`
          : `Separating Vocals & Instrumental (Segment ${segmentInfo.current} of ${segmentInfo.total})...`;
      default:
        return '';
    }
  }, [activeBackend, downloadStats, isAr, phase, segmentInfo]);

  return (
    <div className="space-y-6">
      {/* Header & Runtime Controls */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isAr
              ? 'فصل الصوت والموسيقى بالذكاء الاصطناعي · HTDemucs ONNX · 44.1kHz WAV'
              : 'Client-Side AI Stem Separation · HTDemucs ONNX · 44.1kHz WAV'}
          </p>
          <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            AHMED STEMS
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            {isAr
              ? 'افصل صوت المغني (Vocals) عن الموسيقى والآلات (Instrumental) بالكامل على جهازك عبر WebGPU أو WebAssembly دون رفع أي ملف.'
              : 'Isolate crisp Vocals and Instrumental stems locally on your device using WebGPU & WebAssembly with zero cloud uploads.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
            <button
              type="button"
              disabled={!webGpuSupported || isBusy}
              onClick={() => setPreferWebGpu(true)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                preferWebGpu && webGpuSupported
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 disabled:opacity-40'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>WebGPU</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setPreferWebGpu(false)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                !preferWebGpu || !webGpuSupported
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <AudioWaveform className="w-3.5 h-3.5" />
              <span>WASM</span>
            </button>
          </div>

          {cacheInfo.exists && (
            <button
              type="button"
              disabled={isBusy}
              onClick={handleClearCache}
              title={isAr ? 'حذف النموذج المخزن محلياً' : 'Clear cached AI model'}
              className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <HardDrive className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="font-mono-nums">{formatBytes(cacheInfo.sizeBytes)}</span>
              <Trash2 className="w-3.5 h-3.5 text-slate-400 hover:text-red-500" />
            </button>
          )}
        </div>
      </div>

      {/* Upload Dropzone */}
      {(phase === 'idle' || phase === 'error') && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) handleFileSelect(dropped);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`relative rounded-xl border border-dashed p-10 md:p-14 text-center cursor-pointer transition-colors ${
            isDragging
              ? 'border-indigo-500 bg-indigo-500/5'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-400 dark:hover:border-indigo-500'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a"
            className="hidden"
            onChange={(e) => {
              const selected = e.target.files?.[0];
              if (selected) handleFileSelect(selected);
              e.target.value = '';
            }}
          />

          <div className="mx-auto w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 flex items-center justify-center mb-4">
            <Upload className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
          </div>

          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {isAr ? 'اسحب وأفلت الملف الصوتي هنا أو اضغط للاختيار' : 'Drag & drop your audio track here, or click to browse'}
          </h2>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'يدعم MP3 · WAV · OGG · FLAC · M4A — يتم تخزين النموذج في متصفحك تلقائياً بعد أول استخدام'
              : 'Supports MP3 · WAV · OGG · FLAC · M4A — AI model caches locally after first run'}
          </p>

          {errorMessage && (
            <div className="mt-5 mx-auto max-w-lg rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
              {errorMessage}
            </div>
          )}
        </div>
      )}

      {/* Live Processing Progress */}
      {isBusy && file && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 md:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center shrink-0">
                <Music className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{file.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                  {formatBytes(file.size)} · {activeBackend.toUpperCase()}
                </p>
              </div>
            </div>

            <span className="font-mono-nums text-lg font-semibold text-indigo-600 dark:text-indigo-400">
              {Math.round(progress)}%
            </span>
          </div>

          <div className="space-y-2.5">
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-indigo-600 dark:bg-indigo-500 transition-[width] duration-200"
                style={{width: `${Math.max(4, progress)}%`}}
              />
            </div>
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">{statusLabel}</p>
          </div>

          {/* 3-stage pipeline steps */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div
              className={`py-2 px-3 rounded-lg border ${
                phase === 'downloading' || phase === 'initializing'
                  ? 'border-indigo-500/40 bg-indigo-50/50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-medium'
                  : phase === 'separating'
                    ? 'border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-500'
              }`}
            >
              1. {isAr ? 'تجهيز نموذج الذكاء الاصطناعي' : 'Model Cache / Load'}
            </div>
            <div
              className={`py-2 px-3 rounded-lg border ${
                phase === 'decoding'
                  ? 'border-indigo-500/40 bg-indigo-50/50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-medium'
                  : 'border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              2. {isAr ? 'تحليل الموجات الصوتية 44.1kHz' : 'Audio STFT Analysis'}
            </div>
            <div
              className={`py-2 px-3 rounded-lg border ${
                phase === 'separating'
                  ? 'border-indigo-500/40 bg-indigo-50/50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-medium'
                  : 'border-slate-200 dark:border-slate-800 text-slate-500'
              }`}
            >
              3. {isAr ? 'عزل Vocals & Instrumental' : 'Stem Separation'}
            </div>
          </div>
        </div>
      )}

      {/* Dual Synchronized Stem Player & Exports */}
      {phase === 'ready' && stems && file && (
        <div className="space-y-5">
          {/* Master Transport Bar */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 md:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={togglePlayPause}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-11 h-11 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center transition-colors shrink-0"
                >
                  {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 translate-x-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleStop}
                  aria-label="Stop"
                  className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors shrink-0"
                >
                  <Square className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{file.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                    {formatDuration(currentTime)} / {formatDuration(duration)} · 44.1 kHz Stereo ·{' '}
                    {activeBackend.toUpperCase()}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowProStems((v) => !v)}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>{isAr ? '4 مسارات تفصيلية' : '4-Stem Breakdown'}</span>
                </button>
                <button
                  type="button"
                  onClick={resetAll}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isAr ? 'ملف جديد' : 'New Track'}</span>
                </button>
              </div>
            </div>

            {/* Interactive Timeline Scrubber */}
            <div className="space-y-1.5" dir="ltr">
              <input
                type="range"
                min={0}
                max={duration || 1}
                step={0.05}
                value={currentTime}
                onChange={(e) => handleSeek(parseFloat(e.target.value))}
                aria-label="Audio timeline"
                className="w-full accent-indigo-600 cursor-pointer"
              />
            </div>

            {/* Real-time Balance Crossfader */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-3">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                {isAr ? 'موازنة المسارين (Balance):' : 'Stem Balance:'}
              </span>
              <div className="flex-1 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setBalance(-1)}
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 whitespace-nowrap hover:underline"
                >
                  Vocals
                </button>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={balance}
                  onChange={(e) => setBalance(parseFloat(e.target.value))}
                  className="flex-1 accent-indigo-600 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setBalance(1)}
                  className="text-xs font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap hover:underline"
                >
                  Instrumental
                </button>
                {balance !== 0 && (
                  <button
                    type="button"
                    onClick={() => setBalance(0)}
                    className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                  >
                    {isAr ? 'توسيط' : 'Center'}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Dual Stem Cards: Vocals & Instrumental */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Vocals Track */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Vocals · {isAr ? 'صوت المغني / الكلام' : 'Isolated Voice'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                    {isAr ? 'مستوى الصوت:' : 'Gain:'} {Math.round(effectiveGains.vocals * 100)}%
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setVocalsMuted((m) => !m)}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    vocalsMuted
                      ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {vocalsMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>{vocalsMuted ? (isAr ? 'مكتوم' : 'Muted') : isAr ? 'كتم' : 'Mute'}</span>
                </button>
              </div>

              {/* Interactive Waveform */}
              <div
                dir="ltr"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  handleSeek(ratio * duration);
                }}
                className="h-16 flex items-center gap-[2px] cursor-pointer px-1 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800/80"
              >
                {peaks.vocals.map((amp, idx) => {
                  const barProgress = idx / peaks.vocals.length;
                  const played = duration > 0 && barProgress <= currentTime / duration;
                  return (
                    <div
                      key={idx}
                      className={`flex-1 rounded-full transition-colors ${
                        played ? 'bg-indigo-500' : 'bg-indigo-500/30 dark:bg-indigo-400/25'
                      }`}
                      style={{height: `${Math.round(amp * 82)}%`}}
                    />
                  );
                })}
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                  {isAr ? 'الصوت' : 'Level'}
                </span>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.02}
                  value={vocalsGain}
                  onChange={(e) => setVocalsGain(parseFloat(e.target.value))}
                  className="flex-1 accent-indigo-600 cursor-pointer"
                />
              </div>

              <button
                type="button"
                disabled={downloadingStem !== null}
                onClick={() => handleDownloadStem('vocals')}
                className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                <span>
                  {downloadingStem === 'vocals'
                    ? isAr
                      ? 'جاري تجهيز WAV...'
                      : 'Encoding WAV...'
                    : 'Download Vocals (WAV)'}
                </span>
              </button>
            </div>

            {/* Instrumental Track */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Instrumental · {isAr ? 'الموسيقى والآلات فقط' : 'Backing Track'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                    {isAr ? 'مستوى الصوت:' : 'Gain:'} {Math.round(effectiveGains.instrumental * 100)}%
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInstMuted((m) => !m)}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    instMuted
                      ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {instMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>{instMuted ? (isAr ? 'مكتوم' : 'Muted') : isAr ? 'كتم' : 'Mute'}</span>
                </button>
              </div>

              {/* Interactive Waveform */}
              <div
                dir="ltr"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  handleSeek(ratio * duration);
                }}
                className="h-16 flex items-center gap-[2px] cursor-pointer px-1 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800/80"
              >
                {peaks.instrumental.map((amp, idx) => {
                  const barProgress = idx / peaks.instrumental.length;
                  const played = duration > 0 && barProgress <= currentTime / duration;
                  return (
                    <div
                      key={idx}
                      className={`flex-1 rounded-full transition-colors ${
                        played ? 'bg-emerald-500' : 'bg-emerald-500/30 dark:bg-emerald-400/25'
                      }`}
                      style={{height: `${Math.round(amp * 82)}%`}}
                    />
                  );
                })}
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                  {isAr ? 'الصوت' : 'Level'}
                </span>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.02}
                  value={instGain}
                  onChange={(e) => setInstGain(parseFloat(e.target.value))}
                  className="flex-1 accent-emerald-600 cursor-pointer"
                />
              </div>

              <button
                type="button"
                disabled={downloadingStem !== null}
                onClick={() => handleDownloadStem('instrumental')}
                className="w-full py-2.5 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                <span>
                  {downloadingStem === 'instrumental'
                    ? isAr
                      ? 'جاري تجهيز WAV...'
                      : 'Encoding WAV...'
                    : 'Download Instrumental (WAV)'}
                </span>
              </button>
            </div>
          </div>

          {/* Optional 4-Stem Pro Download Drawer */}
          {showProStems && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {isAr ? 'تصدير المسارات التفصيلية (Drums · Bass · Other)' : 'Individual Stem Exports'}
                </h4>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(['drums', 'bass', 'other'] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    disabled={downloadingStem !== null}
                    onClick={() => handleDownloadStem(key)}
                    className="py-2.5 px-4 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="capitalize">
                      Download {key} (WAV)
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
