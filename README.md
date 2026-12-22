# Matts YouTube

A lightweight, highly optimized YouTube player for old LG webOS TVs.

## Features

- 🎬 **Search YouTube** — find any video via YouTube's public RSS feed (no API key needed)
- 🔥 **Trending** — quick access to popular videos
- 📺 **Watch History** — remembers what you've watched (up to 50)
- ⌨️ **Remote-friendly** — arrow keys to navigate, Enter to play, Esc to go back
- 🪶 **No frameworks** — pure HTML/CSS/JS, minimal DOM, low memory
- 🎨 **Dark theme** — easy on the eyes in a dark living room
- 📦 **~200 KB IPK** — tiny download, fast install

## Requirements

- LG webOS TV (webOS 3.0+, tested on webOS 4.x)
- Root access (for sideloading via Homebrew Channel)
- Internet connection

## Install

1. Transfer the IPK to your TV (via Homebrew Channel or USB)
2. Install via Homebrew Channel
3. Launch "Matts YouTube" from your TV home screen

## Usage

| Key | Action |
|-----|--------|
| `↑` `↓` or `←` `→` | Navigate video list |
| `Enter` / `OK` | Play selected video |
| `Esc` / `Back` | Go back to browse |
| `/` or `Ctrl+K` | Focus search box |
| `Enter` (in search) | Execute search |

## Build

```bash
python3 build.py
```

Output: `release/org.mattkland.webosyoutube_0.1.0_all.ipk`

## License

MIT — see [LICENSE](LICENSE)
