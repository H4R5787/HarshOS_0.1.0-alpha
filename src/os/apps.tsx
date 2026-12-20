import React from 'react';
import {
  Activity,
  Calculator,
  Calendar,
  FileCode2,
  FolderOpen,
  Gamepad2,
  Globe,
  Palette,
  Settings,
  StickyNote,
  Terminal,
  User,
} from 'lucide-react';
import { AppId } from './types';

export interface AppDefinition {
  id: AppId;
  name: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  defaultWidth: number;
  defaultHeight: number;
  minWidth: number;
  minHeight: number;
  showOnDesktop?: boolean;
}

export const APP_REGISTRY: AppDefinition[] = [
  {
    id: 'portfolio',
    name: 'About Harsh',
    description: 'Harsh Vishwakarma — Portfolio, Experience & Skills',
    icon: User,
    iconBg: 'bg-emerald-600 text-white',
    defaultWidth: 960,
    defaultHeight: 620,
    minWidth: 560,
    minHeight: 380,
    showOnDesktop: true,
  },
  {
    id: 'files',
    name: 'Files',
    description: 'Browse and manage the HarshOS filesystem',
    icon: FolderOpen,
    iconBg: 'bg-sky-600 text-white',
    defaultWidth: 820,
    defaultHeight: 520,
    minWidth: 520,
    minHeight: 340,
    showOnDesktop: true,
  },
  {
    id: 'terminal',
    name: 'Terminal',
    description: 'Interactive HarshOS shell (hsh)',
    icon: Terminal,
    iconBg: 'bg-slate-800 text-emerald-400',
    defaultWidth: 760,
    defaultHeight: 480,
    minWidth: 460,
    minHeight: 300,
    showOnDesktop: true,
  },
  {
    id: 'editor',
    name: 'Text Editor',
    description: 'Edit code, markdown, and system files',
    icon: FileCode2,
    iconBg: 'bg-slate-700 text-sky-300',
    defaultWidth: 800,
    defaultHeight: 520,
    minWidth: 480,
    minHeight: 320,
    showOnDesktop: true,
  },
  {
    id: 'monitor',
    name: 'System Monitor',
    description: 'Live CPU, memory, heap, and processes',
    icon: Activity,
    iconBg: 'bg-emerald-600 text-white',
    defaultWidth: 820,
    defaultHeight: 540,
    minWidth: 520,
    minHeight: 360,
    showOnDesktop: true,
  },
  {
    id: 'browser',
    name: 'Browser',
    description: 'Browse internal docs and web pages',
    icon: Globe,
    iconBg: 'bg-sky-700 text-white',
    defaultWidth: 900,
    defaultHeight: 580,
    minWidth: 520,
    minHeight: 360,
    showOnDesktop: true,
  },
  {
    id: 'notes',
    name: 'Notes',
    description: 'Personal notes synced to /home/harsh/Notes',
    icon: StickyNote,
    iconBg: 'bg-amber-500 text-slate-950',
    defaultWidth: 720,
    defaultHeight: 480,
    minWidth: 460,
    minHeight: 320,
  },
  {
    id: 'calculator',
    name: 'Calculator',
    description: 'Standard and scientific calculator',
    icon: Calculator,
    iconBg: 'bg-slate-700 text-white',
    defaultWidth: 340,
    defaultHeight: 490,
    minWidth: 300,
    minHeight: 420,
  },
  {
    id: 'calendar',
    name: 'Calendar & Clock',
    description: 'Events, world clock, stopwatch, and timer',
    icon: Calendar,
    iconBg: 'bg-rose-600 text-white',
    defaultWidth: 740,
    defaultHeight: 500,
    minWidth: 500,
    minHeight: 360,
  },
  {
    id: 'paint',
    name: 'Paint Studio',
    description: 'Draw and export PNG images',
    icon: Palette,
    iconBg: 'bg-teal-600 text-white',
    defaultWidth: 800,
    defaultHeight: 540,
    minWidth: 520,
    minHeight: 360,
  },
  {
    id: 'arcade',
    name: 'Arcade',
    description: 'Play Snake, Tic-Tac-Toe, Memory Match & Reaction Test',
    icon: Gamepad2,
    iconBg: 'bg-slate-800 text-amber-400',
    defaultWidth: 680,
    defaultHeight: 540,
    minWidth: 460,
    minHeight: 400,
    showOnDesktop: true,
  },
  {
    id: 'settings',
    name: 'Settings',
    description: 'Appearance, account, display, and system',
    icon: Settings,
    iconBg: 'bg-slate-600 text-white',
    defaultWidth: 780,
    defaultHeight: 520,
    minWidth: 520,
    minHeight: 360,
    showOnDesktop: true,
  },
];

export const APP_MAP: Record<AppId, AppDefinition> = APP_REGISTRY.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<AppId, AppDefinition>,
);
