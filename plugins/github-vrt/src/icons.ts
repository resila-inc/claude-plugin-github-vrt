const icon = (path: string) =>
  `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`

const LEFT = '<rect x="1.5" y="2.5" width="5" height="11" rx="1"/>'
const RIGHT = '<rect x="9.5" y="2.5" width="5" height="11" rx="1"/>'
const filled = (shape: string) => shape.replace('/>', ' fill="currentColor"/>')

/** レポートと一覧画面で使うアイコン。名前は、使う側が aria-label と title で付ける。 */
export const ICONS = {
  before: icon(filled(LEFT) + RIGHT),
  after: icon(LEFT + filled(RIGHT)),
  side: icon(LEFT + RIGHT),
  diff: icon('<rect x="2" y="1.5" width="12" height="13" rx="1.5"/><path d="M8 4v4M6 6h4M6 11.5h4"/>'),
  overlay: icon('<rect x="1.5" y="1.5" width="9" height="9" rx="1"/><rect x="5.5" y="5.5" width="9" height="9" rx="1"/>'),
  fit: icon('<path d="M1.5 3v10M14.5 3v10M4 8h8M6 6 4 8l2 2M10 6l2 2-2 2"/>'),
  previous: icon('<path d="m10 3.5-4.5 4.5 4.5 4.5"/>'),
  next: icon('<path d="m6 3.5 4.5 4.5-4.5 4.5"/>'),
  close: icon('<path d="m4 4 8 8M12 4l-8 8"/>'),
  open: icon('<path d="m4 6 4 4 4-4"/>'),
  menu: icon('<path d="M1.5 3.5h13M1.5 8h13M1.5 12.5h13"/>'),
  all: icon('<rect x="2" y="2" width="4.5" height="4.5" rx="1"/><rect x="9.5" y="2" width="4.5" height="4.5" rx="1"/><rect x="2" y="9.5" width="4.5" height="4.5" rx="1"/><rect x="9.5" y="9.5" width="4.5" height="4.5" rx="1"/>'),
  changed: icon('<circle cx="8" cy="8" r="3.5" fill="currentColor"/>'),
  added: icon('<path d="M8 3v10M3 8h10"/>'),
  removed: icon('<path d="M3 8h10"/>'),
  pullRequest: icon('<circle cx="4" cy="3.5" r="1.75"/><circle cx="4" cy="12.5" r="1.75"/><circle cx="12" cy="12.5" r="1.75"/><path d="M4 5.25v5.5M12 10.75V6a2.5 2.5 0 0 0-2.5-2.5H8M9.5 1.5l-2 2 2 2"/>'),
  code: icon('<path d="m5 4.5-3.5 3.5 3.5 3.5M11 4.5l3.5 3.5-3.5 3.5M9.25 2.5l-2.5 11"/>'),
  github: '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>',
  commit: icon('<circle cx="8" cy="8" r="2.75"/><path d="M1 8h4.25M10.75 8H15"/>'),
} as const
