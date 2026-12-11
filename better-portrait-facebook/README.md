# Better Portrait - Facebook

A Tampermonkey userscript that makes the Facebook feed use the available width. It is designed for a **portrait (vertical) monitor**, and the collapsible sidebar also works in landscape.

On a portrait screen, Facebook keeps the feed in a narrow column of about 680px. The right side of the page stays empty and the left sidebar takes up a large share of the width. This script stretches the feed to fill the empty space. It can also collapse the left sidebar into a narrow icon rail.

## Screenshots

| Before | After | After (sidebar collapsed) |
| :---: | :---: | :---: |
| <img src="screenshots/before.jpg" width="280"> | <img src="screenshots/after.jpg" width="280"> | <img src="screenshots/after-rail.jpg" width="280"> |

## Features

- **Wider feed.** The feed, the post composer, stories and the posts themselves stretch to fill the free space on the right.
- **Collapsible left sidebar.** The sidebar can be shrunk to a 64px icon rail. Labels are hidden and icons stay visible, so the feed gets even more room.
  - Toggle it with the round **«/»** button at the bottom left, or press **Alt+R**.
  - The state is remembered between visits.
  - It works in both portrait and landscape.
- **Right rail hidden in portrait.** On the home page in portrait, the right column (contacts, sponsored) is hidden so the feed can take its space.
- **Sensible width in landscape.** When the sidebar is collapsed in landscape, the feed is limited to 1100px by default, so images don't become huge.

## Installation

1. Install the [Tampermonkey](https://www.tampermonkey.net/) browser extension.
2. Open the Tampermonkey dashboard and choose **Create a new script**.
3. Replace the template with the contents of [`better-portrait-facebook.user.js`](better-portrait-facebook.user.js) and save.
4. Reload Facebook.

## Configuration

Edit the `CFG` object at the top of the script:

| Option | Default | Description |
| --- | --- | --- |
| `onlyPortrait` | `true` | Widen the feed only in portrait. The feed is also widened whenever the sidebar is collapsed. Set to `false` to always widen. |
| `maxFeedWidth` | `0` | Maximum feed width in portrait, in px. `0` fills all available space. |
| `maxFeedWidthLandscape` | `1100` | Maximum feed width in landscape, in px. `0` fills all available space. |
| `hideRightRail` | `true` | Hide the right rail on the home page in portrait. |
| `railWidth` | `64` | Width of the collapsed sidebar, in px. |
| `railHotkey` | `'r'` | Alt + this key toggles the sidebar. Use `''` to disable the shortcut. |
| `debug` | `false` | Log what the script does to the browser console. |

## How it works

Facebook uses obfuscated, frequently changing class names, so the script does not depend on them. Instead it:

1. Finds the feed through its ARIA role (`[role="feed"]`) and walks up the DOM to the container it shares with the left navigation.
2. Measures each element on that path and its siblings. Elements with a fixed width or `max-width` get a `data-bp-fb` attribute.
3. Uses CSS to override the width of the marked elements. All rules depend on a class on `<html>`, so turning the script off restores Facebook's layout.
4. Finds the left sidebar (`[role="navigation"]` on the left edge, outside the header) and marks its column so it can be narrowed into a rail.

Facebook loads the feed progressively, so a `MutationObserver` re-applies the changes as new posts appear. It runs at most once every 400ms.

## Known limitations

- In rail mode, some footer text (privacy links) at the bottom of the sidebar may still be partly visible behind the toggle button.
- In rail mode the sidebar shows icons only. Hover tooltips are not added yet.
- Facebook changes its layout often. If something looks off, set `debug: true` and check the console.

## Author

S4ltF1sh
