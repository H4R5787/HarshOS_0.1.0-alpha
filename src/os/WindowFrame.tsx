import React, { useRef, useState } from 'react';
import { Minus, Square, X } from 'lucide-react';
import { APP_MAP } from './apps';
import { SnapZone, WindowInstance } from './types';

interface WindowFrameProps {
  win: WindowInstance;
  isActive: boolean;
  onFocus: () => void;
  onClose: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onSnap: (zone: SnapZone) => void;
  onUpdateBounds: (bounds: Partial<Pick<WindowInstance, 'x' | 'y' | 'width' | 'height' | 'maximized' | 'snapZone'>>) => void;
  onSnapPreview: (zone: SnapZone | null) => void;
  children: React.ReactNode;
}

const TOP_BAR_H = 34;
const DOCK_RESERVE_H = 74;

export const WindowFrame: React.FC<WindowFrameProps> = ({
  win,
  isActive,
  onFocus,
  onClose,
  onMinimize,
  onToggleMaximize,
  onSnap,
  onUpdateBounds,
  onSnapPreview,
  children,
}) => {
  const [showSnapMenu, setShowSnapMenu] = useState(false);
  const snapHoverTimer = useRef<number | null>(null);
  const def = APP_MAP[win.appId];
  const Icon = def.icon;

  if (win.minimized) return null;

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.button !== 0) return;
    e.preventDefault();
    onFocus();

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = win.x;
    const origY = win.y;
    const origW = win.width;
    const origH = win.height;
    const wasMax = win.maximized || win.snapZone !== 'none';
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let currentSnap: SnapZone | null = null;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      if (wasMax && Math.hypot(dx, dy) < 6) return;

      const nextW = wasMax ? win.prevBounds?.width ?? def.defaultWidth : origW;
      const nextH = wasMax ? win.prevBounds?.height ?? def.defaultHeight : origH;
      const baseOriginX = wasMax ? startX - nextW / 2 : origX;
      const baseOriginY = wasMax ? TOP_BAR_H + 8 : origY;

      const nextX = Math.max(-nextW + 120, Math.min(vw - 120, baseOriginX + dx));
      const nextY = Math.max(TOP_BAR_H, Math.min(vh - DOCK_RESERVE_H - 36, baseOriginY + dy));

      onUpdateBounds({
        x: nextX,
        y: nextY,
        width: nextW,
        height: nextH,
        maximized: false,
        snapZone: 'none',
      });

      // Detect edge snap zones
      if (ev.clientY <= TOP_BAR_H + 8) {
        currentSnap = 'maximized';
      } else if (ev.clientX <= 14) {
        currentSnap = 'left';
      } else if (ev.clientX >= vw - 14) {
        currentSnap = 'right';
      } else {
        currentSnap = null;
      }
      onSnapPreview(currentSnap);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (currentSnap) {
        onSnap(currentSnap);
      }
      onSnapPreview(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResize = (dir: string) => (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    onFocus();

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = win.x;
    const origY = win.y;
    const origW = win.width;
    const origH = win.height;
    const vh = window.innerHeight;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      let nextX = origX;
      let nextY = origY;
      let nextW = origW;
      let nextH = origH;

      if (dir.includes('e')) {
        nextW = Math.max(win.minWidth, origW + dx);
      }
      if (dir.includes('s')) {
        nextH = Math.max(win.minHeight, Math.min(vh - origY - 8, origH + dy));
      }
      if (dir.includes('w')) {
        const candidateW = origW - dx;
        if (candidateW >= win.minWidth) {
          nextW = candidateW;
          nextX = origX + dx;
        }
      }
      if (dir.includes('n')) {
        const candidateH = origH - dy;
        const candidateY = Math.max(TOP_BAR_H, origY + dy);
        if (candidateH >= win.minHeight && origY + dy >= TOP_BAR_H) {
          nextH = candidateH;
          nextY = candidateY;
        }
      }

      onUpdateBounds({
        x: nextX,
        y: nextY,
        width: nextW,
        height: nextH,
        maximized: false,
        snapZone: 'none',
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleMaxEnter = () => {
    if (snapHoverTimer.current) window.clearTimeout(snapHoverTimer.current);
    snapHoverTimer.current = window.setTimeout(() => setShowSnapMenu(true), 240);
  };

  const handleMaxLeave = () => {
    if (snapHoverTimer.current) window.clearTimeout(snapHoverTimer.current);
    snapHoverTimer.current = window.setTimeout(() => setShowSnapMenu(false), 180);
  };

  const style: React.CSSProperties = {
    position: 'fixed',
    left: win.x,
    top: win.y,
    width: win.width,
    height: win.height,
    zIndex: win.zIndex,
  };

  return (
    <div
      style={style}
      onPointerDown={() => onFocus()}
      className={`window-enter flex flex-col overflow-hidden bg-white dark:bg-[#11161f] text-slate-900 dark:text-slate-100 border transition-shadow duration-150 ${
        win.maximized ? 'rounded-none' : 'rounded-xl'
      } ${
        isActive
          ? 'border-slate-300 dark:border-slate-600/80 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.45)]'
          : 'border-slate-200/90 dark:border-slate-800 shadow-[0_12px_30px_-10px_rgba(0,0,0,0.28)] opacity-[0.97]'
      }`}
    >
      {/* Title Bar */}
      <div
        onPointerDown={startDrag}
        onDoubleClick={(e) => {
          if (!(e.target as HTMLElement).closest('button')) onToggleMaximize();
        }}
        className={`relative flex items-center justify-between h-10 px-3 shrink-0 border-b select-none cursor-grab active:cursor-grabbing ${
          isActive
            ? 'bg-slate-100/95 dark:bg-[#161c26] border-slate-200 dark:border-slate-800'
            : 'bg-slate-100/75 dark:bg-[#121720] border-slate-200/70 dark:border-slate-800/80'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${def.iconBg}`}>
            <Icon className="w-3 h-3" />
          </div>
          <span className="text-xs font-semibold truncate text-slate-800 dark:text-slate-100">
            {win.title}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onMinimize}
            title="Minimize"
            aria-label="Minimize window"
            className="w-7 h-7 rounded-md flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700/70 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          <div
            className="relative"
            onMouseEnter={handleMaxEnter}
            onMouseLeave={handleMaxLeave}
          >
            <button
              type="button"
              onClick={onToggleMaximize}
              title={win.maximized ? 'Restore' : 'Maximize'}
              aria-label={win.maximized ? 'Restore window' : 'Maximize window'}
              className="w-7 h-7 rounded-md flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700/70 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <Square className="w-3 h-3" />
            </button>

            {showSnapMenu && (
              <div
                onMouseEnter={handleMaxEnter}
                onMouseLeave={handleMaxLeave}
                className="absolute right-0 top-8 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl z-50 flex gap-2"
              >
                <div className="grid grid-cols-2 gap-1 w-16 h-11">
                  <button
                    type="button"
                    title="Snap Left Half"
                    onClick={() => {
                      onSnap('left');
                      setShowSnapMenu(false);
                    }}
                    className="rounded-sm bg-slate-200 dark:bg-slate-700 hover:bg-sky-500 transition-colors cursor-pointer"
                  />
                  <button
                    type="button"
                    title="Snap Right Half"
                    onClick={() => {
                      onSnap('right');
                      setShowSnapMenu(false);
                    }}
                    className="rounded-sm bg-slate-200 dark:bg-slate-700 hover:bg-sky-500 transition-colors cursor-pointer"
                  />
                </div>
                <div className="grid grid-cols-2 grid-rows-2 gap-1 w-16 h-11">
                  <button
                    type="button"
                    title="Snap Top Left"
                    onClick={() => {
                      onSnap('top-left');
                      setShowSnapMenu(false);
                    }}
                    className="rounded-sm bg-slate-200 dark:bg-slate-700 hover:bg-sky-500 transition-colors cursor-pointer"
                  />
                  <button
                    type="button"
                    title="Snap Top Right"
                    onClick={() => {
                      onSnap('top-right');
                      setShowSnapMenu(false);
                    }}
                    className="rounded-sm bg-slate-200 dark:bg-slate-700 hover:bg-sky-500 transition-colors cursor-pointer"
                  />
                  <button
                    type="button"
                    title="Snap Bottom Left"
                    onClick={() => {
                      onSnap('bottom-left');
                      setShowSnapMenu(false);
                    }}
                    className="rounded-sm bg-slate-200 dark:bg-slate-700 hover:bg-sky-500 transition-colors cursor-pointer"
                  />
                  <button
                    type="button"
                    title="Snap Bottom Right"
                    onClick={() => {
                      onSnap('bottom-right');
                      setShowSnapMenu(false);
                    }}
                    className="rounded-sm bg-slate-200 dark:bg-slate-700 hover:bg-sky-500 transition-colors cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            title="Close"
            aria-label="Close window"
            className="w-7 h-7 rounded-md flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* App Content */}
      <div className="flex-1 min-h-0 overflow-hidden bg-white dark:bg-[#0f141c] relative">
        {children}
      </div>

      {/* 8-way resize handles when not maximized */}
      {!win.maximized && (
        <>
          <div onPointerDown={startResize('n')} className="absolute top-0 left-2 right-2 h-1.5 cursor-ns-resize" />
          <div onPointerDown={startResize('s')} className="absolute bottom-0 left-2 right-2 h-1.5 cursor-ns-resize" />
          <div onPointerDown={startResize('w')} className="absolute left-0 top-2 bottom-2 w-1.5 cursor-ew-resize" />
          <div onPointerDown={startResize('e')} className="absolute right-0 top-2 bottom-2 w-1.5 cursor-ew-resize" />
          <div onPointerDown={startResize('nw')} className="absolute top-0 left-0 w-3 h-3 cursor-nwse-resize" />
          <div onPointerDown={startResize('ne')} className="absolute top-0 right-0 w-3 h-3 cursor-nesw-resize" />
          <div onPointerDown={startResize('sw')} className="absolute bottom-0 left-0 w-3 h-3 cursor-nesw-resize" />
          <div onPointerDown={startResize('se')} className="absolute bottom-0 right-0 w-3 h-3 cursor-nwse-resize" />
        </>
      )}
    </div>
  );
};
