import { tick } from 'svelte';
import { observeWorkspaceBreakpointFocus } from 'uikit-lit/foundation';
import { colourNames, dayOffset, invalid, isSmart, length, localDay, scopeName, todosIn } from './board.js';

const compact = matchMedia('(width < 700px)');
const wide = matchMedia('(width >= 900px)');

/**
 * The window's state. `pane` is the visible pane below the wide layout: lists, board or detail (decision 007).
 * `drafts` holds edits the service has not acknowledged yet; a failed save keeps them (story 009).
 */
export const app = $state({
  board: { lists: [], todos: [], listsCreated: 0 },
  scope: 'today', selected: null, received: false, failure: '', day: localDay(),
  pane: 'board', compact: compact.matches, wide: wide.matches,
  drafts: {}, titleBlank: false, toggling: {},
  composer: '', composerError: '', capturing: false,
  undo: null, announcement: '', deleting: false,
  sheet: null,
});

// Bookkeeping for saves in flight; none of it is drawn.
const pending = new Map();
const saveTimers = new Map();
let version = 0, loadVersion = 0, saveQueue = Promise.resolve(), retryEdit = null, undoTimer;

const element = id => document.getElementById(id);
async function focus(id) {
  await tick();
  element(id)?.focus();
}

export const rows = (scope = app.scope) => todosIn(app.board, scope, app.day);
export const title = () => scopeName(app.board, app.scope);
export const currentTodo = () => app.board.todos.find(t => t.id === app.selected);
export const listFor = id => app.board.lists.find(list => list.id === id);
export const scopeList = () => app.board.lists.find(list => String(list.id) === app.scope);
export const draftOf = todo => app.drafts[todo.id] || todo;
export const canCompose = () => app.received && app.board.lists.length > 0 && app.scope !== 'completed';
export const canDeleteList = () => app.board.lists.length > 1 && !!scopeList();

export function announce(message) { app.announcement = message; }

async function api(path, method = 'GET', data) {
  const response = await fetch(new URL(`api/${path}`, document.baseURI), {
    method,
    ...(data === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }),
    cache: 'no-store',
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || 'The board couldn’t be reached.');
  return payload;
}

export async function load(showError = true) {
  const requestVersion = ++loadVersion;
  try {
    const fresh = await api('board');
    if (requestVersion !== loadVersion) return;
    app.board = fresh;
    if (!app.received) app.failure = '';
    app.received = true;
    if (!isSmart(app.scope) && !app.board.lists.some(list => String(list.id) === app.scope)) app.scope = 'all';
    reconcileSelection();
    if (app.undo && !app.board.lists.some(list => list.id === app.undo.list)) clearUndo();
  } catch (error) {
    if (requestVersion !== loadVersion) return;
    if (showError || !app.received) app.failure = error.message;
  }
}

// ---- Panes and focus (decision 007) ----

export function showPane(next) { app.pane = next; }

function reconcileSelection() {
  if (app.selected !== null && !rows().some(todo => todo.id === app.selected)) closeDetail();
}
function closeDetail() {
  const returnToBoard = element('todos-detail')?.contains(document.activeElement)
    || app.sheet?.kind === 'due' || (compact.matches && app.pane === 'detail');
  app.selected = null;
  app.titleBlank = false;
  if (app.sheet?.kind === 'due') app.sheet = null;
  if (app.pane === 'detail') showPane('board');
  if (returnToBoard) void focus('board-title');
}

export function selectScope(key) {
  app.scope = key;
  closeDetail();
  app.failure = '';
  retryEdit = null;
  showPane('board');
  void focus('board-title');
}
export function openTodo(id) {
  app.selected = id;
  app.titleBlank = false;
  showPane('detail');
  void focus('detail-title');
}
export function showLists() {
  showPane('lists');
  void focus('lists-title');
}
export function goBack() {
  const previous = app.pane;
  showPane('board');
  void focus(previous === 'detail' ? `todos-open-${app.selected}` : 'lists-control');
}

// ---- Changes ----

async function change(path, method, data, onSuccess = () => {}) {
  try {
    const answer = await api(path, method, data);
    app.failure = '';
    onSuccess(answer);
    await load();
    return true;
  } catch (error) {
    app.failure = error.message;
    retryEdit = null;
    return false;
  }
}

export function stage(key, value) {
  const todo = currentTodo();
  if (!todo) return;
  const updated = { ...draftOf(todo), [key]: value };
  app.drafts[todo.id] = updated;
  clearTimeout(saveTimers.get(todo.id));
  const stamp = ++version;
  pending.set(todo.id, stamp);
  if (invalid(updated)) return;
  saveTimers.set(todo.id, setTimeout(() => save(todo.id, updated, stamp), key === 'title' || key === 'notes' ? 260 : 0));
}
function save(id, data, stamp) {
  saveQueue = saveQueue.then(async () => {
    if (pending.get(id) !== stamp) return;
    try {
      const result = await api(`todos/${id}`, 'PUT', { title: data.title, notes: data.notes, due: data.due, flagged: data.flagged });
      // A second field can change while the follow-up GET is in flight.
      // Base that edit on the acknowledged row so it retains the first change.
      const index = app.board.todos.findIndex(todo => todo.id === id);
      const confirmed = result.todos.find(todo => todo.id === id);
      if (index !== -1 && confirmed) app.board.todos[index] = confirmed;
      app.failure = '';
      if (pending.get(id) === stamp) {
        pending.delete(id);
        delete app.drafts[id];
        if (retryEdit === id) retryEdit = null;
      }
      await load();
    } catch (error) {
      app.failure = error.message;
      retryEdit = id;
    }
  });
  return saveQueue;
}
async function finishEditsBeforeDelete(id) {
  const editAtClick = pending.get(id);
  if (editAtClick === undefined) return true;
  // An edit that the server has already started can still change what Undo restores.
  await saveQueue;
  if (app.failure && retryEdit === id && pending.get(id) === editAtClick) return false;
  while (pending.has(id)) {
    const stamp = pending.get(id);
    const data = app.drafts[id];
    if (invalid(data)) break;
    clearTimeout(saveTimers.get(id));
    await save(id, data, stamp);
    if (pending.get(id) === stamp) return false;
  }
  return true;
}

/** A blank title is refused on leaving the field: the saved title comes back with the reason (story 004). */
export function leaveTitle(value) {
  const todo = currentTodo();
  if (!value.trim() && todo) {
    stage('title', todo.title);
    app.titleBlank = true;
  }
}

export async function retry() {
  app.failure = '';
  const data = app.drafts[retryEdit];
  if (data && !invalid(data)) await save(retryEdit, data, pending.get(retryEdit));
  else await load();
}

export async function toggle(todo) {
  app.toggling[todo.id] = true;
  const ok = await change(`todos/${todo.id}/${todo.completed ? 'restore' : 'complete'}`, 'POST');
  delete app.toggling[todo.id];
  if (ok) {
    announce(todo.completed ? 'Todo restored.' : 'Todo completed.');
    await tick();
    if (document.activeElement === document.body) element('board-title')?.focus();
  }
}

export async function addTodo() {
  if (app.capturing) return;
  const text = app.composer.trim();
  if (!text) return;
  if (length(text) > 500) { app.composerError = 'A title can have at most 500 characters.'; return; }
  const list = scopeList();
  app.capturing = true;
  await change('todos', 'POST', {
    title: text, ...(list ? { list: list.id } : {}),
    due: app.scope === 'today' || app.scope === 'scheduled' ? localDay() : '', flagged: app.scope === 'flagged',
  }, () => {
    if (app.composer.trim() === text) app.composer = '';
    element('composer')?.focus();
    announce('Todo added.');
  });
  app.capturing = false;
}

export async function deleteTodo() {
  const item = currentTodo();
  if (!item || app.deleting) return;
  app.deleting = true;
  if (await finishEditsBeforeDelete(item.id)) {
    await change(`todos/${item.id}`, 'DELETE', undefined, result => {
      pending.delete(item.id);
      delete app.drafts[item.id];
      clearTimeout(saveTimers.get(item.id));
      clearUndo();
      app.undo = { token: result.undo, list: item.list, expires: Date.now() + 10000 };
      undoTimer = setTimeout(tickUndo, 10000);
      if (app.selected === item.id) {
        closeDetail();
        void focus('board-title');
      }
    });
  }
  app.deleting = false;
}

// ---- Undo Delete (decision 005) ----

export function clearUndo() {
  clearTimeout(undoTimer);
  app.undo = null;
}
function tickUndo() {
  if (!app.undo) return;
  if (Date.now() < app.undo.expires || element('undo')?.matches(':hover, :focus-within')) undoTimer = setTimeout(tickUndo, 700);
  else clearUndo();
}
export async function undoDelete() {
  if (app.undo) await change('todos/undo', 'POST', { undo: app.undo.token }, () => { clearUndo(); announce('Deletion undone.'); });
}

// ---- Sheets ----

export function closeSheet() { app.sheet = null; }

export function showDue() {
  const todo = currentTodo();
  if (!todo) return;
  app.sheet = { kind: 'due', todo: todo.id, due: draftOf(todo).due };
}
export function pickDue(days) { if (app.sheet) app.sheet.due = days === null ? '' : dayOffset(days); }
export function saveDue() {
  if (currentTodo()?.id === app.sheet?.todo) stage('due', app.sheet.due);
  closeSheet();
}

export function newList() {
  app.sheet = { kind: 'new-list', name: '', colour: colourNames[app.board.listsCreated % colourNames.length], error: '', busy: false };
}
export async function addList() {
  const sheet = app.sheet;
  if (sheet?.kind !== 'new-list' || sheet.busy) return;
  const name = sheet.name.trim();
  if (!name) return;
  if (length(name) > 60) {
    sheet.error = 'A list name can have at most 60 characters.';
    void focus('list-name');
    return;
  }
  sheet.busy = true;
  try {
    const result = await api('lists', 'POST', { name, colour: sheet.colour });
    closeSheet();
    app.scope = String(result.id);
    app.failure = '';
    closeDetail();
    showPane('board');
    await load();
    void focus('board-title');
  } catch (error) {
    if (app.sheet === sheet) {
      sheet.error = error.message;
      sheet.busy = false;
      void focus('list-name');
    }
  }
}

export function listActions() {
  const list = scopeList();
  if (list && canDeleteList()) app.sheet = { kind: 'list-actions', list };
}
export function confirmDeleteList() {
  if (app.sheet?.list) {
    app.sheet = { kind: 'delete-list', list: app.sheet.list };
    void focus('delete-list-cancel');
  }
}
export async function deleteList() {
  const id = app.sheet?.list.id;
  closeSheet();
  if (id !== undefined) await change(`lists/${id}`, 'DELETE', undefined, () => { selectScope('all'); announce('List deleted.'); });
}

// ---- Lifecycle ----

function resize() {
  app.compact = compact.matches;
  app.wide = wide.matches;
  if (wide.matches && app.pane === 'lists') showPane(app.selected !== null ? 'detail' : 'board');
}

export function start() {
  const stopObserving = observeWorkspaceBreakpointFocus(element('todos-workspace'), {
    breakpoints: [compact, wide],
    onChange: resize,
    fallback(previousFocus) {
      if (previousFocus.matches('.ui-workspace-detail-back')) return element('detail-title');
      if (wide.matches) return element('lists-title');
      if (compact.matches && app.pane === 'detail') return element('detail-title');
      return element('lists-control');
    },
  });
  const keys = event => {
    if (event.key === 'Escape' && !app.sheet && !wide.matches && app.pane === 'lists') goBack();
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z' && app.undo && !app.sheet
      && !event.target.matches('input, textarea, ui-text-field, ui-text-view')) {
      event.preventDefault();
      void undoDelete();
    }
  };
  const online = () => load();
  const visible = () => { if (!document.hidden) load(false); };
  document.addEventListener('keydown', keys);
  window.addEventListener('online', online);
  document.addEventListener('visibilitychange', visible);
  const poll = setInterval(() => { if (!document.hidden) load(false); }, 4000);
  const midnight = setInterval(() => {
    const date = localDay();
    if (app.day !== date) { app.day = date; reconcileSelection(); }
  }, 1000);
  resize();
  load();
  return () => {
    stopObserving();
    document.removeEventListener('keydown', keys);
    window.removeEventListener('online', online);
    document.removeEventListener('visibilitychange', visible);
    clearInterval(poll);
    clearInterval(midnight);
  };
}
