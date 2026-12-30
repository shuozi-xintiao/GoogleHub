import type { LucideIcon } from 'lucide-react';
import {
  Rocket,
  Terminal,
  Sparkles,
  Cpu,
  GitBranch,
  Plug,
  BookOpen,
  Image as ImageIcon,
  Film,
  HardDrive,
  PlaySquare,
  Bot,
  Code2,
  Database,
  Globe,
  Layers,
  Mic,
  PenTool,
  Search,
  Wrench,
  Zap,
} from 'lucide-react';
import type { AccentColor } from '@/types';

export const ICON_MAP: Record<string, LucideIcon> = {
  Rocket,
  Terminal,
  Sparkles,
  Cpu,
  GitBranch,
  Plug,
  BookOpen,
  Image: ImageIcon,
  Film,
  HardDrive,
  Youtube: PlaySquare,
  PlaySquare,
  Bot,
  Code2,
  Database,
  Globe,
  Layers,
  Mic,
  PenTool,
  Search,
  Wrench,
  Zap,
};

export const ICON_OPTIONS = Object.keys(ICON_MAP);

export function resolveIcon(name: string): LucideIcon {
  return ICON_MAP[name] ?? Sparkles;
}

export const ACCENT_STYLES: Record<
  AccentColor,
  {
    iconBg: string;
    iconText: string;
    borderHover: string;
    glow: string;
    bar: string;
  }
> = {
  violet: {
    iconBg: 'bg-violet-500/15 border-violet-500/25',
    iconText: 'text-violet-300',
    borderHover: 'hover:border-violet-500/35',
    glow: 'from-violet-500/10',
    bar: 'from-violet-500 to-fuchsia-400',
  },
  blue: {
    iconBg: 'bg-blue-500/15 border-blue-500/25',
    iconText: 'text-blue-300',
    borderHover: 'hover:border-blue-500/35',
    glow: 'from-blue-500/10',
    bar: 'from-blue-500 to-cyan-400',
  },
  emerald: {
    iconBg: 'bg-emerald-500/15 border-emerald-500/25',
    iconText: 'text-emerald-300',
    borderHover: 'hover:border-emerald-500/35',
    glow: 'from-emerald-500/10',
    bar: 'from-emerald-500 to-teal-400',
  },
  amber: {
    iconBg: 'bg-amber-500/15 border-amber-500/25',
    iconText: 'text-amber-300',
    borderHover: 'hover:border-amber-500/35',
    glow: 'from-amber-500/10',
    bar: 'from-amber-500 to-orange-400',
  },
  rose: {
    iconBg: 'bg-rose-500/15 border-rose-500/25',
    iconText: 'text-rose-300',
    borderHover: 'hover:border-rose-500/35',
    glow: 'from-rose-500/10',
    bar: 'from-rose-500 to-pink-400',
  },
  cyan: {
    iconBg: 'bg-cyan-500/15 border-cyan-500/25',
    iconText: 'text-cyan-300',
    borderHover: 'hover:border-cyan-500/35',
    glow: 'from-cyan-500/10',
    bar: 'from-cyan-500 to-sky-400',
  },
};
