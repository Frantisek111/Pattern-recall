
// HTML elements

const board = document.querySelector('#board');
const message = document.querySelector('#message');

const start = document.querySelector('#start');
const check = document.querySelector('#check');
const reset = document.querySelector('#reset');

const scoreDisplay = document.querySelector('#score');
const streakDisplay = document.querySelector('#streak');
const bestDisplay = document.querySelector('#best-score');
const roundDisplay = document.querySelector('#round');

const selectedCount = document.querySelector('#selected-count');
const timerBar = document.querySelector('#timer-bar');
const difficultyInfo = document.querySelector('#difficulty-info');

const difficultyButtons = document.querySelectorAll('.difficulty');


// Difficulty settings

const difficulties = {

    easy: {
        size: 3,
        count: 3,
        time: 2000
    },

    medium: {
        size: 4,
        count: 4,
        time: 1800
    },

    hard: {
        size: 5,
        count: 5,
        time: 1500
    }

};


// Game variables

let difficulty = 'easy';

let pattern = [];
let phase = 'ready';

let score = 0;
let streak = 0;
let round = 0;

let animationFrame = null;

const guesses = new Set();
const cells = new Map();


// Get current difficulty settings

function getSettings() {
    return difficulties[difficulty];
}


// Load best score from browser

function loadBestScore() {

    try {

        const savedScore = localStorage.getItem(
            `pattern-recall-best-${difficulty}`
        );

        return Number(savedScore) || 0;

    } catch (error) {

        return 0;

    }

}


let bestScore = loadBestScore();


// Save best score

function saveBestScore() {

    try {

        localStorage.setItem(
            `pattern-recall-best-${difficulty}`,
            String(bestScore)
        );

    } catch (error) {

        console.warn('Could not save best score.');

    }

}


// Update statistics

function updateStatistics() {

    scoreDisplay.textContent = score;
    streakDisplay.textContent = streak;
    bestDisplay.textContent = bestScore;
    roundDisplay.textContent = round;

}


// Change game message

function setMessage(text, type = '') {

    message.textContent = text;
    message.className = type;

}


// Update selected squares counter

function updateSelectedCount() {

    const settings = getSettings();

    selectedCount.textContent =
        `${guesses.size} / ${settings.count} selected`;

}


// Create game board

function createBoard() {

    const settings = getSettings();

    board.innerHTML = '';
    cells.clear();

    board.style.gridTemplateColumns =
        `repeat(${settings.size}, 1fr)`;

    const totalSquares = settings.size * settings.size;

    for (let number = 1; number <= totalSquares; number++) {

        const button = document.createElement('button');

        button.type = 'button';
        button.className = 'cell';
        button.textContent = number;

        button.dataset.number = number;

        button.setAttribute(
            'aria-label',
            `Square ${number}`
        );

        button.setAttribute(
            'aria-pressed',
            'false'
        );

        button.disabled = true;

        cells.set(number, button);

        board.appendChild(button);

    }

}


// Clear previous square styles

function clearBoard() {

    for (const [number, button] of cells) {

        button.className = 'cell';

        button.textContent = number;

        button.setAttribute(
            'aria-label',
            `Square ${number}`
        );

        button.setAttribute(
            'aria-pressed',
            'false'
        );

        button.disabled = true;

    }

}


// Enable or disable board

function setBoardEnabled(enabled) {

    for (const button of cells.values()) {

        button.disabled = !enabled;

    }

}


// Generate a random pattern

function makePattern() {

    const settings = getSettings();

    const availableNumbers = [...cells.keys()];

    const newPattern = [];

    while (newPattern.length < settings.count) {

        const randomIndex = Math.floor(
            Math.random() * availableNumbers.length
        );

        const selectedNumber =
            availableNumbers.splice(randomIndex, 1)[0];

        newPattern.push(selectedNumber);

    }

    return newPattern;

}


// Stop the current timer

function stopTimer() {

    if (animationFrame !== null) {

        cancelAnimationFrame(animationFrame);

        animationFrame = null;

    }

    timerBar.style.width = '0%';

}


// Start animated countdown

function startTimer(duration) {

    const startTime = performance.now();

    timerBar.style.width = '100%';

    function updateTimer(currentTime) {

        if (phase !== 'showing') {
            return;
        }

        const elapsed = currentTime - startTime;

        const remaining = Math.max(
            0,
            duration - elapsed
        );

        const percentage =
            (remaining / duration) * 100;

        timerBar.style.width = `${percentage}%`;

        if (remaining > 0) {

            animationFrame =
                requestAnimationFrame(updateTimer);

        } else {

            animationFrame = null;

            hidePattern();

        }

    }

    animationFrame =
        requestAnimationFrame(updateTimer);

}


// Start a new round

function startRound() {

    if (phase === 'showing' || phase === 'guessing') {
        return;
    }

    stopTimer();

    const settings = getSettings();

    guesses.clear();

    clearBoard();

    pattern = makePattern();

    round++;

    phase = 'showing';

    start.disabled = true;
    check.disabled = true;

    setBoardEnabled(false);

    updateStatistics();
    updateSelectedCount();

    setMessage('Remember the highlighted squares!');

    for (const number of pattern) {

        const button = cells.get(number);

        button.classList.add('lit');

        button.setAttribute(
            'aria-label',
            `Square ${number}, highlighted`
        );

    }

    startTimer(settings.time);

}


// Hide the pattern

function hidePattern() {

    for (const [number, button] of cells) {

        button.classList.remove('lit');

        button.setAttribute(
            'aria-label',
            `Square ${number}`
        );

    }

    phase = 'guessing';

    setBoardEnabled(true);

    const settings = getSettings();

    setMessage(
        `Select the ${settings.count} squares you remember.`
    );

    cells.get(1)?.focus();

}


// Handle square selection

function selectSquare(button) {

    if (phase !== 'guessing') {
        return;
    }

    const settings = getSettings();

    const number = Number(button.dataset.number);

    if (guesses.has(number)) {

        guesses.delete(number);

        button.classList.remove('chosen');

        button.setAttribute(
            'aria-pressed',
            'false'
        );

    } else {

        if (guesses.size >= settings.count) {

            setMessage(
                'Maximum selected. Deselect a square first.'
            );

            return;

        }

        guesses.add(number);

        button.classList.add('chosen');

        button.setAttribute(
            'aria-pressed',
            'true'
        );

    }

    updateSelectedCount();

    check.disabled =
        guesses.size !== settings.count;

    if (guesses.size === settings.count) {

        setMessage('Ready to check your answer!');

    } else {

        setMessage(
            `${guesses.size} of ${settings.count} selected.`
        );

    }

}


// Check the player's answer

function checkAnswer() {

    const settings = getSettings();

    if (phase !== 'guessing') {
        return;
    }

    if (guesses.size !== settings.count) {
        return;
    }

    phase = 'finished';

    setBoardEnabled(false);

    let correct = 0;

    for (const number of pattern) {

        if (guesses.has(number)) {

            correct++;

        }

    }

    const perfect = correct === pattern.length;

    // Calculate earned points

    let earnedPoints = correct * 10;

    if (perfect) {

        earnedPoints += 20;

        streak++;

        setMessage(
            `Perfect! +${earnedPoints} points`,
            'success'
        );

    } else {

        streak = 0;

        setMessage(
            `${correct}/${pattern.length} correct. +${earnedPoints} points`,
            'failure'
        );

    }

    score += earnedPoints;


    // Update personal best

    if (score > bestScore) {

        bestScore = score;

        saveBestScore();

    }


    // Display correct and incorrect squares

    for (const [number, button] of cells) {

        const inPattern = pattern.includes(number);

        const selected = guesses.has(number);

        button.classList.remove('chosen');

        if (inPattern && selected) {

            button.classList.add('correct');

            button.textContent = '✓';

            button.setAttribute(
                'aria-label',
                `Square ${number}, correct`
            );

        } else if (selected && !inPattern) {

            button.classList.add('wrong');

            button.textContent = '×';

            button.setAttribute(
                'aria-label',
                `Square ${number}, wrong`
            );

        } else if (inPattern && !selected) {

            button.classList.add('missed');

            button.textContent = '!';

            button.setAttribute(
                'aria-label',
                `Square ${number}, missed`
            );

        }

    }


    // Prepare next round

    check.disabled = true;

    start.disabled = false;
    start.textContent = 'Next round';

    updateStatistics();

    start.focus();

}


// Reset the game

function resetGame() {

    stopTimer();

    phase = 'ready';

    pattern = [];

    guesses.clear();

    score = 0;
    streak = 0;
    round = 0;

    createBoard();

    updateStatistics();
    updateSelectedCount();

    start.disabled = false;
    check.disabled = true;

    start.textContent = 'Show pattern';

    setMessage('Press Show pattern to begin.');

}


// Change difficulty

function changeDifficulty(newDifficulty) {

    if (!difficulties[newDifficulty]) {
        return;
    }

    if (difficulty === newDifficulty) {
        return;
    }

    difficulty = newDifficulty;

    bestScore = loadBestScore();

    const settings = getSettings();

    for (const button of difficultyButtons) {

        const active =
            button.dataset.mode === difficulty;

        button.classList.toggle('active', active);

        button.setAttribute(
            'aria-pressed',
            String(active)
        );

    }

    difficultyInfo.textContent =
        `${settings.size} × ${settings.size} grid · ` +
        `${settings.count} squares · ` +
        `${settings.time / 1000} seconds`;

    resetGame();

}


// Event listeners

start.addEventListener('click', startRound);

check.addEventListener('click', checkAnswer);

reset.addEventListener('click', resetGame);


board.addEventListener('click', event => {

    const button = event.target.closest('.cell');

    if (!button) {
        return;
    }

    selectSquare(button);

});


difficultyButtons.forEach(button => {

    button.addEventListener('click', () => {

        changeDifficulty(button.dataset.mode);

    });

});


// Keyboard shortcuts

document.addEventListener('keydown', event => {

    if (event.repeat) {
        return;
    }

    if (
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.shiftKey
    ) {
        return;
    }

    if (
        event.key.toLowerCase() === 'r' &&
        phase !== 'showing'
    ) {

        resetGame();

    }

    if (phase !== 'guessing') {
        return;
    }

    if (/^[1-9]$/.test(event.key)) {

        const number = Number(event.key);

        const button = cells.get(number);

        if (button) {

            selectSquare(button);

        }

    }

});


// Initialize game

createBoard();

updateStatistics();

updateSelectedCount();

setMessage('Press Show pattern to begin.');
