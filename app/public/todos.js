import { observeWorkspaceBreakpointFocus } from "./uikit.js";

const smart = [
  ["today", "Today", "calendar", "blue"],
  ["scheduled", "Scheduled", "clock", "red"],
  ["all", "All", "tray.fill", "purple"],
  ["flagged", "Flagged", "flag.fill", "orange"],
  ["completed", "Completed", "checkmark.circle", "green"],
];
const colourNames = ["blue", "red", "orange", "yellow", "green", "purple", "brown"];
const compact = matchMedia("(width < 700px)");
const wide = matchMedia("(min-width:900px)");
const escapeText = value => String(value ?? "").replace(/[&<>"']/g, char => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]
));
const all = selector => [...document.querySelectorAll(selector)];
const one = selector => document.querySelector(selector);

let board = { lists: [], todos: [], listsCreated: 0 };
let scope = "today", selected = null, received = false, failure = "", day = localDay();
let undo = null, undoTimer, dueDraft = "", loadVersion = 0, saveQueue = Promise.resolve();
const drafts = new Map();
const pending = new Map();
const saveTimers = new Map();
let version = 0;
const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const length = text => [...segments.segment(text)].length;
const addButton = one(".add-button");
const composer = one('#composer-form input');
const composerError = one("#composer-error");

function localDay(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n, i) => String(n).padStart(i ? 2 : 4, "0")).join("-");
}
function dateFor(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(0);
  date.setFullYear(y, m - 1, d);
  date.setHours(12, 0, 0, 0);
  return date;
}
function dayOffset(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDay(date);
}
function labelFor(iso) {
  if (!iso) return "None";
  const special = { [localDay()]: "Today", [dayOffset(1)]: "Tomorrow", [dayOffset(-1)]: "Yesterday" };
  return special[iso] || new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(dateFor(iso));
}
function scopeName() {
  return smart.find(([key]) => key === scope)?.[1] || board.lists.find(list => String(list.id) === scope)?.name || "All";
}
function currentTodos(collection = scope) {
  if (collection === "completed") return board.todos.filter(t => t.completed).sort((a,b) => b.completed - a.completed);
  const open = board.todos.filter(t => !t.completed);
  if (collection === "today" || collection === "scheduled") {
    return open.filter(t => t.due && (collection === "scheduled" || t.due <= day)).sort((a,b) => a.due.localeCompare(b.due) || a.id - b.id);
  }
  if (collection === "flagged") return open.filter(t => t.flagged);
  if (collection === "all") return open;
  return open.filter(t => String(t.list) === collection);
}
function currentTodo() { return board.todos.find(t => t.id === selected); }

async function api(path, method = "GET", data) {
  const response = await fetch(new URL(`api/${path}`, document.baseURI), {
    method,
    ...(data === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(data) }),
    cache: "no-store",
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "The board couldn’t be reached.");
  return payload;
}
async function load(showError = true) {
  const requestVersion = ++loadVersion;
  try {
    const fresh = await api("board");
    if (requestVersion !== loadVersion) return;
    board = fresh;
    if (!received) failure = "";
    received = true;
    if (!smart.some(([key]) => key === scope) && !board.lists.some(list => String(list.id) === scope)) scope = "all";
    reconcileSelection();
    if (undo && !board.lists.some(list => list.id === undo.list)) clearUndo();
    render();
  } catch (error) {
    if (requestVersion !== loadVersion) return;
    if (showError || !received) failure = error.message;
    render();
  }
}

const workspace = one(".workspace");
const sheet = one("#sheet");
let capturing = false;
let dialogTodo = null;
let dialogList = null;
let retryEdit = null;
let pane = "board";

function announce(message) { one("#announcement").textContent = message; }
function showPane(next) {
  pane = next;
  workspace.dataset.pane = next;
  updatePanes();
}
function updatePanes() {
  workspace.classList.toggle("show-primary", pane === "lists");
  workspace.classList.toggle("show-detail", pane === "detail");
  one(".library").inert = !wide.matches && pane !== "lists";
  one(".todos").inert = compact.matches ? pane !== "board" : !wide.matches && pane === "lists";
  one(".inspector").inert = compact.matches && pane !== "detail" || !wide.matches && pane === "lists";
}
function reconcileSelection() {
  if (selected !== null && !currentTodos().some(todo => todo.id === selected)) closeDetail();
}
function closeDetail() {
  const returnToBoard = one(".inspector").contains(document.activeElement) ||
    (dialogTodo !== null && sheet.open) || (compact.matches && pane === "detail");
  selected = null;
  if (dialogTodo !== null && sheet.open) sheet.close();
  if (pane === "detail") showPane("board");
  if (returnToBoard) one("#board-title").focus();
}
async function change(path, method, data, onSuccess = () => {}) {
  try {
    const answer = await api(path, method, data);
    failure = "";
    onSuccess(answer);
    await load();
    return true;
  } catch (error) {
    failure = error.message;
    retryEdit = null;
    render();
    return false;
  }
}
function clearUndo() {
  clearTimeout(undoTimer);
  undo = null;
  renderUndo();
}
function tickUndo() {
  if (!undo) return;
  const bar = one(".undo");
  if (Date.now() < undo.expires || bar.matches(":hover, :focus-within")) {
    undoTimer = setTimeout(tickUndo, 700);
  } else clearUndo();
}

function icon(name, size = 18) {
  return `<ui-image-view image="${name}" point-size="${size}" rendering-mode="alwaysOriginal" aria-hidden="true"></ui-image-view>`;
}
function action(name, title, configuration = "plain", attrs = "") {
  return `<ui-button configuration="${configuration}" data-action="${name}" title="${title}" ${attrs}></ui-button>`;
}
function colourStyle(colour) {
  return `--accent:var(--ui-color-system-${colourNames.includes(colour) ? colour : "blue"})`;
}

// Polls generally return the same board. Keep the actual focused controls in place.
const rendered = new WeakMap();
function replaceContent(el, html) {
  if (rendered.get(el) === html) return;
  const active = el.contains(document.activeElement) ? document.activeElement : null;
  const key = active && [...active.attributes].find(attr => attr.name.startsWith("data-"));
  el.innerHTML = html;
  rendered.set(el, html);
  if (key) el.querySelector(`[${key.name}="${CSS.escape(key.value)}"]`)?.focus({ preventScroll: true });
}
function renderUndo() {
  replaceContent(one(".undo"), undo
    ? `<span>Todo deleted</span>${action("undo", "Undo Delete")}<ui-button configuration="plain" image="xmark" data-action="dismiss-undo" aria-label="Dismiss"></ui-button>` : "");
}
function listButton(key, name, symbol, colour, smartList) {
  const count = currentTodos(key).length;
  return `<button class="${smartList ? "smart-card" : "ui-list-row ui-list-row--sidebar personal-list"}" data-scope="${key}" aria-label="${escapeText(name)}"
    aria-current="${scope === key}" aria-describedby="count-${key}" style="${colourStyle(colour)}">
    <span class="scope-icon">${icon(symbol, smartList ? 17 : 14)}</span>
    <span class="scope-name">${escapeText(name)}</span><span class="count" id="count-${key}">${count}</span></button>`;
}
function listsHTML() {
  return `<div class="smart-grid">${smart.map(([key,name,symbol,colour]) => listButton(key,name,symbol,colour,true)).join("")}</div>
    <h3>My Lists</h3><div class="personal-lists">${board.lists.map(l => listButton(String(l.id),l.name,"list.bullet",l.colour,false)).join("")}</div>`;
}
function todoHTML(todo) {
  const list = board.lists.find(l => l.id === todo.list);
  const overdue = !todo.completed && todo.due && todo.due < day;
  const title = todo.title;
  const showList = smart.some(([key]) => key === scope);
  const dueLabel = todo.due ? labelFor(todo.due) : "";
  const flags = [list?.name, overdue && "Overdue", dueLabel, todo.flagged && "flagged", todo.completed && "completed"].filter(Boolean);
  return `<li class="task-row" data-testid="todos-row-${todo.id}" data-selected="${selected === todo.id}">
    <button class="todo-check" data-testid="todos-completion-${todo.id}" data-toggle="${todo.id}" role="checkbox" aria-checked="${Boolean(todo.completed)}"
      aria-label="${todo.completed ? "Restore" : "Complete"} ${escapeText(title)}"><span class="check-ring" data-testid="todos-completion-mark-${todo.id}">${todo.completed ? icon("checkmark",13) : ""}</span></button>
    <button data-testid="todos-open-${todo.id}" class="task-button ${todo.completed ? "done" : ""}" data-todo="${todo.id}" aria-current="${selected === todo.id}" aria-label="${escapeText([title,...flags].join(", "))}">
      <span class="task-content"><span class="task-title">${escapeText(title)}</span>
        ${showList && list ? `<span class="meta">${escapeText(list.name)}</span>` : ""}
        ${dueLabel ? `<span class="meta date ${overdue ? "overdue" : ""}">${icon(overdue ? "clock" : "calendar",13)} ${escapeText(dueLabel)}</span>` : ""}
      </span>${todo.flagged ? `<span class="flag">${icon("flag.fill",16)}</span>` : ""}
    </button></li>`;
}
function emptyState(symbol, title, explanation = "", control = "") {
  return `<div class="empty"><span class="empty-icon">${icon(symbol,30)}</span><h2>${title}</h2>${explanation ? `<p>${explanation}</p>` : ""}${control}</div>`;
}
function validation(data) {
  return {
    title: !data.title.trim() ? "A todo needs a title." : length(data.title.trim()) > 500 ? "A title can have at most 500 characters." : "",
    notes: length(data.notes) > 2000 ? "Notes can have at most 2,000 characters." : "",
  };
}
function detailFields() {
  return `<div class="field-group title-group">
      <textarea rows="1" data-field="title" aria-label="Title" aria-describedby="title-error"></textarea>
      <div id="title-error" class="field-error" role="alert"></div></div>
    <label class="field-label" for="notes">Notes</label>
    <div class="field-group"><textarea rows="3" id="notes" data-field="notes" placeholder="Add notes" aria-describedby="notes-error"></textarea>
      <div id="notes-error" class="field-error" role="alert"></div></div>
    <div class="field-group attributes">
      <button class="attribute" data-action="due" data-testid="todos-edit-due"><span>Due</span><span class="value"></span></button>
      <div class="attribute"><span>Flagged</span><ui-switch data-field="flagged" aria-label="Flagged"></ui-switch></div>
      <div class="attribute"><span>List</span><span class="value list-name"></span></div>
    </div>
    <button class="delete-row" data-action="delete-todo">Delete Todo</button>`;
}
function renderDetail() {
  const todo = currentTodo();
  const el = one(".detail-surface");
  if (!todo) {
    delete el.dataset.id;
    replaceContent(el, emptyState("checkmark.square","Select a Todo","Choose a todo to see its details."));
    return;
  }
  const data = drafts.get(todo.id) || todo;
  if (el.dataset.id !== String(todo.id)) {
    el.innerHTML = detailFields();
    rendered.delete(el);
    el.dataset.id = todo.id;
  }
  const errors = validation(data);
  for (const key of ["title","notes"]) {
    const field = el.querySelector(`[data-field="${key}"]`);
    if (field.value !== data[key]) field.value = data[key];
    field.setAttribute("aria-invalid", String(Boolean(errors[key])));
    const error = one(`#${key}-error`);
    if (error.textContent !== errors[key]) error.textContent = errors[key];
  }
  const date = el.querySelector('[data-action="due"] .value');
  const overdue = !todo.completed && data.due && data.due < day;
  date.parentElement.setAttribute("aria-label", `Due, ${overdue ? "overdue " : ""}${labelFor(data.due)}`);
  replaceContent(date, `${overdue ? icon("clock",14) : ""}${escapeText(labelFor(data.due))} ${icon("chevron.forward",11)}`);
  date.classList.toggle("overdue", Boolean(overdue));
  el.querySelector('[data-field="flagged"]').isOn = Boolean(data.flagged);
  el.querySelector(".list-name").textContent = board.lists.find(l => l.id === data.list)?.name || "";
}
function render() {
  one("#board-title").textContent = scopeName();
  replaceContent(one(".lists-surface"), listsHTML());
  const retry = failure && received ? `<span>Changes didn’t save.</span>${action("retry","Retry")}` : "";
  for (const el of all(".retry-banner")) replaceContent(el,retry);
  const rows = currentTodos();
  let content;
  if (!received) content = failure ? emptyState("exclamationmark.triangle","Todos Didn’t Load","",action("retry","Try Again","bordered")) : '<div class="empty"><ui-activity-indicator-view aria-label="Loading" role="status"></ui-activity-indicator-view></div>';
  else if (rows.length) content = `<ul>${rows.map(todoHTML).join("")}</ul>`;
  else if (!board.lists.length) content = emptyState("list.bullet","No Lists","Add a list to keep todos in.",action("new-list","New List","bordered"));
  else content = emptyState("checkmark.square","No Todos",scope === "completed" ? "Nothing has been completed yet." : "Type one below.");
  replaceContent(one(".todo-rows"), content);
  one(".list-actions").hidden = !(board.lists.length > 1 && board.lists.some(list => String(list.id) === scope));
  one("#composer-form").hidden = !(received && board.lists.length && scope !== "completed");
  addButton.disabled = capturing || !composer.value.trim();
  renderDetail();
  renderUndo();
}
function selectScope(key) {
  scope = key;
  closeDetail();
  failure = "";
  retryEdit = null;
  showPane("board");
  render();
  one("#board-title").focus();
}
function openTodo(id) {
  selected = id;
  showPane("detail");
  render();
  one("#detail-title").focus();
}
function goBack() {
  const previous = pane;
  showPane("board");
  if (previous === "detail") one(`[data-todo="${selected}"]`)?.focus();
  else one(".lists-control").focus();
}

function openSheet(title, content) {
  sheet.innerHTML = `<h2 id="dialog-title">${title}</h2>${content}`;
  if (!sheet.open) sheet.showModal();
}
function newList() {
  const suggested = colourNames[board.listsCreated % colourNames.length];
  openSheet("New List", `<form id="new-list-form">
    <label for="list-name">Name</label><input id="list-name" name="list-name" aria-label="List name" placeholder="List name" aria-describedby="list-error" autofocus>
    <label for="list-colour">Colour</label><select id="list-colour" name="list-colour">
      ${colourNames.map(colour => `<option value="${colour}" ${colour === suggested ? "selected" : ""}>${colour[0].toUpperCase() + colour.slice(1)}</option>`).join("")}
    </select><div class="field-error" role="alert" id="list-error"></div>
    <div class="dialog-actions">${action("cancel","Cancel")}${action("add-list","Add","filled","disabled")}</div></form>`);
  one("#list-name").focus();
}
function showDue() {
  const todo = currentTodo();
  if (!todo) return;
  dialogTodo = todo.id;
  dueDraft = (drafts.get(todo.id) || todo).due;
  openSheet("Due Day", `<div class="presets">${action("today","Today","gray")}${action("tomorrow","Tomorrow","gray")}${action("next-week","Next Week","gray")}</div>
    <ui-date-picker aria-label="Due day" preferred-date-picker-style="inline" touch-targets data-testid="todos-due-calendar"></ui-date-picker>
    <div class="date-choice" aria-live="polite"></div>
    <div class="dialog-actions">${action("clear-due","Clear Date","plain",'class="leading"')}${action("cancel","Cancel")}${action("save-due","Save","filled")}</div>`);
  updateDue();
}
function updateDue() {
  const picker = sheet.querySelector("ui-date-picker");
  // The picker requires a Date even while the todo has no due day.
  picker.date = dueDraft ? dateFor(dueDraft) : new Date();
  sheet.querySelector(".date-choice").textContent = `Due: ${labelFor(dueDraft)}`;
}
function stage(key, value) {
  const todo = currentTodo();
  if (!todo) return;
  const updated = { ...(drafts.get(todo.id) || todo), [key]: value };
  drafts.set(todo.id, updated);
  renderDetail();
  clearTimeout(saveTimers.get(todo.id));
  const stamp = ++version;
  pending.set(todo.id,stamp);
  if (Object.values(validation(updated)).some(Boolean)) return;
  saveTimers.set(todo.id,setTimeout(() => save(todo.id,updated,stamp), key === "title" || key === "notes" ? 260 : 0));
}
function save(id, data, stamp) {
  saveQueue = saveQueue.then(async () => {
    if (pending.get(id) !== stamp) return;
    try {
      const result = await api(`todos/${id}`,"PUT",{title:data.title, notes:data.notes, due:data.due, flagged:data.flagged});
      // A second field can change while the follow-up GET is in flight.
      // Base that edit on the acknowledged row so it retains the first change.
      const index = board.todos.findIndex(todo => todo.id === id);
      const confirmed = result.todos.find(todo => todo.id === id);
      if (index !== -1 && confirmed) board.todos[index] = confirmed;
      failure = "";
      if (pending.get(id) === stamp) {
        pending.delete(id);
        drafts.delete(id);
        if (retryEdit === id) retryEdit = null;
      }
      await load();
    } catch (error) {
      failure = error.message;
      retryEdit = id;
      render();
    }
  });
  return saveQueue;
}
async function finishEditsBeforeDelete(id) {
  const editAtClick = pending.get(id);
  if (editAtClick === undefined) return true;
  // An edit that the server has already started can still change what Undo restores.
  await saveQueue;
  if (failure && retryEdit === id && pending.get(id) === editAtClick) return false;
  while (pending.has(id)) {
    const stamp = pending.get(id);
    const data = drafts.get(id);
    if (Object.values(validation(data)).some(Boolean)) break;
    clearTimeout(saveTimers.get(id));
    await save(id,data,stamp);
    if (pending.get(id) === stamp) return false;
  }
  return true;
}
document.addEventListener("input", event => {
  const el = event.target;
  if (el === composer) {
    addButton.disabled = capturing || !composer.value.trim();
    composerError.textContent = "";
  } else if (el.id === "list-name") {
    one('[data-action="add-list"]').disabled = !el.value.trim();
    one("#list-error").textContent = "";
  } else if (["title","notes"].includes(el.dataset.field)) stage(el.dataset.field,el.value);
});
document.addEventListener("valueChanged", event => {
  if (event.target.dataset.field === "flagged") stage("flagged",event.detail.isOn);
  else if (event.target.matches("ui-date-picker") && sheet.open) {
    dueDraft = localDay(event.detail.date);
    sheet.querySelector(".date-choice").textContent = `Due: ${labelFor(dueDraft)}`;
  }
});
document.addEventListener("focusout", event => {
  if (event.target.dataset.field === "title" && !event.target.value.trim() && currentTodo()) {
    stage("title",currentTodo().title);
    one("#title-error").textContent = "A todo needs a title.";
  }
});
async function addList() {
  const field = one("#list-name");
  const name = field.value.trim();
  const submit = one('[data-action="add-list"]');
  if (!name || submit.disabled) return;
  if (length(name) > 60) {
    one("#list-error").textContent = "A list name can have at most 60 characters.";
    field.focus();
    return;
  }
  submit.disabled = true;
  try {
    const result = await api("lists","POST",{name,colour:one("#list-colour").value});
    sheet.close();
    scope = String(result.id);
    failure = "";
    closeDetail();
    showPane("board");
    await load();
    one("#board-title").focus();
  } catch (error) {
    if (field.isConnected) {
      one("#list-error").textContent = error.message;
      submit.disabled = !field.value.trim();
      field.focus();
    }
  }
}
document.addEventListener("submit",async event => {
  event.preventDefault();
  if (event.target.id === "new-list-form") { await addList(); return; }
  if (event.target.id !== "composer-form" || capturing) return;
  const title = composer.value.trim();
  if (!title) return;
  if (length(title) > 500) { composerError.textContent = "A title can have at most 500 characters."; return; }
  const list = board.lists.find(l => String(l.id) === scope);
  capturing = true;
  addButton.disabled = true;
  await change("todos","POST",{
    title,...(list ? {list:list.id} : {}),due:scope === "today" || scope === "scheduled" ? localDay() : "",flagged:scope === "flagged",
  },() => {
    if (composer.value.trim() === title) composer.value = "";
    composer.focus();
    announce("Todo added.");
  });
  capturing = false;
  addButton.disabled = !composer.value.trim();
});
function listMenu() {
  dialogList = board.lists.find(l => String(l.id) === scope);
  if (dialogList && board.lists.length > 1) openSheet("List actions",`<div class="dialog-actions">${action("cancel","Cancel")}${action("confirm-list","Delete List","gray",'button-role="destructive"')}</div>`);
}
async function activate(button) {
  if (!button || button.disabled) return;
  const {scope:key, todo, toggle, action:command} = button.dataset;
  if (key) { selectScope(key); return; }
  if (todo) { openTodo(Number(todo)); return; }
  if (toggle) {
    const item = board.todos.find(t => t.id === Number(toggle));
    if (item) {
      button.disabled = true;
      const ok = await change(`todos/${toggle}/${item.completed ? "restore" : "complete"}`,"POST");
      button.disabled = false;
      if (ok) {
        announce(item.completed ? "Todo restored." : "Todo completed.");
        if (document.activeElement === document.body) one("#board-title").focus();
      }
    }
    return;
  }
  switch (command) {
    case "show-lists": showPane("lists"); one("#lists-title").focus(); break;
    case "back": goBack(); break;
    case "add-todo": one("#composer-form").requestSubmit(); break;
    case "new-list": newList(); break;
    case "add-list": await addList(); break;
    case "list-actions": listMenu(); break;
    case "confirm-list":
      openSheet("Delete List?",`<p>“${escapeText(dialogList.name)}” and all of its todos will be deleted.</p>
        <div class="dialog-actions">${action("cancel","Cancel")}${action("delete-list","Delete","filled",'button-role="destructive"')}</div>`);
      one('[data-action="cancel"]').focus();
      break;
    case "delete-list": {
      const id = dialogList.id;
      sheet.close();
      await change(`lists/${id}`,"DELETE",undefined,() => { selectScope("all"); announce("List deleted."); });
      break;
    }
    case "retry": {
      failure = "";
      const data = drafts.get(retryEdit);
      if (data && !Object.values(validation(data)).some(Boolean)) await save(retryEdit,data,pending.get(retryEdit));
      else await load();
      break;
    }
    case "due": showDue(); break;
    case "today": case "tomorrow": case "next-week":
      dueDraft = dayOffset({today:0,tomorrow:1,"next-week":7}[command]); updateDue(); break;
    case "clear-due": dueDraft = ""; updateDue(); break;
    case "cancel": sheet.close(); break;
    case "save-due":
      if (currentTodo()?.id === dialogTodo) stage("due",dueDraft);
      sheet.close();
      break;
    case "delete-todo": {
      const item = currentTodo();
      if (!item) break;
      button.disabled = true;
      if (!await finishEditsBeforeDelete(item.id)) {
        button.disabled = false;
        break;
      }
      await change(`todos/${item.id}`,"DELETE",undefined,result => {
        pending.delete(item.id); drafts.delete(item.id); clearTimeout(saveTimers.get(item.id));
        clearUndo();
        undo = {token:result.undo,list:item.list,expires:Date.now() + 10000};
        undoTimer = setTimeout(tickUndo,10000);
        if (selected === item.id) {
          closeDetail();
          one("#board-title").focus();
        }
      });
      button.disabled = false;
      break;
    }
    case "undo":
      if (undo) await change("todos/undo","POST",{undo:undo.token},() => {clearUndo(); announce("Deletion undone.");});
      break;
    case "dismiss-undo": clearUndo(); break;
  }
}
// Native rows dispatch click. Fleet controls deliver the same primary action for pointer and keyboard.
document.addEventListener("click",event => {
  const button = event.target.closest("button");
  if (button) activate(button);
  else if (event.detail === 0 && event.target.matches("ui-button")) activate(event.target);
  else if (event.detail === 0 && event.target.matches('[data-field="flagged"]')) stage("flagged", !event.target.isOn);
});
document.addEventListener("primaryActionTriggered",event => {
  if (event.target.matches("ui-button")) activate(event.target);
});
sheet.addEventListener("close",() => { dialogTodo = null; dialogList = null; });
document.addEventListener("keydown",event => {
  if (event.key === "Escape" && !sheet.open && !wide.matches && pane === "lists") goBack();
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z" && undo && !sheet.open && !event.target.matches("input,textarea")) {
    event.preventDefault();
    activate(one('.undo [data-action="undo"]'));
  }
});
function resize() {
  if (wide.matches && pane === "lists") showPane(selected ? "detail" : "board");
  else updatePanes();
}
observeWorkspaceBreakpointFocus(workspace, {
  breakpoints: [compact, wide],
  onChange: resize,
  fallback(previousFocus) {
    if (previousFocus.matches(".ui-workspace-detail-back")) return one("#detail-title");
    if (wide.matches) return one("#lists-title");
    if (compact.matches && pane === "detail") return one("#detail-title");
    return one(".lists-control");
  },
});
resize();
window.addEventListener("online", () => load());
document.addEventListener("visibilitychange", () => { if (!document.hidden) load(false); });
setInterval(() => { if (!document.hidden) load(false); },4000);
setInterval(() => {
  const date = localDay();
  if (day !== date) { day = date; reconcileSelection(); render(); }
},1000);
load();
