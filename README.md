# Medivia Mining Tracker

A compact Medivia mining tracker with a permanent spot catalog, independent rotations, collection counters and session history.

[Open the tracker](https://relichub.github.io/mining/)

All mining data stays in your browser's LocalStorage. Use Export and Import to transfer or restore backups. No login, server or runtime dependencies.

## Development

Requires Node.js 22 or newer. No package installation is needed.

```sh
npm test
npm run dev
npm run build
```

The static site is served directly from the repository root by GitHub Pages. `model.js` contains state, migration and calculations; `app.js` contains interactions; `styles.css` contains the responsive interface. Original ore sprites are stored in `assets/ores/`. `npm run build` also creates a standalone HTML version in `dist/`.

Tests cover state migrations, independent rotation totals, catalog references, deletion rules, saved preferences, backups and UI event handlers. The in-memory DOM tests do not emulate browser layout.

Game data and sprites: [Medivia Wiki Mining](https://wiki.medivia.online/Mining) and [Cities](https://wiki.medivia.online/Cities). Game artwork belongs to its respective owners.
