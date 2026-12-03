# Todos for NeoCloud

Todos keeps tasks in smart lists and lists of your own. The app runs in NeoCloud with its own Postgres schema and shares three scoped operations with the Agents app.

Start with the [requirements vault](requirements/index.md), [approved SwiftUI design](requirements/designs/003-todos-os27.md) and [implementation verification](requirements/designs/004-implementation.md).

In the NeoCloud catalog select GitHub, use `flying-dice/neocloud-todos` and select assets matching `todos-*.tar.gz`. Accept the capabilities declared in the manifest. GitHub Actions builds and publishes the archive for a version tag. The `v0.0.0-template.1` prerelease is the original template verification.

```sh
python3 -I scripts/check_links.py requirements
python3 -m unittest discover -s tests
python3 scripts/package_release.py v0.0.0-dev dist
python3 scripts/check_todos.py http://127.0.0.1:8080
```

Capture the original SwiftUI baseline with `scripts/capture.sh <iphone-udid> <ipad-11-udid> <ipad-13-udid>` on Xcode with booted OS 27 simulators.
