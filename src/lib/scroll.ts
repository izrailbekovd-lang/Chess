/** Scrolls the current move into view inside its own container only (never the page). */
export function scrollWithin(container: HTMLElement | null) {
  const el = container?.querySelector<HTMLElement>('.mv.current');
  if (!container || !el) return;
  const c = container.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  if (r.top < c.top) container.scrollTop -= c.top - r.top + 8;
  else if (r.bottom > c.bottom) container.scrollTop += r.bottom - c.bottom + 8;
}
