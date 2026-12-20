import { HarshKernel } from '../kernel/kernel';

export const DOWNLOADS_DIR = '/home/harsh/Downloads';

const MIME_BY_EXT: Record<string, string> = {
  txt: 'text/plain;charset=utf-8',
  md: 'text/markdown;charset=utf-8',
  html: 'text/html;charset=utf-8',
  htm: 'text/html;charset=utf-8',
  css: 'text/css;charset=utf-8',
  js: 'text/javascript;charset=utf-8',
  ts: 'text/typescript;charset=utf-8',
  tsx: 'text/typescript;charset=utf-8',
  json: 'application/json;charset=utf-8',
  csv: 'text/csv;charset=utf-8',
  xml: 'application/xml;charset=utf-8',
  py: 'text/x-python;charset=utf-8',
  rs: 'text/x-rust;charset=utf-8',
  c: 'text/x-c;charset=utf-8',
  cpp: 'text/x-c++;charset=utf-8',
  sh: 'application/x-sh;charset=utf-8',
  log: 'text/plain;charset=utf-8',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  svg: 'image/svg+xml;charset=utf-8',
  pdf: 'application/pdf',
};

export function sanitizeFilename(rawName: string, fallbackExt = 'txt'): string {
  const base = rawName.split('/').pop()?.trim() || `document.${fallbackExt}`;
  const cleaned = base.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').replace(/\s+/g, ' ');
  if (!cleaned.includes('.')) {
    return `${cleaned}.${fallbackExt}`;
  }
  return cleaned;
}

export function getMimeType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  return MIME_BY_EXT[ext] || 'application/octet-stream';
}

export function isImageDataUrl(content: string): boolean {
  return content.startsWith('data:image/');
}

export function triggerHostDownload(filename: string, content: string): void {
  const safeName = sanitizeFilename(filename);
  const a = document.createElement('a');
  if (isImageDataUrl(content)) {
    a.href = content;
    a.download = safeName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }

  const mime = getMimeType(safeName);
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function saveToDownloads(
  kernel: HarshKernel,
  filename: string,
  content: string,
  alsoDownloadToDevice = true,
  fallbackExt = 'txt',
): { ok: boolean; path: string; name: string } {
  const safeName = sanitizeFilename(filename, fallbackExt);
  kernel.vfs.createDir(DOWNLOADS_DIR);
  const fullPath = `${DOWNLOADS_DIR}/${safeName}`;
  const ok = kernel.vfs.createFileWithContent(fullPath, content);
  if (alsoDownloadToDevice) {
    triggerHostDownload(safeName, content);
  }
  return { ok, path: fullPath, name: safeName };
}

export async function downloadUrlAsFile(url: string, filename: string): Promise<boolean> {
  try {
    const res = await fetch(url);
    if (!res.ok) return false;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = sanitizeFilename(filename, 'pdf');
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
    return true;
  } catch {
    return false;
  }
}
