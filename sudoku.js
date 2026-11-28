import { prepareSudokuGuest, readSudokuRecord, submitSudokuTime } from './sudoku-records.js?v=35643d27';

const testSudoku = {
    difficulty: 1,
    givens: '123056789456789123789123456234567891567891234891234567345678912678912345912345678',
    solution: '123456789456789123789123456234567891567891234891234567345678912678912345912345678',
};

const sudokuPuzzles = [
    {
        difficulty: 1,
        givens: '534670012602195008198002560800060023400803001703020806960500284007419605340286079',
        solution: '534678912672195348198342567859761423426853791713924856961537284287419635345286179',
    },
    {
        difficulty: 2,
        givens: '030000740591000000000000059800200900700080302003509000000000000900760430675834090',
        solution: '238951746591647823467328159846213975759486312123579684384192567912765438675834291',
    },
    {
        difficulty: 2,
        givens: '041050809060809004002000300230008007080540060504003008400000002000081000007900000',
        solution: '741356829365829714892714356236198547189547263574263198418675932923481675657932481',
    },
    {
        difficulty: 3,
        givens: '004100000000009702007603080002000000800420306600500040720085000000900600400000000',
        solution: '984172563365849712217653489142736958859421376673598241726385194538914627491267835',
    },
    {
        difficulty: 3,
        givens: '400000300098060240000000019300200005010000700856000920021000000085600100600720000',
        solution: '472198356198563247563472819347219685219856734856347921721985463985634172634721598',
    },
];

const puzzleList = document.querySelector('.sudoku-list');
const puzzleTemplate = document.querySelector('#sudoku-card');
const resultDialog = document.querySelector('.sudoku-result-dialog');
const resultLoader = resultDialog.querySelector('.sudoku-result-loader');
const resultMessage = resultDialog.querySelector('.sudoku-result-text');
const resultActions = resultDialog.querySelector('form');
const resultButton = resultDialog.querySelector('button');
const difficultyLabels = ['лёгкая', 'средняя', 'сложная'];
const pendingResults = [];
let activeResult;

function renderResult() {
    resultMessage.textContent = activeResult.message;
    resultMessage.classList.toggle('sudoku-result-text--loading', activeResult.loading);
    resultLoader.hidden = !activeResult.loading;
    resultActions.hidden = activeResult.waiting;
    resultButton.textContent = activeResult.buttonLabel;
}

function openNextResult() {
    activeResult = pendingResults.shift();
    renderResult();
    resultDialog.showModal();
}

function showResult(restart) {
    const result = {
        message: 'Проверяем рекорд…',
        buttonLabel: 'Закрыть',
        loading: true,
        waiting: true,
        restart,
    };
    pendingResults.push(result);
    if (!activeResult) openNextResult();

    const showSlowMessage = window.setTimeout(() => {
        result.loading = false;
        result.message = 'ебт, я че-то нахувертил, ща еще чуть-чуть';
        if (activeResult === result) renderResult();
    }, 2000);

    const unlock = window.setTimeout(() => {
        result.waiting = false;
        if (activeResult === result) renderResult();
    }, 8000);

    return updatedMessage => {
        window.clearTimeout(showSlowMessage);
        window.clearTimeout(unlock);
        result.loading = false;
        result.waiting = false;
        result.message = updatedMessage;
        result.buttonLabel = 'Ура!';
        if (activeResult === result) {
            renderResult();
        } else if (!activeResult && document.activeElement === document.body) {
            restart.focus({ preventScroll: true });
        }
    };
}

resultDialog.addEventListener('cancel', event => {
    if (activeResult?.waiting) event.preventDefault();
});

resultDialog.addEventListener('close', () => {
    const { restart } = activeResult;
    activeResult = undefined;
    if (pendingResults.length) {
        openNextResult();
    } else {
        restart.focus({ preventScroll: true });
    }
});

function formatSudokuTime(milliseconds) {
    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return [minutes, seconds].map(value => String(value).padStart(2, '0')).join(':');
}

function createSudokuCard(puzzle, number) {
    const card = puzzleTemplate.content.firstElementChild.cloneNode(true);
    const title = card.querySelector('h2');
    const stars = card.querySelector('.sudoku-stars');
    const record = card.querySelector('.sudoku-record');
    const timer = card.querySelector('.sudoku-timer');
    const grid = card.querySelector('.sudoku-grid');
    const startCover = card.querySelector('.sudoku-start-cover');
    const solvedCover = card.querySelector('.sudoku-solved-cover');
    const start = card.querySelector('.sudoku-start');
    const keypad = card.querySelector('.sudoku-keypad');
    const controls = card.querySelector('.sudoku-controls');
    const undo = card.querySelector('.sudoku-undo');
    const restart = card.querySelector('.sudoku-restart');
    const error = card.querySelector('.sudoku-error');
    const recordNotice = card.querySelector('.sudoku-record-notice');
    const isTestPuzzle = number === 0;
    let testBest = Infinity;
    let knownBest = Infinity;
    let submittedResult = false;
    let startedAt = null;
    let timerInterval;
    let selectedCell = null;
    const moves = [];

    title.id = `sudoku-title-${number}`;
    title.textContent = `Судоку ${number}`;
    card.setAttribute('aria-labelledby', title.id);
    stars.textContent = '★'.repeat(puzzle.difficulty) + '☆'.repeat(3 - puzzle.difficulty);
    stars.setAttribute('aria-label', `Сложность: ${difficultyLabels[puzzle.difficulty - 1]}`);

    const inputs = [];
    const cells = Array.from(puzzle.givens, (digit, position) => {
        if (digit !== '0') {
            const given = document.createElement('span');
            given.className = 'sudoku-cell sudoku-given';
            given.textContent = digit;
            return given;
        }

        const input = document.createElement('input');
        input.className = 'sudoku-cell';
        input.type = 'text';
        input.inputMode = 'none';
        input.autocomplete = 'off';
        input.setAttribute('aria-label', `Строка ${Math.floor(position / 9) + 1}, столбец ${position % 9 + 1}`);
        inputs.push({ input, position, value: '' });
        return input;
    });
    grid.append(...cells);

    function showRecord(best) {
        knownBest = best;
        record.textContent = Number.isFinite(best) ? formatSudokuTime(best) : 'пока нет';
    }

    async function loadRecord() {
        if (isTestPuzzle) return;

        record.textContent = 'загрузка…';
        try {
            const best = await readSudokuRecord(puzzle.givens);
            if (!submittedResult) showRecord(best);
        } catch {
            if (!submittedResult) record.textContent = 'недоступен';
        }
    }

    function submitTime(elapsed) {
        if (!isTestPuzzle) return submitSudokuTime(puzzle.givens, elapsed, knownBest);

        const newRecord = elapsed < testBest;
        testBest = Math.min(testBest, elapsed);
        return { best: testBest, newRecord };
    }

    function selectCell(cell) {
        selectedCell?.input.classList.remove('sudoku-selected');
        selectedCell = cell;
        selectedCell?.input.classList.add('sudoku-selected');
        keypad.disabled = !selectedCell;
    }

    function startPuzzle(event) {
        window.clearInterval(timerInterval);
        startedAt = performance.now();
        timer.textContent = '00:00';
        timerInterval = window.setInterval(() => {
            timer.textContent = formatSudokuTime(performance.now() - startedAt);
        }, 200);
        error.textContent = '';
        recordNotice.textContent = '';
        startCover.hidden = true;
        solvedCover.hidden = true;
        controls.hidden = false;
        restart.textContent = 'Начать сначала';
        moves.length = 0;
        undo.disabled = true;
        grid.inert = false;
        selectCell(null);
        keypad.hidden = false;
        for (const cell of inputs) {
            cell.value = '';
            cell.input.value = '';
            cell.input.readOnly = false;
        }
        if (event.detail === 0) inputs[0].input.focus({ preventScroll: true });
        if (!isTestPuzzle) {
            prepareSudokuGuest().catch(() => {
                // Retry sign-in when the player finishes.
            });
        }
    }

    function updateCell(cell, value, remember = true) {
        cell.input.value = value;
        if (cell.value === value) return;

        if (remember) moves.push({ cell, value: cell.value });
        cell.value = value;
        undo.disabled = moves.length === 0;
        checkPuzzle();
    }

    async function checkPuzzle() {
        if (inputs.some(({ value }) => !value)) {
            error.textContent = '';
            return;
        }
        if (inputs.some(({ value, position }) => value !== puzzle.solution[position])) {
            error.textContent = 'ха, лох. есть ошибки. пробуй еще!';
            return;
        }

        const elapsed = Math.max(1, Math.floor(performance.now() - startedAt));
        window.clearInterval(timerInterval);
        startedAt = null;
        timer.textContent = formatSudokuTime(elapsed);
        error.textContent = '';
        recordNotice.textContent = 'Проверяем рекорд…';
        solvedCover.hidden = false;
        for (const { input } of inputs) input.readOnly = true;
        selectCell(null);
        keypad.hidden = true;
        undo.disabled = true;
        restart.textContent = 'Играть ещё раз';
        restart.disabled = true;
        const updateResult = showResult(restart);

        let message;
        try {
            const { best, newRecord } = await submitTime(elapsed);
            submittedResult = true;
            showRecord(best);
            recordNotice.textContent = newRecord ? 'Новый рекорд.' : '';
            message = newRecord
                ? 'ебать, рекорд! умница!'
                : 'не рекорд, но тоже ниче, молодец';
        } catch {
            recordNotice.textContent = 'Рекорд не удалось проверить.';
            message = 'бля, короче, хуй пойми какой рекорд, я все сломал нахрен';
        }
        restart.disabled = false;
        updateResult(message);
    }

    keypad.addEventListener('click', event => {
        const key = event.target.closest('button[data-digit]');
        if (!key || !selectedCell || startedAt === null) return;
        updateCell(selectedCell, key.dataset.digit);
    });

    undo.addEventListener('click', () => {
        const move = moves.pop();
        if (!move) return;

        updateCell(move.cell, move.value, false);
        move.cell.input.focus({ preventScroll: true });
    });

    document.addEventListener('click', event => {
        if (!selectedCell) return;

        const target = event.target.closest?.('.sudoku-cell, .sudoku-keypad button, .sudoku-controls button');
        if (target && card.contains(target)) return;

        selectedCell.input.blur();
        selectCell(null);
    });

    for (const cell of inputs) {
        const { input, position } = cell;
        input.addEventListener('focus', () => {
            if (startedAt !== null) selectCell(cell);
        });
        input.addEventListener('input', event => {
            if (startedAt === null) return;
            const value = /^[1-9]$/.test(event.data) ? event.data : input.value;
            updateCell(cell, value.replace(/[^1-9]/g, '').slice(-1));
        });
        input.addEventListener('keydown', event => {
            const direction = {
                ArrowLeft: [0, -1],
                ArrowRight: [0, 1],
                ArrowUp: [-1, 0],
                ArrowDown: [1, 0],
            }[event.key];
            if (!direction || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;

            event.preventDefault();
            const [rowStep, columnStep] = direction;
            let row = Math.floor(position / 9) + rowStep;
            let column = position % 9 + columnStep;
            while (row >= 0 && row < 9 && column >= 0 && column < 9) {
                const cell = cells[row * 9 + column];
                if (cell instanceof HTMLInputElement) {
                    cell.focus();
                    break;
                }
                row += rowStep;
                column += columnStep;
            }
        });
    }

    start.addEventListener('click', startPuzzle);
    restart.addEventListener('click', startPuzzle);
    loadRecord();
    return card;
}

const localPreview = ['localhost', 'localhost.', '127.0.0.1', '[::1]'].includes(location.hostname);
if (localPreview) puzzleList.append(createSudokuCard(testSudoku, 0));
puzzleList.append(...sudokuPuzzles.map((puzzle, index) => createSudokuCard(puzzle, index + 1)));
