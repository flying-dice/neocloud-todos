<script>
  import { listTint, smart } from './board.js';
  import { app, goBack, newList, rows, selectScope } from './todos.svelte.js';

</script>

<nav id="todos-lists" class="ui-workspace-primary ui-workspace-pane ui-workspace-pane--plain" aria-labelledby="lists-title" data-testid="todos-library"
  inert={!app.wide && app.pane !== 'lists'}>
  <header class="ui-title-bar" class:ui-title-bar--centered={!app.compact}>
    <ui-button class="ui-toolbar-icon ui-toolbar-icon--glass ui-workspace-primary-back ui-workspace-compact-toggle" configuration="plain"
      image="chevron.backward" tint-color="label" aria-label="Back" data-testid="todos-library-back" onprimaryActionTriggered={goBack}></ui-button>
    <h2 id="lists-title" class="ui-title-bar-title" tabindex="-1">Lists</h2>
  </header>
  <div class="ui-workspace-scroll lists">
    <ul class="ui-list smart-lists">
      {#each smart as view (view.key)}
        {@const count = rows(view.key).length}
        <li>
          <button class="ui-list-row ui-list-row--card smart" type="button" aria-current={app.scope === view.key} aria-label={view.name}
            aria-describedby={'count-' + view.key} data-scope={view.key} onclick={() => selectScope(view.key)}>
            <ui-image-view image={view.symbol} point-size="17" tint-color={view.tint} aria-hidden="true"></ui-image-view>
            <ui-label class="count" font="headline" id={'count-' + view.key}>{count}</ui-label>
            <ui-label class="ui-list-title" font="subheadline.emphasized">{view.name}</ui-label>
          </button>
        </li>
      {/each}
    </ul>
    <section class="ui-section" aria-labelledby="my-lists-title">
      <h3 id="my-lists-title" class="ui-section-header">My Lists</h3>
      <ul class="ui-list ui-list--spaced">
        {#each app.board.lists as list (list.id)}
          {@const key = String(list.id)}
          <li>
            <button class="ui-list-row ui-list-row--sidebar" type="button" aria-current={app.scope === key} aria-label={list.name}
              aria-describedby={'count-' + key} data-scope={key} onclick={() => selectScope(key)}>
              <span class="ui-list-media"><ui-image-view image="list.bullet" point-size="15" tint-color={listTint(list.colour)} aria-hidden="true"></ui-image-view></span>
              <span class="ui-list-title">{list.name}</span>
              <span class="ui-list-secondary" id={'count-' + key}>{rows(key).length}</span>
            </button>
          </li>
        {/each}
      </ul>
    </section>
  </div>
  <footer class="ui-workspace-pane-foot">
    <button class="ui-toolbar-back ui-toolbar-back--footnote" type="button" onclick={newList}>
      <ui-image-view image="plus.circle" point-size="15" tint-color="currentColor" aria-hidden="true"></ui-image-view>
      <span>New List</span>
    </button>
  </footer>
</nav>
