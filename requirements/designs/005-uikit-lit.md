# Todos with the Fleet UIKit components

The [reviewed iPadOS design](003-todos-os27.md) defines navigation, content order and editing. Use the [Fleet revision of uikit-lit](https://github.com/flying-dice/uikit-lit/tree/fb475453755186d3ae917ace2cc5d27433f2efb0) for typography, icons, controls and light and dark surfaces. The app opens on Today using the person's board. The SwiftUI fixtures provide repeatable comparison data for tests.

## Acceptance

- At 1032 × 1376 CSS pixels, show Lists, the selected list's todos, and detail side by side. At 834 × 1210, show todos and detail with a Lists action. Below 700 pixels, navigate between full-width panes with Back. Keep the current list, selected item and typed draft across layout changes.
- Match the prototype's pane order, row hierarchy, bottom composer and grouped detail fields in both appearances. Keep the light and dark controls legible, give completion a separate 44-pixel target, and preserve keyboard access, focus return and announcements.
- Exercise capture, editing, completion and restoration, deletion and Undo, list management, Retry and board refresh against the existing API. The packaged app loads its UI assets from its own mount, including in a clean browser without a CDN.
- Install the archive on the qualified NeoCloud runtime using only the manifest's declared modules. The service uses `@neoc/unicode` to enforce the existing grapheme limits.

## Verification

The previews below show the packaged app running on NeoCloud with PostgreSQL and the sample board from the SwiftUI design. The browser loaded the app, icons and fonts from the Todos mount.

| View | SwiftUI design | Running Todos app |
| --- | --- | --- |
| 13-inch iPad, light | [Design](images/todos-os27-ipad-13-detail-light.png) | [Three panes](images/todos-fleet-ipad-13-light.png) |
| 13-inch iPad, dark | [Design](images/todos-os27-ipad-13-detail-dark.png) | [Three panes](images/todos-fleet-ipad-13-dark.png) |
| 11-inch iPad, dark | [Design](images/todos-os27-ipad-11-detail-dark.png) | [List and detail](images/todos-fleet-ipad-11-dark.png) |
| Phone, light | [Design](images/todos-os27-iphone-inbox-light.png) | [Single pane](images/todos-fleet-iphone-light.png) |

The [browser acceptance suite](../../tests/browser/README.md) exercises touch and keyboard input, pane changes, draft recovery, smart lists and board refresh. On a real node, the [API checks](../../scripts/check_todos.py) passed for calendar days, list validation, edits, completion, restoration, Undo and list deletion. A todo created through the browser survived reload, and completing it through the API closed its open editor on refresh.

In the pinned kit, use the calendar arrows to change months and select a day. The calendar header advertises a year picker that currently has no action. Its month arrows measured 43 × 38 CSS pixels in the phone viewport. Physical iPad and VoiceOver verification remain open.
