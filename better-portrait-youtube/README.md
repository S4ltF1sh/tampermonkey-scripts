# Better Portrait - YouTube

A Tampermonkey userscript that makes YouTube live streams usable on a **portrait (vertical) monitor**.

By default, YouTube puts live chat in a narrow column to the right of the player. On a portrait screen, that column takes width away from the video and leaves the area under the player half empty. This script moves the chat **below the video**, into the space normally used by recommended videos, and lets the player use the full width.

## Screenshots

| Before | After (chat open) | After (chat collapsed) |
| :---: | :---: | :---: |
| <img src="screenshots/before.jpg" width="280"> | <img src="screenshots/after-chat-open.jpg" width="280"> | <img src="screenshots/after-chat-collapsed.jpg" width="280"> |

## Features

- **Chat below the video.** The live chat panel is placed under the video details, at full width. While the chat is open, recommended videos are hidden.
- **Collapsible.** Click the **Live chat** bar to collapse the chat and show recommended videos again. Your choice is remembered across videos and sessions.
- **Full-width theater mode.** The right-hand chat column is removed, so theater mode uses the whole screen width.
- **Auto height.** The chat fills the rest of the screen below the video, with a minimum of 420px.
- **Works with replays.** The script reuses YouTube's own chat frame, so chat replay on past streams stays in sync with the video.
- **Portrait only.** The script turns on only when the browser window is taller than it is wide. If you resize the window to landscape, the chat goes back to YouTube's normal layout.

## Installation

1. Install the [Tampermonkey](https://www.tampermonkey.net/) browser extension.
2. Open the Tampermonkey dashboard and choose **Create a new script**.
3. Replace the template with the contents of [`better-portrait-youtube.user.js`](better-portrait-youtube.user.js) and save.
4. Open a live stream or a stream replay on YouTube in a portrait window.

## Configuration

Edit the `CFG` object at the top of the script:


| Option          | Default | Description                                                                                                         |
| ----------------- | --------- | --------------------------------------------------------------------------------------------------------------------- |
| `onlyPortrait`  | `true`  | Only active when the window is portrait. Set to `false` to always use the layout.                                   |
| `autoTheater`   | `false` | Switch to theater mode automatically when a video has live chat.                                                    |
| `minChatHeight` | `420`   | Minimum chat height in pixels.                                                                                      |
| `tickMs`        | `600`   | How often (ms) the script checks the page. YouTube is a single-page app and moves the chat frame around on its own. |
| `debug`         | `false` | Log what the script does to the browser console.                                                                    |

## How it works

- The script finds YouTube's chat element (`ytd-live-chat-frame#chat`) and moves it into its own container, placed just above the recommended videos (`#related`).
- CSS stacks the watch page into a single column and hides YouTube's side panel for chat.
- YouTube sometimes moves the chat back on its own, for example when you toggle theater mode. The script checks periodically and moves it again. Moves are rate-limited so the two never get stuck in a loop.
- The bar and its icons are built with DOM APIs instead of `innerHTML`, because YouTube enforces Trusted Types. The icons are Google Material Icons (`chat`, `expand_less`, `expand_more`).

## Known limitations

- The chat iframe reloads each time it is moved, for example when you toggle theater mode. This takes about a second.
- YouTube changes its markup from time to time. If the layout breaks after a YouTube update, set `debug: true` and check the console.

## Author

S4ltF1sh
