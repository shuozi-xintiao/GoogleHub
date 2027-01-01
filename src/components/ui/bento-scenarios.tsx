'use client';

import * as React from 'react';
import { SpotlightCard } from '@/components/ui/spotlight-card';
import { PulseMark } from '@/components/ui/pulse';

interface BentoScenario {
  id: string;
  title: string;
  tag: string;
  description: string;
  prompt: string;
  preview: React.ReactNode;
}

function ImageScanPreview() {
  return (
    <div className="relative h-12 w-full overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]">
      <div className="absolute inset-2 grid grid-cols-5 gap-1 opacity-45">
        <div className="col-span-2 rounded bg-[var(--fg)]/20" />
        <div className="col-span-3 rounded bg-[var(--fg)]/12" />
        <div className="col-span-3 rounded bg-[var(--fg)]/15" />
        <div className="col-span-2 rounded bg-[var(--fg)]/25" />
      </div>
      <div className="hub-scanline absolute inset-x-0 top-1 h-[2px] bg-gradient-to-r from-transparent via-[var(--fg)]/70 to-transparent" />
      <span className="absolute bottom-1 right-1.5 font-mono text-[9px] text-[var(--fg-subtle)]">
        16:9 · PNG
      </span>
    </div>
  );
}

function WaveformPreview() {
  const heights = [0.55, 0.9, 0.65, 1.0, 0.45, 0.8, 0.5];
  return (
    <div className="relative h-12 w-full overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 flex items-end justify-between gap-1 pb-2 pt-3">
      {heights.map((h, i) => (
        <span
          key={i}
          style={{
            height: `${Math.round(h * 100)}%`,
            animationDelay: `${i * 0.14}s`,
          }}
          className="hub-eq-bar flex-1 rounded-full bg-[var(--fg)]/55"
        />
      ))}
      <span className="ml-2 self-center font-mono text-[9px] text-[var(--fg-subtle)] shrink-0">
        YT → POD
      </span>
    </div>
  );
}

const COLAB_LINES = [
  'import torch, google.genai',
  'cuda = torch.cuda.is_available()',
  'GPU: T4/A100 · Ready ✓',
];

function ColabTerminalPreview() {
  const [lineIdx, setLineIdx] = React.useState(0);

  React.useEffect(() => {
    const id = window.setInterval(() => {
      setLineIdx((i) => (i + 1) % COLAB_LINES.length);
    }, 2100);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="relative h-12 w-full overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 flex items-center justify-between font-mono text-[10px]">
      <div className="truncate text-[var(--fg-secondary)]">
        <span className="text-emerald-500 mr-1.5">$</span>
        <span>{COLAB_LINES[lineIdx]}</span>
        <span className="hub-cursor-blink ml-1 inline-block h-2.5 w-1.5 bg-[var(--fg)] align-middle" />
      </div>
      <span className="shrink-0 ml-2 text-[9px] text-[var(--fg-subtle)]">.ipynb</span>
    </div>
  );
}

function CircuitPreview() {
  return (
    <div className="relative h-12 w-full overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 flex items-center justify-between">
      <span className="rounded border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--fg)]">
        agy
      </span>
      <svg className="flex-1 mx-1.5 h-3 text-[var(--fg-muted)]" viewBox="0 0 60 12" fill="none">
        <line
          x1="0"
          y1="6"
          x2="58"
          y2="6"
          stroke="currentColor"
          strokeWidth="1.2"
          className="hub-pipeline-dash"
        />
      </svg>
      <span className="rounded border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--fg)]">
        AST
      </span>
      <svg className="flex-1 mx-1.5 h-3 text-[var(--fg-muted)]" viewBox="0 0 60 12" fill="none">
        <line
          x1="0"
          y1="6"
          x2="58"
          y2="6"
          stroke="currentColor"
          strokeWidth="1.2"
          className="hub-pipeline-dash"
        />
      </svg>
      <span className="rounded border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--fg)]">
        MCP
      </span>
    </div>
  );
}

const SCENARIOS: BentoScenario[] = [
  {
    id: 'nano-banana',
    title: 'Nano Banana 视觉工坊',
    tag: '生图',
    description: '对话内直出海报、封面与 UI 概念图，支持实时预览与下载',
    prompt: '/NanoBanana 极简高质感 16:9 科技封面海报，黑白与银色光影，干净无杂字',
    preview: <ImageScanPreview />,
  },
  {
    id: 'youtube-notebook',
    title: 'YouTube + NotebookLM 研学',
    tag: '影音调研',
    description: '解析视频架构并生成播客提纲，右侧会员面板无广告观看',
    prompt: '/YouTube 请帮我拆解这个 YouTube 视频的核心架构，并整理成 NotebookLM 播客提纲：',
    preview: <WaveformPreview />,
  },
  {
    id: 'colab-gpu',
    title: 'Colab 云端 GPU 实验',
    tag: '云端算力',
    description: '一键生成完整 .ipynb 笔记本，直连云端算力跑模型实验',
    prompt: '/Colab 生成一个检测云端 GPU 并批量调用 Gemini API 的完整 Notebook',
    preview: <ColabTerminalPreview />,
  },
  {
    id: 'agy-mcp',
    title: 'Antigravity 代码 & MCP 调度',
    tag: '本地工程',
    description: '安全读写工作区代码、运行构建测试并协同外部 MCP 工具',
    prompt: '/Antigravity 分析当前工作区目录结构、排查潜在问题并给出重构方案',
    preview: <CircuitPreview />,
  },
];

export function BentoScenarios({
  onSelectPrompt,
}: {
  onSelectPrompt: (prompt: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
      {SCENARIOS.map((item, idx) => (
        <SpotlightCard
          key={item.id}
          index={idx}
          onClick={() => onSelectPrompt(item.prompt)}
          className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)]/85 backdrop-blur-md p-3.5 cursor-pointer hover:border-[var(--border-strong)] transition-colors space-y-2.5 text-left"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold text-[var(--fg)] truncate">
                  {item.title}
                </span>
                <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--fg-muted)]">
                  {item.tag}
                </span>
              </div>
              <p className="mt-1 text-[11.5px] leading-snug text-[var(--fg-muted)] line-clamp-1">
                {item.description}
              </p>
            </div>
            <PulseMark
              size={18}
              variant="retrace"
              strokeWidth={11}
              className="text-[var(--fg-subtle)] transition-colors duration-200 group-hover:text-[var(--accent)]"
            />
          </div>

          {item.preview}
        </SpotlightCard>
      ))}
    </div>
  );
}
