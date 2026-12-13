export interface DownloadResult {
  method: 'anchor' | 'share' | 'blocked';
}

function isLikelyMobileDownloadRestricted(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((navigator as { standalone?: boolean }).standalone));
  return isIOS && isStandalone;
}

export async function downloadOrShareBlob(params: {
  blob: Blob;
  filename: string;
  mimeType: string;
  shareTitle?: string;
}): Promise<DownloadResult> {
  const { blob, filename, mimeType, shareTitle } = params;

  const canShareFile = (() => {
    try {
      if (typeof navigator === 'undefined' || typeof File === 'undefined') return false;
      if (typeof navigator.canShare !== 'function' || typeof navigator.share !== 'function') {
        return false;
      }
      const file = new File([blob], filename, { type: mimeType });
      return navigator.canShare({ files: [file] });
    } catch {
      return false;
    }
  })();

  if (isLikelyMobileDownloadRestricted() && canShareFile) {
    try {
      const file = new File([blob], filename, { type: mimeType });
      await navigator.share({
        title: shareTitle || filename,
        files: [file],
      });
      return { method: 'share' };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { method: 'share' };
      }
      // Fall through to anchor download
    }
  }

  const supportsAnchorDownload =
    typeof document !== 'undefined' && 'download' in document.createElement('a');

  if (supportsAnchorDownload) {
    try {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      return { method: 'anchor' };
    } catch {
      // Fallback below
    }
  }

  if (canShareFile) {
    try {
      const file = new File([blob], filename, { type: mimeType });
      await navigator.share({
        title: shareTitle || filename,
        files: [file],
      });
      return { method: 'share' };
    } catch {
      return { method: 'blocked' };
    }
  }

  return { method: 'blocked' };
}

export async function shareBlobOnMobile(params: {
  blob: Blob;
  filename: string;
  mimeType: string;
  shareTitle?: string;
}): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || typeof File === 'undefined') return false;
    if (typeof navigator.canShare !== 'function' || typeof navigator.share !== 'function') {
      return false;
    }
    const file = new File([params.blob], params.filename, { type: params.mimeType });
    if (!navigator.canShare({ files: [file] })) return false;
    await navigator.share({
      title: params.shareTitle || params.filename,
      files: [file],
    });
    return true;
  } catch {
    return false;
  }
}
