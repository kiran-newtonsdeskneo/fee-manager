import interLatin400Url from '@fontsource/inter/files/inter-latin-400-normal.woff2?url';
import interLatin500Url from '@fontsource/inter/files/inter-latin-500-normal.woff2?url';
import interLatin600Url from '@fontsource/inter/files/inter-latin-600-normal.woff2?url';
import interLatin700Url from '@fontsource/inter/files/inter-latin-700-normal.woff2?url';
import notoBengali400Url from '@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-400-normal.woff2?url';
import notoBengali500Url from '@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-500-normal.woff2?url';
import notoBengali600Url from '@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-600-normal.woff2?url';
import notoBengali700Url from '@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-700-normal.woff2?url';

const BENGALI_AND_RUPEE_UNICODE_RANGE =
  'U+0951-0952,U+0964-0965,U+0980-09FE,U+1CD0,U+1CD2,U+1CD5-1CD6,U+1CD8,U+1CE1,U+1CEA,U+1CED,U+1CF2,U+1CF5-1CF7,U+200C-200D,U+20B9,U+25CC,U+A8F1';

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
    if (!frameWin) {
      throw new Error('IFRAME_WINDOW_UNAVAILABLE');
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
