# Osekai Hunt by pqnvzx

A small medal tracker for tosu using the public Osekai profile API.

## Setup

Put this folder directly under tosu/static. Set your numeric **osu! user ID** in tosu settings. Use the URL shown in the dashboard as your OBS Browser Source. 

Recommended sources: Classic 364×500, Compact 324×500, Horizontal 444×360. The card includes a 12 px safe margin and fits its source automatically.

## Navigation

In OBS Interact, the button is labelled **Copy maps**: click it and paste the copied link into your browser. OBS Browser Source blocks popup windows, so it cannot open the site directly. If clipboard access fails, the selected URL appears for Ctrl+C. In a regular browser, **Maps ↗** opens Osekai in a new tab.

Use Maps ↗ on hover to open the current medal’s Osekai Beatmaps section. Use the arrows shown on hover, or Ctrl+Alt+N / Ctrl+Alt+P while the widget has keyboard focus. In OBS, open Interact. Shortcuts are not global. Earned medals are skipped in both directions. Set Selected medal ID to 0 for the first unearned medal.

The number beside the title is its position in the selected Osekai list, including earned medals. Remaining medals are counted separately in the footer.

Short displays all requirements in a compact paragraph, including restrictions such as NF is not allowed. Full preserves paragraph breaks. No conditions or notes are discarded. The API refreshes once per minute and can be subject to upstream caching; old data expires after 15 minutes without a successful refresh.

## Implementation

- app.js: UI, API polling, navigation and stale/error states.
- medals.js: profile validation, sorting, filters and target selection.
- tosu.js: one commands-only WebSocket for settings and HTTP writes to tosu settings.
- style.css: local styling with system fonts.
- Medal images: loaded directly from Osekai using the API Link field. Only the current image is requested; unavailable images show a placeholder. No image collection is bundled.

No game-state WebSocket is opened. No server, extra port, external script dependency, cookie access or executable helper is used. Public profile IDs do not verify account ownership.

[Project and full guide](https://github.com/pqnvzx/osekai-medal-hunt)

Source code is MIT licensed. Medal artwork and external data belong to their respective owners. AI tools assisted with language explanations, implementation, testing and documentation due to unexperience. I have directed requirements/design and tested the overlay in use.
