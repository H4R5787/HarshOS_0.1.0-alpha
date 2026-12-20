import wallpaperRidge from '../assets/images/wallpaper_harsh_ridge_1797782849963.jpg';
import wallpaperDaylight from '../assets/images/wallpaper_harsh_daylight_1797782850232.jpg';
import wallpaperDunes from '../assets/images/wallpaper_harsh_dunes_1797782851521.jpg';

export type AppId =
  | 'portfolio'
  | 'files'
  | 'terminal'
  | 'editor'
  | 'monitor'
  | 'browser'
  | 'notes'
  | 'calculator'
  | 'calendar'
  | 'paint'
  | 'arcade'
  | 'settings';

export type SnapZone =
  | 'none'
  | 'left'
  | 'right'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'maximized';

export interface WindowInstance {
  id: string;
  appId: AppId;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  zIndex: number;
  minimized: boolean;
  maximized: boolean;
  snapZone: SnapZone;
  prevBounds?: { x: number; y: number; width: number; height: number };
  payload?: {
    filePath?: string;
    dirPath?: string;
    url?: string;
  };
}

export interface OsNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
}

export type ThemeMode = 'dark' | 'light';
export type AccentId = 'blue' | 'emerald' | 'slate' | 'amber';
export type WallpaperId = 'ridge' | 'daylight' | 'dunes' | 'solid';

export interface OsSettings {
  theme: ThemeMode;
  accent: AccentId;
  wallpaper: WallpaperId;
  displayName: string;
  username: string;
  lockPassword: string;
  brightness: number; // 50 - 100
  volume: number; // 0 - 100
  wifiEnabled: boolean;
  bluetoothEnabled: boolean;
  dndEnabled: boolean;
  showDesktopIcons: boolean;
  dockSize: 'compact' | 'standard' | 'large';
}

export const DEFAULT_OS_SETTINGS: OsSettings = {
  theme: 'dark',
  accent: 'blue',
  wallpaper: 'ridge',
  displayName: 'Harsh Vishwakarma',
  username: 'harsh',
  lockPassword: '',
  brightness: 100,
  volume: 65,
  wifiEnabled: true,
  bluetoothEnabled: true,
  dndEnabled: false,
  showDesktopIcons: true,
  dockSize: 'standard',
};

export const OS_WALLPAPERS: Array<{
  id: WallpaperId;
  name: string;
  src: string | null;
  previewClass: string;
}> = [
  {
    id: 'ridge',
    name: 'Alpine Ridge',
    src: wallpaperRidge,
    previewClass: 'bg-slate-900',
  },
  {
    id: 'daylight',
    name: 'Coastal Daylight',
    src: wallpaperDaylight,
    previewClass: 'bg-slate-200',
  },
  {
    id: 'dunes',
    name: 'Dusk Dunes',
    src: wallpaperDunes,
    previewClass: 'bg-stone-800',
  },
  {
    id: 'solid',
    name: 'Graphite Solid',
    src: null,
    previewClass: 'bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950',
  },
];

export const ACCENT_MAP: Record<
  AccentId,
  { name: string; bg: string; hover: string; text: string; ring: string; swatch: string }
> = {
  blue: {
    name: 'Ocean Blue',
    bg: 'bg-sky-600',
    hover: 'hover:bg-sky-500',
    text: 'text-sky-600 dark:text-sky-400',
    ring: 'focus-visible:ring-sky-500',
    swatch: 'bg-sky-500',
  },
  emerald: {
    name: 'Pine Green',
    bg: 'bg-emerald-600',
    hover: 'hover:bg-emerald-500',
    text: 'text-emerald-600 dark:text-emerald-400',
    ring: 'focus-visible:ring-emerald-500',
    swatch: 'bg-emerald-500',
  },
  slate: {
    name: 'Steel Slate',
    bg: 'bg-slate-700 dark:bg-slate-200',
    hover: 'hover:bg-slate-600 dark:hover:bg-white',
    text: 'text-slate-800 dark:text-slate-200',
    ring: 'focus-visible:ring-slate-500',
    swatch: 'bg-slate-500',
  },
  amber: {
    name: 'Warm Amber',
    bg: 'bg-amber-600',
    hover: 'hover:bg-amber-500',
    text: 'text-amber-600 dark:text-amber-400',
    ring: 'focus-visible:ring-amber-500',
    swatch: 'bg-amber-500',
  },
};
