// The engine has no DOM, timer, audio or storage dependencies.
class Minesweeper {
    constructor({ rows, cols, mines, difficulty = 'custom' }) {
        this.rows = rows;
        this.cols = cols;
        this.mines = mines;
        this.difficulty = difficulty;
        this.phase = 'ready';
        this.remaining = rows * cols - mines;
        this.flagsLeft = mines;
        this.assisted = false;
        this.elapsed = 0;
        this.autoPaused = false;
        this.board = Array.from({ length: rows }, (_, r) =>
            Array.from({ length: cols }, (_, c) => ({
                r, c, mine: false, neighbors: 0, adjacent: [],
                revealed: false, flagged: false, questioned: false
            })));
        this.cells = this.board.flat();
        for (const cell of this.cells) {
            for (let r = cell.r - 1; r <= cell.r + 1; r++) {
                for (let c = cell.c - 1; c <= cell.c + 1; c++) {
                    const other = this.board[r]?.[c];
                    if (other && other !== cell) cell.adjacent.push(other);
                }
            }
        }
    }

    // Yield between batches so the UI can paint or abandon a restarted game.
    *generate(first, random = Math.random, attempts = 100) {
        if (this.phase !== 'ready' || first.flagged || first.questioned) return false;
        this.phase = 'generating';
        const safe = new Set([first, ...first.adjacent]);
        const candidates = this.cells.filter(cell => !safe.has(cell));
        for (let attempt = 0; attempt < attempts && candidates.length >= this.mines; attempt++) {
            this.clearMines();
            // Partial Fisher-Yates: only the selected prefix needs shuffling.
            for (let i = 0; i < this.mines; i++) {
                const j = i + Math.floor(random() * (candidates.length - i));
                [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
                candidates[i].mine = true;
                for (const neighbor of candidates[i].adjacent) neighbor.neighbors++;
            }
            if (isSolvable(first, this.remaining)) {
                this.phase = 'playing';
                return true;
            }
            if (attempt % 5 === 4) yield;
        }
        this.clearMines();
        this.phase = 'ready';
        return false;
    }

    clearMines() {
        for (const cell of this.cells) {
            cell.mine = false;
            cell.neighbors = 0;
        }
    }

    mark(cell, questionMarks) {
        if (!['ready', 'playing'].includes(this.phase) || cell.revealed) return false;
        if (cell.flagged) {
            cell.flagged = false;
            cell.questioned = questionMarks;
            this.flagsLeft++;
        } else if (cell.questioned) {
            cell.questioned = false;
        } else {
            cell.flagged = true;
            this.flagsLeft--;
        }
        return true;
    }

    reveal(cell, chording = false) {
        if (this.phase !== 'playing') return [];
        if (cell.revealed) {
            if (!chording || !cell.neighbors) return [];
            if (cell.adjacent.filter(n => n.flagged).length !== cell.neighbors) return [];
        }
        const pending = cell.revealed ? [...cell.adjacent] : [cell];
        const changed = [];
        while (pending.length) {
            const next = pending.pop();
            if (next.flagged || next.questioned || next.revealed) continue;
            next.revealed = true;
            changed.push(next);
            if (next.mine) {
                this.phase = 'lost';
                return changed;
            }
            this.remaining--;
            if (!next.neighbors) pending.push(...next.adjacent);
        }
        if (this.remaining === 0) this.phase = 'won';
        return changed;
    }

    score(seconds) {
        if (this.assisted || !['won', 'lost'].includes(this.phase)) return 0;
        let points = 0;
        if (this.phase === 'won') {
            points = 100 + 5 * this.mines + Math.max(0, Math.floor(2 * this.mines - seconds));
        } else {
            for (const cell of this.cells) {
                if (cell.flagged) points += cell.mine ? 5 : -10;
            }
        }
        const multiplier = { medium: 1.5, hard: 2 }[this.difficulty] ?? 1;
        return Math.max(0, Math.floor(points * multiplier));
    }
}

// Simulate deductions without reading mine positions or the player's marks.
function isSolvable(first, safeCount) {
    const opened = new Set([first]);
    const flagged = new Set();
    const frontier = new Set([first]);
    while (frontier.size) {
        const cell = frontier.values().next().value;
        frontier.delete(cell);
        const unknown = [];
        let missing = cell.neighbors;
        for (const n of cell.adjacent) {
            if (flagged.has(n)) missing--;
            else if (!opened.has(n)) unknown.push(n);
        }
        if (missing !== 0 && missing !== unknown.length) continue;
        for (const n of unknown) {
            if (missing) flagged.add(n);
            else {
                opened.add(n);
                frontier.add(n);
            }
            // Only clues touching a newly classified square need another pass.
            for (const clue of n.adjacent) if (opened.has(clue)) frontier.add(clue);
        }
    }
    return opened.size === safeCount;
}

if (typeof module !== 'undefined') module.exports = { Minesweeper, isSolvable };
