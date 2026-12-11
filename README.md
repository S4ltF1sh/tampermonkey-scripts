# Tampermonkey Scripts

Userscripts that improve popular websites, mainly for people who use a **portrait (vertical) monitor**.

## Scripts

| Script | What it does | Install |
| --- | --- | --- |
| [Better Portrait - YouTube](better-portrait-youtube/) | Moves live chat below the video, in place of recommended videos. The chat is collapsible, and theater mode uses the full width. | [Install](https://github.com/S4ltF1sh/tampermonkey-scripts/raw/develop/better-portrait-youtube/better-portrait-youtube.user.js) |
| [Better Portrait - Facebook](better-portrait-facebook/) | Stretches the feed to fill the empty space. The left sidebar can collapse into an icon rail (Alt+R). The photo/video viewer hides comments by default and shows them in a floating card (Alt+C). | [Install](https://github.com/S4ltF1sh/tampermonkey-scripts/raw/develop/better-portrait-facebook/better-portrait-facebook.user.js) |

Each script's folder has a README with screenshots, configuration options and known limitations.

## Installation

1. Install the [Tampermonkey](https://www.tampermonkey.net/) browser extension.
2. Click an **Install** link above. Tampermonkey opens the script and asks you to confirm.

To install by hand, open the Tampermonkey dashboard, choose **Create a new script**, paste the contents of the `.user.js` file and save.

## Configuration

Every script has a `CFG` object at the top of the file. Edit it in the Tampermonkey editor to change behavior, for example to limit the feed width or turn off portrait-only mode.

## Status

All scripts are early versions (`0.x`) and still being tested. YouTube and Facebook change their markup often, so a script may break after a site update. Bug reports and pull requests are welcome.

## Author

S4ltF1sh
