import { h } from './dom';

export interface RadialOption {
  icon: string;
  label: string;
  /** shown greyed with a reason */
  disabled?: string;
  badge?: string;
  run(): void;
}

let current: HTMLElement | null = null;

export function closeRadial() {
  current?.remove();
  current = null;
}

/** A ring of options around the tapped point, with the target's name in the middle. */
export function openRadial(x: number, y: number, title: string, options: RadialOption[]) {
  closeRadial();
  const mobile = innerWidth < 700;
  const r = mobile ? 92 : 108;
  const cx = Math.min(Math.max(x, r + 70), innerWidth - r - 70);
  const cy = Math.min(Math.max(y, r + 60), innerHeight - r - 60);
  const wrap = h('div', { class: 'radial', style: `left:${cx}px;top:${cy}px` });
  const scrim = h('div', { class: 'radial-scrim', onpointerdown: (e: Event) => { e.stopPropagation(); closeRadial(); } });
  wrap.append(h('div', { class: 'radial-title' }, title));
  const n = options.length;
  options.forEach((o, i) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    const btn = h(
      'button',
      {
        class: `radial-opt ${o.disabled ? 'disabled' : ''}`,
        style: `--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r}px;--d:${i * 25}ms`,
        title: o.disabled ?? o.label,
        onclick: (e: Event) => {
          e.stopPropagation();
          if (o.disabled) return;
          closeRadial();
          o.run();
        },
      },
      h('span', { class: 'ri' }, o.icon),
      h('span', { class: 'rl' }, o.label),
      o.badge ? h('span', { class: 'rb' }, o.badge) : '',
      o.disabled ? h('span', { class: 'rd' }, o.disabled) : '',
    );
    wrap.append(btn);
  });
  const host = h('div', { class: 'radial-host' }, scrim, wrap);
  document.body.append(host);
  current = host;
}
