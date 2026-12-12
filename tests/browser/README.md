# Todos browser acceptance

Run the production assets in a clean browser context. Build them first with `npm run build`, which writes `app/public`. The suite serves the app at
`/apps/todos/` and exercises it through browser controls. Each test gets its own
HTTP board fixture. The sample lists and todos match
[the SwiftUI prototype](../../requirements/prototype/TodosOS27.swift) on 3 December 2026.
The suite checks local asset loading, adaptive navigation, completion target size,
keyboard editing, list management, failed saves and recovery after reconnect.

```sh
python -m pip install playwright==1.58.0
python -m playwright install chromium
python tests/browser/check_todos.py
```

Use Python 3.11 or later. On a fresh Linux runner, use
`python -m playwright install --with-deps chromium` for system dependencies.
Use `--public-dir PATH` to exercise another assembled public directory or
`--browser-executable PATH` to run an installed Chromium browser.
For WebKit, run `python -m playwright install webkit` and
`python tests/browser/check_todos.py --browser webkit --touch`.
The touch option enables touch capabilities in the emulated viewport. Keyboard
interaction checks continue to use a hardware-keyboard equivalent.

Generate same-size light and dark PNGs for the two iPad viewports, compact phone,
minimum frame and below-minimum frame with
`python tests/browser/check_todos.py --screenshots dist/browser`.
The suite also captures the retained draft after a failed save. Compare these
with [the SwiftUI device renders](../../requirements/designs/003-todos-os27.md).
Browser screenshot coordinates use CSS pixels at device scale 1.

The fixture controls board responses, local dates and reconnects so runs can be
repeated on any day. Exercise persistence and permissions on a dedicated
NeoCloud node with [the real API checks](../../scripts/check_todos.py).
