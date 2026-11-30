import React, {useState} from 'react';
import {Check, Copy, Globe, ServerOff, Terminal} from 'lucide-react';
import type {Language} from '../stems/StemsTool';

interface DeployGuideViewProps {
  lang: Language;
}

export const DeployGuideView: React.FC<DeployGuideViewProps> = ({lang}) => {
  const isAr = lang === 'ar';
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copySnippet = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const headersSnippet = `/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp`;

  const vercelSnippet = `{
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "Cross-Origin-Opener-Policy", "value": "same-origin" },
        { "key": "Cross-Origin-Embedder-Policy", "value": "require-corp" }
      ]
    }
  ]
}`;

  const localCmds = `npm install
npm run dev
npm run build`;

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5 space-y-1.5">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {isAr ? 'تشغيل محلي ونشر استاتيكي مجاني · COOP / COEP' : 'Local Development & Static Hosting · COOP / COEP'}
        </p>
        <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          {isAr ? 'دليل التشغيل والنشر المجاني' : 'Local Run & Deployment Guide'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
          {isAr
            ? 'يعمل المشروع بالكامل كملفات ثابتة (Static SPA) بدون خادم خلفي. يوضح هذا الدليل خطوات التشغيل المحلي وتفعيل ترويسات SharedArrayBuffer على الاستضافات المجانية.'
            : 'AHMED TOOLS builds into a 100% static bundle with zero backend. Follow these steps to run locally or deploy with Cross-Origin Isolation headers.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Local Run */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isAr ? '1. التشغيل والبناء محلياً' : '1. Local Run & Build'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => copySnippet('local', localCmds)}
              className="text-xs text-indigo-600 dark:text-indigo-400 flex items-center gap-1"
            >
              {copiedId === 'local' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedId === 'local' ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
            </button>
          </div>
          <pre
            dir="ltr"
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 font-mono-nums text-xs text-slate-800 dark:text-slate-200 overflow-x-auto"
          >
            {localCmds}
          </pre>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {isAr
              ? 'يقوم Vite تلقائياً بتفعيل ترويسات COOP/COEP ونسخ ملفات onnxruntime-web (.wasm) إلى مجلد dist/ort عند البناء.'
              : 'Vite automatically serves COOP/COEP headers in dev and copies onnxruntime-web .wasm assets into dist/ort during build.'}
          </p>
        </div>

        {/* Cloudflare Pages & Netlify */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isAr ? '2. النشر على Cloudflare Pages أو Netlify' : '2. Cloudflare Pages & Netlify'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => copySnippet('headers', headersSnippet)}
              className="text-xs text-indigo-600 dark:text-indigo-400 flex items-center gap-1"
            >
              {copiedId === 'headers' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedId === 'headers' ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
            </button>
          </div>
          <pre
            dir="ltr"
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 font-mono-nums text-xs text-slate-800 dark:text-slate-200 overflow-x-auto"
          >
            {headersSnippet}
          </pre>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {isAr
              ? 'الملف موجود مسبقاً في public/_headers ويُنسخ تلقائياً إلى dist/_headers. اختر أمر البناء npm run build ومجلد الإخراج dist.'
              : 'Already included at public/_headers and copied to dist/_headers automatically. Set build command to npm run build and output directory to dist.'}
          </p>
        </div>

        {/* Vercel Configuration */}
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ServerOff className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isAr ? '3. النشر على Vercel (إضافة vercel.json)' : '3. Vercel Static Deployment (vercel.json)'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => copySnippet('vercel', vercelSnippet)}
              className="text-xs text-indigo-600 dark:text-indigo-400 flex items-center gap-1"
            >
              {copiedId === 'vercel' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedId === 'vercel' ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
            </button>
          </div>
          <pre
            dir="ltr"
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 font-mono-nums text-xs text-slate-800 dark:text-slate-200 overflow-x-auto"
          >
            {vercelSnippet}
          </pre>
        </div>
      </div>
    </div>
  );
};
