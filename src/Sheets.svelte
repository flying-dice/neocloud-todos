<script>
  import { UIMenu, UIMenuAction } from '../node_modules/uikit-lit/dist/foundation/menu.js';
  import { colourNames, colourTitle, dateFor, labelFor, listTint, localDay } from './board.js';
  import { addList, app, closeSheet, confirmDeleteList, deleteList, pickDue, saveDue } from './todos.svelte.js';

  let dialogs = $state({});
  let sheet = $derived(app.sheet);

  // Native modal dialogs keep platform focus, Escape and modal accessibility (fleet-dialog).
  $effect(() => {
    for (const [kind, dialog] of Object.entries(dialogs)) {
      if (!dialog) continue;
      if (sheet?.kind === kind && !dialog.open) {
        dialog.showModal();
        if (kind === 'new-list') document.getElementById('list-name')?.focus();
      }
      if (sheet?.kind !== kind && dialog.open) dialog.close();
    }
  });

  const cancelled = event => { event.preventDefault(); closeSheet(); };
  const colourMenu = current => new UIMenu({
    options: ['singleSelection'],
    children: colourNames.map(colour => new UIMenuAction({
      title: colourTitle(colour), image: 'circle.fill', state: colour === current ? 'on' : 'off',
      handler: () => { if (app.sheet?.kind === 'new-list') app.sheet.colour = colour; },
    })),
  });
</script>

<dialog bind:this={dialogs.due} class="ui-sheet due-sheet" aria-labelledby="due-title" data-testid="todos-due-sheet" oncancel={cancelled}>
  {#if sheet?.kind === 'due'}
    <h2 id="due-title">Due Day</h2>
    <div class="ui-action-bar">
      <button class="ui-action-button" type="button" onclick={() => pickDue(0)}>Today</button>
      <button class="ui-action-button" type="button" onclick={() => pickDue(1)}>Tomorrow</button>
      <button class="ui-action-button" type="button" onclick={() => pickDue(7)}>Next Week</button>
    </div>
    <ui-date-picker aria-label="Due day" preferred-date-picker-style="inline" touch-targets data-testid="todos-due-calendar"
      date={sheet.due ? dateFor(sheet.due) : new Date()}
      onvalueChanged={event => { if (app.sheet?.kind === 'due') app.sheet.due = localDay(event.detail.date); }}></ui-date-picker>
    <p class="ui-section-footer" aria-live="polite">Due: {labelFor(sheet.due)}</p>
    <div class="ui-sheet-actions">
      <button class="ui-action-button ui-action-button--danger leading" type="button" disabled={!sheet.due} onclick={() => pickDue(null)}>Clear Date</button>
      <button class="ui-action-button" type="button" onclick={closeSheet}>Cancel</button>
      <button class="ui-action-button ui-action-button--prominent" type="button" onclick={saveDue}>Save</button>
    </div>
  {/if}
</dialog>

<dialog bind:this={dialogs['new-list']} class="ui-sheet ui-sheet--form" aria-labelledby="new-list-title" data-testid="todos-new-list-sheet"
  oncancel={cancelled}>
  {#if sheet?.kind === 'new-list'}
    <form class="ui-sheet-form" novalidate onsubmit={event => { event.preventDefault(); void addList(); }}>
      <h2 id="new-list-title">New List</h2>
      <section class="ui-section">
        <label class="ui-section">
          <span class="ui-section-header">Name</span>
          <input id="list-name" name="list-name" type="text" autocomplete="off" placeholder="List name" aria-label="List name"
            aria-invalid={!!sheet.error} aria-describedby="list-error" value={sheet.name} disabled={sheet.busy}
            oninput={event => { sheet.name = event.currentTarget.value; sheet.error = ''; }}>
        </label>
        <ul class="ui-list ui-list--inset-grouped">
          <li class="ui-list-row">
            <span class="ui-list-content">Colour</span>
            <ui-button configuration="plain" image="circle.fill" title={colourTitle(sheet.colour)} aria-label={'Colour, ' + colourTitle(sheet.colour)}
              tint-color={listTint(sheet.colour)} shows-menu-as-primary-action menu={colourMenu(sheet.colour)}
              data-testid="todos-list-colour"></ui-button>
          </li>
        </ul>
        {#if sheet.error}<p id="list-error" class="ui-section-footer ui-section-footer--error" role="alert">{sheet.error}</p>{/if}
      </section>
      <div class="ui-sheet-actions">
        <button class="ui-action-button" type="button" onclick={closeSheet}>Cancel</button>
        <button class="ui-action-button ui-action-button--prominent" type="submit" disabled={!sheet.name.trim() || sheet.busy}>Add</button>
      </div>
    </form>
  {/if}
</dialog>

<dialog bind:this={dialogs['list-actions']} class="ui-sheet" aria-labelledby="list-actions-title" data-testid="todos-list-actions-sheet"
  oncancel={cancelled}>
  {#if sheet?.kind === 'list-actions'}
    <h2 id="list-actions-title">{sheet.list.name}</h2>
    <div class="ui-sheet-choices">
      <button class="ui-sheet-option danger" type="button" onclick={confirmDeleteList}>Delete List</button>
      <button class="ui-sheet-option" type="button" onclick={closeSheet}>Cancel</button>
    </div>
  {/if}
</dialog>

<dialog bind:this={dialogs['delete-list']} class="ui-sheet" role="alertdialog" aria-labelledby="delete-list-title"
  aria-describedby="delete-list-message" data-testid="todos-delete-list-sheet" oncancel={cancelled}>
  {#if sheet?.kind === 'delete-list'}
    <h2 id="delete-list-title">Delete List?</h2>
    <p id="delete-list-message" class="ui-section-footer">“{sheet.list.name}” and all of its todos will be deleted.</p>
    <div class="ui-sheet-actions">
      <button id="delete-list-cancel" class="ui-action-button" type="button" onclick={closeSheet}>Cancel</button>
      <button class="ui-action-button ui-action-button--danger" type="button" onclick={deleteList}>Delete</button>
    </div>
  {/if}
</dialog>
