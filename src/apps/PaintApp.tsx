import React, { useEffect, useRef, useState } from 'react';
import { Download, Eraser, Pencil, Trash2, Undo2 } from 'lucide-react';
import { HarshKernel } from '../kernel/kernel';
import { saveToDownloads } from '../os/downloads';

interface PaintAppProps {
  kernel: HarshKernel;
  onKernelMutated: () => void;
  onNotify: (title: string, message: string) => void;
}

const PALETTE = ['#0f172a', '#ef4444', '#f59e0b', '#10b981', '#0ea5e9', '#6366f1', '#ec4899', '#ffffff'];

export const PaintApp: React.FC<PaintAppProps> = ({ kernel, onKernelMutated, onNotify }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<'brush' | 'eraser'>('brush');
  const [color, setColor] = useState('#0ea5e9');
  const [size, setSize] = useState(5);
  const [drawing, setDrawing] = useState(false);
  const [undoStack, setUndoStack] = useState<string[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, []);

  const pushSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setUndoStack((prev) => [...prev.slice(-15), canvas.toDataURL()]);
  };

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    pushSnapshot();
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size;
    ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : color;
    setDrawing(true);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDraw = () => {
    setDrawing(false);
  };

  const undo = () => {
    const last = undoStack[undoStack.length - 1];
    if (!last || !canvasRef.current) return;
    setUndoStack((prev) => prev.slice(0, -1));
    const img = new Image();
    img.onload = () => {
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) ctx.drawImage(img, 0, 0);
    };
    img.src = last;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    pushSnapshot();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const savePng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const filename = `harshos-sketch-${Date.now() % 100000}.png`;
    const saved = saveToDownloads(kernel, filename, dataUrl, true, 'png');
    if (saved.ok) {
      onKernelMutated();
      onNotify('Saved to Downloads', saved.path);
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-100 dark:bg-[#0f141c] text-slate-900 dark:text-slate-100">
      <div className="flex flex-wrap items-center gap-3 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822]">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setTool('brush')}
            className={`p-1.5 rounded-md cursor-pointer ${tool === 'brush' ? 'bg-sky-600 text-white' : 'hover:bg-slate-200 dark:hover:bg-slate-800'}`}
            title="Brush"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setTool('eraser')}
            className={`p-1.5 rounded-md cursor-pointer ${tool === 'eraser' ? 'bg-sky-600 text-white' : 'hover:bg-slate-200 dark:hover:bg-slate-800'}`}
            title="Eraser"
          >
            <Eraser className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          {PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => { setColor(c); setTool('brush'); }}
              style={{ backgroundColor: c }}
              aria-label={`Color ${c}`}
              className={`w-5 h-5 rounded-full border cursor-pointer ${
                color === c && tool === 'brush' ? 'ring-2 ring-offset-1 ring-sky-500 border-slate-400' : 'border-slate-300 dark:border-slate-600'
              }`}
            />
          ))}
        </div>

        <input
          type="range"
          min={2}
          max={28}
          value={size}
          onChange={(e) => setSize(Number(e.target.value))}
          aria-label="Brush size"
          className="w-20 accent-sky-600"
        />

        <div className="ml-auto flex items-center gap-1">
          <button type="button" onClick={undo} disabled={undoStack.length === 0} title="Undo" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer">
            <Undo2 className="w-4 h-4" />
          </button>
          <button type="button" onClick={clearCanvas} title="Clear" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer">
            <Trash2 className="w-4 h-4 text-rose-500" />
          </button>
          <button type="button" onClick={savePng} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium cursor-pointer">
            <Download className="w-3.5 h-3.5" />
            Save PNG
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 p-4 flex items-center justify-center overflow-hidden">
        <canvas
          ref={canvasRef}
          width={960}
          height={600}
          onPointerDown={startDraw}
          onPointerMove={moveDraw}
          onPointerUp={endDraw}
          onPointerLeave={endDraw}
          className="max-w-full max-h-full bg-white rounded-lg shadow border border-slate-300 dark:border-slate-700 touch-none cursor-crosshair"
        />
      </div>
    </div>
  );
};
