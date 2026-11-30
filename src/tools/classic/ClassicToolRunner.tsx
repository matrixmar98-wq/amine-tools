import React, {useCallback, useEffect, useRef, useState} from 'react';
import {PDFDocument, degrees} from 'pdf-lib';
import QRCode from 'qrcode';
import {Download, FileText, Plus, RotateCcw, Upload, X} from 'lucide-react';
import {formatBytes} from '../../utils/audioUtils';
import {getToolDesc, getToolName, TRANSLATIONS, type Locale, type ToolDefinition} from '../catalog';

interface ClassicToolRunnerProps {
  tool: ToolDefinition;
  locale: Locale;
}

function safeName(name: string, suffix: string, ext: string): string {
  return `${name.replace(/\.[^.]+$/, '')}-${suffix}.${ext}`;
}

function loadImageFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file.'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png', quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not export image.'))),
      type,
      quality,
    );
  });
}

function encodeAudioBufferWav(buffer: AudioBuffer, start = 0, end = buffer.duration, speed = 1): Blob {
  const sampleRate = buffer.sampleRate;
  const channels = buffer.numberOfChannels;
  const from = Math.max(0, Math.floor(start * sampleRate));
  const to = Math.min(buffer.length, Math.floor(end * sampleRate));
  const outLen = Math.max(1, Math.floor((to - from) / speed));
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = outLen * blockAlign;
  const ab = new ArrayBuffer(44 + dataSize);
  const view = new DataView(ab);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < outLen; i++) {
    const src = Math.min(to - 1, from + Math.floor(i * speed));
    for (let c = 0; c < channels; c++) {
      let sample = buffer.getChannelData(c)[src] || 0;
      sample = Math.max(-1, Math.min(1, sample));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([ab], {type: 'audio/wav'});
}

async function decodeAudioFile(file: File): Promise<AudioBuffer> {
  const ctx = new AudioContext();
  try {
    return await ctx.decodeAudioData(await file.arrayBuffer());
  } finally {
    await ctx.close().catch(() => {});
  }
}

export const ClassicToolRunner: React.FC<ClassicToolRunnerProps> = ({tool, locale}) => {
  const t = TRANSLATIONS[locale];
  const isAr = locale === 'ar';

  const [files, setFiles] = useState<File[]>([]);
  const [textInput, setTextInput] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>(t.ready);
  const [statusType, setStatusType] = useState<'idle' | 'working' | 'success' | 'error'>('idle');
  const [result, setResult] = useState<{url: string; name: string; previewImg?: string; previewText?: string} | null>(
    null,
  );

  // Tool-specific options
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState<string>('');
  const [speed, setSpeed] = useState(1);
  const [quality, setQuality] = useState(80);
  const [imgFormat, setImgFormat] = useState('image/jpeg');
  const [width, setWidth] = useState<string>('1200');
  const [height, setHeight] = useState<string>('800');
  const [keepAspect, setKeepAspect] = useState(true);
  const [fromPage, setFromPage] = useState(1);
  const [toPage, setToPage] = useState(1);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<typeof result>(null);

  const cleanupResult = useCallback((res: typeof result) => {
    if (res?.url) URL.revokeObjectURL(res.url);
    if (res?.previewImg) URL.revokeObjectURL(res.previewImg);
  }, []);

  const replaceResult = useCallback(
    (next: typeof result) => {
      if (resultRef.current && resultRef.current !== next) {
        cleanupResult(resultRef.current);
      }
      resultRef.current = next;
      setResult(next);
    },
    [cleanupResult],
  );

  useEffect(() => {
    // Reset state cleanly when switching tool
    setFiles([]);
    setTextInput('');
    setStatusMsg(t.ready);
    setStatusType('idle');
    setImgFormat(tool.id === 'image-convert' ? 'image/png' : 'image/jpeg');
    replaceResult(null);
  }, [replaceResult, t.ready, tool.id]);

  useEffect(() => {
    return () => {
      cleanupResult(resultRef.current);
    };
  }, [cleanupResult]);

  const handleFilesSelected = (incoming: File[], append = false) => {
    setFiles((prev) => (append && tool.multiple ? [...prev, ...incoming] : incoming));
    setStatusMsg(t.ready);
    setStatusType('idle');
    replaceResult(null);
  };

  const removeFileAt = (index: number) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
    replaceResult(null);
  };

  const canRun = tool.cat === 'text' ? files.length > 0 || textInput.trim().length > 0 : files.length > 0;

  const runTool = async () => {
    if (!canRun) return;
    setIsBusy(true);
    setStatusMsg(t.working);
    setStatusType('working');
    replaceResult(null);

    try {
      const id = tool.id;
      let outBlob: Blob;
      let outName = 'output';
      let previewImg: string | undefined;
      let previewText: string | undefined;

      if (id === 'text-qr') {
        const value = files[0] ? await files[0].text() : textInput;
        const svg = await QRCode.toString(value, {
          type: 'svg',
          margin: 2,
          width: 512,
          color: {dark: '#111111', light: '#ffffff'},
        });
        outBlob = new Blob([svg], {type: 'image/svg+xml'});
        outName = 'ahmed-tools-qr.svg';
        previewImg = URL.createObjectURL(outBlob);
      } else if (id.startsWith('text-')) {
        const value = files[0] ? await files[0].text() : textInput;
        const baseFile = files[0]?.name || 'text-output.txt';
        let output = value;
        let suffix = 'processed';

        if (id === 'text-word-count') {
          output = `Words: ${(value.trim().match(/\S+/g) || []).length}\nCharacters: ${value.length}\nLines: ${
            value ? value.split(/\r?\n/).length : 0
          }`;
        } else if (id === 'text-character-count') {
          output = `Characters: ${value.length}\nCharacters (without spaces): ${value.replace(/\s/g, '').length}`;
        } else if (id === 'text-case') {
          output = value.toUpperCase();
        } else if (id === 'text-reverse') {
          output = [...value].reverse().join('');
        } else if (id === 'text-json-format') {
          output = JSON.stringify(JSON.parse(value), null, 2);
          suffix = 'formatted';
        } else if (id === 'text-json-validate') {
          JSON.parse(value);
          output = 'Valid JSON';
          suffix = 'validation';
        } else if (id === 'text-base64') {
          try {
            const binary = atob(value.trim());
            const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
            output = new TextDecoder().decode(bytes);
          } catch {
            const bytes = new TextEncoder().encode(value);
            let binary = '';
            bytes.forEach((b) => {
              binary += String.fromCharCode(b);
            });
            output = btoa(binary);
            suffix = 'base64';
          }
        }
        outBlob = new Blob([output], {type: 'text/plain;charset=utf-8'});
        outName = safeName(baseFile, suffix, 'txt');
        previewText = output;
      } else if (id === 'video-thumbnail') {
        const url = URL.createObjectURL(files[0]);
        try {
          const video = document.createElement('video');
          video.muted = true;
          video.preload = 'metadata';
          video.src = url;
          await new Promise<void>((res, rej) => {
            video.onloadeddata = () => res();
            video.onerror = () => rej(new Error('This video format is not supported by your browser.'));
          });
          video.currentTime = Math.min(1, Math.max(0, video.duration / 4 || 0));
          await new Promise<void>((res) => {
            video.onseeked = () => res();
            setTimeout(() => res(), 2500);
          });
          const c = document.createElement('canvas');
          c.width = video.videoWidth;
          c.height = video.videoHeight;
          c.getContext('2d')?.drawImage(video, 0, 0);
          outBlob = await canvasToBlob(c, 'image/jpeg', 0.9);
          outName = 'video-thumbnail.jpg';
          previewImg = URL.createObjectURL(outBlob);
        } finally {
          URL.revokeObjectURL(url);
        }
      } else if (id === 'audio-recorder') {
        throw new Error(
          isAr
            ? 'مسجل الصوت المباشر يتطلب إذن الميكروفون؛ استخدم أداة قص أو تحويل الصوت للملفات المسجلة.'
            : 'Live microphone recording is not enabled in this file-conversion view; upload recorded audio in Audio to WAV or Trimmer.',
        );
      } else if (id.startsWith('video-')) {
        throw new Error(
          isAr
            ? 'هذه العملية تتطلب حزمة FFmpeg WASM كبيرة غير مضمنة حالياً؛ لن يتم إجراء تحويل وهمي.'
            : 'This video operation requires a dedicated FFmpeg WASM bundle not included in this package; no fake conversion will be performed.',
        );
      } else if (id.startsWith('image-')) {
        const imgs = await Promise.all(files.map(loadImageFile));
        if (id === 'image-pdf') {
          const pdf = await PDFDocument.create();
          for (const im of imgs) {
            const c = document.createElement('canvas');
            c.width = im.naturalWidth;
            c.height = im.naturalHeight;
            c.getContext('2d')?.drawImage(im, 0, 0);
            const jpgBlob = await canvasToBlob(c, 'image/jpeg', 0.92);
            const jpg = await pdf.embedJpg(new Uint8Array(await jpgBlob.arrayBuffer()));
            const page = pdf.addPage([jpg.width, jpg.height]);
            page.drawImage(jpg, {x: 0, y: 0, width: jpg.width, height: jpg.height});
          }
          const pdfBytes = await pdf.save();
          outBlob = new Blob([new Uint8Array(pdfBytes)], {type: 'application/pdf'});
          outName = 'images.pdf';
        } else {
          const img = imgs[0];
          const c = document.createElement('canvas');
          const ctx = c.getContext('2d');
          if (!ctx) throw new Error('Canvas unavailable');

          let w = img.naturalWidth;
          let h = img.naturalHeight;

          if (id === 'image-rotate') {
            c.width = h;
            c.height = w;
            ctx.translate(h / 2, w / 2);
            ctx.rotate(Math.PI / 2);
            ctx.drawImage(img, -w / 2, -h / 2);
            outBlob = await canvasToBlob(c, 'image/png');
            outName = safeName(files[0].name, 'rotated', 'png');
            previewImg = URL.createObjectURL(outBlob);
          } else if (id === 'image-blur') {
            c.width = w;
            c.height = h;
            ctx.filter = 'blur(8px)';
            ctx.drawImage(img, 0, 0);
            outBlob = await canvasToBlob(c, 'image/png');
            outName = safeName(files[0].name, 'blurred', 'png');
            previewImg = URL.createObjectURL(outBlob);
          } else if (id === 'image-filters') {
            c.width = w;
            c.height = h;
            ctx.filter = 'grayscale(1) contrast(1.15)';
            ctx.drawImage(img, 0, 0);
            outBlob = await canvasToBlob(c, 'image/png');
            outName = safeName(files[0].name, 'filtered', 'png');
            previewImg = URL.createObjectURL(outBlob);
          } else if (id === 'image-watermark') {
            c.width = w;
            c.height = h;
            ctx.drawImage(img, 0, 0);
            ctx.font = `bold ${Math.max(18, Math.round(w / 28))}px sans-serif`;
            ctx.fillStyle = 'rgba(255,255,255,0.75)';
            ctx.textAlign = 'right';
            ctx.fillText('AHMED TOOLS', w - 20, h - 20);
            outBlob = await canvasToBlob(c, 'image/png');
            outName = safeName(files[0].name, 'watermark', 'png');
            previewImg = URL.createObjectURL(outBlob);
          } else if (id === 'image-color') {
            c.width = w;
            c.height = h;
            ctx.drawImage(img, 0, 0);
            const p = ctx.getImageData(Math.floor(w / 2), Math.floor(h / 2), 1, 1).data;
            const hex = `#${[p[0], p[1], p[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
            outBlob = new Blob([`Center pixel color: ${hex}`], {type: 'text/plain'});
            outName = 'picked-color.txt';
            previewText = `Center pixel color: ${hex}`;
          } else if (id === 'image-crop') {
            const cw = Math.min(Number(width) || w, w);
            const ch = Math.min(Number(height) || h, h);
            const sx = Math.floor((w - cw) / 2);
            const sy = Math.floor((h - ch) / 2);
            c.width = cw;
            c.height = ch;
            ctx.drawImage(img, sx, sy, cw, ch, 0, 0, cw, ch);
            outBlob = await canvasToBlob(c, 'image/png');
            outName = safeName(files[0].name, 'cropped', 'png');
            previewImg = URL.createObjectURL(outBlob);
          } else {
            if (id === 'image-upscale') {
              w *= 2;
              h *= 2;
            }
            if (id === 'image-resize') {
              const nw = Number(width) || w;
              const nh = Number(height) || h;
              if (keepAspect) {
                const scale = Math.min(nw / w, nh / h);
                w = Math.max(1, Math.round(w * scale));
                h = Math.max(1, Math.round(h * scale));
              } else {
                w = nw;
                h = nh;
              }
            }
            c.width = w;
            c.height = h;
            ctx.drawImage(img, 0, 0, w, h);
            const mime = id === 'image-convert' || id === 'image-compress' ? imgFormat : 'image/png';
            const q = id === 'image-compress' ? quality / 100 : 0.9;
            outBlob = await canvasToBlob(c, mime, q);
            const ext = mime.split('/')[1].replace('jpeg', 'jpg');
            outName = safeName(files[0].name, id, ext);
            previewImg = URL.createObjectURL(outBlob);
          }
        }
      } else if (id.startsWith('audio-')) {
        const buffers = await Promise.all(files.map(decodeAudioFile));
        if (id === 'audio-join') {
          const rate = Math.max(...buffers.map((b) => b.sampleRate));
          const channels = Math.max(...buffers.map((b) => b.numberOfChannels));
          const rendered: AudioBuffer[] = [];
          for (const b of buffers) {
            const off = new OfflineAudioContext(channels, Math.ceil(b.duration * rate), rate);
            const src = off.createBufferSource();
            src.buffer = b;
            src.connect(off.destination);
            src.start();
            rendered.push(await off.startRendering());
          }
          const total = rendered.reduce((s, b) => s + b.length, 0);
          const out = new AudioBuffer({length: total, numberOfChannels: channels, sampleRate: rate});
          let cursor = 0;
          for (const b of rendered) {
            for (let ch = 0; ch < channels; ch++) {
              const src = b.getChannelData(Math.min(ch, b.numberOfChannels - 1));
              out.getChannelData(ch).set(src, cursor);
            }
            cursor += b.length;
          }
          outBlob = encodeAudioBufferWav(out);
          outName = 'joined-audio.wav';
        } else {
          const b = buffers[0];
          let start = 0;
          let end = b.duration;
          let spd = 1;
          if (id === 'audio-trim') {
            start = Math.max(0, startSec || 0);
            end = Number(endSec) || b.duration;
            if (start >= end || start >= b.duration) throw new Error('Invalid start/end time.');
            end = Math.min(end, b.duration);
          }
          if (id === 'audio-speed') spd = speed || 1;
          if (id === 'audio-pitch') spd = 1.25;

          if (['audio-volume', 'audio-compressor', 'audio-noise'].includes(id)) {
            const copy = new AudioBuffer({length: b.length, numberOfChannels: b.numberOfChannels, sampleRate: b.sampleRate});
            for (let ch = 0; ch < b.numberOfChannels; ch++) {
              const input = b.getChannelData(ch);
              const out = copy.getChannelData(ch);
              let prev = 0;
              for (let i = 0; i < input.length; i++) {
                let v = input[i];
                if (id === 'audio-volume') v *= 1.8;
                if (id === 'audio-compressor') v = Math.sign(v) * Math.min(1, Math.abs(v) * 1.8);
                if (id === 'audio-noise') {
                  const hp = v - prev * 0.96;
                  prev = v;
                  v = hp;
                }
                out[i] = Math.max(-1, Math.min(1, v));
              }
            }
            outBlob = encodeAudioBufferWav(copy, start, end, 1);
          } else {
            outBlob = encodeAudioBufferWav(b, start, end, spd);
          }
          outName = safeName(files[0].name, id, 'wav');
        }
      } else if (id === 'pdf-images') {
        const imgs = await Promise.all(files.map(loadImageFile));
        const pdf = await PDFDocument.create();
        for (const im of imgs) {
          const c = document.createElement('canvas');
          c.width = im.naturalWidth;
          c.height = im.naturalHeight;
          c.getContext('2d')?.drawImage(im, 0, 0);
          const jpgBlob = await canvasToBlob(c, 'image/jpeg', 0.9);
          const jpg = await pdf.embedJpg(new Uint8Array(await jpgBlob.arrayBuffer()));
          const page = pdf.addPage([jpg.width, jpg.height]);
          page.drawImage(jpg, {x: 0, y: 0, width: jpg.width, height: jpg.height});
        }
        const pdfBytes = await pdf.save();
        outBlob = new Blob([new Uint8Array(pdfBytes)], {type: 'application/pdf'});
        outName = 'images.pdf';
      } else if (id === 'pdf-merge') {
        const pdfs = await Promise.all(files.map(async (f) => PDFDocument.load(await f.arrayBuffer())));
        if (pdfs.length < 2) throw new Error('Choose at least two PDF files.');
        const out = await PDFDocument.create();
        for (const p of pdfs) {
          const pages = await out.copyPages(p, p.getPageIndices());
          pages.forEach((pg) => out.addPage(pg));
        }
        const pdfBytes = await out.save();
        outBlob = new Blob([new Uint8Array(pdfBytes)], {type: 'application/pdf'});
        outName = 'merged.pdf';
      } else if (id === 'pdf-split') {
        const src = await PDFDocument.load(await files[0].arrayBuffer());
        const count = src.getPageCount();
        const from = Math.max(1, fromPage || 1);
        const to = Math.min(count, toPage || count);
        if (from > to || from > count) throw new Error(`Enter a valid page range (1–${count}).`);
        const out = await PDFDocument.create();
        const indices = Array.from({length: to - from + 1}, (_, i) => from - 1 + i);
        const pages = await out.copyPages(src, indices);
        pages.forEach((p) => out.addPage(p));
        const pdfBytes = await out.save();
        outBlob = new Blob([new Uint8Array(pdfBytes)], {type: 'application/pdf'});
        outName = 'extracted-pages.pdf';
      } else if (id.startsWith('pdf-')) {
        const pdf = await PDFDocument.load(await files[0].arrayBuffer());
        if (id === 'pdf-metadata') {
          const s = `Pages: ${pdf.getPageCount()}\nTitle: ${pdf.getTitle() || ''}\nAuthor: ${
            pdf.getAuthor() || ''
          }\nSubject: ${pdf.getSubject() || ''}`;
          outBlob = new Blob([s], {type: 'text/plain'});
          outName = 'pdf-metadata.txt';
          previewText = s;
        } else if (id === 'pdf-to-images') {
          throw new Error('PDF page raster export requires PDF.js, not included in this build.');
        } else {
          if (id === 'pdf-rotate') {
            pdf.getPages().forEach((p) => p.setRotation(degrees((p.getRotation().angle + 90) % 360)));
          } else if (id === 'pdf-remove-pages') {
            const count = pdf.getPageCount();
            if (count < 2) throw new Error('PDF needs at least two pages.');
            pdf.removePage(count - 1);
          } else if (id === 'pdf-compress') {
            const bytes = await pdf.save({useObjectStreams: true, addDefaultPage: false});
            outBlob = new Blob([new Uint8Array(bytes)], {type: 'application/pdf'});
            outName = 'optimized.pdf';
            const url = URL.createObjectURL(outBlob);
            replaceResult({url, name: outName});
            setStatusMsg(t.done);
            setStatusType('success');
            setIsBusy(false);
            return;
          } else if (id === 'pdf-extract-pages' || id === 'pdf-organize') {
            const out = await PDFDocument.create();
            const pages = await out.copyPages(pdf, pdf.getPageIndices().reverse());
            pages.forEach((p) => out.addPage(p));
            const bytes = await out.save();
            outBlob = new Blob([new Uint8Array(bytes)], {type: 'application/pdf'});
            outName = 'pages-reordered.pdf';
            const url = URL.createObjectURL(outBlob);
            replaceResult({url, name: outName});
            setStatusMsg(t.done);
            setStatusType('success');
            setIsBusy(false);
            return;
          }
          const bytes = await pdf.save();
          outBlob = new Blob([new Uint8Array(bytes)], {type: 'application/pdf'});
          outName = safeName(files[0].name, id, 'pdf');
        }
      } else {
        throw new Error(t.error);
      }

      const url = URL.createObjectURL(outBlob);
      replaceResult({url, name: outName, previewImg, previewText});
      setStatusMsg(t.done);
      setStatusType('success');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : t.error);
      setStatusType('error');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5 space-y-1.5">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase">{tool.cat} · 100% Local</p>
        <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          {getToolName(locale, tool.id)}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">{getToolDesc(locale, tool.id)}</p>
      </div>

      <div className="max-w-3xl mx-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = Array.from(e.dataTransfer.files || []);
            if (dropped.length) handleFilesSelected(dropped, files.length > 0 && Boolean(tool.multiple));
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
          className={`rounded-xl border border-dashed p-8 text-center cursor-pointer transition-colors ${
            isDragging
              ? 'border-indigo-500 bg-indigo-500/5'
              : 'border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/40 hover:border-indigo-400'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={tool.accept}
            multiple={Boolean(tool.multiple)}
            className="hidden"
            onChange={(e) => {
              const selected = Array.from(e.target.files || []);
              if (selected.length) handleFilesSelected(selected, files.length > 0 && Boolean(tool.multiple));
              e.target.value = '';
            }}
          />
          <div className="mx-auto w-11 h-11 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center mb-3">
            <Upload className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t.drop}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.noUpload}</p>
        </div>

        {/* Direct Text Input for Text & QR tools */}
        {tool.cat === 'text' && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
              {isAr ? 'أو أدخل النص مباشرة هنا:' : 'Or paste text / URL directly:'}
            </label>
            <textarea
              rows={4}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={isAr ? 'اكتب النص أو الرابط هنا...' : 'Enter text, JSON, or URL here...'}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
            />
          </div>
        )}

        {/* Selected Files List */}
        {files.length > 0 && (
          <div className="space-y-2">
            {files.map((f, idx) => (
              <div
                key={`${f.name}-${idx}`}
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">{f.name}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono-nums text-slate-500">{formatBytes(f.size)}</span>
                  <button
                    type="button"
                    onClick={() => removeFileAt(idx)}
                    aria-label="Remove file"
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-red-500"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {tool.multiple && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 flex items-center gap-1 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.addFiles}</span>
              </button>
            )}
          </div>
        )}

        {/* Tool Options */}
        {tool.id === 'audio-trim' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
            <label className="space-y-1.5 text-xs">
              <span className="text-slate-600 dark:text-slate-300 block">{t.start}</span>
              <input
                type="number"
                min={0}
                step={0.1}
                value={startSec}
                onChange={(e) => setStartSec(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="text-slate-600 dark:text-slate-300 block">{t.end}</span>
              <input
                type="number"
                min={0}
                step={0.1}
                placeholder="30"
                value={endSec}
                onChange={(e) => setEndSec(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </label>
          </div>
        )}

        {tool.id === 'audio-speed' && (
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
            <label className="space-y-1.5 text-xs block">
              <span className="text-slate-600 dark:text-slate-300 block">{t.speed}</span>
              <select
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
                  <option key={s} value={s}>
                    {s}×
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {tool.id === 'image-compress' && (
          <div className="space-y-4 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">{t.quality}</span>
                <span className="font-mono-nums font-semibold">{quality}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
            </div>
            <label className="space-y-1.5 text-xs block">
              <span className="text-slate-600 dark:text-slate-300 block">{t.format}</span>
              <select
                value={imgFormat}
                onChange={(e) => setImgFormat(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="image/jpeg">JPEG</option>
                <option value="image/webp">WebP</option>
              </select>
            </label>
          </div>
        )}

        {(tool.id === 'image-resize' || tool.id === 'image-crop') && (
          <div className="space-y-3 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs">
                <span className="text-slate-600 dark:text-slate-300 block">{t.width}</span>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={width}
                  onChange={(e) => setWidth(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </label>
              <label className="space-y-1.5 text-xs">
                <span className="text-slate-600 dark:text-slate-300 block">{t.height}</span>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </label>
            </div>
            {tool.id === 'image-resize' && (
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={keepAspect}
                  onChange={(e) => setKeepAspect(e.target.checked)}
                  className="accent-indigo-600"
                />
                <span>{t.keepAspect}</span>
              </label>
            )}
          </div>
        )}

        {tool.id === 'image-convert' && (
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
            <label className="space-y-1.5 text-xs block">
              <span className="text-slate-600 dark:text-slate-300 block">{t.format}</span>
              <select
                value={imgFormat}
                onChange={(e) => setImgFormat(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="image/png">PNG</option>
                <option value="image/jpeg">JPEG</option>
                <option value="image/webp">WebP</option>
              </select>
            </label>
          </div>
        )}

        {tool.id === 'pdf-split' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
            <label className="space-y-1.5 text-xs">
              <span className="text-slate-600 dark:text-slate-300 block">{t.from}</span>
              <input
                type="number"
                min={1}
                value={fromPage}
                onChange={(e) => setFromPage(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="text-slate-600 dark:text-slate-300 block">{t.to}</span>
              <input
                type="number"
                min={1}
                value={toPage}
                onChange={(e) => setToPage(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </label>
          </div>
        )}

        {/* Primary Action */}
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={!canRun || isBusy}
            onClick={runTool}
            className="flex-1 py-2.5 px-5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {isBusy ? t.working : t.process}
          </button>
          {(files.length > 0 || result) && (
            <button
              type="button"
              onClick={() => handleFilesSelected([])}
              className="px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isAr ? 'إعادة' : 'Reset'}</span>
            </button>
          )}
        </div>

        {/* Status Message */}
        <p
          className={`text-xs text-center font-medium ${
            statusType === 'success'
              ? 'text-emerald-600 dark:text-emerald-400'
              : statusType === 'error'
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {statusMsg}
        </p>

        {/* Download & Preview */}
        {result && (
          <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <a
              href={result.url}
              download={result.name}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>{t.download}</span>
            </a>

            {result.previewImg && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 checkerboard-bg p-3 flex justify-center">
                <img src={result.previewImg} alt="Processed preview" className="max-h-72 object-contain rounded" />
              </div>
            )}

            {result.previewText && (
              <pre
                dir="ltr"
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 font-mono-nums text-xs text-slate-800 dark:text-slate-200 overflow-x-auto whitespace-pre-wrap"
              >
                {result.previewText}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
