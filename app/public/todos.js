const smart = [
  ["today", "Today", "▦", "#005db5"],
  ["scheduled", "Scheduled", "▤", "#a61730"],
  ["all", "All", "▣", "#4b38a8"],
  ["flagged", "Flagged", "⚑", "#914500"],
  ["completed", "Completed", "✓", "#1e7042"],
];
const colours = {
  blue: "#005db5", red: "#a61730", orange: "#9a4900", yellow: "#826200",
  green: "#24703c", purple: "#68449c", brown: "#72533f",
};
const colourNames = Object.keys(colours);
const small = matchMedia("(max-width:699px)");
const escapeText = value => String(value ?? "").replace(/[&<>"']/g, char => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]
));
const all = selector => [...document.querySelectorAll(selector)];
const one = selector => document.querySelector(selector);

const listPage = `<div class="page" data-name="lists">
  <div class="navbar"><div class="navbar-bg"></div><div class="navbar-inner">
    <div class="left"><a href="#" class="link back">Back</a></div><div class="title">Lists</div>
  </div></div><div class="page-content lists-surface"></div></div>`;
const todoPage = `<div class="page" data-name="todo">
  <div class="navbar"><div class="navbar-bg"></div><div class="navbar-inner">
    <div class="left"><a href="#" class="link back">Back</a></div><div class="title">Todo</div>
  </div></div><div class="page-content">
    <div class="retry-banner detail-retry" role="status"></div>
    <section class="detail-surface" aria-label="Todo detail"></section>
  </div></div>`;

const f7 = new Framework7({
  el: "#app", theme: "ios", darkMode: "auto",
  routes: [
    { path: "/lists/", content: listPage },
    { path: "/todo/:id/", content: todoPage },
  ],
});
const view = f7.views.create("#main-view", { url: "/" });
const panel = f7.panel.get("#list-panel") || f7.panel.create({ el: "#list-panel" });
const dueSheet = f7.sheet.get("#due-sheet") || f7.sheet.create({ el: "#due-sheet" });

let board = { lists: [], todos: [], listsCreated: 0 };
let scope = "today", selected = null, received = false, failure = "", day = localDay();
let undo = null, undoTimer, dueDraft = "", calendar, loadVersion = 0, saveQueue = Promise.resolve();
const drafts = new Map();
const pending = new Map();
const saveTimers = new Map();
let version = 0;
const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const length = text => [...segments.segment(text)].length;
const addButton = one(".add-button");
const composer = one('#composer-form input');
const composerError = one(".composer-error");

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
    received = true;
    if (!smart.some(([key]) => key === scope) && !board.lists.some(list => String(list.id) === scope)) scope = "all";
    if (selected !== null && !currentTodos().some(t => t.id === selected) && !pending.has(selected)) closeDetail();
    if (undo && !board.lists.some(list => list.id === undo.list)) clearUndo();
    render();
  } catch (error) {
    if (requestVersion !== loadVersion) return;
    if (showError || !received) failure = error.message;
    render();
  }
}
function closeDetail() {
  selected = null;
  if (view.router.currentRoute?.route?.path === "/todo/:id/") view.router.back();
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
function renderUndo() {
  const bar = one(".undo");
  if (!undo) { bar.innerHTML = ""; return; }
  if (!bar.hasChildNodes()) {
    bar.innerHTML = '<span>Todo deleted</span><button class="button" data-action="undo">Undo Delete</button><button class="button" data-action="dismiss-undo" aria-label="Dismiss">×</button>';
  }
}
function listsHTML() {
  const smartCards = smart.map(([key, title, icon, colour]) => `<div class="card card-outline">
    <button class="card-content card-content-padding" data-scope="${key}" aria-current="${scope === key}">
      <span class="smart-meta"><span class="scope-icon" style="--scope-colour:${colour}" aria-hidden="true">${icon}</span><span>${currentTodos(key).length}</span></span>
      <span>${title}</span>
    </button></div>`).join("");
  const ownLists = board.lists.map(list => `<li class="${String(list.id) === scope ? "list-selected" : ""}">
    <button class="item-link list-button" data-scope="${list.id}" style="width:100%;text-align:left">
      <span class="scope-icon" style="--scope-colour:${colours[list.colour]}" aria-hidden="true">●</span>${escapeText(list.name)}
      <span style="float:right">${currentTodos(String(list.id)).length}</span>
    </button></li>`).join("");
  return `<div class="pane-title">Lists</div><div class="smart-grid">${smartCards}</div>
    <h2 class="block-title block-title-medium">My Lists</h2>
    <div class="list list-strong-ios list-inset-ios"><ul>${ownLists}</ul></div>
    <div class="block"><button class="button button-outline" data-action="new-list">＋ New List</button></div>`;
}
function todoHTML(todo) {
  const list = board.lists.find(l => l.id === todo.list);
  const overdue = !todo.completed && todo.due && todo.due < day;
  const flags = `${todo.flagged ? ", flagged" : ""}${todo.completed ? ", completed" : ""}`;
  return `<li class="task-row ${selected === todo.id ? "list-selected" : ""}">
    <button class="todo-check" data-toggle="${todo.id}" role="checkbox" aria-checked="${Boolean(todo.completed)}"
      aria-label="${todo.completed ? "Restore" : "Complete"} ${escapeText(todo.title)}">${todo.completed ? "●" : "○"}</button>
    <button class="task-button ${todo.completed ? "done" : ""}" data-todo="${todo.id}"
      aria-label="${escapeText([todo.title, list?.name, todo.due ? `${overdue ? "Overdue " : ""}${labelFor(todo.due)}` : null].filter(Boolean).join(", ") + flags)}">
      <span class="task-content"><span class="item-title">${escapeText(todo.title)}</span>
        ${smart.some(([key]) => key === scope) ? `<span class="meta">${escapeText(list?.name)}</span>` : ""}
        ${todo.due ? `<span class="meta ${overdue ? "overdue" : ""}">${overdue ? "◷" : "▦"} ${escapeText(labelFor(todo.due))}</span>` : ""}
      </span>${todo.flagged ? '<span class="flag" aria-hidden="true">⚑</span>' : ""}
    </button></li>`;
}
function detailHTML(todo) {
  if (!todo) return '<div class="empty-todos"><h2>Select a Todo</h2><p>Choose a todo to see its details.</p></div>';
  const value = drafts.get(todo.id) || todo;
  const list = board.lists.find(l => l.id === todo.list);
  const overdue = !todo.completed && value.due && value.due < day;
  return `<div class="pane-title">Todo</div><div class="list list-strong-ios list-outline-ios list-dividers-ios list-inset-ios title-field"><ul>
    <li class="item-content item-input"><div class="item-inner">
      <div class="item-input-wrap"><textarea data-field="title" aria-label="Title">${escapeText(value.title)}</textarea></div>
      <div class="field-error title-error" role="alert"></div>
    </div></li></ul></div>
    <div class="block-title notes-label">Notes</div>
    <div class="list list-strong-ios list-outline-ios list-dividers-ios list-inset-ios"><ul>
    <li class="item-content item-input"><div class="item-inner">
      <div class="item-input-wrap"><textarea data-field="notes" aria-label="Notes" placeholder="Add notes">${escapeText(value.notes)}</textarea></div>
      <div class="field-error notes-error" role="alert"></div>
    </div></li></ul></div>
    <div class="list list-strong-ios list-outline-ios list-dividers-ios list-inset-ios"><ul>
      <li><button class="item-link list-button ${overdue ? "color-red" : ""}" style="width:100%" data-action="due">
        Due <span style="float:right">${escapeText(labelFor(value.due))}</span></button></li>
      <li class="item-content"><div class="item-inner"><div class="item-title">Flagged</div>
        <label class="toggle"><input type="checkbox" data-field="flagged" aria-label="Flagged" ${value.flagged ? "checked" : ""}><span class="toggle-icon"></span></label>
      </div></li>
      <li class="item-content"><div class="item-inner"><div class="item-title">List</div><div class="item-after">${escapeText(list?.name)}</div></div></li>
    </ul></div>
    <div class="list list-strong-ios list-inset-ios"><ul>
      <li><button class="list-button color-red" style="width:100%" data-action="delete-todo">Delete Todo</button></li>
    </ul></div>`;
}
function render(forceDetail = false) {
  const title = scopeName();
  for (const el of all(".nav-scope, .current-list")) el.textContent = title;
  const lists = listsHTML();
  for (const el of all(".lists-surface")) el.innerHTML = lists;

  const compactDetail = small.matches && view.router.currentRoute?.route?.path === "/todo/:id/";
  for (const retry of all(".retry-banner")) {
    const showRetry = Boolean(failure && received && retry.classList.contains("detail-retry") === compactDetail);
    if (retry.hasChildNodes() === showRetry) continue;
    retry.innerHTML = showRetry ? '<span>Changes didn’t save.</span><button class="button" data-action="retry">Retry</button>' : "";
  }
  const todoRows = currentTodos();
  one(".todo-rows").innerHTML = !received
    ? `<div class="empty-todos">${failure ? '<h2>Todos Didn’t Load</h2><button class="button button-fill" data-action="retry">Try Again</button>' : '<div class="preloader" aria-label="Loading"></div>'}</div>`
    : todoRows.length ? `<div class="list list-dividers-ios"><ul>${todoRows.map(todoHTML).join("")}</ul></div>`
    : `<div class="empty-todos"><h2>${board.lists.length ? "No Todos" : "No Lists"}</h2><p>${
      !board.lists.length ? "Add a list to keep todos in." : scope === "completed" ? "Nothing has been completed yet." : "Type one below."
    }</p>${board.lists.length ? "" : '<button class="button button-outline" data-action="new-list">New List</button>'}</div>`;
  one(".list-actions").innerHTML = board.lists.length > 1 && board.lists.some(list => String(list.id) === scope)
    ? '<button class="link" aria-label="List actions" data-action="list-actions">•••</button>' : "";
  one("#composer-form").style.display = received && board.lists.length && scope !== "completed" ? "" : "none";
  const target = board.lists.find(l => String(l.id) === scope) || board.lists[0];
  composer.placeholder = target ? `New Todo in ${target.name}` : "New todo";
  addButton.disabled = !composer.value.trim();
  for (const el of all(".detail-surface")) {
    const active = el.contains(document.activeElement) && document.activeElement?.hasAttribute("data-field");
    if (forceDetail || !active) el.innerHTML = detailHTML(currentTodo());
  }
  renderUndo();
}
function selectScope(key) {
  scope = key;
  closeDetail();
  failure = "";
  render(true);
  if (view.router.currentRoute?.route?.path === "/lists/") view.router.back();
  panel.close();
}
function openTodo(id) {
  selected = id;
  if (small.matches) view.router.navigate(`/todo/${id}/`);
  render(true);
}
function newList() {
  let dialog;
  const suggested = colourNames[board.listsCreated % colourNames.length];
  const content = `<div class="list list-strong-ios"><ul>
      <li class="item-content item-input"><div class="item-inner"><div class="item-input-wrap">
        <input name="list-name" type="text" placeholder="Name" aria-label="List name"></div></div></li>
      <li class="item-content item-input"><div class="item-inner"><div class="item-input-wrap">
        <select name="list-colour" aria-label="Colour">${colourNames.map(colour => `<option value="${colour}" ${colour === suggested ? "selected" : ""}>${colour}</option>`).join("")}</select></div></div></li>
      </ul><div class="block-footer field-error" role="alert"></div></div>`;
  dialog = f7.dialog.create({
    title: "New List", content,
    buttons: [{ text: "Cancel" }, {
      text: "Add", bold: true, close: false,
      async onClick() {
        const field = dialog.el.querySelector('[name="list-name"]');
        const colour = dialog.el.querySelector('[name="list-colour"]').value;
        const error = dialog.el.querySelector(".field-error");
        const name = field.value.trim();
        if (!name) { field.focus(); return; }
        try {
          const result = await api("lists", "POST", { name, colour });
          dialog.close();
          scope = String(result.id);
          selected = null;
          panel.close();
          if (view.router.currentRoute?.route?.path === "/lists/") view.router.back();
          await load();
        } catch (e) { error.textContent = e.message; field.focus(); }
      },
    }],
  });
  dialog.open();
  const nameField = dialog.el.querySelector('[name="list-name"]');
  const submit = dialog.el.querySelector(".dialog-button:last-child");
  const syncSubmit = () => {
    const disabled = !nameField.value.trim();
    submit.disabled = disabled;
    submit.classList.toggle("disabled", disabled);
    submit.setAttribute("aria-disabled", String(disabled));
  };
  nameField.addEventListener("input", syncSubmit);
  syncSubmit();
}
function showDue() {
  const todo = currentTodo();
  if (!todo) return;
  dueDraft = (drafts.get(todo.id) || todo).due;
  calendar?.destroy();
  calendar = f7.calendar.create({
    containerEl: "#due-calendar", value: [dueDraft ? dateFor(dueDraft) : new Date()],
    on: { change(_, values) { if (values[0]) dueDraft = localDay(values[0]); } },
  });
  dueSheet.open();
}
function stage(key, value, source) {
  const todo = currentTodo();
  if (!todo) return;
  const updated = { ...(drafts.get(todo.id) || todo), [key]: value };
  drafts.set(todo.id, updated);
  const title = updated.title.trim();
  const titleError = !title ? "A todo needs a title." : length(title) > 500 ? "A title can have at most 500 characters." : "";
  const notesError = length(updated.notes) > 2000 ? "Notes can have at most 2,000 characters." : "";
  const parent = source?.closest(".detail-surface");
  if (parent?.querySelector(".title-error")) parent.querySelector(".title-error").textContent = titleError;
  if (parent?.querySelector(".notes-error")) parent.querySelector(".notes-error").textContent = notesError;
  clearTimeout(saveTimers.get(todo.id));
  const stamp = ++version;
  pending.set(todo.id, stamp);
  if (titleError || notesError) return;
  saveTimers.set(todo.id, setTimeout(() => save(todo.id, updated, stamp), key === "title" || key === "notes" ? 260 : 0));
}
function save(id, data, stamp) {
  saveQueue = saveQueue.then(async () => {
    if (pending.get(id) !== stamp) return;
    try {
      await api(`todos/${id}`, "PUT", { title: data.title, notes: data.notes, due: data.due, flagged: data.flagged });
      failure = "";
      if (pending.get(id) === stamp) {
        pending.delete(id);
        drafts.delete(id);
      }
      await load();
    } catch (e) {
      failure = e.message;
      render();
    }
  });
}
document.addEventListener("input", event => {
  if (event.target === composer) {
    addButton.disabled = !composer.value.trim();
    composerError.textContent = "";
  }
  if (["title", "notes"].includes(event.target.dataset.field)) stage(event.target.dataset.field, event.target.value, event.target);
});
document.addEventListener("change", event => {
  if (event.target.dataset.field === "flagged") stage("flagged", event.target.checked, event.target);
});
document.addEventListener("focusout", event => {
  if (event.target.dataset.field === "title" && !event.target.value.trim() && currentTodo()) {
    stage("title", currentTodo().title, event.target);
    event.target.value = currentTodo().title;
    const message = event.target.closest(".detail-surface").querySelector(".title-error");
    if (message) message.textContent = "A todo needs a title.";
  }
});
one("#composer-form").addEventListener("submit", async event => {
  event.preventDefault();
  const title = composer.value.trim();
  if (!title) return;
  if (length(title) > 500) { composerError.textContent = "A title can have at most 500 characters."; return; }
  const list = board.lists.find(l => String(l.id) === scope);
  addButton.disabled = true;
  await change("todos", "POST", {
    title, ...(list ? { list: list.id } : {}), due: scope === "today" || scope === "scheduled" ? localDay() : "", flagged: scope === "flagged",
  }, () => {
    if (composer.value.trim() === title) composer.value = "";
    composer.focus();
  });
  addButton.disabled = !composer.value.trim();
});
document.addEventListener("click", async event => {
  const button = event.target.closest("button");
  if (!button) return;
  const { scope: key, todo, toggle, action, days } = button.dataset;
  if (key) { selectScope(key); return; }
  if (todo) { openTodo(Number(todo)); return; }
  if (toggle) {
    const item = board.todos.find(t => t.id === Number(toggle));
    if (item) await change(`todos/${toggle}/${item.completed ? "restore" : "complete"}`, "POST");
    return;
  }
  if (days !== undefined) {
    dueDraft = dayOffset(Number(days));
    calendar.setValue([dateFor(dueDraft)]);
    return;
  }
  switch (action) {
    case "show-lists": if (small.matches) view.router.navigate("/lists/"); else panel.open(); break;
    case "new-list": newList(); break;
    case "list-actions": {
      const list = board.lists.find(item => String(item.id) === scope);
      if (list) f7.actions.create({ buttons: [[{
        text: "Delete List", color: "red",
        onClick: () => f7.dialog.confirm(`“${escapeText(list.name)}” and all of its todos will be deleted.`, "Delete List?", () => {
          change(`lists/${list.id}`, "DELETE", undefined, () => { scope = "all"; closeDetail(); });
        }),
      }], [{ text: "Cancel" }]] }).open();
      break;
    }
    case "retry": failure = ""; await load(); break;
    case "due": showDue(); break;
    case "clear-due": calendar?.setValue([]); dueDraft = ""; break;
    case "save-due": stage("due", dueDraft); dueSheet.close(); render(true); break;
    case "delete-todo": {
      const selectedTodo = currentTodo();
      if (selectedTodo) await change(`todos/${selectedTodo.id}`, "DELETE", undefined, result => {
        clearUndo();
        undo = { token: result.undo, list: selectedTodo.list, expires: Date.now() + 10000 };
        undoTimer = setTimeout(tickUndo, 10000);
        closeDetail();
      });
      break;
    }
    case "undo": if (undo) await change("todos/undo", "POST", { undo: undo.token }, clearUndo); break;
    case "dismiss-undo": clearUndo(); break;
  }
});
document.addEventListener("keydown", event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z" && undo && !event.target.matches("input, textarea")) {
    event.preventDefault();
    one('.undo [data-action="undo"]')?.click();
  }
});
f7.on("pageAfterIn", page => {
  if (page.name === "board" && small.matches) selected = null;
  render(true);
});
window.addEventListener("online", () => load());
document.addEventListener("visibilitychange", () => { if (!document.hidden) load(false); });
setInterval(() => { if (!document.hidden) load(false); }, 4000);
setInterval(() => {
  const date = localDay();
  if (day !== date) { day = date; render(); }
}, 1000);
load();
