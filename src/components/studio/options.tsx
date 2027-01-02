import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, RotateCcw, Zap } from 'lucide-react';
import { ENGINE_LABELS, AGENT_FOCUS_LABELS, PERMISSION_MODE_LABELS, type ThinkingLevel } from '@/types';
import { API_MODELS, FALLBACK_AGY_MODELS } from '@/data/models';
import { useAgentStore as useHub } from '@/store/use-agent-store';
import { findActiveGroupAndLevel, groupAgyModels, pickModelForGroupAndTier } from '@/lib/model-groups';
import { Toggle } from './common';

function choices<Value extends string>(labels: Record<Value, string>) {
  return (Object.keys(labels) as Value[]).map(value => ({ value, label: labels[value] }));
}

function field<Value extends string>(title: string, value: Value, options: { value: Value; label: string }[],
  change: (value: Value) => void) {
  return {
    title,
    label: options.find(option => option.value === value)?.label ?? value,
    items: options.map(option => ({
      ...option, selected: option.value === value, choose: () => change(option.value),
    })),
  };
}

type OptionField = ReturnType<typeof field>;

function ThinkingDial({ levels, model, open, defaultValue }: {
  levels: OptionField; model: OptionField; open: () => void; defaultValue: string;
}) {
  const { items } = levels;
  const position = Math.max(0, items.findIndex(item => item.selected));
  const last = items.length - 1;
  const reset = items.find(item => item.value === defaultValue) ?? items[last];
  return <div className="thinking">
    <div className="dial-title">
      <button onClick={items[0].choose} title="快速响应" aria-label="切换至最低思考等级"><Zap size={15}/></button>
      <strong key={items[position].value}>{items[position].label}</strong>
      <button onClick={reset.choose} title={'恢复默认 · ' + reset.label} aria-label="恢复默认思考等级"><RotateCcw size={15}/></button>
    </div>
    <button className="dial-model" data-field={model.title} onClick={open} aria-label={'模型：' + model.label}>
      <span>{model.label}</span><ChevronRight size={12}/>
    </button>
    <div className="dial">
      <div className="dial-path" aria-hidden>
        <div className="dial-fill" style={{ width: position * 100 / last + '%' }}/>
        {items.map((item, index) => <i key={item.value} className={index < position ? 'passed' : ''}/>)}
        <div className="dial-knob" style={{ left: position * 100 / last + '%' }}/>
      </div>
      <input type="range" min={0} max={last} step={1} value={position} aria-label={levels.title}
        aria-valuetext={items[position].label} onChange={event => items[event.currentTarget.valueAsNumber].choose()}/>
    </div>
  </div>;
}

export function Options({ apiModel, advanced }: { apiModel: string; advanced: boolean }) {
  const hub = useHub();
  const [page, setPage] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const previous = useRef('');
  const fields: OptionField[] = advanced ? [
    field('偏好模式', hub.agentMode, choices(AGENT_FOCUS_LABELS), hub.setAgentMode),
    field('工作区权限', hub.permissionMode, choices(PERMISSION_MODE_LABELS), hub.setPermissionMode),
  ] : [field('执行引擎', hub.engine, choices(ENGINE_LABELS), hub.setEngine)];
  let thinking: OptionField | undefined;
  let defaultLevel = 'high';
  if (!advanced && hub.engine === 'gemini-api') {
    fields.push(field('模型', apiModel, hub.integrations.gemini.catalog ?? API_MODELS, hub.setApiModel));
    const extended = apiModel === 'gemini-4-neon';
    const levels = choices({ low: '低', medium: '中', high: '高' }) as { value: ThinkingLevel; label: string }[];
    if (extended) levels.push({ value: 'xhigh', label: '极高' });
    const active = !extended && hub.apiThinkingLevel === 'xhigh' ? 'high' : hub.apiThinkingLevel;
    thinking = field('思考等级', active, levels, hub.setApiThinkingLevel);
  }
  if (!advanced && hub.engine === 'antigravity') {
    const groups = groupAgyModels(hub.agyModels.length ? hub.agyModels : FALLBACK_AGY_MODELS);
    const active = findActiveGroupAndLevel(groups, hub.agyModel);
    if (active) {
      const { group, levelIndex } = active;
      const level = group.levels[levelIndex];
      fields.push(field('模型', group.baseId, groups.map(item => ({ value: item.baseId, label: item.baseLabel })),
        value => {
          const next = groups.find(item => item.baseId === value);
          if (next) hub.setAgyModel(pickModelForGroupAndTier(next, level.tier));
        }));
      if (group.levels.length > 1) {
        defaultLevel = pickModelForGroupAndTier(group, 'high');
        thinking = field('思考等级', level.modelId,
          group.levels.map(item => ({ value: item.modelId, label: item.labelZh })), hub.setAgyModel);
      }
    }
  }
  const model = fields.find(item => item.title === '模型');
  const current = fields.find(item => item.title === page);
  useLayoutEffect(() => {
    const root = panel.current;
    if (!root) return;
    const target = page
      ? root.querySelector('button[aria-pressed="true"]') ?? root.querySelector('.choices button')
      : root.querySelector('[data-field="' + previous.current + '"]') ?? root.querySelector('input, button[data-field]');
    if (target instanceof HTMLButtonElement || target instanceof HTMLInputElement) {
      target.focus({ preventScroll: true });
      if (page) target.scrollIntoView({ block: 'nearest' });
    }
    previous.current = page;
  }, [page]);

  const navigate = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && current) {
      event.stopPropagation();
      setPage('');
      return;
    }
    if (event.target instanceof HTMLInputElement) return;
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(current ? '.choices button' : 'button'));
    if (!buttons.length) return;
    event.preventDefault();
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
      (index + (event.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length;
    buttons[next].focus();
  };

  return <div ref={panel} onKeyDown={navigate}>
    {current ? <div className="option-page" key={page}>
      <button className="option-back" onClick={() => setPage('')} aria-label={'返回 · ' + page}>
        <ChevronLeft size={16}/>{page}
      </button>
      <div className="choices" role="group" aria-label={page}>
        {current.items.map(item => <button key={item.value} aria-pressed={item.selected}
          onClick={() => { item.choose(); setPage(''); }}>
          <span>{item.label}</span>{item.selected && <Check size={16}/>}
        </button>)}
      </div>
    </div> : <div className="option-page" key="overview">
      {thinking && model && <ThinkingDial levels={thinking} model={model} defaultValue={defaultLevel} open={() => setPage(model.title)}/>}
      {fields.map(item => thinking && item === model ? null :
        <button key={item.title} data-field={item.title} onClick={() => setPage(item.title)}>
          {item.title}<span>{item.label}</span><ChevronRight size={15}/>
        </button>)}
      {advanced ? <>
        <div className="row">自动调度权益<Toggle label="自动调度权益" checked={hub.autoSelectPerks} change={hub.setAutoSelectPerks}/></div>
        <button className="option-link" onClick={() => hub.openSettingsModal('mcp')}>配置 MCP 服务<ArrowUpRight/></button>
      </> : hub.engine === 'gemini-api' ?
        <button className="option-link" onClick={() => hub.openSettingsModal()}>配置 API Key<ArrowUpRight/></button> :
        hub.engine === 'gemini-cli' &&
        <button className="option-link" onClick={() => hub.openSettingsModal('desktop')}>管理本地引擎<ArrowUpRight/></button>}
    </div>}
  </div>;
}
