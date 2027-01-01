import type { AgyModelOption } from '@/types/electron';

export type ThinkingTierId = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';

export interface ModelLevelOption {
  tier: ThinkingTierId;
  labelZh: string;
  modelId: string;
}

export interface ModelGroup {
  baseId: string;
  baseLabel: string;
  levels: ModelLevelOption[];
}

const TIER_ORDER: ThinkingTierId[] = ['minimal', 'low', 'medium', 'high', 'xhigh'];

const TIER_LABEL_ZH: Record<ThinkingTierId, string> = {
  minimal: '极低',
  low: '低',
  medium: '中',
  high: '高',
  xhigh: '极高',
};

const SUFFIX_RE = /^(.+?)\s*\((Minimal|Low|Medium|High|XHigh)\)\s*$/i;

/**
 * 将 agy models 返回的平铺列表（如 Gemini Neon Low/Medium/High/XHigh）
 * 智能折叠成「基础模型」+「思考等级滑条」分组
 */
export function groupAgyModels(models: AgyModelOption[]): ModelGroup[] {
  const map = new Map<string, ModelGroup>();

  for (const m of models) {
    const match = SUFFIX_RE.exec(m.label.trim());
    if (match) {
      const baseLabel = match[1].trim();
      const rawTier = match[2].toLowerCase() as ThinkingTierId;
      const key = baseLabel.toLowerCase();
      const existing = map.get(key) ?? {
        baseId: key.replace(/\s+/g, '-'),
        baseLabel,
        levels: [],
      };
      if (!existing.levels.some((l) => l.tier === rawTier)) {
        existing.levels.push({
          tier: rawTier,
          labelZh: TIER_LABEL_ZH[rawTier] ?? rawTier,
          modelId: m.id,
        });
      }
      map.set(key, existing);
    } else {
      const key = m.id.toLowerCase();
      map.set(key, {
        baseId: m.id,
        baseLabel: m.label.trim(),
        levels: [
          {
            tier: 'high',
            labelZh: '自动',
            modelId: m.id,
          },
        ],
      });
    }
  }

  return Array.from(map.values()).map((g) => ({
    ...g,
    levels: g.levels.sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier)),
  }));
}

export function findActiveGroupAndLevel(
  groups: ModelGroup[],
  activeModelId: string
): { group: ModelGroup; levelIndex: number } | null {
  if (!groups.length) return null;
  for (const g of groups) {
    const idx = g.levels.findIndex((l) => l.modelId === activeModelId);
    if (idx >= 0) return { group: g, levelIndex: idx };
  }
  const fallback = groups[0];
  return { group: fallback, levelIndex: Math.max(0, fallback.levels.length - 1) };
}

export function pickModelForGroupAndTier(
  group: ModelGroup,
  preferredTier: ThinkingTierId
): string {
  if (group.levels.length === 1) return group.levels[0].modelId;
  const exact = group.levels.find((l) => l.tier === preferredTier);
  if (exact) return exact.modelId;

  const prefIdx = TIER_ORDER.indexOf(preferredTier);
  let best = group.levels[0];
  let bestDist = Infinity;
  for (const l of group.levels) {
    const d = Math.abs(TIER_ORDER.indexOf(l.tier) - prefIdx);
    if (d < bestDist) {
      bestDist = d;
      best = l;
    }
  }
  return best.modelId;
}
