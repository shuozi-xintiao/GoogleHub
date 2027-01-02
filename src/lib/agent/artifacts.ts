import type { NotebookArtifact } from '@/types';
import { createId } from '@/lib/utils';

export function extractYoutubeId(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'youtu.be' || parsed.hostname === 'www.youtu.be') {
      return parsed.pathname.slice(1) || undefined;
    }
    return parsed.searchParams.get('v') || undefined;
  } catch {
    return undefined;
  }
}

export function createNotebook(title: string, name: string, cells: unknown[]): NotebookArtifact {
  const filename = name.endsWith('.ipynb') ? name : `${name}.ipynb`;
  const notebook = {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' },
      language_info: { name: 'python', version: '3.11' },
    },
    cells: cells.map((cell) => {
      const data = cell as { type?: string; source?: string } | null;
      const isCode = data?.type === 'code';
      const source = String(data?.source ?? '')
        .split('\n')
        .map((line, index, lines) => index < lines.length - 1 ? line + '\n' : line);
      return {
        cell_type: isCode ? 'code' : 'markdown',
        metadata: {},
        ...(isCode ? { execution_count: null, outputs: [] } : {}),
        source,
      };
    }),
  };
  return {
    type: 'notebook',
    id: createId('nb'),
    title,
    filename,
    ipynbJson: JSON.stringify(notebook, null, 2),
    cellCount: notebook.cells.length,
  };
}
