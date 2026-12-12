<script>
  import { isSmart, labelFor } from './board.js';
  import {
    addTodo, app, canCompose, canDeleteList, clearUndo, listActions, listFor, load, newList, openTodo, retry, rows, showLists,
    title, toggle, undoDelete,
  } from './todos.svelte.js';

  let todos = $derived(rows());
  let showList = $derived(isSmart(app.scope));

  function label(todo, list, overdue, due) {
    return [todo.title, showList && list?.name, overdue && 'Overdue', due, todo.flagged && 'flagged', todo.completed && 'completed']
      .filter(Boolean).join(', ');
  }
</script>

<section class="ui-workspace-list ui-workspace-pane ui-workspace-pane--plain" aria-labelledby="board-title" data-testid="todos-list"
  inert={app.compact ? app.pane !== 'board' : !app.wide && app.pane === 'lists'}>
  <header class="ui-title-bar">
    <ui-button id="lists-control" class="ui-toolbar-icon ui-toolbar-icon--glass ui-workspace-toggle" configuration="plain"
      image={app.compact ? 'chevron.backward' : 'sidebar.left'} tint-color={app.compact ? 'label' : null} aria-label="Lists" aria-controls="todos-lists"
      aria-expanded={app.pane === 'lists'} data-testid="todos-show-lists" onprimaryActionTriggered={showLists}></ui-button>
    {#if canDeleteList()}
      <div class="ui-title-bar-actions">
        <ui-button class="ui-toolbar-icon ui-toolbar-icon--glass" configuration="plain" image="ellipsis" aria-label="List actions"
          aria-haspopup="dialog" data-testid="todos-list-actions" onprimaryActionTriggered={listActions}></ui-button>
      </div>
    {/if}
  </header>
  <header class="ui-title-bar large-title">
    <h1 id="board-title" class="ui-title-bar-title" tabindex="-1">{title()}</h1>
  </header>
  {#if app.failure && app.received}
    <p class="ui-section-footer ui-section-footer--error retry" role="status">
      <span>Changes didn’t save.</span>
      <button class="ui-toolbar-back" type="button" onclick={retry}>Retry</button>
    </p>
  {/if}
  <div class="ui-workspace-scroll">
    {#if !app.received}
      {#if app.failure}
        <ui-content-unavailable-view layout="compact" heading-level="2" image="exclamationmark.triangle" text="Todos Didn’t Load"
          secondary-text="The board couldn’t be reached." role="alert">
          <ui-button configuration="filled" title="Try Again" onprimaryActionTriggered={() => load()}></ui-button>
        </ui-content-unavailable-view>
      {:else}
        <ui-content-unavailable-view layout="compact" configuration="loading" text="Loading" role="status"></ui-content-unavailable-view>
      {/if}
    {:else if todos.length}
      <ul class="ui-list ui-list--grouped-media ui-list--separator-above todos" class:ui-list--separator-below={app.compact}
        aria-labelledby="board-title">
        {#each todos as todo (todo.id)}
          {@const list = listFor(todo.list)}
          {@const overdue = !todo.completed && !!todo.due && todo.due < app.day}
          {@const due = todo.due ? labelFor(todo.due) : ''}
          <li class="ui-list-task" data-testid={'todos-row-' + todo.id}>
            <button class="ui-list-task-check" type="button" role="checkbox" aria-checked={!!todo.completed}
              aria-label={(todo.completed ? 'Restore ' : 'Complete ') + todo.title} disabled={!!app.toggling[todo.id]}
              data-testid={'todos-completion-' + todo.id} onclick={() => toggle(todo)}>
              <ui-image-view image={todo.completed ? 'checkmark.circle.fill' : 'circle'} point-size="22" tint-color="tint"
                aria-hidden="true" data-testid={'todos-completion-mark-' + todo.id}></ui-image-view>
            </button>
            <button id={'todos-open-' + todo.id} class="ui-list-row" type="button" aria-current={app.selected === todo.id}
              aria-label={label(todo, list, overdue, due)} data-testid={'todos-open-' + todo.id} onclick={() => openTodo(todo.id)}>
              <span class="ui-list-content">
                <span class="ui-list-title" class:ui-list-secondary={!!todo.completed}>{todo.title}</span>
                {#if showList && list}<span class="ui-list-footnote ui-list-secondary"><span>{list.name}</span></span>{/if}
                {#if due}
                  {#if overdue}
                    <span class="ui-list-footnote ui-list-state" data-tone="red">
                      <ui-image-view image="clock.badge.exclamationmark" point-size="22" tint-color="currentColor" aria-hidden="true"></ui-image-view>
                      <span>{due}</span>
                    </span>
                  {:else}
                    <span class="ui-list-footnote ui-list-secondary">
                      <ui-image-view image="calendar" point-size="17" tint-color="currentColor" aria-hidden="true"></ui-image-view>
                      <span>{due}</span>
                    </span>
                  {/if}
                {/if}
              </span>
              {#if todo.flagged}
                <span class="flag"><ui-image-view image="flag.fill" point-size="17" tint-color="systemOrange" aria-hidden="true"></ui-image-view></span>
              {/if}
            </button>
          </li>
        {/each}
      </ul>
    {:else if !app.board.lists.length}
      <ui-content-unavailable-view layout="compact" heading-level="2" image="list.bullet" text="No Lists" secondary-text="Add a list to keep todos in.">
        <ui-button configuration="filled" title="New List" onprimaryActionTriggered={newList}></ui-button>
      </ui-content-unavailable-view>
    {:else}
      <ui-content-unavailable-view layout="compact" heading-level="2" image="checkmark.square" text="No Todos"
        secondary-text={app.scope === 'completed' ? 'Nothing has been completed yet.' : 'Type one below.'}></ui-content-unavailable-view>
    {/if}
  </div>
  {#if app.undo || canCompose()}
    <footer class="ui-workspace-pane-foot composer">
      <div id="undo" class="undo" role="status">
        {#if app.undo}
          <span class="ui-list-content">Todo deleted</span>
          <button class="ui-toolbar-back" type="button" onclick={undoDelete}>Undo Delete</button>
          <ui-button class="ui-toolbar-icon" configuration="plain" image="xmark" aria-label="Dismiss" onprimaryActionTriggered={clearUndo}></ui-button>
        {/if}
      </div>
      {#if canCompose()}
        <div class="capture">
          <ui-text-field id="composer" border-style="roundedRect" placeholder="New todo" accessibility-label="New todo"
            text={app.composer} oneditingChanged={event => { app.composer = event.detail.text; app.composerError = ''; }}
            onprimaryActionTriggered={addTodo}></ui-text-field>
          <ui-button class="ui-toolbar-icon" configuration="plain" image="arrow.up.circle.fill" symbol-point-size="22" aria-label="Add todo" data-testid="todos-add"
            disabled={app.capturing || !app.composer.trim()} onprimaryActionTriggered={addTodo}></ui-button>
        </div>
        {#if app.composerError}<p class="ui-section-footer ui-section-footer--error" role="alert">{app.composerError}</p>{/if}
      {/if}
    </footer>
  {/if}
</section>
