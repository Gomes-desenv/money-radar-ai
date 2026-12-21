/** Ícones SVG inline (sem dependências externas) e marca Money Radar AI. */

const PATHS: Record<string, string> = {
  "arrow-right": '<path d="M5 12h14M13 6l6 6-6 6"/>',
  "arrow-left": '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  "arrow-up-right": '<path d="M7 17 17 7M8 7h9v9"/>',
  "chevron-down": '<path d="m6 9 6 6 6-6"/>',
  "chevron-right": '<path d="m9 6 6 6-6 6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  play: '<path d="M8.5 5.6v12.8a.6.6 0 0 0 .92.5l10-6.4a.6.6 0 0 0 0-1l-10-6.4a.6.6 0 0 0-.92.5z" fill="currentColor" stroke="none"/>',
  sparkles:
    '<path d="M11 3.5 12.7 8.8 18 10.5l-5.3 1.7L11 17.5l-1.7-5.3L4 10.5l5.3-1.7z"/><path d="m18.5 14.5.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9z"/>',
  target: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/>',
  shield: '<path d="M12 3.2 19 6v5.4c0 4.4-2.9 7.7-7 9.4-4.1-1.7-7-5-7-9.4V6z"/><path d="m9 12 2.2 2.2L15.2 10"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4.2" cy="6" r="1.1" fill="currentColor" stroke="none"/><circle cx="4.2" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="4.2" cy="18" r="1.1" fill="currentColor" stroke="none"/>',
  radar:
    '<circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none"/><path d="M12 12 19 5.5M12 12l7 7M12 12l-8 2.6"/><circle cx="19" cy="5.5" r="1.9"/><circle cx="19" cy="19" r="1.9"/><circle cx="4" cy="14.6" r="1.9"/>',
  maps: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 12.5 9 5 9-5"/><path d="m3 16.5 9 5 9-5" opacity=".5"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l.8 12.5h9.4L17.5 7M10 11v5M14 11v5"/>',
  alert: '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.5M12 17.2h.01"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  bulb: '<path d="M9 18h6M10 21h4M8.5 14.5a6 6 0 1 1 7 0c-.8.7-1.2 1.5-1.3 2.5h-4.4c-.1-1-.5-1.8-1.3-2.5z"/>',
  sprout:
    '<path d="M12 21v-8"/><path d="M12 13c0-4.4 3.2-7.5 8-7.5 0 4.6-3 7.5-8 7.5z"/><path d="M12 16.5c0-3.2-2.3-5.5-6-5.5 0 3.4 2.2 5.5 6 5.5z"/>',
  flag: '<path d="M6 21V4M6 4.5h11l-2 4 2 4H6"/>',
  print: '<path d="M7 8V3.5h10V8"/><rect x="4" y="8" width="16" height="9" rx="2"/><path d="M7 14h10v6.5H7z"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.2"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="m4 7.5 8 6 8-6"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2.5"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 7.6-1.7M12 14.5v2.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.2L4 8.5M4 4.5v4h4M4 13a8 8 0 0 0 14.3 4.2L20 15.5M20 19.5v-4h-4"/>',
  "trend-up": '<path d="m3.5 16.5 6-6 4 4 7-7.5"/><path d="M15 7h5.5v5.5"/>',
  "trend-down": '<path d="m3.5 7.5 6 6 4-4 7 7.5"/><path d="M15 17h5.5v-5.5"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="7.5" width="16.5" height="12" rx="2.5"/><path d="M16 13.5h2.5"/>',
  card: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h3"/>',
  vault: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="12" cy="12" r="3.6"/><path d="M12 10v2l1.3 1M7 20v1.5M17 20v1.5"/>',
  percent: '<path d="M19 5 5 19"/><circle cx="7.5" cy="7.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/>',
  compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
  exit: '<path d="M9 4.5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h3M15 8l4 4-4 4M19 12H9"/>',
  edit: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="m14.5 7.5 3 3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  bolt: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
  compare: '<path d="M7 4 3.5 7.5 7 11M3.5 7.5H16M17 13l3.5 3.5L17 20M20.5 16.5H8"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-13 0 9-5 14-13 14"/><path d="M5 19c2.5-4.5 5.5-7.5 10-9.5"/>',
  heart: '<path d="M12 20s-7.5-4.5-7.5-10A4.3 4.3 0 0 1 12 7.2 4.3 4.3 0 0 1 19.5 10c0 5.5-7.5 10-7.5 10z"/>',
  "check-circle": '<circle cx="12" cy="12" r="8.5"/><path d="m8.2 12.3 2.6 2.6 5-5.2"/>',
  "pause-play": '<path d="M5 12a7 7 0 1 1 2 4.9"/><path d="M5 17v-4h4"/>',
};

export type IconName = keyof typeof PATHS | string;

export function icon(name: IconName, size = 20, extraClass = ""): string {
  const body = PATHS[name] ?? PATHS.info;
  return `<svg class="ico${extraClass ? ` ${extraClass}` : ""}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

/** Símbolo da marca: radar + broto com nós coloridos. */
export function logoMark(size = 34, extraClass = ""): string {
  return `<svg class="brand-mark${extraClass ? ` ${extraClass}` : ""}" width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true" focusable="false">
    <rect x="0.6" y="0.6" width="38.8" height="38.8" rx="11.4" fill="#0E2B2A"/>
    <rect x="0.6" y="0.6" width="38.8" height="38.8" rx="11.4" stroke="rgba(255,253,248,0.14)" stroke-width="1.2"/>
    <circle cx="20" cy="20" r="12.6" stroke="#8FE9DD" stroke-opacity="0.22" stroke-width="1.3"/>
    <path d="M20 7.4A12.6 12.6 0 0 1 32.6 20" stroke="#8FE9DD" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M20 3A17 17 0 0 1 37 20" stroke="#8FE9DD" stroke-opacity="0.45" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M20 20V12.6M20 20l7.2 3.6M20 20l-6.6 4.4" stroke="#9CF0E4" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="20" cy="20" r="4.2" fill="#17D4C4"/>
    <circle cx="20" cy="20" r="1.7" fill="#FFFDF8"/>
    <circle cx="20" cy="12.6" r="2.5" fill="#4BE0AE"/>
    <circle cx="27.2" cy="23.6" r="2.5" fill="#FFB52E"/>
    <circle cx="13.4" cy="24.4" r="2.5" fill="#FF7A62"/>
  </svg>`;
}

/** Bloco de marca completo com símbolo e wordmark. */
export function brandHtml(opts: { href?: string; size?: number; className?: string; label?: string } = {}): string {
  const { href, size = 34, className = "", label } = opts;
  const inner = `${logoMark(size)}<span class="brand-word">Money Radar<span class="brand-ai">AI</span></span>`;
  if (href) {
    return `<a class="brand ${className}" href="${href}" aria-label="${label ?? "Money Radar AI — página inicial"}">${inner}</a>`;
  }
  return `<span class="brand ${className}" ${label ? `aria-label="${label}"` : ""}>${inner}</span>`;
}
