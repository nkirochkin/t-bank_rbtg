import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function Icon({ name, className = '' }: { name: string; className?: string }) {
  return <img alt="" className={'icon ' + className} src={'/icons/' + name + '.svg'} />;
}

export function Header({ hero = false, onReset }: { hero?: boolean; onReset: () => void }) {
  return (
    <header className={'header' + (hero ? ' header-hero' : '')}>
      <Link to="/" className="brand" onClick={onReset}>
        <span className="brand-mark"><Icon name="briefcase" /></span>Т-Чемоданы
      </Link>
      <nav aria-label="Основная навигация">
        <Link to="/" onClick={onReset}>Новая поездка</Link>
        <Link to="/trips">Мои поездки</Link>
        <Link to="/rules">Правила</Link>
      </nav>
      <div className="profile">
        <div><strong>Антон Мекрюгоров</strong><small>Продуктовый дизайнер</small></div>
        <img src="/art/avatar.jpg" alt="" width="40" height="40" />
      </div>
    </header>
  );
}

type Tone = 'primary' | 'secondary' | 'destructive' | 'ghost';

export function Button({
  tone = 'primary',
  small = false,
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; small?: boolean }) {
  return <button type={type} className={['button', tone, small && 'small', className].filter(Boolean).join(' ')} {...props} />;
}

export function ButtonLink({ to, tone = 'secondary', children }: { to: string; tone?: Tone; children: ReactNode }) {
  return <Link className={'button ' + tone} to={to}>{children}</Link>;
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

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  return <dialog ref={dialog} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === dialog.current) onClose(); }} aria-labelledby="modal-heading">
    <div className="modal-body">
      <div className="modal-heading"><h2 id="modal-heading">{title}</h2><button className="close" type="button" onClick={onClose} aria-label="Закрыть">×</button></div>
      {children}
    </div>
  </dialog>;
}

export function Terms() {
  return <details className="card accordion">
    <summary><IconTile name="doc" /><span><strong>Условия командировки</strong><small>Как считаются лимиты и суточные, что делать, если планы поменялись</small></span><Icon name="chevron" /></summary>
    <div className="accordion-content">На билеты можно потратить до 18 000 ₽, на отель — до 5 000 ₽ за ночь. Суточные составляют 700 ₽ в день. Если выберете вариант дороже лимита, приложите причину для руководителя.</div>
  </details>;
}
