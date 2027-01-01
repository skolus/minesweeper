# Minesweeper

Open `index.html` in a browser. No build or installation is required.

Left-click to reveal, right-click to mark, and click a revealed number to
chord when its adjacent flag count matches. See Settings for keyboard controls.

The first click protects the surrounding squares. The solver checks each board
using adjacent clues. If it cannot verify a board in 100 attempts, click again
to retry or reduce the mine count and start a new game.

## Development

- `game.js`: board generation, solver, moves and scoring.
- `app.js`: browser controls, rendering, timers, audio and saved statistics.
- `index.html` and `style.css`: page structure and styling.

Run `node --test` with Node.js 18 or later to test the game engine.
