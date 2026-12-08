import { useEffect, useId, useRef, useState } from 'react';
import { Icon, IrinaAvatar } from '../components/ui';
import { scenarios, type Step } from './scenarios';

const caseUrl = 'https://nkirochkin.ch/ru/projects/t-chemodany';
const groups = [...new Set(scenarios.map(({ group }) => group))];
type Scenario = typeof scenarios[number];

export function DemoBar({ scenario, step, index, irina, completed, onGo, onAction, onPrevious, onReset, free, switchRole, initiallyExpanded = false }: {
  free?: boolean; switchRole?: () => void; initiallyExpanded?: boolean;
  scenario: Scenario; step: Step; index: number; irina: boolean; completed: string[];
  onGo: (scenario: Scenario, index: number) => void; onAction?: () => void; onPrevious?: () => void; onReset: () => void;
}) {
  const [expanded, setExpanded] = useState(() => {
    try { const stored = sessionStorage.getItem('t-chemodany-guide-expanded'); return stored === null ? initiallyExpanded : stored === 'true'; }
    catch { return initiallyExpanded; }
  });
  const [menu, setMenu] = useState(false);
  const [hint, setHint] = useState<string>();
  const [roleNotice, setRoleNotice] = useState<string>();
  const previousRole = useRef(irina);
  const panel = useRef<HTMLDivElement>(null);
  const groupButton = useRef<HTMLButtonElement>(null);
  const role = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const panelId = useId();
  const count = scenarios.indexOf(scenario);
  const finished = !free && index === scenario.steps.length - 1;
  const stepKey = scenario.id + ':' + index;
  const next = scenarios[count + 1];
  const timedHint = step.ms && step.showHintWhenCollapsed ? step.hint : undefined;
  const shownHint = timedHint ?? hint;

  useEffect(() => {
    const node = panel.current;
    if (!node) return;
    const setHeight = () => document.documentElement.style.setProperty('--demo-bar-height', node.offsetHeight + 'px');
    const observer = new ResizeObserver(setHeight);
    setHeight();
    observer.observe(node);
    return () => { observer.disconnect(); document.documentElement.style.removeProperty('--demo-bar-height'); };
  }, []);

  useEffect(() => {
    setHint(expanded || step.showHintWhenCollapsed ? step.hint : undefined);
    const timer = window.setTimeout(() => setHint(undefined), 4000);
    return () => window.clearTimeout(timer);
  }, [expanded, stepKey, step.hint, step.showHintWhenCollapsed]);

  useEffect(() => {
    if (previousRole.current !== irina) {
      previousRole.current = irina;
      setRoleNotice(irina ? 'Теперь вы Ирина: заявка Антона пришла в чат' : 'Теперь вы Антон');
    }
  }, [irina]);
  useEffect(() => {
    if (!roleNotice) return;
    const timer = window.setTimeout(() => setRoleNotice(undefined), 1200);
    return () => window.clearTimeout(timer);
  }, [roleNotice]);

  useEffect(() => {
    if (!menu) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !panel.current?.contains(event.target)) setMenu(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setMenu(false);
      groupButton.current?.focus();
    }
    window.addEventListener('pointerdown', closeOutside);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('pointerdown', closeOutside);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [menu]);

  function describeSteps(count: number) {
    return count + (count === 1 ? ' шаг' : count >= 2 && count <= 4 ? ' шага' : ' шагов');
  }

  function toggle() {
    setExpanded(!expanded);
    setMenu(false);
    try { sessionStorage.setItem('t-chemodany-guide-expanded', String(!expanded)); }
    catch { /* The preference still applies to the current view. */ }
  }

  function go(target: Scenario, targetIndex: number) {
    setMenu(false);
    setHint(undefined);
    role.current?.focus();
    onGo(target, targetIndex);
  }

  return <div ref={panel} className={'demo-bar' + (expanded ? ' is-expanded' : '') + (finished ? ' is-finished' : '') + (free ? ' is-free' : '') + (initiallyExpanded ? ' is-default-entry' : '')} aria-label="Навигация по демо">
    {finished && expanded && !menu && <div className="demo-finished-notice">✓ Сценарий пройден</div>}
    {((shownHint && (expanded || step.showHintWhenCollapsed) && !menu) || roleNotice) && <div className="demo-hint" role="status" key={roleNotice ?? shownHint}>{roleNotice ?? shownHint}</div>}
    {menu && expanded && <section id={listId} className="demo-menu" aria-label="Сценарии демо">
      {switchRole && <button className="demo-option" type="button" onClick={() => { setMenu(false); switchRole(); }}>
        {irina ? 'К поездке Антона' : 'Ответить за Ирину'}
      </button>}
      {groups.map((group) => <div key={group} className="demo-group">
        <h2>{group}</h2>
        {scenarios.filter((item) => item.group === group).map((item) =>
          <button type="button" className="demo-option" key={item.id} aria-current={!free && scenario.id === item.id ? 'step' : undefined}
            onClick={() => go(item, 0)}>
            <span className="demo-option-index">{completed.includes(item.id) ? <span aria-label="Пройден">✓</span> : scenarios.indexOf(item) + 1}</span>
            <span>{item.title}<small>{!free && scenario.id === item.id ? (index + 1) + ' / ' + item.steps.length : describeSteps(item.steps.length)}</small></span>
          </button>)}
      </div>)}
      <footer><button type="button" onClick={() => { setMenu(false); setHint(undefined); role.current?.focus(); onReset(); }}>Сбросить демо</button>
        <a href={caseUrl}>Вернуться к кейсу</a></footer>
    </section>}
    <div className="demo-panel">
      <button type="button" ref={role} className="demo-role" aria-expanded={expanded} aria-controls={panelId}
        aria-label={irina ? 'Ирина · сценарии и шаги' : 'Антон · сценарии и шаги'} onClick={toggle}>
        {irina ? <IrinaAvatar /> : <img src="/art/avatar.jpg" alt="" />}
        {irina ? 'Ирина' : 'Антон'}
        <Icon name="demo-chevron" className="demo-role-chevron" />
      </button>
      <div className="demo-expand" id={panelId} inert={!expanded}>
        <div className="demo-overflow"><div className="demo-controls">
          <button type="button" className="demo-scenario" ref={groupButton} aria-expanded={menu} aria-controls={menu ? listId : undefined}
            aria-label="Сценарии демо" onClick={() => setMenu(!menu)}>
            <span>{free ? 'Свободный режим' : (count + 1) + ' · ' + scenario.title}</span><Icon name="demo-chevron" className="demo-scenario-chevron" /><Icon name="demo-list" className="demo-scenario-list" />
          </button>
          {!free && <span className="demo-count" aria-label={'Шаг ' + (index + 1) + ' из ' + scenario.steps.length}>{index + 1} / {scenario.steps.length}</span>}
          {!free && <button type="button" className="demo-previous" disabled={!onPrevious} onClick={() => { setHint(undefined); onPrevious?.(); }} aria-label="Предыдущий шаг"><Icon name="demo-arrow-left" /></button>}
          {!finished && !onAction && !(free && switchRole) ? null : finished && !next ? <a className="demo-next" href={caseUrl}>Вернуться к кейсу</a> :
            <button type="button" className={'demo-next' + (step.ms && !finished ? ' demo-skip' : '')} onClick={() => {
              if (finished && next) { go(next, 0); return; }
              setHint(undefined);
              if (free && switchRole && !step.ms) switchRole(); else onAction?.();
            }}>
              {finished ? 'Следующий сценарий' : step.ms && !step.waitForManager ? 'Пропустить' : step.label ?? 'Дальше'}
              {(finished || step.ms) && <Icon name="demo-arrow-right" />}
            </button>}
        </div></div>
      </div>
      {step.ms && !finished && <div key={stepKey} className="demo-progress" aria-hidden="true" style={{ animationDuration: step.ms + 'ms' }} />}
    </div>
  </div>;
}
