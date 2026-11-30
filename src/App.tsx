import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AudioWaveform,
  BookOpen,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Lock,
  Menu,
  Moon,
  Search,
  Sun,
  Type,
  X,
} from 'lucide-react';
import {BgRemoverTool} from './tools/bgRemover/BgRemoverTool';
import {
  getToolDesc,
  getToolName,
  TOOLS_CATALOG,
  TRANSLATIONS,
  type Locale,
  type ToolCategory,
  type ToolDefinition,
} from './tools/catalog';
import {ClassicToolRunner} from './tools/classic/ClassicToolRunner';
import {DeployGuideView} from './tools/deployGuide/DeployGuideView';
import {StemsTool} from './tools/stems/StemsTool';

type ViewMode =
  | {kind: 'dashboard'; filterCat: 'all' | ToolCategory}
  | {kind: 'ai-stems'}
  | {kind: 'ai-bg-remover'}
  | {kind: 'tool'; tool: ToolDefinition}
  | {kind: 'deploy'};

function parseHashRoute(): ViewMode {
  const hash = window.location.hash || '#home';
  if (hash === '#stems') return {kind: 'ai-stems'};
  if (hash === '#bg-remover') return {kind: 'ai-bg-remover'};
  if (hash === '#deploy') return {kind: 'deploy'};
  const match = hash.match(/^#tool\/(.+)$/);
  if (match) {
    const found = TOOLS_CATALOG.find((x) => x.id === match[1]);
    if (found) {
      if (found.aiModule === 'stems') return {kind: 'ai-stems'};
      if (found.aiModule === 'bg-remover') return {kind: 'ai-bg-remover'};
      return {kind: 'tool', tool: found};
    }
  }
  return {kind: 'dashboard', filterCat: 'all'};
}

const CAT_ICON: Record<ToolCategory, React.ComponentType<{className?: string}>> = {
  audio: AudioWaveform,
  image: ImageIcon,
  pdf: FileText,
  video: Film,
  text: Type,
};

const CAT_ACCENT: Record<ToolCategory, string> = {
  audio: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400',
  image: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
  pdf: 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400',
  video: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400',
  text: 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400',
};

export default function App() {
  const [view, setView] = useState<ViewMode>(() => parseHashRoute());
  const [locale, setLocale] = useState<Locale>(() => {
    const saved = localStorage.getItem('ahmed-tools-lang');
    return saved === 'en' || saved === 'fr' || saved === 'ar' ? saved : 'ar';
  });
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('ahmed-tools-theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [hasWebGpu, setHasWebGpu] = useState<boolean | null>(null);
  const [isIsolated, setIsIsolated] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const t = TRANSLATIONS[locale];
  const isAr = locale === 'ar';

  useEffect(() => {
    const onHash = () => setView(parseHashRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (view.kind !== 'dashboard') {
          window.location.hash = '#home';
        }
        setTimeout(() => searchInputRef.current?.focus(), 30);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view.kind]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('ahmed-tools-theme', theme);
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.dir = locale === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('ahmed-tools-lang', locale);
  }, [locale]);

  useEffect(() => {
    setIsIsolated(Boolean(window.crossOriginIsolated));
    const checkGpu = async () => {
      try {
        const nav = navigator as Navigator & {gpu?: {requestAdapter: () => Promise<unknown>}};
        if ('gpu' in nav && nav.gpu) {
          const adapter = await nav.gpu.requestAdapter();
          setHasWebGpu(Boolean(adapter));
        } else {
          setHasWebGpu(false);
        }
      } catch {
        setHasWebGpu(false);
      }
    };
    checkGpu();
  }, []);

  const navigate = (nextHash: string, nextView: ViewMode) => {
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    setView(nextView);
    setMobileMenuOpen(false);
  };

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const activeCat = view.kind === 'dashboard' ? view.filterCat : 'all';
    return TOOLS_CATALOG.filter((item) => {
      if (activeCat !== 'all' && item.cat !== activeCat) return false;
      if (!q) return true;
      const haystack = `${getToolName(locale, item.id)} ${getToolDesc(locale, item.id)} ${item.cat} ${item.id}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [locale, searchQuery, view]);

  const breadcrumbTitle = useMemo(() => {
    if (view.kind === 'ai-stems') return 'AHMED STEMS';
    if (view.kind === 'ai-bg-remover') return 'AHMED BG-REMOVER';
    if (view.kind === 'deploy') return t.deployTitle;
    if (view.kind === 'tool') return getToolName(locale, view.tool.id);
    if (view.kind === 'dashboard' && view.filterCat !== 'all') {
      const map: Record<ToolCategory, string> = {
        audio: t.audioTitle,
        image: t.imageTitle,
        pdf: t.pdfTitle,
        video: t.videoTitle,
        text: t.textTitle,
      };
      return map[view.filterCat];
    }
    return t.navHome;
  }, [locale, t, view]);

  const categoriesList: Array<{id: 'all' | ToolCategory; label: string; icon: React.ComponentType<{className?: string}>}> = [
    {id: 'all', label: t.allTools, icon: LayoutGrid},
    {id: 'audio', label: t.audioTitle, icon: AudioWaveform},
    {id: 'image', label: t.imageTitle, icon: ImageIcon},
    {id: 'pdf', label: t.pdfTitle, icon: FileText},
    {id: 'video', label: t.videoTitle, icon: Film},
    {id: 'text', label: t.textTitle, icon: Type},
  ];

  const categorySections: Array<{cat: ToolCategory; title: string}> = [
    {cat: 'audio', title: t.audioTitle},
    {cat: 'image', title: t.imageTitle},
    {cat: 'pdf', title: t.pdfTitle},
    {cat: 'video', title: t.videoTitle},
    {cat: 'text', title: t.textTitle},
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 z-50 w-64 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 shrink-0 ${
          isAr ? 'right-0 border-l' : 'left-0 border-r'
        } ${
          mobileMenuOpen
            ? 'translate-x-0'
            : isAr
              ? 'translate-x-full lg:translate-x-0'
              : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand */}
        <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => navigate('#home', {kind: 'dashboard', filterCat: 'all'})}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap"
          >
            AHMED TOOLS
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-5">
          {/* AI Studio Featured */}
          <div className="space-y-1">
            <p className="px-3 py-1 text-xs font-medium text-slate-400 dark:text-slate-500">{t.aiStudio}</p>
            <button
              type="button"
              onClick={() => navigate('#stems', {kind: 'ai-stems'})}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                view.kind === 'ai-stems'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
              }`}
            >
              <AudioWaveform
                className={`w-4 h-4 shrink-0 ${view.kind === 'ai-stems' ? 'text-white' : 'text-indigo-500'}`}
              />
              <span className="truncate">AHMED STEMS</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('#bg-remover', {kind: 'ai-bg-remover'})}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                view.kind === 'ai-bg-remover'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
              }`}
            >
              <Layers
                className={`w-4 h-4 shrink-0 ${view.kind === 'ai-bg-remover' ? 'text-white' : 'text-emerald-500'}`}
              />
              <span className="truncate">AHMED BG-REMOVER</span>
            </button>
          </div>

          {/* Categories */}
          <div className="space-y-1">
            <p className="px-3 py-1 text-xs font-medium text-slate-400 dark:text-slate-500">{t.allTools}</p>
            {categoriesList.map((catItem) => {
              const Icon = catItem.icon;
              const isActive = view.kind === 'dashboard' && view.filterCat === catItem.id;
              return (
                <button
                  key={catItem.id}
                  type="button"
                  onClick={() => navigate('#home', {kind: 'dashboard', filterCat: catItem.id})}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-white dark:text-slate-900' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  />
                  <span className="truncate">{catItem.label}</span>
                </button>
              );
            })}
          </div>

          {/* Docs */}
          <div className="space-y-1">
            <p className="px-3 py-1 text-xs font-medium text-slate-400 dark:text-slate-500">Docs</p>
            <button
              type="button"
              onClick={() => navigate('#deploy', {kind: 'deploy'})}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                view.kind === 'deploy'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
              }`}
            >
              <BookOpen
                className={`w-4 h-4 shrink-0 ${view.kind === 'deploy' ? 'text-white' : 'text-slate-500 dark:text-slate-400'}`}
              />
              <span className="truncate">{t.deployTitle}</span>
            </button>
          </div>
        </nav>

        {/* Privacy Sidebar Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 shrink-0">
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>{t.privacyTitle}</span>
            </div>
            <p className="text-[11px] leading-relaxed text-emerald-700 dark:text-emerald-400">{t.privacyBadge}</p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="h-14 px-4 md:px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 sticky top-0 z-30 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 lg:hidden shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 text-xs md:text-sm min-w-0">
              <button
                type="button"
                onClick={() => navigate('#home', {kind: 'dashboard', filterCat: 'all'})}
                className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap shrink-0"
              >
                AHMED TOOLS
              </button>
              <span className="text-slate-400" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">{breadcrumbTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              aria-label="Language"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
            >
              <option value="ar">العربية</option>
              <option value="en">EN</option>
              <option value="fr">FR</option>
            </select>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 md:p-8 max-w-6xl w-full mx-auto">
          {view.kind === 'dashboard' && (
            <div className="space-y-8">
              {/* Hero & Search */}
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 md:p-8 space-y-5">
                <div className="space-y-2 max-w-3xl">
                  <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">{t.heroEyebrow}</p>
                  <h1 className="font-display text-2xl md:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
                    {t.heroTitle}
                  </h1>
                  <p className="text-sm md:text-base text-slate-600 dark:text-slate-400 leading-relaxed">{t.heroText}</p>
                </div>

                {/* Search Input */}
                <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                  <div className="relative flex-1 max-w-xl">
                    <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t.search}
                      className="w-full ps-10 pe-16 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    />
                    <kbd className="hidden sm:inline-block absolute top-1/2 -translate-y-1/2 end-3 text-[10px] font-mono-nums text-slate-400 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5">
                      ⌘ K
                    </kbd>
                  </div>
                </div>

                {/* Privacy & Hardware Capabilities Strip */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <div className="flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-400">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>🔒 {t.privacyBadge}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-slate-500 dark:text-slate-400 font-mono-nums">
                    <span>WebGPU: {hasWebGpu === null ? '...' : hasWebGpu ? 'Ready' : 'WASM Fallback'}</span>
                    <span aria-hidden="true">·</span>
                    <span>SharedArrayBuffer: {isIsolated ? 'Enabled' : 'Single-Thread'}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {filteredTools.length} / {TOOLS_CATALOG.length}
                    </span>
                  </div>
                </div>
              </section>

              {/* Featured AI Studio Cards */}
              {view.filterCat === 'all' && !searchQuery.trim() && (
                <section className="space-y-4">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t.aiStudio}</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <button
                      type="button"
                      onClick={() => navigate('#stems', {kind: 'ai-stems'})}
                      className="text-start rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500 dark:hover:border-indigo-500 p-6 transition-colors space-y-3 group"
                    >
                      <div className="flex items-center justify-between">
                        <div className="w-11 h-11 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center">
                          <AudioWaveform className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                        </div>
                        <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400 group-hover:underline">
                          {isAr ? 'فتح الأداة' : 'Launch'}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          HTDemucs ONNX · WebGPU / WASM · 44.1kHz WAV
                        </p>
                        <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-50">
                          AHMED STEMS
                        </h3>
                        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                          {getToolDesc(locale, 'audio-vocal-remove')}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate('#bg-remover', {kind: 'ai-bg-remover'})}
                      className="text-start rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-500 dark:hover:border-emerald-500 p-6 transition-colors space-y-3 group"
                    >
                      <div className="flex items-center justify-between">
                        <div className="w-11 h-11 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center">
                          <Layers className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 group-hover:underline">
                          {isAr ? 'فتح الأداة' : 'Launch'}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          ISNet ONNX · WebGPU / WASM · PNG & Custom Fill
                        </p>
                        <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-50">
                          AHMED BG-REMOVER
                        </h3>
                        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                          {getToolDesc(locale, 'image-background')}
                        </p>
                      </div>
                    </button>
                  </div>
                </section>
              )}

              {/* Categorized Tools Grid (All 50 Tools Preserved) */}
              {categorySections.map(({cat, title}) => {
                const items = filteredTools.filter((x) => x.cat === cat);
                if (items.length === 0) return null;
                const CatIcon = CAT_ICON[cat];

                return (
                  <section key={cat} className="space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
                      <span className="font-mono-nums text-xs text-slate-500 dark:text-slate-400">{items.length}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {items.map((tool) => (
                        <button
                          key={tool.id}
                          type="button"
                          onClick={() => {
                            if (tool.aiModule === 'stems') {
                              navigate(`#tool/${tool.id}`, {kind: 'ai-stems'});
                            } else if (tool.aiModule === 'bg-remover') {
                              navigate(`#tool/${tool.id}`, {kind: 'ai-bg-remover'});
                            } else {
                              navigate(`#tool/${tool.id}`, {kind: 'tool', tool});
                            }
                          }}
                          className="text-start rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-400 dark:hover:border-indigo-500 p-4 transition-colors flex flex-col justify-between gap-3 group"
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                              <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${CAT_ACCENT[cat]}`}>
                                <CatIcon className="w-4 h-4" />
                              </div>
                              {tool.isAiFeatured && (
                                <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                                  AI Local
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                              {getToolName(locale, tool.id)}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                              {getToolDesc(locale, tool.id)}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                );
              })}

              {filteredTools.length === 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t.noResults}
                </div>
              )}
            </div>
          )}

          {view.kind !== 'dashboard' && (
            <div className="space-y-6">
              <div>
                <button
                  type="button"
                  onClick={() => navigate('#home', {kind: 'dashboard', filterCat: 'all'})}
                  className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                >
                  ← {t.back}
                </button>
              </div>

              {view.kind === 'ai-stems' && <StemsTool lang={locale} />}
              {view.kind === 'ai-bg-remover' && <BgRemoverTool lang={locale} />}
              {view.kind === 'tool' && <ClassicToolRunner tool={view.tool} locale={locale} />}
              {view.kind === 'deploy' && <DeployGuideView lang={locale} />}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
