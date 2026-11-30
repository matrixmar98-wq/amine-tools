export type Locale = 'en' | 'ar' | 'fr';

export type ToolCategory = 'audio' | 'image' | 'pdf' | 'video' | 'text';

export interface ToolDefinition {
  id: string;
  cat: ToolCategory;
  accept: string;
  multiple?: boolean;
  isAiFeatured?: boolean;
  aiModule?: 'stems' | 'bg-remover';
}

export const TOOLS_CATALOG: ToolDefinition[] = [
  // Audio Tools (including AHMED STEMS AI tools)
  {id: 'audio-vocal-remove', cat: 'audio', accept: 'audio/*', isAiFeatured: true, aiModule: 'stems'},
  {id: 'audio-instrumental', cat: 'audio', accept: 'audio/*', isAiFeatured: true, aiModule: 'stems'},
  {id: 'audio-acapella', cat: 'audio', accept: 'audio/*', isAiFeatured: true, aiModule: 'stems'},
  {id: 'audio-wav', cat: 'audio', accept: 'audio/*'},
  {id: 'audio-trim', cat: 'audio', accept: 'audio/*'},
  {id: 'audio-speed', cat: 'audio', accept: 'audio/*'},
  {id: 'audio-join', cat: 'audio', accept: 'audio/*', multiple: true},
  {id: 'audio-pitch', cat: 'audio', accept: 'audio/*'},
  {id: 'audio-noise', cat: 'audio', accept: 'audio/*'},
  {id: 'audio-volume', cat: 'audio', accept: 'audio/*'},
  {id: 'audio-compressor', cat: 'audio', accept: 'audio/*'},
  {id: 'audio-recorder', cat: 'audio', accept: 'audio/*'},

  // Image Tools (including AHMED BG-REMOVER AI tool)
  {id: 'image-background', cat: 'image', accept: 'image/*', isAiFeatured: true, aiModule: 'bg-remover'},
  {id: 'image-compress', cat: 'image', accept: 'image/*'},
  {id: 'image-resize', cat: 'image', accept: 'image/*'},
  {id: 'image-convert', cat: 'image', accept: 'image/*'},
  {id: 'image-crop', cat: 'image', accept: 'image/*'},
  {id: 'image-pdf', cat: 'image', accept: 'image/*', multiple: true},
  {id: 'image-rotate', cat: 'image', accept: 'image/*'},
  {id: 'image-watermark', cat: 'image', accept: 'image/*'},
  {id: 'image-color', cat: 'image', accept: 'image/*'},
  {id: 'image-blur', cat: 'image', accept: 'image/*'},
  {id: 'image-filters', cat: 'image', accept: 'image/*'},
  {id: 'image-upscale', cat: 'image', accept: 'image/*'},

  // PDF Tools
  {id: 'pdf-merge', cat: 'pdf', accept: 'application/pdf,.pdf', multiple: true},
  {id: 'pdf-split', cat: 'pdf', accept: 'application/pdf,.pdf'},
  {id: 'pdf-compress', cat: 'pdf', accept: 'application/pdf,.pdf'},
  {id: 'pdf-rotate', cat: 'pdf', accept: 'application/pdf,.pdf'},
  {id: 'pdf-remove-pages', cat: 'pdf', accept: 'application/pdf,.pdf'},
  {id: 'pdf-extract-pages', cat: 'pdf', accept: 'application/pdf,.pdf'},
  {id: 'pdf-to-images', cat: 'pdf', accept: 'application/pdf,.pdf'},
  {id: 'pdf-organize', cat: 'pdf', accept: 'application/pdf,.pdf'},
  {id: 'pdf-metadata', cat: 'pdf', accept: 'application/pdf,.pdf'},
  {id: 'pdf-images', cat: 'pdf', accept: 'image/*', multiple: true},

  // Video Tools
  {id: 'video-thumbnail', cat: 'video', accept: 'video/*'},
  {id: 'video-to-mp3', cat: 'video', accept: 'video/*'},
  {id: 'video-trim', cat: 'video', accept: 'video/*'},
  {id: 'video-convert', cat: 'video', accept: 'video/*'},
  {id: 'video-compress', cat: 'video', accept: 'video/*'},
  {id: 'video-merge', cat: 'video', accept: 'video/*', multiple: true},
  {id: 'video-speed', cat: 'video', accept: 'video/*'},
  {id: 'video-resize', cat: 'video', accept: 'video/*'},

  // Text & Developer Tools
  {id: 'text-word-count', cat: 'text', accept: 'text/plain,.txt,.md'},
  {id: 'text-character-count', cat: 'text', accept: 'text/plain,.txt,.md'},
  {id: 'text-case', cat: 'text', accept: 'text/plain,.txt,.md'},
  {id: 'text-reverse', cat: 'text', accept: 'text/plain,.txt,.md'},
  {id: 'text-json-format', cat: 'text', accept: 'application/json,.json,.txt'},
  {id: 'text-json-validate', cat: 'text', accept: 'application/json,.json,.txt'},
  {id: 'text-base64', cat: 'text', accept: 'text/plain,.txt'},
  {id: 'text-qr', cat: 'text', accept: 'text/plain,.txt'},
];

export interface LocaleStrings {
  navHome: string;
  allTools: string;
  aiStudio: string;
  audioTitle: string;
  imageTitle: string;
  pdfTitle: string;
  videoTitle: string;
  textTitle: string;
  deployTitle: string;
  heroEyebrow: string;
  heroTitle: string;
  heroText: string;
  search: string;
  privacyTitle: string;
  privacyBadge: string;
  privacyText: string;
  back: string;
  drop: string;
  choose: string;
  addFiles: string;
  noUpload: string;
  options: string;
  process: string;
  download: string;
  ready: string;
  working: string;
  done: string;
  error: string;
  noResults: string;
  quality: string;
  width: string;
  height: string;
  start: string;
  end: string;
  speed: string;
  format: string;
  from: string;
  to: string;
  keepAspect: string;
  toolNames: Record<string, string>;
  descriptions: Record<string, string>;
}

export const TRANSLATIONS: Record<Locale, LocaleStrings> = {
  en: {
    navHome: 'Dashboard',
    allTools: 'All Tools',
    aiStudio: 'Local AI Studio',
    audioTitle: 'Audio Tools',
    imageTitle: 'Image Tools',
    pdfTitle: 'PDF Tools',
    videoTitle: 'Video Tools',
    textTitle: 'Text & Developer Tools',
    deployTitle: 'Run & Deploy Guide',
    heroEyebrow: 'ALL-IN-ONE CLIENT-SIDE TOOLKIT · WEBGPU & WASM',
    heroTitle: 'Everything you need. In one browser studio.',
    heroText: 'Free, instant tools for AI audio separation, AI background removal, images, PDFs, and text. Zero servers, zero API keys.',
    search: 'Search 50+ tools...',
    privacyTitle: 'Private by Design',
    privacyBadge: '100% Local Processing — Your files never leave your browser',
    privacyText: 'All AI models and media processing run directly on your device via WebGPU and WebAssembly.',
    back: 'Back to Dashboard',
    drop: 'Drop files here or click to browse',
    choose: 'Choose file',
    addFiles: 'Add files',
    noUpload: 'Your files never leave your device.',
    options: 'Options',
    process: 'Process File',
    download: 'Download Result',
    ready: 'Ready when you are',
    working: 'Working locally in your browser…',
    done: 'Done! Your file is ready.',
    error: 'Something went wrong. Try another file.',
    noResults: 'No matching tools found.',
    quality: 'Quality',
    width: 'Width (px)',
    height: 'Height (px)',
    start: 'Start (seconds)',
    end: 'End (seconds)',
    speed: 'Speed',
    format: 'Output format',
    from: 'From page',
    to: 'To page',
    keepAspect: 'Keep aspect ratio',
    toolNames: {
      'audio-vocal-remove': 'AHMED STEMS · Vocal Remover (AI)',
      'audio-instrumental': 'AHMED STEMS · Instrumental Extractor (AI)',
      'audio-acapella': 'AHMED STEMS · Acapella Extractor (AI)',
      'audio-wav': 'Audio to WAV',
      'audio-trim': 'Audio Cutter',
      'audio-speed': 'Audio Speed Changer',
      'audio-join': 'Audio Joiner',
      'audio-pitch': 'Audio Pitch Changer',
      'audio-noise': 'Noise Reduction',
      'audio-volume': 'Volume Booster',
      'audio-compressor': 'Audio Compressor',
      'audio-recorder': 'Audio Recorder',
      'image-background': 'AHMED BG-REMOVER (AI)',
      'image-compress': 'Image Compressor',
      'image-resize': 'Image Resizer',
      'image-convert': 'Image Converter',
      'image-crop': 'Image Cropper',
      'image-pdf': 'Image to PDF',
      'image-rotate': 'Image Rotator',
      'image-watermark': 'Image Watermark',
      'image-color': 'Color Picker',
      'image-blur': 'Image Blur',
      'image-filters': 'Image Filters',
      'image-upscale': 'Image Enlarger',
      'pdf-merge': 'PDF Merger',
      'pdf-split': 'PDF Splitter',
      'pdf-compress': 'PDF Optimizer',
      'pdf-rotate': 'PDF Rotator',
      'pdf-remove-pages': 'Remove PDF Pages',
      'pdf-extract-pages': 'Extract PDF Pages',
      'pdf-to-images': 'PDF Page Preview / Export',
      'pdf-organize': 'PDF Page Organizer',
      'pdf-metadata': 'PDF Metadata Viewer',
      'pdf-images': 'Images to PDF',
      'video-thumbnail': 'Video Thumbnail Extractor',
      'video-to-mp3': 'Video to MP3',
      'video-trim': 'Video Cutter',
      'video-convert': 'Video Converter',
      'video-compress': 'Video Compressor',
      'video-merge': 'Video Joiner',
      'video-speed': 'Video Speed Changer',
      'video-resize': 'Video Resizer',
      'text-word-count': 'Word Counter',
      'text-character-count': 'Character Counter',
      'text-case': 'Case Converter',
      'text-reverse': 'Text Reverser',
      'text-json-format': 'JSON Formatter',
      'text-json-validate': 'JSON Validator',
      'text-base64': 'Base64 Encoder / Decoder',
      'text-qr': 'QR Code Generator',
    },
    descriptions: {
      'audio-vocal-remove': 'Isolate vocals and instrumental stems locally via ONNX WebGPU/WASM.',
      'audio-instrumental': 'Extract pure instrumental backing tracks in-browser with dual playback.',
      'audio-acapella': 'Extract clean acapella vocal tracks and export 44.1kHz WAV.',
      'audio-wav': 'Convert a supported audio file to uncompressed WAV.',
      'audio-trim': 'Cut an audio file by choosing start and end times.',
      'audio-speed': 'Change audio playback speed and export the result.',
      'audio-join': 'Join multiple audio files into one WAV file.',
      'image-background': 'AI background removal in-browser with Before/After slider and PNG export.',
      'image-compress': 'Reduce image file size and choose output quality.',
      'image-resize': 'Resize an image to your preferred dimensions.',
      'image-convert': 'Convert images between PNG, JPEG and WebP.',
      'image-crop': 'Crop an image to the dimensions you choose.',
      'image-pdf': 'Turn one or more images into a PDF document.',
      'pdf-merge': 'Combine multiple PDF documents into one file.',
      'pdf-split': 'Extract a page range from a PDF into a new file.',
      'text-qr': 'Generate crisp SVG QR codes directly in your browser.',
    },
  },
  ar: {
    navHome: 'لوحة الأدوات',
    allTools: 'كل الأدوات',
    aiStudio: 'الذكاء الاصطناعي المحلي',
    audioTitle: 'أدوات الصوت',
    imageTitle: 'أدوات الصور',
    pdfTitle: 'أدوات PDF',
    videoTitle: 'أدوات الفيديو',
    textTitle: 'النصوص والمطورين',
    deployTitle: 'دليل التشغيل والنشر',
    heroEyebrow: 'منصة أدوات محلية متكاملة · WEBGPU & WASM',
    heroTitle: 'كل ما تحتاجه من أدوات احترافية داخل متصفحك',
    heroText: 'فصل الصوت والموسيقى، إزالة خلفية الصور بالذكاء الاصطناعي، تعديل ملفات PDF والصور والنصوص مجاناً وبخصوصية تامة دون خوادم.',
    search: 'ابحث في أكثر من 50 أداة...',
    privacyTitle: 'خصوصية مطلقة 100%',
    privacyBadge: '100% معالجة محلية على جهازك — ملفاتك لا تغادر متصفحك أبداً',
    privacyText: 'تعمل كافة نماذج الذكاء الاصطناعي ومعالجة الملفات محلياً عبر WebGPU و WebAssembly دون رفع أي بيانات.',
    back: 'العودة إلى لوحة الأدوات',
    drop: 'اسحب الملفات هنا أو اضغط للاختيار',
    choose: 'اختر ملفاً',
    addFiles: 'إضافة ملفات',
    noUpload: 'ملفاتك لا تغادر جهازك أبداً.',
    options: 'الإعدادات',
    process: 'معالجة الملف',
    download: 'تحميل النتيجة',
    ready: 'جاهز للبدء',
    working: 'تتم المعالجة محلياً داخل متصفحك…',
    done: 'تم بنجاح! ملفك جاهز للتحميل.',
    error: 'حدث خطأ. جرّب ملفاً آخر.',
    noResults: 'لم يتم العثور على أدوات مطابقة.',
    quality: 'الجودة',
    width: 'العرض (px)',
    height: 'الارتفاع (px)',
    start: 'البداية (ثانية)',
    end: 'النهاية (ثانية)',
    speed: 'السرعة',
    format: 'صيغة الإخراج',
    from: 'من الصفحة',
    to: 'إلى الصفحة',
    keepAspect: 'الحفاظ على نسبة الأبعاد',
    toolNames: {
      'audio-vocal-remove': 'AHMED STEMS · فصل الصوت والموسيقى (AI)',
      'audio-instrumental': 'AHMED STEMS · استخراج الموسيقى فقط (AI)',
      'audio-acapella': 'AHMED STEMS · استخراج صوت المغني (AI)',
      'audio-wav': 'تحويل الصوت إلى WAV',
      'audio-trim': 'قص الصوت',
      'audio-speed': 'تغيير سرعة الصوت',
      'audio-join': 'دمج الملفات الصوتية',
      'audio-pitch': 'تغيير طبقة الصوت',
      'audio-noise': 'تقليل الضجيج',
      'audio-volume': 'رفع مستوى الصوت',
      'audio-compressor': 'ضغط الصوت',
      'audio-recorder': 'مسجل الصوت',
      'image-background': 'AHMED BG-REMOVER · إزالة الخلفية (AI)',
      'image-compress': 'ضغط الصور',
      'image-resize': 'تغيير حجم الصور',
      'image-convert': 'تحويل صيغ الصور',
      'image-crop': 'قص الصور',
      'image-pdf': 'تحويل الصور إلى PDF',
      'image-rotate': 'تدوير الصور',
      'image-watermark': 'إضافة علامة مائية',
      'image-color': 'منتقي الألوان',
      'image-blur': 'تمويه الصور',
      'image-filters': 'فلاتر الصور',
      'image-upscale': 'تكبير الصور',
      'pdf-merge': 'دمج ملفات PDF',
      'pdf-split': 'استخراج صفحات PDF',
      'pdf-compress': 'تحسين حجم PDF',
      'pdf-rotate': 'تدوير PDF',
      'pdf-remove-pages': 'حذف صفحات PDF',
      'pdf-extract-pages': 'استخراج صفحات PDF',
      'pdf-to-images': 'معاينة وتصدير صفحات PDF',
      'pdf-organize': 'ترتيب صفحات PDF',
      'pdf-metadata': 'معلومات PDF',
      'pdf-images': 'تحويل الصور إلى PDF',
      'video-thumbnail': 'استخراج صورة مصغرة من الفيديو',
      'video-to-mp3': 'تحويل الفيديو إلى MP3',
      'video-trim': 'قص الفيديو',
      'video-convert': 'تحويل الفيديو',
      'video-compress': 'ضغط الفيديو',
      'video-merge': 'دمج الفيديو',
      'video-speed': 'تغيير سرعة الفيديو',
      'video-resize': 'تغيير أبعاد الفيديو',
      'text-word-count': 'عداد الكلمات',
      'text-character-count': 'عداد الأحرف',
      'text-case': 'تغيير حالة الأحرف',
      'text-reverse': 'عكس النص',
      'text-json-format': 'تنسيق JSON',
      'text-json-validate': 'التحقق من JSON',
      'text-base64': 'ترميز وفك Base64',
      'text-qr': 'إنشاء QR محلياً',
    },
    descriptions: {
      'audio-vocal-remove': 'فصل صوت المغني عن الموسيقى محلياً بالذكاء الاصطناعي مع مشغل مزدوج وتصدير WAV.',
      'audio-instrumental': 'استخراج مسار الموسيقى والآلات فقط محلياً عبر WebGPU و WASM.',
      'audio-acapella': 'عزل الصوت البشري (Acapella) بجودة عالية دون رفع الملفات.',
      'audio-wav': 'حوّل ملفاً صوتياً إلى صيغة WAV غير مضغوطة.',
      'audio-trim': 'قص مقطع صوتي بتحديد وقت البداية والنهاية.',
      'audio-speed': 'غيّر سرعة الصوت ثم حمّل النتيجة.',
      'audio-join': 'ادمج عدة ملفات صوتية في ملف WAV واحد.',
      'image-background': 'إزالة خلفية الصور بدقة احترافية بالذكاء الاصطناعي مع مقارنة تفاعلية ولصق Ctrl+V.',
      'image-compress': 'قلّل حجم الصورة مع التحكم في الجودة.',
      'image-resize': 'غيّر أبعاد الصورة حسب رغبتك.',
      'image-convert': 'حوّل الصور بين PNG وJPEG وWebP.',
      'image-crop': 'قص الصورة حسب الأبعاد التي تحددها.',
      'image-pdf': 'حوّل صورة واحدة أو عدة صور إلى مستند PDF.',
      'pdf-merge': 'اجمع عدة ملفات PDF في ملف واحد.',
      'pdf-split': 'استخرج نطاق صفحات من PDF إلى ملف جديد.',
      'text-qr': 'أنشئ رمز QR بصيغة SVG عالية الدقة مباشرة في المتصفح.',
    },
  },
  fr: {
    navHome: 'Tableau de bord',
    allTools: 'Tous les outils',
    aiStudio: 'Studio IA Local',
    audioTitle: 'Outils audio',
    imageTitle: 'Outils image',
    pdfTitle: 'Outils PDF',
    videoTitle: 'Outils vidéo',
    textTitle: 'Texte & développeurs',
    deployTitle: 'Guide de déploiement',
    heroEyebrow: 'BOÎTE À OUTILS LOCALE · WEBGPU & WASM',
    heroTitle: 'Tout ce dont vous avez besoin. Dans votre navigateur.',
    heroText: 'Séparation audio IA, suppression de fond IA, PDF, images et texte 100% locaux sans serveur.',
    search: 'Rechercher un outil...',
    privacyTitle: 'Confidentialité intégrée',
    privacyBadge: 'Traitement 100% local — Vos fichiers ne quittent jamais votre navigateur',
    privacyText: 'Les modèles IA et le traitement s’exécutent localement via WebGPU et WebAssembly.',
    back: 'Retour aux outils',
    drop: 'Déposez un fichier ici ou parcourez',
    choose: 'Choisir un fichier',
    addFiles: 'Ajouter des fichiers',
    noUpload: 'Votre fichier ne quitte jamais votre appareil.',
    options: 'Options',
    process: 'Traiter le fichier',
    download: 'Télécharger le résultat',
    ready: 'Prêt à commencer',
    working: 'Traitement dans votre navigateur…',
    done: 'Terminé ! Votre fichier est prêt.',
    error: 'Une erreur est survenue. Essayez un autre fichier.',
    noResults: 'Aucun outil correspondant.',
    quality: 'Qualité',
    width: 'Largeur (px)',
    height: 'Hauteur (px)',
    start: 'Début (secondes)',
    end: 'Fin (secondes)',
    speed: 'Vitesse',
    format: 'Format de sortie',
    from: 'De la page',
    to: 'À la page',
    keepAspect: 'Conserver les proportions',
    toolNames: {
      'audio-vocal-remove': 'AHMED STEMS · Séparateur vocal (IA)',
      'audio-instrumental': 'AHMED STEMS · Extraction instrumentale (IA)',
      'audio-acapella': 'AHMED STEMS · Extraction acapella (IA)',
      'audio-wav': 'Convertisseur audio WAV',
      'audio-trim': 'Découpeur audio',
      'audio-speed': 'Vitesse audio',
      'audio-join': 'Fusion audio',
      'audio-pitch': 'Changer la tonalité audio',
      'audio-noise': 'Réduction du bruit',
      'audio-volume': 'Amplifier le volume',
      'audio-compressor': 'Compresseur audio',
      'audio-recorder': 'Enregistreur audio',
      'image-background': 'AHMED BG-REMOVER (IA)',
      'image-compress': 'Compresseur d’image',
      'image-resize': 'Redimensionner image',
      'image-convert': 'Convertisseur d’image',
      'image-crop': 'Rogner image',
      'image-pdf': 'Image en PDF',
      'image-rotate': 'Rotation d’image',
      'image-watermark': 'Filigrane image',
      'image-color': 'Pipette de couleur',
      'image-blur': 'Flou d’image',
      'image-filters': 'Filtres d’image',
      'image-upscale': 'Agrandir une image',
      'pdf-merge': 'Fusionner PDF',
      'pdf-split': 'Extraire des pages PDF',
      'pdf-compress': 'Optimiser PDF',
      'pdf-rotate': 'Rotation PDF',
      'pdf-remove-pages': 'Supprimer des pages PDF',
      'pdf-extract-pages': 'Extraire des pages PDF',
      'pdf-to-images': 'Aperçu et export PDF',
      'pdf-organize': 'Organiser les pages PDF',
      'pdf-metadata': 'Métadonnées PDF',
      'pdf-images': 'Images en PDF',
      'video-thumbnail': 'Extraire une miniature vidéo',
      'video-to-mp3': 'Vidéo en MP3',
      'video-trim': 'Découpe vidéo',
      'video-convert': 'Convertisseur vidéo',
      'video-compress': 'Compresseur vidéo',
      'video-merge': 'Fusion vidéo',
      'video-speed': 'Vitesse vidéo',
      'video-resize': 'Redimensionner vidéo',
      'text-word-count': 'Compteur de mots',
      'text-character-count': 'Compteur de caractères',
      'text-case': 'Convertisseur de casse',
      'text-reverse': 'Inverser le texte',
      'text-json-format': 'Formateur JSON',
      'text-json-validate': 'Validateur JSON',
      'text-base64': 'Encodeur / décodeur Base64',
      'text-qr': 'Générateur QR local',
    },
    descriptions: {
      'audio-vocal-remove': 'Séparez voix et instrumental localement par IA avec lecteur synchronisé.',
      'audio-instrumental': 'Extrayez la piste instrumentale sans serveur via WebGPU et WASM.',
      'audio-acapella': 'Isolez la voix acapella en WAV 44.1kHz.',
      'audio-wav': 'Convertissez un fichier audio en WAV non compressé.',
      'audio-trim': 'Coupez un fichier audio en choisissant début et fin.',
      'audio-speed': 'Modifiez la vitesse audio et exportez le résultat.',
      'audio-join': 'Fusionnez plusieurs fichiers audio en un seul WAV.',
      'image-background': 'Suppression de fond IA dans le navigateur avec curseur Avant/Après.',
      'image-compress': 'Réduisez la taille d’une image et réglez la qualité.',
      'image-resize': 'Modifiez les dimensions de votre image.',
      'image-convert': 'Convertissez entre PNG, JPEG et WebP.',
      'image-crop': 'Recadrez une image selon vos dimensions.',
      'image-pdf': 'Transformez une ou plusieurs images en PDF.',
      'pdf-merge': 'Combinez plusieurs PDF en un seul document.',
      'pdf-split': 'Extrayez une plage de pages dans un nouveau PDF.',
      'text-qr': 'Générez des QR codes SVG nets directement dans le navigateur.',
    },
  },
};

export function getToolName(locale: Locale, id: string): string {
  return TRANSLATIONS[locale].toolNames[id] || TRANSLATIONS.en.toolNames[id] || id;
}

export function getToolDesc(locale: Locale, id: string): string {
  return (
    TRANSLATIONS[locale].descriptions[id] ||
    TRANSLATIONS.en.descriptions[id] ||
    (locale === 'ar'
      ? 'أداة مجانية تعمل محلياً بالكامل داخل المتصفح.'
      : locale === 'fr'
        ? 'Outil gratuit traité localement dans le navigateur.'
        : 'Free tool processed 100% locally in your browser.')
  );
}
