import { useMemo, useRef } from 'react';
import CodeMirror, { type EditorView } from '@uiw/react-codemirror';
import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { python } from '@codemirror/lang-python';
import { useAgentStore } from '@/store/use-agent-store';

function syntax(extension: string) {
  switch (extension) {
    case 'js': case 'jsx': case 'mjs': case 'cjs': case 'javascript':
      return [javascript({ jsx: true })];
    case 'ts': case 'tsx': case 'typescript':
      return [javascript({ typescript: true, jsx: extension === 'tsx' })];
    case 'html': case 'htm': case 'svg': return [html()];
    case 'css': return [css()];
    case 'json': return [json()];
    case 'py': case 'python': return [python()];
    case 'md': case 'markdown': return [markdown()];
    default: return [];
  }
}

export default function Editor({ extension, text, change, readonly, follow }: {
  extension: string; text: string; change: (value: string) => void; readonly: boolean; follow: boolean;
}) {
  const theme = useAgentStore(state => state.theme);
  const extensions = useMemo(() => syntax(extension), [extension]);
  const previous = useRef('');
  const reveal = (view: EditorView) => {
    const content = view.state.doc.toString();
    if (content === previous.current) return;
    let end = content.length;
    let before = previous.current.length;
    while (end && before && previous.current[before - 1] === content[end - 1]) { end--; before--; }
    previous.current = content;
    if (follow) requestAnimationFrame(() => {
      if (view.dom.isConnected && view.state.doc.length >= end) {
        view.dispatch({ selection: { anchor: end }, scrollIntoView: true });
      }
    });
  };
  return <CodeMirror onCreateEditor={reveal} onUpdate={update => { if (update.docChanged) reveal(update.view); }} className="source" height="100%" value={text} onChange={change} readOnly={readonly}
    theme={theme} extensions={extensions} basicSetup={{ highlightActiveLine: true, foldGutter: true }}/>
}
