let msTotalScore = parseInt(localStorage.getItem('msTotalScore')) || 0;
const storedVolume = parseFloat(localStorage.getItem('msVolume'));
let msVolume = isNaN(storedVolume) ? 0.5 : storedVolume;
let msHighContrast = localStorage.getItem('msHighContrast') === 'true';
let msHideTimer = localStorage.getItem('msHideTimer') === 'true';
let msQuestionMarks = localStorage.getItem('msQuestionMarks') === 'true';
let msChording = localStorage.getItem('msChording') !== 'false'; // Default on
let msAutoPause = localStorage.getItem('msAutoPause') !== 'false'; // Default on

// Sound settings
let msSoundEnabled = localStorage.getItem('msSoundEnabled') !== 'false'; // Default on
let msSoundReveal = localStorage.getItem('msSoundReveal') !== 'false';
let msSoundFlag = localStorage.getItem('msSoundFlag') !== 'false';
let msSoundExplode = localStorage.getItem('msSoundExplode') !== 'false';
let msSoundWin = localStorage.getItem('msSoundWin') !== 'false';

function loadStoredJSON(key, fallback) {
    try {
        const parsed = JSON.parse(localStorage.getItem(key));
        if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {}
    return fallback;
}

// Statistics
let msStats = loadStoredJSON('msStats', {
    gamesPlayed: 0,
    gamesWon: 0,
    totalTime: 0,
    totalWinTime: 0,
    bestTime: null,
    currentStreak: 0,
    bestStreak: 0
});
if (typeof msStats.totalWinTime !== 'number') msStats.totalWinTime = 0;

// Debug settings
let msViewMines = localStorage.getItem('msViewMines') === 'true';
let msSelectedCell = null;
let msKeybinds = loadStoredJSON('msKeybinds', {
    up: 'ArrowUp',
    down: 'ArrowDown',
    left: 'ArrowLeft',
    right: 'ArrowRight',
    uncover: '1',
    flag: '3',
    deselect: 'Escape',
    reset: ' '
});

// Migrate old array keybinds to single strings
let migrated = false;
Object.keys(msKeybinds).forEach(key => {
    if (Array.isArray(msKeybinds[key])) {
        msKeybinds[key] = msKeybinds[key][0];
        migrated = true;
    }
});
if (migrated) {
    localStorage.setItem('msKeybinds', JSON.stringify(msKeybinds));
}
function keybindDisplayText(key) {
    return key === ' ' ? 'Space' : key;
}
let msRecordingKeybind = null;
let msHoveredCell = null;
let game;
let msTimerInterval;
document.addEventListener('DOMContentLoaded', () => {
    updateBestTimesDisplay();
    // Load settings FIRST
    document.getElementById('volumeSlider').value = msVolume;
    document.getElementById('highContrast').checked = msHighContrast;
    document.getElementById('hideTimer').checked = msHideTimer;
    document.getElementById('questionMarks').checked = msQuestionMarks;
    document.getElementById('chording').checked = msChording;
    document.getElementById('autoPause').checked = msAutoPause;

    // Audio settings
    document.getElementById('soundEnabled').checked = msSoundEnabled;
    document.getElementById('soundReveal').checked = msSoundReveal;
    document.getElementById('soundFlag').checked = msSoundFlag;
    document.getElementById('soundExplode').checked = msSoundExplode;
    document.getElementById('soundWin').checked = msSoundWin;

    document.getElementById('viewMines').checked = msViewMines;

    // Check if custom difficulty is selected and show panel
    toggleCustomMinesweeper();

    // NOW start the game after settings are loaded
    startMinesweeper();

    // Update statistics display
    updateStatisticsDisplay();

    // Apply settings
    if (msHighContrast) document.body.classList.add('high-contrast');
    if (msHideTimer) document.getElementById('timer-container').style.display = 'none';
    // Load keybinds
    Object.keys(msKeybinds).forEach(key => {
        const btn = document.getElementById(`keybind-${key}`);
        if (btn) {
            btn.innerText = keybindDisplayText(msKeybinds[key]);
        }
    });
    // Set initial volume for all audio elements
    const audioElements = document.querySelectorAll('audio');
    audioElements.forEach(audio => {
        audio.volume = msVolume;
    });
});

const helpDialog = document.getElementById('helpModal');
const settingsDialog = document.getElementById('settingsOverlay');
document.getElementById('helpBtn').onclick = () => {
    const key = action => keybindDisplayText(msKeybinds[action]);
    document.getElementById('keyboardHelp').textContent =
        `Move: ${['up', 'down', 'left', 'right'].map(key).join(', ')}. Reveal: ${key('uncover')}. Flag: ${key('flag')}. New game: ${key('reset')}.`;
    helpDialog.showModal();
};

for (const dialog of [helpDialog, settingsDialog]) {
    dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const { left, right, top, bottom } = dialog.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
    });
}

function startMinesweeper() {
    const confetti = document.getElementById('confetti');
    for (const animation of confetti.getAnimations({ subtree: true })) animation.cancel();
    confetti.replaceChildren();
    const diff = document.getElementById('minesweeper-difficulty').value;
    const settings = getMinesweeperSettings(diff);

    const winSnd = document.getElementById('snd-win');
    if (winSnd) {
        winSnd.loop = false;
        winSnd.pause();
        winSnd.currentTime = 0;
    }

    game = new Minesweeper({ ...settings, difficulty: diff });
    game.assisted = msViewMines;
    document.getElementById('loadingSpinner').classList.remove('active');
    document.getElementById('minesweeper-total-score').innerText = msTotalScore;

    // Reset pause button
    const pauseButton = document.getElementById('pauseButton');
    pauseButton.disabled = true;
    pauseButton.textContent = 'Pause';
    document.getElementById('pauseOverlay').hidden = true;
    document.getElementById('minesweeper-board').style.visibility = '';

    clearInterval(msTimerInterval);

    document.getElementById('minesweeper-timer').innerText = "0";
    document.getElementById('minesweeper-flags').innerText = game.flagsLeft;
    const status = document.getElementById('minesweeper-status');
    status.innerText = "";

    initMSBoard();
    updateMineVisibility();
}

// Load best times on startup
function updateBestTimesDisplay() {
    const bestTimes = loadStoredJSON('msBestTimes', { easy: null, medium: null, hard: null });
    document.getElementById('best-easy').innerText = bestTimes.easy ? bestTimes.easy.toFixed(2) + 's' : '--';
    document.getElementById('best-medium').innerText = bestTimes.medium ? bestTimes.medium.toFixed(2) + 's' : '--';
    document.getElementById('best-hard').innerText = bestTimes.hard ? bestTimes.hard.toFixed(2) + 's' : '--';
}

function saveBestTime(difficulty, time) {
    // We only track best times for standard difficulties, not 'custom'
    if (difficulty === 'custom') return;

    const bestTimes = loadStoredJSON('msBestTimes', { easy: null, medium: null, hard: null });

    // If no best time exists or the current time is faster, update it
    if (bestTimes[difficulty] === null || time < bestTimes[difficulty]) {
        bestTimes[difficulty] = time;
        localStorage.setItem('msBestTimes', JSON.stringify(bestTimes));
        updateBestTimesDisplay();
        return true; // New record!
    }
    return false;
}

function getMinesweeperSettings(diff) {
    if (diff === 'easy') return { rows: 8, cols: 8, mines: 10 };
    if (diff === 'medium') return { rows: 12, cols: 12, mines: 20 };
    if (diff === 'hard') return { rows: 16, cols: 16, mines: 40 };

    const rows = parseInt(document.getElementById('minesweeper-custom-rows').value, 10) || 10;
    const cols = parseInt(document.getElementById('minesweeper-custom-cols').value, 10) || 10;
    let mines = parseInt(document.getElementById('minesweeper-custom-mines').value, 10);

    const safeRows = Math.min(Math.max(rows, 4), 30);
    const safeCols = Math.min(Math.max(cols, 4), 30);
    // Cap leaves room for the 3x3 first-click safe zone
    const maxMines = Math.max(1, Math.min(safeRows * safeCols - 9, mines || Math.floor(safeRows * safeCols * 0.12)));

    document.getElementById('minesweeper-custom-rows').value = safeRows;
    document.getElementById('minesweeper-custom-cols').value = safeCols;
    document.getElementById('minesweeper-custom-mines').value = maxMines;
    updateMineSuggestion();

    return { rows: safeRows, cols: safeCols, mines: maxMines };
}

function toggleCustomMinesweeper() {
    const customPanel = document.getElementById('minesweeper-custom-panel');
    const suggestionContainer = document.getElementById('mine-suggestion-container');
    if (document.getElementById('minesweeper-difficulty').value === 'custom') {
        customPanel.style.display = 'flex';
        suggestionContainer.style.display = 'block';
        updateMineSuggestion(); // Update suggestion when showing
    } else {
        customPanel.style.display = 'none';
        suggestionContainer.style.display = 'none';
    }
}

function cellAriaLabel(r, c) {
    const cell = game.board[r][c];
    if (cell.flagged) return `Row ${r + 1}, column ${c + 1}, flagged`;
    if (cell.questioned) return `Row ${r + 1}, column ${c + 1}, question mark`;
    if (cell.revealed) {
        if (cell.mine) return `Row ${r + 1}, column ${c + 1}, mine`;
        return `Row ${r + 1}, column ${c + 1}, revealed, ${cell.neighbors} adjacent mines`;
    }
    return `Row ${r + 1}, column ${c + 1}, hidden`;
}

function refreshCellAria(r, c) {
    const el = document.getElementById(`ms-${r}-${c}`);
    if (el) el.setAttribute('aria-label', cellAriaLabel(r, c));
}

function initMSBoard() {
    const boardEl = document.getElementById('minesweeper-board');
    boardEl.innerHTML = '';
    boardEl.setAttribute('role', 'grid');
    boardEl.setAttribute('aria-label', 'Minesweeper board');
    boardEl.style.gridTemplateColumns = `repeat(${game.cols}, clamp(32px, (100vw - 2rem) / ${game.cols}, 48px))`;
    boardEl.style.width = 'min-content';
    msSelectedCell = null;

    msHoveredCell = null;
    const targetCell = event => {
        const el = event.target.closest('.ms-cell');
        return el && game.cells[el.dataset.index];
    };
    boardEl.onmousedown = event => {
        const cell = targetCell(event);
        if (cell && event.button === 0) handleMSClick(cell.r, cell.c);
    };
    boardEl.oncontextmenu = event => {
        event.preventDefault();
        const cell = targetCell(event);
        if (cell) handleMSRightClick(cell.r, cell.c);
    };
    boardEl.onmouseover = event => { msHoveredCell = targetCell(event); };
    boardEl.onmouseleave = () => { msHoveredCell = null; };

    for (let r = 0; r < game.rows; r++) {
        for (let c = 0; c < game.cols; c++) {
            const cellEl = document.createElement('div');
            cellEl.className = 'ms-cell';
            cellEl.id = `ms-${r}-${c}`;
            cellEl.dataset.index = r * game.cols + c;
            cellEl.dataset.mines = '0';
            cellEl.setAttribute('role', 'gridcell');

            boardEl.appendChild(cellEl);
            refreshCellAria(r, c);
        }
    }
}

function selectCell(r, c) {
    if (msSelectedCell) {
        const oldEl = document.getElementById(`ms-${msSelectedCell.r}-${msSelectedCell.c}`);
        if (oldEl) oldEl.classList.remove('selected');
    }
    msSelectedCell = { r, c };
    const newEl = document.getElementById(`ms-${r}-${c}`);
    if (newEl) newEl.classList.add('selected');
}

function handleMSClick(r, c) {
    const cell = game.board[r][c];
    if (cell.flagged || cell.questioned) return;
    if (game.phase === 'ready') {
        generateBoard(game, cell);
    } else if (game.phase === 'playing') {
        reveal(cell);
    }
}

function generateBoard(round, first) {
    const spinner = document.getElementById('loadingSpinner');
    const status = document.getElementById('minesweeper-status');
    status.textContent = '';
    spinner.classList.add('active');
    round.startedAt = Date.now();
    const generator = round.generate(first);
    function advance() {
        if (round !== game) return;
        const { done, value } = generator.next();
        if (!done) {
            setTimeout(advance, 0);
            return;
        }
        spinner.classList.remove('active');
        if (!value) {
            status.textContent = 'Could not verify a no-guess board. Click to retry or use fewer mines.';
            return;
        }
        updateMineVisibility();
        startMSTimer();
        document.getElementById('pauseButton').disabled = false;
        reveal(first);
    }
    advance();
}

function reveal(cell) {
    const changed = game.reveal(cell, msChording);
    if (!changed.length) return;
    changed.forEach(renderCell);
    if (game.phase !== 'won') playMSAudio(game.phase === 'lost' ? 'snd-explode' : 'snd-reveal');
    if (game.phase === 'won' || game.phase === 'lost') finishGame();
}

function handleMSRightClick(r, c) {
    const cell = game.board[r][c];
    if (!game.mark(cell, msQuestionMarks)) return;
    renderCell(cell);
    document.getElementById('minesweeper-flags').innerText = game.flagsLeft;
    playMSAudio('snd-flag');
}

function updateMineVisibility() {
    document.getElementById('testModeIndicator').style.display = msViewMines && game.phase === 'playing' ? 'block' : 'none';
    if (game.phase === 'generating') return;
    for (const cell of game.cells) {
        if (cell.mine || cell.flagged) renderCell(cell);
    }
}

function renderCell(cell) {
    const { r, c, mine, flagged, questioned, revealed, neighbors } = cell;
    const el = document.getElementById(`ms-${r}-${c}`);
    const finished = game.phase === 'won' || game.phase === 'lost';
    const preview = mine && msViewMines && !finished && !flagged && !questioned;
    const exposed = mine && finished && !flagged;
    el.classList.toggle('revealed', revealed || (finished && (mine || flagged)));
    el.classList.toggle('mine', exposed);
    el.classList.toggle('flagged', flagged);
    el.classList.toggle('questioned', questioned && !exposed);
    el.style.opacity = preview ? '0.3' : '';
    el.style.color = finished && flagged && !mine ? '#ff0000' : '';
    el.dataset.mines = revealed && !mine ? neighbors : 0;
    if (exposed || preview) el.textContent = 'X';
    else if (flagged) el.textContent = 'F';
    else if (questioned) el.textContent = '?';
    else el.textContent = revealed && neighbors ? neighbors : '';
    if (exposed) el.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}, mine`);
    else refreshCellAria(r, c);
}

function startMSTimer() {
    clearInterval(msTimerInterval);
    msTimerInterval = setInterval(() => {
        const totalElapsed = (game.elapsed + (Date.now() - game.startedAt)) / 1000;
        document.getElementById('minesweeper-timer').innerText = Math.floor(totalElapsed);
    }, 100);
}

function finishGame() {
    clearInterval(msTimerInterval);
    document.getElementById('pauseButton').disabled = true;
    const won = game.phase === 'won';
    const seconds = (game.elapsed + Date.now() - game.startedAt) / 1000;
    const points = game.score(seconds);
    recordStatistics(won, seconds);
    if (points > 0) {
        msTotalScore += points;
        localStorage.setItem('msTotalScore', msTotalScore);
        document.getElementById('minesweeper-total-score').textContent = msTotalScore;
    }
    const record = won && !game.assisted && saveBestTime(game.difficulty, seconds);
    renderResult(won, record, seconds);
}

function recordStatistics(won, msFinalTime) {
    msStats.gamesPlayed++;
    if (won) {
        // Don't count wins if View Mines was ever enabled during this game
        if (!game.assisted) {
            msStats.gamesWon++;
            msStats.totalWinTime += msFinalTime;
            msStats.currentStreak++;
            if (msStats.currentStreak > msStats.bestStreak) {
                msStats.bestStreak = msStats.currentStreak;
            }
            if (!msStats.bestTime || msFinalTime < msStats.bestTime) {
                msStats.bestTime = msFinalTime;
            }
        }
    } else {
        msStats.currentStreak = 0;
    }
    msStats.totalTime += msFinalTime;
    localStorage.setItem('msStats', JSON.stringify(msStats));
    updateStatisticsDisplay();
}

function renderResult(won, record, msFinalTime) {
    const status = document.getElementById('minesweeper-status');
    document.getElementById('minesweeper-timer').innerText = msFinalTime.toFixed(2);
    if (won) playMSAudio('snd-win');
    if (!won) status.textContent = 'Game over';
    else if (game.assisted) status.textContent = 'Board cleared. Time not saved.';
    else if (record) status.textContent = `New best time on ${game.difficulty}`;
    else status.textContent = 'You won';
    updateMineVisibility();
    if (won && !game.assisted) showConfetti();
}

function showConfetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const layer = document.getElementById('confetti');
    const colors = ['#4da6ff', '#00ff00', '#ff4d4d', '#ffff00', '#b39ddb', '#ff9900', '#00ffff', '#ffffff'];
    for (let i = 0; i < 100; i++) {
        const piece = document.createElement('span');
        piece.style.left = `${Math.random() * 100}%`;
        piece.style.background = colors[i % colors.length];
        layer.append(piece);
        const drift = Math.random() * 24 - 12;
        piece.animate([
            { transform: 'translate(0, 0) rotate(0deg)' },
            { transform: `translate(${drift}vw, 105vh) rotate(${drift * 90}deg) rotateX(720deg)` }
        ], { duration: 1800 + Math.random() * 1600, delay: Math.random() * 900, iterations: Infinity });
    }
}

function playMSAudio(id) {
    if (!msSoundEnabled) return;

    const soundMap = {
        'snd-reveal': msSoundReveal,
        'snd-flag': msSoundFlag,
        'snd-explode': msSoundExplode,
        'snd-win': msSoundWin
    };

    if (!soundMap[id]) return;

    const sound = document.getElementById(id);
    if (!sound) return;
    if (id === 'snd-win') sound.loop = true;

    // ONLY flag sound overlaps
    if (id === 'snd-flag') {
        const clone = sound.cloneNode();
        clone.volume = msVolume;
        clone.play().catch(() => {});
        clone.onended = () => clone.remove();
    } else {
        // normal behavior for everything else
        sound.volume = msVolume;
        sound.currentTime = 0;
        sound.play().catch(() => {});
    }
}

function changeVolume(value) {
    msVolume = parseFloat(value);
    localStorage.setItem('msVolume', msVolume);
    // Update all audio elements
    const audioElements = document.querySelectorAll('audio');
    audioElements.forEach(audio => {
        audio.volume = msVolume;
    });
}

window.addEventListener('keydown', (e) => {

    // Don't intercept when typing in input fields or using a select
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
        return;
    }

    // Handle keybind recording
    if (msRecordingKeybind) {
        e.preventDefault();
        e.stopPropagation();
        const btn = document.getElementById(`keybind-${msRecordingKeybind}`);
        if (e.key === 'Escape') {
            // Cancel recording, keep the old bind
            btn.innerText = keybindDisplayText(msKeybinds[msRecordingKeybind]);
        } else {
            msKeybinds[msRecordingKeybind] = e.key;
            localStorage.setItem('msKeybinds', JSON.stringify(msKeybinds));
            btn.innerText = keybindDisplayText(e.key);
        }
        btn.classList.remove('recording');
        msRecordingKeybind = null;
        return;
    }

    if (helpDialog.open || settingsDialog.open || game.phase === 'paused') return;
    if (e.target.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;

    // Handle game keybinds
    const key = e.key;

    // Don't intercept Ctrl+number (for tab switching)
    if (e.ctrlKey && key >= '1' && key <= '9') {
        return;
    }

    // Helper function to check if key matches any keybind
    const matchesKeybind = (action) => {
        return msKeybinds[action] === key;
    };

    // Reset
    if (matchesKeybind('reset')) {
        e.preventDefault();
        startMinesweeper();
        return;
    }

    // Deselect
    if (matchesKeybind('deselect')) {
        e.preventDefault();
        if (msSelectedCell) {
            const el = document.getElementById(`ms-${msSelectedCell.r}-${msSelectedCell.c}`);
            if (el) el.classList.remove('selected');
            msSelectedCell = null;
        }
        return;
    }

    // Navigation - allow navigation even without selection
    if (matchesKeybind('up')) {
        e.preventDefault();
        if (!msSelectedCell) {
            selectCell(0, 0);
        } else {
            moveSelection(-1, 0);
        }
        return;
    }
    if (matchesKeybind('down')) {
        e.preventDefault();
        if (!msSelectedCell) {
            selectCell(0, 0);
        } else {
            moveSelection(1, 0);
        }
        return;
    }
    if (matchesKeybind('left')) {
        e.preventDefault();
        if (!msSelectedCell) {
            selectCell(0, 0);
        } else {
            moveSelection(0, -1);
        }
        return;
    }
    if (matchesKeybind('right')) {
        e.preventDefault();
        if (!msSelectedCell) {
            selectCell(0, 0);
        } else {
            moveSelection(0, 1);
        }
        return;
    }
    if (matchesKeybind('uncover')) {
        e.preventDefault();
        // Prioritize selected cell, otherwise use hovered cell
        const targetCell = msSelectedCell || msHoveredCell;
        if (targetCell) {
            handleMSClick(targetCell.r, targetCell.c);
        }
        return;
    }
    if (matchesKeybind('flag')) {
        e.preventDefault();
        // Prioritize selected cell, otherwise use hovered cell
        const targetCell = msSelectedCell || msHoveredCell;
        if (targetCell) {
            handleMSRightClick(targetCell.r, targetCell.c);
        }
        return;
    }

});

function moveSelection(dr, dc) {
    if (!msSelectedCell) return;
    const newR = msSelectedCell.r + dr;
    const newC = msSelectedCell.c + dc;
    if (newR >= 0 && newR < game.rows && newC >= 0 && newC < game.cols) {
        const oldEl = document.getElementById(`ms-${msSelectedCell.r}-${msSelectedCell.c}`);
        if (oldEl) oldEl.classList.remove('selected');
        msSelectedCell = { r: newR, c: newC };
        const newEl = document.getElementById(`ms-${newR}-${newC}`);
        if (newEl) newEl.classList.add('selected');
    }
}

function toggleSettingsPanel() {
    if (settingsDialog.open) settingsDialog.close();
    else settingsDialog.showModal();
}

function cancelRecording() {
    if (!msRecordingKeybind) return;
    const button = document.getElementById(`keybind-${msRecordingKeybind}`);
    button.textContent = keybindDisplayText(msKeybinds[msRecordingKeybind]);
    button.classList.remove('recording');
    msRecordingKeybind = null;
}
settingsDialog.addEventListener('close', cancelRecording);

function switchSettingsTab(tabName, btn) {
    cancelRecording();
    // Update tab buttons
    document.querySelectorAll('.settings-tab').forEach(tab => {
        tab.classList.remove('active');
    });
    btn.classList.add('active');

    // Update content
    document.querySelectorAll('.settings-content').forEach(content => {
        content.classList.remove('active');
    });
    document.getElementById(`settings-${tabName}`).classList.add('active');
}

function toggleQuestionMarks() {
    msQuestionMarks = document.getElementById('questionMarks').checked;
    localStorage.setItem('msQuestionMarks', msQuestionMarks);
}

function toggleChording() {
    msChording = document.getElementById('chording').checked;
    localStorage.setItem('msChording', msChording);
}

function toggleAutoPause() {
    msAutoPause = document.getElementById('autoPause').checked;
    localStorage.setItem('msAutoPause', msAutoPause);
}

// Audio toggles
function toggleSoundEnabled() {
    msSoundEnabled = document.getElementById('soundEnabled').checked;
    if (!msSoundEnabled) document.getElementById('snd-win').pause();
    localStorage.setItem('msSoundEnabled', msSoundEnabled);
}

function toggleSoundReveal() {
    msSoundReveal = document.getElementById('soundReveal').checked;
    localStorage.setItem('msSoundReveal', msSoundReveal);
}

function toggleSoundFlag() {
    msSoundFlag = document.getElementById('soundFlag').checked;
    localStorage.setItem('msSoundFlag', msSoundFlag);
}

function toggleSoundExplode() {
    msSoundExplode = document.getElementById('soundExplode').checked;
    localStorage.setItem('msSoundExplode', msSoundExplode);
}

function toggleSoundWin() {
    msSoundWin = document.getElementById('soundWin').checked;
    if (!msSoundWin) document.getElementById('snd-win').pause();
    localStorage.setItem('msSoundWin', msSoundWin);
}

// Statistics functions
function updateStatisticsDisplay() {
    document.getElementById('stat-gamesPlayed').textContent = msStats.gamesPlayed;
    document.getElementById('stat-gamesWon').textContent = msStats.gamesWon;
    document.getElementById('stat-winRate').textContent = msStats.gamesPlayed > 0 ? Math.round((msStats.gamesWon / msStats.gamesPlayed) * 100) + '%' : '0%';
    document.getElementById('stat-currentStreak').textContent = msStats.currentStreak;
    document.getElementById('stat-bestStreak').textContent = msStats.bestStreak;
    document.getElementById('stat-avgWinTime').textContent = msStats.gamesWon > 0 ? (msStats.totalWinTime / msStats.gamesWon).toFixed(1) + 's' : '0s';
    document.getElementById('stat-avgTime').textContent = msStats.gamesPlayed > 0 ? (msStats.totalTime / msStats.gamesPlayed).toFixed(1) + 's' : '0s';
    document.getElementById('stat-bestTime').textContent = msStats.bestTime !== null ? msStats.bestTime.toFixed(2) + 's' : '--';
}

function resetStatistics() {
    if (confirm('Are you sure you want to reset all statistics?')) {
        msStats = {
            gamesPlayed: 0,
            gamesWon: 0,
            totalTime: 0,
            totalWinTime: 0,
            bestTime: null,
            currentStreak: 0,
            bestStreak: 0
        };
        localStorage.setItem('msStats', JSON.stringify(msStats));
        updateStatisticsDisplay();
    }
}

function toggleViewMines() {
    msViewMines = document.getElementById('viewMines').checked;
    if (msViewMines) {
        game.assisted = true; // Mark that View Mines was used in this game
    }
    localStorage.setItem('msViewMines', msViewMines);
    updateMineVisibility();
}

function toggleHighContrast() {
    msHighContrast = document.getElementById('highContrast').checked;
    localStorage.setItem('msHighContrast', msHighContrast);
    if (msHighContrast) {
        document.body.classList.add('high-contrast');
    } else {
        document.body.classList.remove('high-contrast');
    }
}

function toggleHideTimer() {
    msHideTimer = document.getElementById('hideTimer').checked;
    localStorage.setItem('msHideTimer', msHideTimer);
    document.getElementById('timer-container').style.display = msHideTimer ? 'none' : '';
}

function recordKeybind(action) {
    const previous = msRecordingKeybind;
    cancelRecording();
    if (action === previous) return;
    msRecordingKeybind = action;
    document.getElementById(`keybind-${action}`).classList.add('recording');
    document.getElementById(`keybind-${action}`).innerText = 'Press key...';
}

function togglePause() {
    if (!['playing', 'paused'].includes(game.phase)) return;
    const pausing = game.phase === 'playing';
    if (pausing) {
        game.phase = 'paused';
        clearInterval(msTimerInterval);
        game.elapsed += Date.now() - game.startedAt;
    } else {
        game.phase = 'playing';
        game.autoPaused = false;
        game.startedAt = Date.now();
        startMSTimer();
    }
    document.getElementById('pauseButton').textContent = pausing ? 'Resume' : 'Pause';
    document.getElementById('pauseOverlay').hidden = !pausing;
    document.getElementById('minesweeper-board').style.visibility = pausing ? 'hidden' : '';
    updateMineVisibility();
}

// Tab visibility detection for auto-pause
document.addEventListener('visibilitychange', () => {
    if (!msAutoPause || !['playing', 'paused'].includes(game?.phase)) return;

    if (document.hidden) {
        // Tab is hidden, auto-pause if game is active
        if (game.phase === 'playing') {
            game.autoPaused = true;
            togglePause();
        }
    } else {
        // Tab is visible, auto-resume if we auto-paused
        if (game.phase === 'paused' && game.autoPaused) {
            game.autoPaused = false;
            togglePause();
        }
    }
});

function updateMineSuggestion() {
    const rows = Math.min(Math.max(parseInt(document.getElementById('minesweeper-custom-rows').value) || 10, 4), 30);
    const cols = Math.min(Math.max(parseInt(document.getElementById('minesweeper-custom-cols').value) || 10, 4), 30);
    const currentMines = parseInt(document.getElementById('minesweeper-custom-mines').value) || 1;

    const totalCells = rows * cols;
    const maxMines = Math.max(1, totalCells - 9); // Match the in-game cap (3x3 safe zone)

    // Calculate suggestion based on standard difficulties
    let suggestedMines;
    if (rows === 8 && cols === 8) {
        suggestedMines = 10; // Easy: 8x8 = 10 mines (12.5%)
    } else if (rows === 12 && cols === 12) {
        suggestedMines = 20; // Medium: 12x12 = 20 mines (13.9%)
    } else if (rows === 16 && cols === 16) {
        suggestedMines = 40; // Hard: 16x16 = 40 mines (15.6%)
    } else {
        // For custom sizes, scale between the benchmarks
        const easyCells = 8 * 8;
        const mediumCells = 12 * 12;
        const hardCells = 16 * 16;

        if (totalCells <= easyCells) {
            suggestedMines = Math.floor((totalCells / easyCells) * 10);
        } else if (totalCells <= mediumCells) {
            const ratio = (totalCells - easyCells) / (mediumCells - easyCells);
            suggestedMines = Math.floor(10 + ratio * (20 - 10));
        } else if (totalCells <= hardCells) {
            const ratio = (totalCells - mediumCells) / (hardCells - mediumCells);
            suggestedMines = Math.floor(20 + ratio * (40 - 20));
        } else {
            // For very large boards, use ~15% density
            suggestedMines = Math.floor(totalCells * 0.15);
        }
    }

    const suggestionEl = document.getElementById('mine-suggestion');
    suggestionEl.textContent = currentMines > maxMines
        ? `Maximum: ${maxMines} mines`
        : `Suggested: ${suggestedMines} mines`;
}
