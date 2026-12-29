# simpleSoundboard

A simple, fully local, ad-free soundboard I vibe-coded to play silly jingles I generated using Google Gemini. It stores all uploaded sounds locally in your browser, so you can create and manage your soundboard without any external dependencies or privacy concerns. You can also download your created soundboards as JSON files for backup or sharing, and easily import them back into the app whenever you want.

<img src="image.png" alt="alt text" style="width:50%;">

## Features

- Upload audio files of your choice.
- Assign a colour, text, and emoji to your buttons.
- Play sounds with a single click; click a playing sound again to stop it, and starting another sound stops the first.
- Connect a Streonor S15 Stream Deck over WebHID (the 🔌 button): sounds with an emoji are mapped to the deck's keys in reading order, each key showing its emoji on a black background that turns yellow while the sound plays. Pressing a key plays/stops the sound exactly like clicking the on-screen button.
- All data is stored locally in your browser, ensuring privacy and quick access.
- No ads, no tracking, nothing sinister whatsoever.
- Download created soundboards as JSON files for backup or sharing.
- Uploaded soundboards can be imported back into the app, allowing you to easily restore or share your custom soundboard setups.

## Project structure

Built with [Vite](https://vite.dev/) + TypeScript (strict mode), linted with ESLint (`@eslint/js` recommended, `typescript-eslint` recommended, `eslint-plugin-unicorn` recommended, `eslint-plugin-sonarjs` recommended) and formatted with [Prettier](https://prettier.io/) (see `.prettierrc.json`; `eslint-config-prettier` keeps the two from conflicting).

```
index.html          Markup only (Tailwind via CDN)
src/
  main.ts           Entry point: event wiring + app init
  board.ts          Board rendering, edit mode, delete flow
  player.ts         Audio playback + object URL cache
  config.ts         Board metadata in localStorage (sounds, title)
  database.ts       Audio blob storage in IndexedDB
  transfer.ts       Export/import board as JSON (base64 audio)
  dom.ts            Typed lookups for the static HTML elements
  ui.ts             Toast + loading overlay helpers
  types.ts          Shared interfaces
  streamdeck.ts     Stream Deck connection, key rendering + press handling
  deckmap.ts        Sound → Stream Deck key mapping (reading order)
  debug.ts          ?deckDebug=1 diagnostics helper
  style.css         Custom styles (button press/playing effects)
```

## Development

Requires Node.js 22+. Alternatively, open the folder in VS Code and use the included devcontainer ("Reopen in Container") — it provides Node and runs `npm install` automatically.

```sh
npm install        # install dependencies
npm run dev        # start the dev server (http://localhost:5173)
npm run typecheck  # strict TypeScript check
npm run lint       # ESLint
npm run format     # format all files with Prettier
npm run format:check  # verify formatting without writing
npm run build      # typecheck + production build into dist/
npm run preview    # serve the production build locally
```

## Deployment

The app is built with Vite, so the repository-root `index.html` is a dev entry point, not a standalone file — the old "download `index.html` and open it in your browser" workflow no longer applies. To publish the app (e.g. to GitHub Pages), run `npm run build` and publish the contents of `dist/`.

[Open the app](https://h-arnold.github.io/simpleSoundboard/)
