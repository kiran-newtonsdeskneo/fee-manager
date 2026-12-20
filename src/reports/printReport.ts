import interLatin400Url from '@fontsource/inter/files/inter-latin-400-normal.woff2?url';
import interLatin500Url from '@fontsource/inter/files/inter-latin-500-normal.woff2?url';
import interLatin600Url from '@fontsource/inter/files/inter-latin-600-normal.woff2?url';
import interLatin700Url from '@fontsource/inter/files/inter-latin-700-normal.woff2?url';
import notoBengali400Url from '@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-400-normal.woff2?url';
import notoBengali500Url from '@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-500-normal.woff2?url';
import notoBengali600Url from '@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-600-normal.woff2?url';
import notoBengali700Url from '@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-700-normal.woff2?url';
import { downloadOrShareBlob } from '../utils/fileDownload';

const BENGALI_AND_RUPEE_UNICODE_RANGE =
  'U+0951-0952,U+0964-0965,U+0980-09FE,U+1CD0,U+1CD2,U+1CD5-1CD6,U+1CD8,U+1CE1,U+1CEA,U+1CED,U+1CF2,U+1CF5-1CF7,U+200C-200D,U+20B9,U+25CC,U+A8F1';

const GOOGLE_FONTS_LINK =
  '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Sans+Bengali:wght@400;500;600;700&display=swap">';

const FALLBACK_TOAST_EN = 'Open the saved file in Chrome, then choose Print → Save as PDF.';
const FALLBACK_TOAST_BN = 'ফাইলটি Chrome-এ খুলে Print → Save as PDF বেছে নিন।';
const FALLBACK_TOAST_ID = 'fm-print-fallback-toast';

let fallbackToastTimer: number | null = null;

function isFallbackForcedByQuery(): boolean {
  try {
    if (typeof window === 'undefined' || !window.location?.search) return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('forcePrintFallback') === '1';
  } catch {
    return false;
  }
}

export function canUseWindowPrint(frameWin?: Window | null): boolean {
  if (isFallbackForcedByQuery()) {
    return false;
  }
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }

  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);

  // Explicit Android WebView token: "; wv)" or "; wv;"
  if (/;\s*wv[);]/i.test(ua)) {
    return false;
  }

  // Android WebView signature "Version/x.x ... Chrome/" without a regular standalone browser token
  if (
    isAndroid &&
    /\bVersion\/\d+\.\d+\b/i.test(ua) &&
    /\bChrome\/\d+/i.test(ua) &&
    !/\b(EdgA|OPR|Firefox|SamsungBrowser)\b/i.test(ua)
  ) {
    return false;
  }

  if (frameWin !== undefined) {
    return Boolean(frameWin && typeof frameWin.print === 'function');
  }

  return typeof window.print === 'function';
}

function detectReportLang(html: string): 'bn' | 'en' {
  const match = /<html[^>]*\blang\s*=\s*["']?([a-zA-Z-]+)/i.exec(html);
  if (match) {
    return match[1].toLowerCase().startsWith('bn') ? 'bn' : 'en';
  }
  if (typeof document !== 'undefined' && document.documentElement.lang?.toLowerCase().startsWith('bn')) {
    return 'bn';
  }
  return 'en';
}

function todayLocalISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function extractTitle(html: string): string {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (!match) return '';
  return match[1]
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildReportFilename(html: string): string {
  const rawTitle = extractTitle(html);
  const lower = rawTitle.toLowerCase();

  let baseName = 'fee-report';
  if (rawTitle.includes('ডিমান্ড') || lower.includes('demand')) {
    baseName = 'demand-bills';
  } else if (rawTitle.includes('হিসাব বিবরণী') || lower.includes('statement')) {
    baseName = 'statements';
  } else if (
    rawTitle.includes('মাসভিত্তিক') ||
    lower.includes('month') ||
    lower.includes('sheet')
  ) {
    baseName = 'month-fee-sheet';
  } else if (rawTitle.includes('বকেয়া') || rawTitle.includes('বকেয়া') || lower.includes('dues')) {
    baseName = 'dues-report';
  } else {
    const slug = lower
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    if (slug) baseName = slug;
  }

  return `${baseName}-${todayLocalISO()}.html`;
}

function buildStandaloneReportHtml(html: string): string {
  const hasDoctype = /^\s*<!doctype\s+html/i.test(html);
  let output = html;

  if (!/<head[\s>]/i.test(output)) {
    const headBlock = `<head>\n<meta charset="utf-8">\n<title>Fee Manager Report</title>\n${GOOGLE_FONTS_LINK}\n<style>html,body{font-family:Inter,"Noto Sans Bengali",Arial,sans-serif;}</style>\n</head>`;
    if (/<html[\s>]/i.test(output)) {
      output = output.replace(/(<html[^>]*>)/i, `$1\n${headBlock}`);
    } else {
      output = `<!doctype html>\n<html lang="${detectReportLang(output)}">\n${headBlock}\n<body>\n${output}\n</body>\n</html>`;
    }
    return output;
  }

  const headInjections: string[] = [];
  if (!/<meta[^>]+charset\s*=/i.test(output)) {
    headInjections.push('<meta charset="utf-8">');
  }
  if (!/<title[\s>]/i.test(output)) {
    headInjections.push('<title>Fee Manager Report</title>');
  }
  if (!/fonts\.googleapis\.com\/css2\?family=Inter/i.test(output)) {
    headInjections.push(GOOGLE_FONTS_LINK);
  }
  if (!/Noto Sans Bengali/i.test(output) || !/Arial/i.test(output)) {
    headInjections.push(
      '<style>html,body{font-family:Inter,"Noto Sans Bengali",Arial,sans-serif;}</style>'
    );
  }

  if (headInjections.length > 0) {
    output = output.replace(/<\/head>/i, `${headInjections.join('\n')}\n</head>`);
  }

  return hasDoctype ? output : `<!doctype html>\n${output}`;
}

function showFallbackToast(lang: 'bn' | 'en'): void {
  if (typeof document === 'undefined' || !document.body) return;

  const existing = document.getElementById(FALLBACK_TOAST_ID);
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }
  if (fallbackToastTimer !== null) {
    window.clearTimeout(fallbackToastTimer);
    fallbackToastTimer = null;
  }

  const el = document.createElement('div');
  el.id = FALLBACK_TOAST_ID;
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.textContent = lang === 'bn' ? FALLBACK_TOAST_BN : FALLBACK_TOAST_EN;
  el.className =
    'fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] max-w-[92vw] rounded-xl bg-[#1B2430] px-4 py-2.5 text-center text-[15px] md:text-sm font-semibold text-white shadow-lg';

  document.body.appendChild(el);
  fallbackToastTimer = window.setTimeout(() => {
    if (el.parentNode) {
      el.parentNode.removeChild(el);
    }
    fallbackToastTimer = null;
  }, 5500);
}

async function exportHtmlFallback(
  html: string,
  onError?: (err: unknown) => void
): Promise<boolean> {
  try {
    const standaloneHtml = buildStandaloneReportHtml(html);
    const filename = buildReportFilename(standaloneHtml);
    const blob = new Blob([standaloneHtml], { type: 'text/html;charset=utf-8' });
    const result = await downloadOrShareBlob({
      blob,
      filename,
      mimeType: 'text/html',
      shareTitle: filename,
    });
    if (result.method === 'blocked') {
      throw new Error('REPORT_DOWNLOAD_BLOCKED');
    }
    showFallbackToast(detectReportLang(standaloneHtml));
    return true;
  } catch (err) {
    if (onError) {
      onError(err);
    } else {
      console.error('Failed to save/share report HTML:', err);
    }
    return false;
  }
}

function resolveFontUrl(assetUrl: string): string {
  try {
    if (assetUrl.startsWith('data:') || assetUrl.startsWith('blob:')) {
      return assetUrl;
    }
    return new URL(assetUrl, window.location.href).href;
  } catch {
    return assetUrl;
  }
}

function buildInlineFontFaceCss(): string {
  const entries = [
    { family: 'Inter', weight: 400, url: interLatin400Url, range: '' },
    { family: 'Inter', weight: 500, url: interLatin500Url, range: '' },
    { family: 'Inter', weight: 600, url: interLatin600Url, range: '' },
    { family: 'Inter', weight: 700, url: interLatin700Url, range: '' },
    {
      family: 'Noto Sans Bengali',
      weight: 400,
      url: notoBengali400Url,
      range: BENGALI_AND_RUPEE_UNICODE_RANGE,
    },
    {
      family: 'Noto Sans Bengali',
      weight: 500,
      url: notoBengali500Url,
      range: BENGALI_AND_RUPEE_UNICODE_RANGE,
    },
    {
      family: 'Noto Sans Bengali',
      weight: 600,
      url: notoBengali600Url,
      range: BENGALI_AND_RUPEE_UNICODE_RANGE,
    },
    {
      family: 'Noto Sans Bengali',
      weight: 700,
      url: notoBengali700Url,
      range: BENGALI_AND_RUPEE_UNICODE_RANGE,
    },
  ];

  return entries
    .map((entry) => {
      const absUrl = resolveFontUrl(entry.url);
      const unicodeRule = entry.range ? `unicode-range:${entry.range};` : '';
      return `@font-face{font-family:'${entry.family}';font-style:normal;font-weight:${entry.weight};font-display:block;src:url("${absUrl}") format('woff2');${unicodeRule}}`;
    })
    .join('\n');
}

function injectFontCssIntoHtml(html: string): string {
  const fontStyleTag = `<style data-report-fonts="true">\n${buildInlineFontFaceCss()}\n</style>`;
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${fontStyleTag}\n</head>`);
  }
  return `${fontStyleTag}\n${html}`;
}

async function waitForFontsWithTimeout(doc: Document | null, timeoutMs = 2500): Promise<void> {
  if (!doc || !('fonts' in doc) || !doc.fonts?.ready) {
    return;
  }
  await Promise.race([
    doc.fonts.ready.catch(() => undefined),
    new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
  ]);
}

export async function printReport(
  html: string,
  onError?: (err: unknown) => void
): Promise<boolean> {
  if (!canUseWindowPrint()) {
    return exportHtmlFallback(html, onError);
  }

  let iframe: HTMLIFrameElement | null = null;
  let cleanedUp = false;
  let fallbackTimer: number | null = null;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    if (fallbackTimer !== null) {
      window.clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    try {
      if (iframe && iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    } catch {
      // ignore cleanup errors
    }
    iframe = null;
  };

  try {
    iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.setAttribute('tabindex', '-1');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';

    const loaded = new Promise<void>((resolve, reject) => {
      if (!iframe) {
        reject(new Error('IFRAME_CREATE_FAILED'));
        return;
      }
      const timer = window.setTimeout(() => resolve(), 5000);
      iframe.addEventListener(
        'load',
        () => {
          window.clearTimeout(timer);
          resolve();
        },
        { once: true }
      );
      iframe.addEventListener(
        'error',
        (ev) => {
          window.clearTimeout(timer);
          reject(ev);
        },
        { once: true }
      );
    });

    iframe.srcdoc = injectFontCssIntoHtml(html);
    document.body.appendChild(iframe);

    await loaded;

    const frameDoc = iframe.contentDocument;
    const frameWin = iframe.contentWindow;
    if (!frameWin || !canUseWindowPrint(frameWin)) {
      cleanup();
      return exportHtmlFallback(html, onError);
    }

    await waitForFontsWithTimeout(frameDoc, 2500);

    // Ensure cleanup happens after print dialog closes, with a safety fallback
    frameWin.addEventListener('afterprint', cleanup, { once: true });
    fallbackTimer = window.setTimeout(cleanup, 60000);

    frameWin.focus();
    frameWin.print();

    // Give browsers that don't fire afterprint inside iframes a brief window before cleanup if print() blocked synchronously
    window.setTimeout(() => {
      if (!cleanedUp && document.hasFocus()) {
        cleanup();
      }
    }, 1000);

    return true;
  } catch (err) {
    cleanup();
    if (onError) {
      onError(err);
    } else {
      console.error('Failed to print report:', err);
    }
    return false;
  }
}
