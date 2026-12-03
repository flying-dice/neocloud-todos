# Todos for NeoCloud

Todos is an independent NeoCloud app for keeping track of tasks in smart lists and lists of your own. Start in the [product requirements vault](requirements/index.md) and read the [OS 27 design](requirements/designs/003-todos-os27.md).

The GitHub release marked `v0.0.0-template.1` verifies that the generated repository can publish a NeoCloud archive and that NeoCloud can install it. It serves the template health endpoint. The product port is in its requirements and SwiftUI phase.

Run the repository checks from the root.

```sh
python3 -I scripts/check_links.py requirements
python3 -m unittest discover -s tests
python3 scripts/package_release.py v0.0.0-dev dist
```
