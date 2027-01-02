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

export function resolveIcon(name: string): LucideIcon {
  return ICON_MAP[name] ?? Sparkles;
}
