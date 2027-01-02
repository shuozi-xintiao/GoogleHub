import type { ElectronAPI, ElectronGeminiAgentRequest, ElectronGeminiAgentResponse } from '../src/types/electron';

export const geminiModels: ElectronAPI['geminiModels'];
export const geminiGenerate: ElectronAPI['geminiGenerate'];
export const geminiGenerateImage: ElectronAPI['geminiGenerateImage'];
export const geminiAnalyzeYoutube: ElectronAPI['geminiAnalyzeYoutube'];
export function geminiAgentTurn(
  request: ElectronGeminiAgentRequest,
  signal?: AbortSignal,
  onText?: (value: string) => void
): Promise<ElectronGeminiAgentResponse>;
