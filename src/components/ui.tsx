import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { NavLink, Link } from 'react-router-dom';

export function Icon({ name, className = '' }: { name: string; className?: string }) {
  return <img alt="" className={'icon ' + className} src={'/icons/' + name + '.svg'} />;
}

export function Header({ hero = false, onReset }: { hero?: boolean; onReset: () => void }) {
  const reduce = useReducedMotion();
  return (
    <motion.header initial={hero && !reduce ? { opacity: 0, y: -12 } : false} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0 : .55, ease: 'easeOut' }} className={'header' + (hero ? ' header-hero' : '')}>
      <Link to="/" className="brand" onClick={onReset}>
        <span className="brand-mark"><Icon name="briefcase" /></span>Т-Чемоданы
      </Link>
      <nav aria-label="Основная навигация">
        <NavLink to="/" end onClick={onReset}>Новая поездка</NavLink>
        <NavLink to="/trips">Мои поездки</NavLink>
        <NavLink to="/rules">Правила</NavLink>
      </nav>
      <div className="profile">
        <div><strong>Антон Мекрюгоров</strong><small>Продуктовый дизайнер</small></div>
        <span className="profile-avatar"><img src="/art/avatar.jpg" alt="" width="40" height="40" /></span>
      </div>
    </motion.header>
  );
}

type Tone = 'primary' | 'secondary' | 'destructive' | 'ghost';

export function Button({
  tone = 'primary',
  small = false,
  className = '',
  type = 'button',
  icon,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; small?: boolean; icon?: string }) {
  return <button type={type} className={['button', tone, small && 'small', className].filter(Boolean).join(' ')} {...props}>
    {icon && <Icon name={icon} />}{children}
  </button>;
}

export function ButtonLink({ to, tone = 'secondary', children }: { to: string; tone?: Tone; children: ReactNode }) {
  return <Link className={'button ' + tone} to={to}>{children}</Link>;
}

type NoticeTone = 'info' | 'warning' | 'success' | 'negative';

export function Notification({ tone, title, children, action }: {
  tone: NoticeTone; title: string; children?: ReactNode; action?: ReactNode;
}) {
  return <section className={'notification notification-' + tone}>
    <Icon name={'notice-' + tone} />
    <div><strong>{title}</strong>{children && <div className="notification-copy">{children}</div>}</div>
    {action && <div className="notification-action">{action}</div>}
  </section>;
}

export function Badge({ tone = 'neutral', children }: { tone?: NoticeTone | 'neutral'; children: ReactNode }) {
  return <span className={'badge badge-' + tone}>{children}</span>;
}

export function TripTotal({ booking, perDiem, total }: { booking: string; perDiem: string; total: string }) {
  return <dl className="trip-total">
    <div><dt>Бронь</dt><dd>{booking}</dd></div>
    <div><dt>Суточные</dt><dd>{perDiem}</dd></div>
    <div><dt>Поездка</dt><dd>{total}</dd></div>
  </dl>;
}

export function Breadcrumbs({ children }: { children: ReactNode }) {
  return <nav className="breadcrumbs" aria-label="Хлебные крошки"><Link to="/trips">Поездки</Link><Icon name="separator" /><span>{children}</span></nav>;
}

export function Progress({ label, step }: { label: string; step: 1 | 2 | 3 }) {
  return <div className="progress"><div><span>{label}</span><span>Шаг {step} из 3</span></div><progress value={step} max={3} aria-label={label} /></div>;
}

export function Banner({ image, title, caption, light = false }: { image: string; title: string; caption: string; light?: boolean }) {
  return <section className={'banner' + (light ? ' banner-light' : '')} style={{ backgroundImage: 'url(/art/' + image + '.jpg)' }}>
    <h2>{title}</h2><p>{caption}</p>
  </section>;
}

export function IconTile({ name }: { name: string }) {
  return <span className="icon-tile"><Icon name={name} /></span>;
}

export function RoleSwitch({ manager, employeePath = '/status' }: { manager?: boolean; employeePath?: string }) {
  return <nav className="role-switch" aria-label="Вид в демо">
    <span>Вид в демо</span>
    <div>
      <Link to={employeePath} aria-current={manager ? undefined : 'page'}>Антон</Link>
      <Link to="/manager" aria-current={manager ? 'page' : undefined}>Ирина</Link>
    </div>
  </nav>;
}

export function Modal({ title, children, onClose, className }: { title: string; children: ReactNode; onClose: () => void; className?: string }) {
  const headingId = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  return <dialog ref={dialog} className={className} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === dialog.current) onClose(); }} aria-labelledby={headingId}>
    <div className="modal-body">
      <div className="modal-heading"><h2 id={headingId}>{title}</h2><button className="close" type="button" onClick={onClose} aria-label="Закрыть">×</button></div>
      {children}
    </div>
  </dialog>;
}

export function Chip({ children, selected, onClick, disabled }: { children: ReactNode; selected: boolean; onClick: () => void; disabled?: boolean }) {
  return <button type="button" className="chip" aria-pressed={selected} onClick={onClick} disabled={disabled}>{children}</button>;
}

export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return <label className="terms-check">
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    <span className="checkbox-box" aria-hidden="true"><Icon name="terms-check" /></span>{children}
  </label>;
}

export function Disclosure({ title, description, icon, children }: {
  title: string; description: string; icon?: string; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const id = useId();
  return <section className="card accordion">
    <button className="accordion-toggle" type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      {icon && <IconTile name={icon} />}
      <span><strong>{title}</strong><small>{description}</small></span><Icon name="chevron" className="accordion-chevron" />
    </button>
    <div id={id} aria-hidden={!open}>
      <AnimatePresence initial={false}>
        {open && <motion.div className="accordion-reveal" initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
          transition={{ duration: reduce ? 0 : .28, ease: [0.2, 0.7, 0.25, 1] }}>
          <div className="accordion-content">{children}</div>
        </motion.div>}
      </AnimatePresence>
    </div>
  </section>;
}

export function Terms() {
  return <Disclosure icon="doc" title="Условия командировки" description="Как считаются лимиты и суточные, что делать, если планы поменялись">
    На билеты можно потратить до 18 000 ₽, на отель до 5 000 ₽ за ночь. Суточные составляют 700 ₽ в день. Если выберете вариант дороже лимита, приложите причину для руководителя.
  </Disclosure>;
}
