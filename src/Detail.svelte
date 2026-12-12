<script>
  import { labelFor, validation } from './board.js';
  import { app, currentTodo, deleteTodo, draftOf, goBack, leaveTitle, listFor, retry, showDue, stage } from './todos.svelte.js';

  let todo = $derived(currentTodo());
  let data = $derived(todo && draftOf(todo));
  let errors = $derived(data ? validation(data) : { title: '', notes: '' });
  let overdue = $derived(!!todo && !todo.completed && !!data.due && data.due < app.day);
</script>

<aside class="ui-workspace-detail ui-workspace-pane" aria-label="Todo detail" data-testid="todos-detail"
  inert={(app.compact && app.pane !== 'detail') || (!app.wide && app.pane === 'lists')}>
  <header class="ui-title-bar ui-title-bar--centered">
    <ui-button class="ui-toolbar-icon ui-toolbar-icon--glass ui-workspace-detail-back" configuration="plain" image="chevron.backward"
      tint-color="label" aria-label="Back" data-testid="todos-detail-back" onprimaryActionTriggered={goBack}></ui-button>
    <h2 id="detail-title" class="ui-title-bar-title" tabindex="-1">Todo</h2>
  </header>
  {#if app.compact && app.pane === 'detail' && app.failure && app.received}
    <p class="ui-section-footer ui-section-footer--error retry" role="status">
      <span>Changes didn’t save.</span>
      <button class="ui-toolbar-back" type="button" onclick={retry}>Retry</button>
    </p>
  {/if}
  <div class="ui-workspace-scroll ui-detail-stack">
    {#if !todo}
      <ui-content-unavailable-view layout="compact" heading-level="2" image="checklist" text="Select a Todo"
        secondary-text="Choose a todo to see its details."></ui-content-unavailable-view>
    {:else}
      {#key todo.id}
        <section class="ui-section title-section" aria-label="Title">
          <ul class="ui-list ui-list--inset-grouped">
            <li class="ui-list-row">
              <ui-text-view class="field" font="headline" scroll-enabled="false" accessibility-label="Title" text={data.title}
                oninput={event => stage('title', event.currentTarget.text)}
                onfocusin={() => { app.titleBlank = false; }} onfocusout={event => leaveTitle(event.currentTarget.text)}></ui-text-view>
            </li>
          </ul>
          {#if errors.title || app.titleBlank}
            <p class="ui-section-footer ui-section-footer--error" role="alert">{errors.title || 'A todo needs a title.'}</p>
          {/if}
        </section>
        <section class="ui-section notes-section" aria-labelledby="notes-title">
          <h3 id="notes-title" class="ui-section-header ui-list-secondary">Notes</h3>
          <ul class="ui-list ui-list--inset-grouped">
            <li class="ui-list-row">
              <ui-text-view class="field notes" scroll-enabled="false" accessibility-label="Notes" text={data.notes}
                oninput={event => stage('notes', event.currentTarget.text)}></ui-text-view>
            </li>
          </ul>
          {#if errors.notes}<p class="ui-section-footer ui-section-footer--error" role="alert">{errors.notes}</p>{/if}
        </section>
        <section class="ui-section" aria-label="Due, flag and list">
          <ul class="ui-list ui-list--inset-grouped">
            <li class="due">
              <button class="ui-list-row" type="button" aria-label={'Due, ' + (overdue ? 'overdue ' : '') + labelFor(data.due)}
                data-testid="todos-edit-due" onclick={showDue}>
                <span class="ui-list-content">Due</span>
                {#if overdue}
                  <span class="ui-list-state" data-tone="red">{labelFor(data.due)}</span>
                {:else}
                  <span class="ui-list-secondary">{labelFor(data.due)}</span>
                {/if}
              </button>
            </li>
            <li class="ui-list-row">
              <span class="ui-list-content">Flagged</span>
              <ui-switch isOn={!!data.flagged} aria-label="Flagged" onvalueChanged={event => stage('flagged', event.detail.isOn)}></ui-switch>
            </li>
            <li class="ui-list-row">
              <span class="ui-list-content">List</span>
              <span class="ui-list-secondary">{listFor(data.list)?.name ?? ''}</span>
            </li>
          </ul>
        </section>
        <section class="ui-section" aria-label="Delete">
          <ul class="ui-list ui-list--inset-grouped">
            <li>
              <button class="ui-list-row" type="button" disabled={app.deleting} onclick={deleteTodo}>
                <span class="ui-list-state" data-tone="red">Delete Todo</span>
              </button>
            </li>
          </ul>
        </section>
      {/key}
    {/if}
  </div>
</aside>
