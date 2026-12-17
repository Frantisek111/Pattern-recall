'use strict';

const byId = id => document.getElementById(id);
const board = byId('board');
const mode = byId('game-mode');
const session = byId('session');
const start = byId('start');
const check = byId('check');
const settings = {
  easy: { size: 3, preview: 2000, flash: 650 },
  medium: { size: 4, preview: 1800, flash: 550 },
  hard: { size: 5, preview: 1500, flash: 450 }
};
const challengeLength = 5;
const gap = 200;
let level = 'easy';
let phase, round, score, streak, perfectRounds, best;
let pattern = [];
let picks = [];
let frame;
let sessionDate;

function isSequence() { return mode.value === 'sequence'; }
function isChallenge() { return session.value !== 'open'; }

function localDate(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

// FNV-1a seeds a repeatable xorshift32 generator for each daily round.
function dailyRandom(seed) {
  let state = 2166136261;
  for (const character of seed) state = Math.imul(state ^ character.charCodeAt(0), 16777619);
  if (!state) state = 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function recordKey() {
  if (session.value === 'daily') return ['pattern-recall-daily', sessionDate, mode.value, level].join('-');
  const prefix = isChallenge() ? 'pattern-recall-five-best-' : 'pattern-recall-best-';
  return prefix + (isSequence() ? 'sequence-' : '') + level;
}

function readBest() {
  try { return Number(localStorage.getItem(recordKey())) || 0; }
  catch { return 0; }
}

function updateStats() {
  byId('score').textContent = score;
  byId('streak').textContent = streak;
  byId('best').textContent = best;
  byId('round').textContent = isChallenge() ? round + ' / ' + challengeLength : round;
  const progress = byId('progress');
  progress.hidden = !isChallenge();
  progress.replaceChildren();
  for (let i = 1; i <= challengeLength; i++) {
    const segment = document.createElement('span');
    if (i <= byId('scorecard').childElementCount) segment.className = 'done';
    else if (i === round) segment.className = 'current';
    progress.append(segment);
  }
}

function cell(number) { return board.children[number - 1]; }

function updateSelection() {
  const count = settings[level].size;
  byId('count').textContent = picks.length + ' / ' + count + ' selected';
  check.disabled = phase !== 'guessing' || picks.length !== count;
  byId('review').hidden = !isSequence() || !['guessing', 'finished', 'complete'].includes(phase);
  byId('edits').hidden = phase !== 'guessing';
  byId('undo').disabled = byId('clear').disabled = !picks.length;
  byId('picks').textContent = picks.join(' → ') || '—';
  for (const button of board.children) {
    const chosen = picks.includes(Number(button.value));
    button.classList.toggle('chosen', chosen);
    button.setAttribute('aria-pressed', String(chosen));
  }
}

function reset() {
  cancelAnimationFrame(frame);
  phase = 'ready';
  round = score = streak = perfectRounds = 0;
  const today = new Date();
  sessionDate = localDate(today);
  const daily = session.value === 'daily';
  byId('best-label').textContent = daily ? 'Daily best' : 'Best score';
  byId('daily-info').hidden = !daily;
  byId('daily-info').textContent = today.toLocaleDateString(undefined, {month:'short', day:'numeric'}) + ' · Five repeatable rounds';
  byId('scorecard').replaceChildren();
  byId('scorecard').hidden = true;
  best = readBest();
  picks = [];
  pattern = [];
  const {size} = settings[level];
  board.replaceChildren();
  board.style.gridTemplateColumns = 'repeat(' + size + ', 1fr)';
  for (let number = 1; number <= size * size; number++) {
    const button = document.createElement('button');
    button.value = button.textContent = number;
    button.className = 'cell';
    button.setAttribute('aria-label', 'Square ' + number);
    button.disabled = true;
    board.append(button);
  }
  for (const button of document.querySelectorAll('.difficulty')) {
    const active = button.dataset.level === level;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  byId('difficulty-info').textContent = size + ' × ' + size + ' grid · ' + size + ' squares';
  byId('mode-description').textContent = isSequence() ? 'Recall the squares in the order they flash.' : 'Recall the highlighted squares in any order.';
  byId('message').textContent = isSequence() ? 'Remember the order' : 'Remember the positions';
  byId('summary').hidden = byId('solution').hidden = true;
  byId('timer-bar').style.transform = 'scaleX(0)';
  start.disabled = false;
  start.textContent = 'Show pattern';
  updateSelection();
  updateStats();
}

function startRound() {
  if (phase === 'complete') reset();
  if (phase !== 'ready' && phase !== 'finished') return;
  phase = 'showing';
  round++;
  picks = [];
  pattern = [];
  const {size, preview, flash} = settings[level];
  const available = Array.from(board.children, button => Number(button.value));
  const random = session.value === 'daily' ? dailyRandom([sessionDate, mode.value, level, round].join('/')) : Math.random;
  while (pattern.length < size) {
    const index = Math.floor(random() * available.length);
    pattern.push(available.splice(index, 1)[0]);
  }
  for (const button of board.children) {
    button.className = 'cell';
    button.textContent = button.value;
    button.setAttribute('aria-label', 'Square ' + button.value);
    button.disabled = true;
  }
  start.disabled = true;
  byId('solution').hidden = true;
  byId('message').textContent = isSequence() ? 'Watch the order of the flashes.' : 'Remember the highlighted squares.';
  updateSelection();
  updateStats();
  const sequence = isSequence();
  const duration = sequence ? size * (flash + gap) - gap : preview;
  const began = performance.now();
  function tick(now) {
    const elapsed = now - began;
    const remaining = Math.max(0, duration - elapsed);
    const step = Math.floor(elapsed / (flash + gap));
    for (const number of pattern) {
      const lit = remaining > 0 && (!sequence || (pattern[step] === number && elapsed % (flash + gap) < flash));
      cell(number).classList.toggle('lit', lit);
    }
    byId('timer-bar').style.transform = 'scaleX(' + remaining / duration + ')';
    if (remaining > 0) {
      frame = requestAnimationFrame(tick);
      return;
    }
    phase = 'guessing';
    for (const button of board.children) button.disabled = false;
    byId('message').textContent = sequence ? 'Select the squares in order.' : 'Select the squares you remember.';
    updateSelection();
    cell(1).focus();
  }
  tick(began);
}

function choose(number) {
  if (phase !== 'guessing') return;
  const index = picks.indexOf(number);
  if (index >= 0 && !isSequence()) picks.splice(index, 1);
  else if (index < 0 && picks.length < pattern.length) picks.push(number);
  updateSelection();
}

function checkAnswer() {
  if (phase !== 'guessing' || picks.length !== pattern.length) return;
  const sequence = isSequence();
  const correct = picks.filter((number, i) => sequence ? number === pattern[i] : pattern.includes(number)).length;
  const perfect = correct === pattern.length;
  const points = correct * 10 + (perfect ? 20 : 0);
  score += points;
  streak = perfect ? streak + 1 : 0;
  if (perfect) perfectRounds++;
  if (isChallenge()) {
    const item = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = 'Round ' + round;
    const total = document.createElement('strong');
    total.textContent = '+' + points;
    item.append(label, total);
    byId('scorecard').append(item);
    byId('scorecard').hidden = false;
  }
  phase = isChallenge() && round === challengeLength ? 'complete' : 'finished';
  if (!isChallenge() || phase === 'complete') {
    best = Math.max(best, readBest(), score);
    try { localStorage.setItem(recordKey(), String(best)); } catch { /* Keep the session best in memory. */ }
  }
  updateStats();
  updateSelection();
  for (const button of board.children) {
    const number = Number(button.value);
    const index = picks.indexOf(number);
    button.disabled = true;
    button.classList.remove('chosen');
    let result;
    if (index >= 0) result = (sequence ? pattern[index] === number : pattern.includes(number)) ? 'correct' : 'wrong';
    else if (pattern.includes(number)) result = 'missed';
    if (result) {
      button.classList.add(result);
      button.textContent = { correct: '✓', wrong: '×', missed: '!' }[result];
      button.setAttribute('aria-label', 'Square ' + number + ', ' + result);
    }
  }
  byId('message').textContent = (perfect ? 'Perfect' : correct + '/' + pattern.length + ' correct') + ' · +' + points + ' points';
  if (sequence) {
    const mismatch = pattern.findIndex((number, i) => picks[i] !== number);
    const solution = byId('solution');
    solution.textContent = 'Correct sequence: ' + pattern.join(' → ');
    if (mismatch >= 0) solution.textContent += '. First mismatch at position ' + (mismatch + 1) + ': expected ' + pattern[mismatch] + ', picked ' + picks[mismatch] + '.';
    solution.hidden = false;
  }
  if (phase === 'complete') {
    byId('summary').textContent = 'Challenge complete · ' + score + ' points · ' + perfectRounds + ' of ' + challengeLength + ' perfect rounds';
    byId('summary').hidden = false;
  }
  start.textContent = phase === 'complete' ? 'Play again' : 'Next round';
  start.disabled = false;
  start.focus();
}

start.addEventListener('click', startRound);
check.addEventListener('click', checkAnswer);
byId('reset').addEventListener('click', reset);
mode.addEventListener('change', reset);
session.addEventListener('change', reset);
for (const button of document.querySelectorAll('.difficulty')) {
  button.addEventListener('click', () => {
    if (level === button.dataset.level) return;
    level = button.dataset.level;
    reset();
  });
}
board.addEventListener('click', event => {
  const button = event.target.closest('.cell');
  if (button) choose(Number(button.value));
});
board.addEventListener('keydown', event => {
  const button = event.target.closest('.cell');
  if (!button || phase !== 'guessing' || event.altKey || event.ctrlKey || event.metaKey) return;
  const index = Number(button.value) - 1;
  const size = settings[level].size;
  const column = index % size;
  let next = index;
  switch (event.key) {
    case 'ArrowLeft': if (column > 0) next--; break;
    case 'ArrowRight': if (column < size - 1) next++; break;
    case 'ArrowUp': if (index >= size) next -= size; break;
    case 'ArrowDown': if (index + size < size * size) next += size; break;
    default: return;
  }
  event.preventDefault();
  cell(next + 1).focus();
});
byId('undo').addEventListener('click', () => { picks.pop(); updateSelection(); });
byId('clear').addEventListener('click', () => { picks = []; updateSelection(); });
document.addEventListener('keydown', event => {
  if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || event.target.closest('select')) return;
  if (event.key.toLowerCase() === 'r') reset();
  if (level === 'easy' && /^[1-9]$/.test(event.key)) choose(Number(event.key));
});
reset();
