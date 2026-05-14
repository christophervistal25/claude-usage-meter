# Claude Usage

Desktop system tray app for Claude Code usage limits — inspired by [ClawdMeter](https://github.com/HermannBjorgvin/Clawdmeter).

No ESP32 needed. Runs right in your system tray.

![screenshot](assets/screenshot.png)

## Features

- **On-demand usage** — session & weekly utilization with circular gauges, manual refresh only
- **Animated mascot** — pixel-art Clawd reacts to your usage level (idle → coding → dancing → chaos)
- **Account info** — shows email and subscription plan
- **Manual refresh** — ↻ button or right-click menu, no wasteful auto-polling
- **Cross-platform** — Linux, macOS, Windows

## Install

```bash
npm install
npm start
```

Or download a pre-built package from [Releases](https://github.com/YOUR_USERNAME/claude-usage/releases).

## Build

```bash
npm run build:linux   # AppImage + deb
npm run build:mac     # dmg + zip
npm run build:win     # nsis + portable
npm run build:all     # all platforms
```

## How it works

Reads your Claude Code OAuth token from `~/.claude/.credentials.json`, makes a single minimal API call, and reads the rate-limit headers:

| Header | Display |
|--------|---------|
| `anthropic-ratelimit-unified-5h-utilization` | Session usage % |
| `anthropic-ratelimit-unified-7d-utilization` | Weekly usage % |
| `anthropic-ratelimit-unified-5h-reset` | Session reset countdown |
| `anthropic-ratelimit-unified-7d-reset` | Weekly reset countdown |
| `anthropic-ratelimit-unified-5h-status` | Status badge |

Account email + plan fetched from Anthropic's user profile endpoint.

## Mascot

The Clawd sprite animations come from [claudepix](https://claudepix.vercel.app/) by [@amaanbuilds](https://x.com/amaanbuilds). They react to your usage:

| Usage | Mood |
|-------|------|
| 0–30%  | Idle breathe |
| 30–60% | Work coding |
| 60–85% | Dance bounce |
| 85%+   | Dance djmix |

Run `node tools/scrape.js` to refresh sprites from the source library.

## Requirements

- **Claude Code** with an active subscription
- **Linux**: `libayatana-appindicator` or `libappindicator`
- **macOS / Windows**: works out of the box

## Project structure

```
main.js         Electron main process
preload.js      IPC bridge
index.html      Popup UI
renderer.js     Canvas rendering + sprite animation
style.css       Dark theme styling
sprites.json    13 pixel-art animations (20×20)
tools/
  scrape.js     Claudepix sprite scraper
```

## Credits

- [ClawdMeter](https://github.com/HermannBjorgvin/Clawdmeter) — original ESP32 desk dashboard by Hermann Bjorgvin
- [ClaudeGauge](https://github.com/dorofino/ClaudeGauge) — ESP32 LCARS monitor by dorofino
- [claudepix](https://claudepix.vercel.app/) — pixel-art Clawd sprites by amaanbuilds
