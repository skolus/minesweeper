const test = require('node:test');
const assert = require('node:assert/strict');
const { Minesweeper } = require('./game.js');

function cornerMine(size = 4) {
    const game = new Minesweeper({ rows: size, cols: size, mines: 1 });
    const result = game.generate(game.cells[0], () => 0.9999).next();
    assert.equal(result.value, true);
    assert.equal(game.cells.at(-1).mine, true);
    return game;
}

test('a flood win emits one batch and further input has no effect', () => {
    const game = cornerMine();
    const changed = game.reveal(game.cells[0]);
    assert.equal(new Set(changed).size, 15);
    assert.equal(game.phase, 'won');
    assert.equal(game.remaining, 0);
    assert.deepEqual(game.reveal(game.cells.at(-1)), []);
    assert.equal(game.mark(game.cells.at(-1), true), false);
    assert.equal(game.phase, 'won');
});

test('the maximum board can flood without recursion', () => {
    const game = cornerMine(30);
    assert.equal(game.reveal(game.cells[0]).length, 899);
    assert.equal(game.phase, 'won');
});

test('question marks block floods and chords until cleared', () => {
    const game = cornerMine();
    const marked = game.board[2][3];
    game.mark(marked, true);
    game.mark(marked, true);
    assert.equal(game.flagsLeft, 1);
    game.reveal(game.cells[0]);
    game.mark(game.board[3][3], true);
    assert.deepEqual(game.reveal(game.board[2][2], true), []);
    assert.equal(marked.revealed, false);
    assert.equal(game.remaining, 1);
    game.mark(marked, true);
    assert.deepEqual(game.reveal(game.board[2][2], true), [marked]);
    assert.equal(game.phase, 'won');
});

test('a wrong flag on a chord loses the game', () => {
    const game = cornerMine();
    game.mark(game.board[2][3], false);
    game.reveal(game.cells[0]);
    game.reveal(game.board[2][2], true);
    assert.equal(game.phase, 'lost');
    assert.equal(game.score(1), 0);
});

test('an unverified board is discarded and the player can retry', () => {
    const game = new Minesweeper({ rows: 4, cols: 4, mines: 7 });
    assert.equal(game.generate(game.cells[0], () => 0, 1).next().value, false);
    assert.equal(game.phase, 'ready');
    assert.ok(game.cells.every(cell => !cell.mine && !cell.neighbors));
    const center = game.board[1][1];
    assert.equal(game.generate(center).next().value, true);
    assert.equal(center.neighbors, 0);
    assert.equal(game.cells.filter(cell => cell.mine).length, 7);
    assert.equal(game.reveal(center).length, 9);
});

test('a 16-row custom game has no hard bonus and assisted wins give no points', () => {
    const game = cornerMine(16);
    game.reveal(game.cells[0]);
    assert.equal(game.score(5), 105);
    game.assisted = true;
    assert.equal(game.score(5), 0);
});
