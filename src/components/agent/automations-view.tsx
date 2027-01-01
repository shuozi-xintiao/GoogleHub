'use client';

import * as React from 'react';
import { ArrowLeft, Play, Plus, Trash2, Clock } from 'lucide-react';
import { toast } from 'sonner';
import type { AutomatedTask } from '@/types';
import { useAgentStore } from '@/store/use-agent-store';
import { useNow } from '@/lib/use-now';
import { formatRelativeTime } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Dialog } from '@/components/ui/dialog';
import { SpotlightCard } from '@/components/ui/spotlight-card';
import { PulseLine } from '@/components/ui/pulse';

const SCHEDULE_LABELS: Record<AutomatedTask['schedule'], string> = {
  manual: '手动触发',
  daily: '每日',
  weekly: '每周',
};

export function AutomationsView({ onRunTask }: { onRunTask: (task: AutomatedTask) => void }) {
  const automations = useAgentStore((s) => s.automations);
  const setActiveNav = useAgentStore((s) => s.setActiveNav);
  const addAutomatedTask = useAgentStore((s) => s.addAutomatedTask);
  const toggleAutomatedTask = useAgentStore((s) => s.toggleAutomatedTask);
  const deleteAutomatedTask = useAgentStore((s) => s.deleteAutomatedTask);
  const nowMs = useNow(60_000);

  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [prompt, setPrompt] = React.useState('');
  const [schedule, setSchedule] = React.useState<AutomatedTask['schedule']>('daily');

  const handleCreate = () => {
    if (!title.trim() || !prompt.trim()) {
      toast.error('请填写任务标题与执行指令');
      return;
    }
    addAutomatedTask({
      title: title.trim(),
      description: description.trim() || '自定义自动化 Agent 指令',
      prompt: prompt.trim(),
      schedule,
      enabled: true,
    });
    setTitle('');
    setDescription('');
    setPrompt('');
    setOpen(false);
    toast.success('已创建自动化任务');
  };

  return (
    <div className="h-full overflow-y-auto px-6 sm:px-10 py-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setActiveNav('chat')}
              className="inline-flex items-center gap-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回对话
            </button>
            <div className="flex items-center gap-3">
              <h1 className="font-serif text-[26px] font-normal tracking-tight text-[var(--fg)]">自动化任务</h1>
              <PulseLine className="w-28 h-5" />
            </div>
            <p className="text-xs text-[var(--fg-muted)]">
              将高频巡检、学习整理与内容策划沉淀为一键即可唤醒 Agent 执行的任务模板。
            </p>
          </div>

          <Button size="sm" variant="primary" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            新建任务
          </Button>
        </div>

        <div className="space-y-3">
          {automations.map((task, idx) => (
            <SpotlightCard
              key={task.id}
              index={idx}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-[var(--border-strong)] transition-colors"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Clock className="h-4 w-4 text-[var(--fg-muted)] shrink-0" />
                  <span className="text-[13.5px] font-semibold text-[var(--fg)]">{task.title}</span>
                  <Badge variant="muted">{SCHEDULE_LABELS[task.schedule]}</Badge>
                  {task.lastRunAt && nowMs !== null ? (
                    <span className="text-[11px] text-[var(--fg-subtle)]">
                      上次运行：{formatRelativeTime(task.lastRunAt, nowMs)}
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-[var(--fg-muted)] leading-relaxed">{task.description}</p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <Switch
                  checked={task.enabled}
                  onCheckedChange={() => toggleAutomatedTask(task.id)}
                />
                <Button size="xs" variant="secondary" onClick={() => onRunTask(task)}>
                  <Play className="h-3 w-3" />
                  立即运行
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    deleteAutomatedTask(task.id);
                    toast.success('已删除任务');
                  }}
                  className="rounded-lg p-1.5 text-[var(--fg-subtle)] hover:bg-rose-500/12 hover:text-rose-500 cursor-pointer"
                  title="删除"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </SpotlightCard>
          ))}
        </div>
      </div>

      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="新建自动化任务"
        description="点击「立即运行」将自动新建会话并交给 Agent 调度执行。"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>取消</Button>
            <Button variant="primary" onClick={handleCreate}>保存任务</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs font-medium text-[var(--fg-secondary)]">任务名称</label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="如：每周 AI 资讯总结" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--fg-secondary)]">建议频率</label>
              <Select
                value={schedule}
                onChange={(e) => setSchedule(e.target.value as AutomatedTask['schedule'])}
                options={[
                  { label: '手动触发', value: 'manual' },
                  { label: '每日', value: 'daily' },
                  { label: '每周', value: 'weekly' },
                ]}
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--fg-secondary)]">简短说明</label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="一句话描述用途" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--fg-secondary)]">执行指令（支持 /生图 /Colab /写代码）</label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="输入交给 Agent 的完整指令…"
              className="w-full min-h-[100px] rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm text-[var(--fg)] focus:outline-none focus:border-[var(--border-strong)]"
            />
          </div>
        </div>
      </Dialog>
    </div>
  );
}
