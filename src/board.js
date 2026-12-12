/** The board's pure rules: smart lists, days, labels and limits (decisions 002, 003, 006 and 008). */

/** The five computed views, in the prototype's order, with their glyphs and system tints. */
export const smart = [
  { key: 'today', name: 'Today', symbol: 'calendar', tint: 'systemBlue' },
  { key: 'scheduled', name: 'Scheduled', symbol: 'calendar.badge.clock', tint: 'systemRed' },
  { key: 'all', name: 'All', symbol: 'tray', tint: 'systemIndigo' },
  { key: 'flagged', name: 'Flagged', symbol: 'flag', tint: 'systemOrange' },
  { key: 'completed', name: 'Completed', symbol: 'checkmark.circle', tint: 'systemGreen' },
];
export const colourNames = ['blue', 'red', 'orange', 'yellow', 'green', 'purple', 'brown'];
export const isSmart = key => smart.some(view => view.key === key);
/** A personal list's colour as the system colour the prototype draws its glyph in. */
export const listTint = colour => 'system' + (colourNames.includes(colour) ? colour[0].toUpperCase() + colour.slice(1) : 'Blue');
export const colourTitle = colour => colour[0].toUpperCase() + colour.slice(1);

const segments = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
/** Length in graphemes, as the service's @neoc/unicode limits count. */
export const length = text => [...segments.segment(text)].length;

export function localDay(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n, i) => String(n).padStart(i ? 2 : 4, '0')).join('-');
}
export function dateFor(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(0);
  date.setFullYear(y, m - 1, d);
  date.setHours(12, 0, 0, 0);
  return date;
}
export function dayOffset(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDay(date);
}
export function labelFor(iso) {
  if (!iso) return 'None';
  const special = { [localDay()]: 'Today', [dayOffset(1)]: 'Tomorrow', [dayOffset(-1)]: 'Yesterday' };
  return special[iso] || new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(dateFor(iso));
}

/** The todos a view shows: open ones in creation or day order, completed ones most recent first. */
export function todosIn(board, scope, day) {
  if (scope === 'completed') return board.todos.filter(t => t.completed).sort((a, b) => b.completed - a.completed);
  const open = board.todos.filter(t => !t.completed);
  if (scope === 'today' || scope === 'scheduled') {
    return open.filter(t => t.due && (scope === 'scheduled' || t.due <= day))
      .sort((a, b) => a.due.localeCompare(b.due) || a.id - b.id);
  }
  if (scope === 'flagged') return open.filter(t => t.flagged);
  if (scope === 'all') return open;
  return open.filter(t => String(t.list) === scope);
}

export function scopeName(board, scope) {
  return smart.find(view => view.key === scope)?.name || board.lists.find(list => String(list.id) === scope)?.name || 'All';
}

export function validation(data) {
  return {
    title: !data.title.trim() ? 'A todo needs a title.' : length(data.title.trim()) > 500 ? 'A title can have at most 500 characters.' : '',
    notes: length(data.notes) > 2000 ? 'Notes can have at most 2,000 characters.' : '',
  };
}
export const invalid = data => Object.values(validation(data)).some(Boolean);
