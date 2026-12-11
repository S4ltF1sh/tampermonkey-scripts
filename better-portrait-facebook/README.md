# Better Portrait - Facebook

A Tampermonkey userscript that makes the Facebook feed use the available width. It is designed for a **portrait (vertical) monitor**, and the collapsible sidebar also works in landscape.

On a portrait screen, Facebook keeps the feed in a narrow column of about 680px. The right side of the page stays empty and the left sidebar takes up a large share of the width. This script stretches the feed to fill the empty space. It can also collapse the left sidebar into a narrow icon rail.

## Screenshots

| Before | After | After (sidebar collapsed) |
| :---: | :---: | :---: |
| <img src="screenshots/before.jpg" width="280"> | <img src="screenshots/after.jpg" width="280"> | <img src="screenshots/after-rail.jpg" width="280"> |

| Media viewer: before | After (comments hidden) | After (comments open) |
| :---: | :---: | :---: |
| <img src="screenshots/viewer-before.jpg" width="280"> | <img src="screenshots/viewer-hidden.jpg" width="280"> | <img src="screenshots/viewer-comments.jpg" width="280"> |

## Features

- **Wider feed.** The feed, the post composer, stories and the posts themselves stretch to fill the free space on the right.
- **Collapsible left sidebar.** The sidebar can be shrunk to a 64px icon rail. Labels are hidden and icons stay visible, so the feed gets even more room.
  - Toggle it with the round **«/»** button at the bottom left, or press **Alt+R**.
  - The state is remembered between visits.
  - It works in both portrait and landscape.
- **Right rail hidden in portrait.** On the home page in portrait, the right column (contacts, sponsored) is hidden so the feed can take its space.
- **Distraction-free media viewer.** When you open a photo or video full screen, the comments panel is hidden by default and the media uses the whole screen.
  - Show comments with the TikTok-style **Comments** button on the right edge of the media, or press **Alt+C**.
  - By default, comments open in a **floating card** over the media, like YouTube Shorts. The media keeps its size, and the card fades in at the bottom center.
  - **Drag the handle** on top of the card to resize it. Your height is remembered across viewers. Double-click the handle to go back to the default height.
  - Alternative layouts (`viewerLayout: 'auto'`): in portrait, comments slide up as a **bottom sheet** and the media shrinks to fit the space above it. The sheet's height is based on the first media's shape and then stays the same while you browse. In landscape, comments appear in a side panel.
  - Facebook's own comment scroll areas are flattened, so the card keeps the same height whatever the number of comments.
  - Each newly opened viewer starts with comments hidden, and Facebook's loading placeholder is hidden while the viewer opens.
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
| `viewerCommentsOpen` | `false` | Show the comments panel as soon as a media viewer opens. |
| `viewerLayout` | `'float'` | `'float'` shows comments in a floating card over the media. `'auto'` uses a bottom sheet in portrait and a side panel in landscape. Set `'bottom'` or `'side'` to always use one of those. |
| `viewerFloatWidth` | `0.8` | Width of the floating card, as a share of the screen width. |
| `viewerFloatHeight` | `0.65` | Default height of the floating card, as a share of the screen height. |
| `viewerSideWidth` | `420` | Width of the side panel, in px. |
| `viewerMinSheet` | `0.35` | The bottom sheet takes at least this share of the screen height. |
| `viewerMinMedia` | `0.3` | The media keeps at least this share of the screen height. |
| `viewerHotkey` | `'c'` | Alt + this key toggles comments in the viewer. Use `''` to disable the shortcut. |
| `debug` | `false` | Log what the script does to the browser console. |

## How it works

Facebook uses obfuscated, frequently changing class names, so the script does not depend on them. Instead it:

1. Finds the feed through its ARIA role (`[role="feed"]`) and walks up the DOM to the container it shares with the left navigation.
2. Measures each element on that path and its siblings. Elements with a fixed width or `max-width` get a `data-bp-fb` attribute.
3. Uses CSS to override the width of the marked elements. All rules depend on a class on `<html>`, so turning the script off restores Facebook's layout.
4. Finds the left sidebar (`[role="navigation"]` on the left edge, outside the header) and marks its column so it can be narrowed into a rail.

For the media viewer (`/photo`, `/photos/`, `/videos/`, `/watch/?v=`), the script finds the comments (`[role="complementary"]`) and the branch next to it that holds the photo or video. In floating mode it takes the comments out of the layout (`position: fixed`) as a card, so the media fills the viewer. In sheet or side mode it animates the comments column's `flex-basis` between 0 and its open size. During the animation it fires `resize` events on every frame, so Facebook re-measures its video player and the media rescales smoothly.

Facebook loads the feed progressively, so a `MutationObserver` re-applies the changes as new posts appear. It runs at most once every 400ms.

## Known limitations

- In rail mode, some footer text (privacy links) at the bottom of the sidebar may still be partly visible behind the toggle button.
- In rail mode the sidebar shows icons only. Hover tooltips are not added yet.
- When a media viewer opens, Facebook's loading placeholder (with a grey comments column) may still flash briefly.
- Facebook changes its layout often. If something looks off, set `debug: true` and check the console.

## Author

S4ltF1sh
