const s = (body: string, vb = '0 0 24 24') => `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;

export const ICONS = {
  heart: s('<path d="M12 21s-7.5-4.6-9.6-9.4C.9 8.1 3 4.5 6.6 4.5c2.1 0 3.4 1.1 4.2 2.3h2.4c.8-1.2 2.1-2.3 4.2-2.3 3.6 0 5.7 3.6 4.2 7.1C19.5 16.4 12 21 12 21z" fill="#e8452c" stroke="#17130f" stroke-width="1.6"/><path d="M6.5 7.5c-1.4 0-2.4 1.2-2.2 2.6" fill="none" stroke="#ffb0a0" stroke-width="1.4" stroke-linecap="round"/>'),
  gold: s('<ellipse cx="12" cy="16" rx="8" ry="3.4" fill="#b07f2c" stroke="#17130f" stroke-width="1.4"/><ellipse cx="12" cy="13" rx="8" ry="3.4" fill="#d8a84a" stroke="#17130f" stroke-width="1.4"/><ellipse cx="12" cy="10" rx="8" ry="3.4" fill="#f6dc8c" stroke="#17130f" stroke-width="1.4"/><ellipse cx="12" cy="10" rx="4" ry="1.4" fill="none" stroke="#b07f2c" stroke-width="1.2"/>'),
  coin: s('<circle cx="12" cy="12" r="8.5" fill="#f3c65a" stroke="#17130f" stroke-width="1.6"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#b07f2c" stroke-width="1.4"/><path d="M12 8.5v7" stroke="#b07f2c" stroke-width="1.6"/>'),
  cog: s('<path d="M12 2.5l1.6 2.6 3-.8.6 3 2.9 1.1-1.1 2.9 2 2.3-2.4 1.9.4 3.1-3.1.2-1.3 2.8-2.6-1.6L9.4 21.1 8 18.3l-3.1-.2.4-3.1-2.4-1.9 2-2.3-1.1-2.9 2.9-1.1.6-3 3 .8z" fill="#d8b45a" stroke="#17130f" stroke-width="1.4" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.4" fill="#6b5a3a" stroke="#17130f" stroke-width="1.4"/>'),
  pause: s('<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/>'),
  play: s('<path d="M7 5l12 7-12 7z" fill="currentColor"/>'),
  ff: s('<path d="M3 6l8 6-8 6zM12 6l8 6-8 6z" fill="currentColor"/>'),
  lock: s('<rect x="5" y="10.5" width="14" height="10" rx="2" fill="#8a7a5a" stroke="#17130f" stroke-width="1.5"/><path d="M8 10.5V8a4 4 0 018 0v2.5" fill="none" stroke="#c9b78a" stroke-width="2.2"/><circle cx="12" cy="15.5" r="1.6" fill="#17130f"/>'),
  star: s('<path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" fill="#ffd34a" stroke="#17130f" stroke-width="1.4" stroke-linejoin="round"/>'),
  skull: s('<path d="M12 3c-4.4 0-8 3.3-8 7.4 0 2.4 1.2 4.3 3 5.6V19a1 1 0 001 1h8a1 1 0 001-1v-3c1.8-1.3 3-3.2 3-5.6C20 6.3 16.4 3 12 3z" fill="#e8dcc0" stroke="#17130f" stroke-width="1.5"/><circle cx="9" cy="11" r="2" fill="#17130f"/><circle cx="15" cy="11" r="2" fill="#17130f"/>'),
  sell: s('<circle cx="12" cy="12" r="8.5" fill="#8fd14f" stroke="#17130f" stroke-width="1.5"/><path d="M8 12h8M12 8v8" stroke="#17130f" stroke-width="2"/>'),
  bank: s('<path d="M3 9l9-5 9 5z" fill="#d8b45a" stroke="#17130f" stroke-width="1.4"/><path d="M5 10v7M9.5 10v7M14.5 10v7M19 10v7" stroke="#c9b78a" stroke-width="2.4"/><rect x="3" y="17.5" width="18" height="3" fill="#8a7a5a" stroke="#17130f" stroke-width="1.4"/>'),
  airstrike: s('<path d="M12 2l2 6 7 2-7 2-2 7-2-7-7-2 7-2z" fill="#ff9a5a" stroke="#17130f" stroke-width="1.3" stroke-linejoin="round"/><circle cx="12" cy="10" r="2.2" fill="#ffe2b0"/>'),
  emp: s('<circle cx="12" cy="12" r="3" fill="#bff4ff" stroke="#17130f" stroke-width="1.2"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="#5ad1ff" stroke-width="1.8"/><circle cx="12" cy="12" r="10" fill="none" stroke="#5ad1ff" stroke-width="1.4" stroke-dasharray="3 2.5"/><path d="M12 5l-2 6h3l-2 6" fill="none" stroke="#fff" stroke-width="1.3"/>'),
  barricade: s('<path d="M3 17l5-10M8 17l5-10M13 17l5-10" stroke="#9aa3a8" stroke-width="2.4" stroke-linecap="round"/><rect x="2" y="10.5" width="20" height="4" rx="1" fill="#e8b62c" stroke="#17130f" stroke-width="1.3"/><path d="M5 10.5l3 4M10 10.5l3 4M15 10.5l3 4" stroke="#17130f" stroke-width="1.5"/>'),
  back: s('<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'),
  range: s('<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 2.5"/><circle cx="12" cy="12" r="2" fill="currentColor"/>'),
  sound: s('<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
  calendar: s('<rect x="3.5" y="5" width="17" height="15" rx="2" fill="#e8dcc0" stroke="#17130f" stroke-width="1.5"/><rect x="3.5" y="5" width="17" height="4.5" fill="#e8452c" stroke="#17130f" stroke-width="1.5"/><path d="M8 3v4M16 3v4" stroke="#17130f" stroke-width="2"/><path d="M8.5 14l2.5 2.5 4.5-5" fill="none" stroke="#4f8524" stroke-width="2"/>'),
  book: s('<path d="M4 5c3-1.3 5.5-1.3 8 .5 2.5-1.8 5-1.8 8-.5v14c-3-1.3-5.5-1.3-8 .5-2.5-1.8-5-1.8-8-.5z" fill="#c9b78a" stroke="#17130f" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 5.5v14" stroke="#17130f" stroke-width="1.4"/>'),
  gear: s('<path d="M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zm8.2 5.1l1.6 1.3-1.8 3.1-2-.6a7 7 0 01-1.8 1l-.3 2.1h-3.6l-.3-2.1a7 7 0 01-1.8-1l-2 .6-1.8-3.1 1.6-1.3a7 7 0 010-2.1L2.2 10l1.8-3.1 2 .6a7 7 0 011.8-1L8.1 4.4h3.6l.3 2.1a7 7 0 011.8 1l2-.6L17.6 10l-1.6 1.4a7 7 0 010 2.2z" fill="currentColor"/>'),
  infinity: s('<path d="M6.5 8.5c-2 0-3.5 1.6-3.5 3.5s1.5 3.5 3.5 3.5c3.5 0 7.5-7 11-7 2 0 3.5 1.6 3.5 3.5s-1.5 3.5-3.5 3.5c-3.5 0-7.5-7-11-7z" fill="none" stroke="currentColor" stroke-width="2.2"/>'),
  moon: s('<path d="M15 3.5a8.5 8.5 0 108 11 7 7 0 01-8-11z" fill="#ff7ab0" stroke="#17130f" stroke-width="1.5"/>'),
  flag: s('<path d="M5 21V4" stroke="#17130f" stroke-width="2.2"/><path d="M6 4h12l-3 4 3 4H6z" fill="#d8b45a" stroke="#17130f" stroke-width="1.4"/>'),
} as const;

export type IconName = keyof typeof ICONS;
