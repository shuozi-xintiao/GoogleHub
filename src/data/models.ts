export const DEFAULT_API_MODEL = 'gemini-3.8-flash';
export type ApiModel = { value: string; label: string };

export const API_MODELS: ApiModel[] = [
  { value: 'gemini-4-neon', label: 'Gemini Neon' },
  { value: 'gemini-4-carbon', label: 'Gemini Carbon' },
  { value: DEFAULT_API_MODEL, label: 'Gemini 3.8 Flash' },
  { value: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash' },
  { value: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite' },
  { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
  { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
];

export function modelLabel(value: string, catalog: ApiModel[]) {
  return catalog.find(model => model.value === value)?.label
    ?? API_MODELS.find(model => model.value === value)?.label ?? value;
}

export const FALLBACK_AGY_MODELS = [
  { id: 'gemini-4-neon-low', label: 'Gemini Neon (Low)' },
  { id: 'gemini-4-neon-medium', label: 'Gemini Neon (Medium)' },
  { id: 'gemini-4-neon-high', label: 'Gemini Neon (High)' },
  { id: 'gemini-4-neon-xhigh', label: 'Gemini Neon (XHigh)' },
  { id: 'gemini-4-carbon-low', label: 'Gemini Carbon (Low)' },
  { id: 'gemini-4-carbon-medium', label: 'Gemini Carbon (Medium)' },
  { id: 'gemini-4-carbon-high', label: 'Gemini Carbon (High)' },
  { id: 'gemini-4-hydrogen-low', label: 'Gemini Hydrogen (Low)' },
  { id: 'gemini-4-hydrogen-medium', label: 'Gemini Hydrogen (Medium)' },
  { id: 'gemini-4-hydrogen-high', label: 'Gemini Hydrogen (High)' },
  { id: 'gemini-pro-orchestrator-neon', label: 'Orchestrator (Neon)' },
  { id: 'claude-sonnet-5-5-low', label: 'Claude Sonnet 5.5 (Low)' },
  { id: 'claude-sonnet-5-5-medium', label: 'Claude Sonnet 5.5 (Medium)' },
  { id: 'claude-sonnet-5-5-high', label: 'Claude Sonnet 5.5 (High)' },
];
