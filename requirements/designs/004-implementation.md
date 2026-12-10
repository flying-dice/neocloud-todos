---
type: design
---

# Previous Framework7 implementation verification

The [reviewed SwiftUI baseline](003-todos-os27.md) defines the layout of Lists, Todos and Todo. This record describes the Framework7 web app shipped in v0.1.1. The [Fleet implementation](005-uikit-lit.md) carries the same product workflows forward.

- [Framework7 View and router](https://framework7.io/docs/view) deliver compact navigation. The medium layout opens Lists in a [Framework7 panel](https://framework7.io/docs/panel).
- [Framework7 List View](https://framework7.io/docs/list-view) and [Form Inputs](https://framework7.io/docs/inputs) provide browse, capture and editing.
- The day picker uses a [Framework7 Calendar](https://framework7.io/docs/calendar) in a [sheet](https://framework7.io/docs/sheet-modal). List creation and delete confirmation use [dialogs](https://framework7.io/docs/dialog).
- An app-owned Postgres schema persists list order, completion order and calendar days. The `agents` app may import exactly the three Todos IPC exports. Browser routes are accessed through the local operator’s instance. The browser refetches every four seconds while visible and immediately on reconnect.
- Todo deletion hides the item immediately. The browser shows Undo for at least ten seconds, including when the pointer or focus stays over the action. The server permits the opaque undo token to restore the item for up to one day, until its list is deleted, or until it has already been used.

## Visual comparison

| Viewport | SwiftUI | Framework7 | PNG difference |
| --- | --- | --- | --- |
| iPhone 402 × 874 | [Today](images/todos-os27-iphone-inbox-light.png) | [Today](images/todos-web-iphone.png) | [Diff](images/todos-diff-iphone.png) |
| iPad 1032 × 1376 | [Today with detail](images/todos-os27-ipad-13-detail-light.png) | [Today with detail](images/todos-web-ipad.png) | [Diff](images/todos-diff-ipad.png) |

The comparisons use the same todo titles, lists, selections and appearance. The OS status bar, browser navigation treatment and typography differ. The Framework7 iOS theme presents the form as grouped lists and the composer names its target list. The displayed matching states cover the representative light appearance. Full VoiceOver and hardware keyboard verification remain open.

## Functional checks

`python3 scripts/check_todos.py <node-url>` checks JSON validation, list and task changes, calendar days, idempotent completion, restoration and Undo. It creates a blank Personal list when no lists exist because the product keeps the last remaining list. Run it against a dedicated verification node or a fresh install.

The iPhone browser check exercised list creation, capture, autosave, date selection, completion, deletion and Undo. A separate scratch application verified the authorized list, add and complete IPC exports and repeat completion. A compact browser regression check forced a save error, verified the draft survived Retry, and checked that external completion closed the detail.
