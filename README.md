# OpenRouter UI

A polished local-first OpenRouter client for macOS.

## Features

- Local proxy so your API key does not live in the browser
- Fast model search with a free-only toggle
- Conversation history stored locally in the browser
- System-prompt presets for general chat, coding, writing, and research
- macOS start/stop scripts for quick launching

## Run locally

```bash
export OPENROUTER_API_KEY=your_key_here
node server.mjs
```

Then open [http://127.0.0.1:8788](http://127.0.0.1:8788).

## Scripts

- `openrouter-ui-start.command`
- `openrouter-ui-stop.command`
