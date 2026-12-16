type Child = Node | string | number | null | undefined | false;
type Props = Record<string, unknown> & { class?: string; style?: string; html?: string };

/** Tiny hyperscript helper: h('div', {class: 'x', onclick: fn}, child, …) */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props | null = null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k === 'style') el.setAttribute('style', String(v));
      else if (k === 'html') el.innerHTML = String(v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
      else el.setAttribute(k, String(v));
    }
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function svgEl(markup: string, cls = 'icon'): HTMLElement {
  const s = document.createElement('span');
  s.innerHTML = markup;
  const el = s.firstElementChild as HTMLElement;
  el.setAttribute('class', cls);
  return el;
}

export function clear(el: Element) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

/** fast tap handler that works for touch and mouse without the 300ms delay or double firing */
export function onTap(el: HTMLElement, fn: (e: PointerEvent) => void) {
  let downX = 0, downY = 0, armed = false;
  el.addEventListener('pointerdown', (e) => { armed = true; downX = e.clientX; downY = e.clientY; });
  el.addEventListener('pointerup', (e) => {
    if (!armed) return;
    armed = false;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 14) return;
    e.preventDefault();
    e.stopPropagation();
    fn(e);
  });
  el.addEventListener('pointercancel', () => (armed = false));
}
