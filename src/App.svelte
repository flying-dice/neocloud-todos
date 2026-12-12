<script>
  import { onMount } from 'svelte';
  import { app, goBack, start } from './todos.svelte.js';
  import Lists from './Lists.svelte';
  import Board from './Board.svelte';
  import Detail from './Detail.svelte';
  import Sheets from './Sheets.svelte';

  onMount(start);
</script>

<ui-window draws-system-chrome="false" tint-color="light-dark(#005db5, #70b6ff)">
  <main id="todos-workspace" class="ui-workspace" class:show-primary={app.pane === 'lists'} class:show-detail={app.pane === 'detail'}
    data-pane={app.pane} data-testid="todos-workspace">
    <Lists />
    <Board />
    <Detail />
    <button class="ui-workspace-scrim" type="button" tabindex="-1" aria-label="Close lists" data-testid="todos-lists-scrim" onclick={goBack}></button>
    <p class="ui-visually-hidden" role="status" id="announcement">{app.announcement}</p>
  </main>
  <Sheets />
</ui-window>
