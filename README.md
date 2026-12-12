# Todos for NeoCloud

Todos keeps tasks in smart lists and lists of your own. The app runs in NeoCloud with its own Postgres schema and shares three scoped operations with the Agents app.

The window uses the Fleet components from `uikit-lit`. On a large iPad, Lists, the current list and the selected todo sit side by side. Smaller windows keep the same board and selections as panes move into the navigation stack. [Requirements vault](requirements/index.md) · [SwiftUI design](requirements/designs/003-todos-os27.md) · [Web implementation and verification](requirements/designs/005-uikit-lit.md)

In the NeoCloud catalog select GitHub, use `flying-dice/neocloud-todos` and select assets matching `todos-*.tar.gz`. Accept the capabilities declared in the manifest. GitHub Actions builds and publishes the archive for a version tag. The `v0.0.0-template.1` prerelease is the original template verification.

<p>
  <img src="requirements/designs/images/todos-fleet-ipad-13-light.png" width="40%" alt="Todos on a large iPad in light mode with Lists, Today and Details open">
  <img src="requirements/designs/images/todos-fleet-ipad-11-dark.png" width="38%" alt="Todos on an 11-inch iPad in dark mode with Today and Details open">
</p>

The window is a Svelte app on the shared Fleet UI Kit. Build it into `app/public` with `npm ci --ignore-scripts` followed by `npm run build` before testing or packaging; the release carries the built assets. The [browser checks](tests/browser/README.md) cover navigation and editing in Chromium and WebKit.

```sh
npm ci --ignore-scripts && npm run build
python3 -I scripts/check_links.py requirements
python3 -m unittest discover -s tests
python3 scripts/package_release.py v0.0.0-dev dist
python3 scripts/check_todos.py http://127.0.0.1:8080
```

Capture the original SwiftUI baseline with `scripts/capture.sh <iphone-udid> <ipad-11-udid> <ipad-13-udid>` on Xcode with booted OS 27 simulators.
