import React, { useEffect, useState } from 'react';
import { Download, Eye, FileCode2, FilePlus, Save } from 'lucide-react';
import { HarshKernel } from '../kernel/kernel';
import { DOWNLOADS_DIR, sanitizeFilename, saveToDownloads } from '../os/downloads';

interface EditorAppProps {
  kernel: HarshKernel;
  initialFile?: string;
  onKernelMutated: () => void;
  onNotify: (title: string, message: string) => void;
}

export const EditorApp: React.FC<EditorAppProps> = ({
  kernel,
  initialFile,
  onKernelMutated,
  onNotify,
}) => {
  const defaultPath =
    initialFile && kernel.vfs.exists(initialFile)
      ? initialFile
      : '/home/harsh/Documents/welcome.md';

  const [filePath, setFilePath] = useState(defaultPath);
  const [content, setContent] = useState(() => kernel.vfs.readFile(defaultPath) ?? '');
  const [dirty, setDirty] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);

  useEffect(() => {
    if (initialFile && kernel.vfs.exists(initialFile)) {
      setFilePath(initialFile);
      setContent(kernel.vfs.readFile(initialFile) ?? '');
      setDirty(false);
    }
  }, [initialFile, kernel]);

  const handleSave = () => {
    let target = filePath.trim();
    if (!target) {
      target = `${DOWNLOADS_DIR}/document.txt`;
    } else if (!target.startsWith('/')) {
      target = `${DOWNLOADS_DIR}/${sanitizeFilename(target, 'txt')}`;
    }
    const ok = kernel.vfs.createFileWithContent(target, content);
    if (ok) {
      setFilePath(target);
      setDirty(false);
      onKernelMutated();
      onNotify('Saved', target);
    } else {
      onNotify('Save failed', 'Parent directory does not exist.');
    }
  };

  const handleDownloadToDownloads = () => {
    const rawName = filePath.split('/').pop() || 'document.txt';
    const saved = saveToDownloads(kernel, rawName, content, true, 'txt');
    if (saved.ok) {
      setDirty(false);
      onKernelMutated();
      onNotify('Saved to Downloads', saved.path);
    }
  };

  const handleNewFile = () => {
    const nextPath = `${DOWNLOADS_DIR}/untitled_${Date.now() % 1000}.txt`;
    setFilePath(nextPath);
    setContent('');
    setDirty(true);
    setPreviewMode(false);
  };

  const lineCount = content.split('\n').length;
  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#0d121a] text-slate-900 dark:text-slate-100">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#121822]">
        <FileCode2 className="w-4 h-4 text-sky-500 shrink-0" />
        <input
          type="text"
          value={filePath}
          onChange={(e) => {
            setFilePath(e.target.value);
            setDirty(true);
          }}
          className="flex-1 min-w-[160px] px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d121a] font-mono text-xs outline-none focus:border-sky-500"
        />

        <button
          type="button"
          onClick={handleNewFile}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
        >
          <FilePlus className="w-3.5 h-3.5" />
          New
        </button>

        <button
          type="button"
          onClick={() => setPreviewMode((p) => !p)}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border transition-colors cursor-pointer ${
            previewMode
              ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          Preview
        </button>

        <button
          type="button"
          onClick={handleDownloadToDownloads}
          title="Save to HarshOS Downloads and download to device"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Download
        </button>

        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center gap-1 px-3 py-1 rounded-md text-xs font-medium bg-sky-600 hover:bg-sky-500 text-white transition-colors cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          {dirty ? 'Save*' : 'Save'}
        </button>
      </div>

      <div className="flex-1 min-h-0 flex overflow-hidden">
        {previewMode ? (
          <div className="os-scroll flex-1 overflow-y-auto p-6 max-w-none text-sm leading-relaxed space-y-2">
            {content.split('\n').map((line, i) => {
              if (line.startsWith('# ')) {
                return (
                  <h1 key={i} className="text-xl font-bold pt-2 pb-1 border-b border-slate-200 dark:border-slate-800">
                    {line.slice(2)}
                  </h1>
                );
              }
              if (line.startsWith('## ')) {
                return <h2 key={i} className="text-base font-semibold pt-2">{line.slice(3)}</h2>;
              }
              if (line.startsWith('- ')) {
                return <li key={i} className="ml-5 list-disc">{line.slice(2).replace(/\*\*/g, '')}</li>;
              }
              return <p key={i} className="min-h-[1em] whitespace-pre-wrap">{line.replace(/\*\*/g, '')}</p>;
            })}
          </div>
        ) : (
          <div className="flex flex-1 min-h-0 overflow-hidden">
            <div className="hidden sm:block py-3 px-2.5 bg-slate-50 dark:bg-[#0f1520] border-r border-slate-200 dark:border-slate-800 text-right font-mono text-xs leading-[1.6] text-slate-400 select-none overflow-hidden tabular-nums">
              {Array.from({ length: Math.min(lineCount, 400) }, (_, i) => (
                <div key={i}>{i + 1}</div>
              ))}
            </div>
            <textarea
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setDirty(true);
              }}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                  e.preventDefault();
                  handleSave();
                }
              }}
              spellCheck={false}
              aria-label="Text editor content"
              className="os-scroll flex-1 resize-none bg-transparent p-3 font-mono text-[13px] leading-[1.6] outline-none text-slate-800 dark:text-slate-100 select-text"
            />
          </div>
        )}
      </div>

      <div className="flex items-center justify-between px-3 py-1 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#121822] text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
        <span>{dirty ? 'Unsaved changes' : 'Saved'} · Download saves to /home/harsh/Downloads</span>
        <span>
          {lineCount} lines · {wordCount} words · {content.length} bytes
        </span>
      </div>
    </div>
  );
};
