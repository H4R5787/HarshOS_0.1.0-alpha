import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';

type GameId = 'snake' | 'tictactoe' | 'memory' | 'reaction';

const GAMES: Array<{ id: GameId; label: string }> = [
  { id: 'snake', label: 'Snake' },
  { id: 'tictactoe', label: 'Tic-Tac-Toe' },
  { id: 'memory', label: 'Memory Match' },
  { id: 'reaction', label: 'Reaction Test' },
];

/* ================= Snake ================= */
const GRID = 14;
type Pt = { x: number; y: number };

const SnakeGame: React.FC = () => {
  const [snake, setSnake] = useState<Pt[]>([
    { x: 6, y: 7 },
    { x: 5, y: 7 },
    { x: 4, y: 7 },
  ]);
  const [food, setFood] = useState<Pt>({ x: 10, y: 7 });
  const [score, setScore] = useState(0);
  const [running, setRunning] = useState(true);
  const [over, setOver] = useState(false);
  const dirRef = useRef<Pt>({ x: 1, y: 0 });

  const spawnFood = useCallback((body: Pt[]): Pt => {
    for (let i = 0; i < 60; i++) {
      const p = { x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID) };
      if (!body.some((s) => s.x === p.x && s.y === p.y)) return p;
    }
    return { x: 0, y: 0 };
  }, []);

  const reset = () => {
    const start = [
      { x: 6, y: 7 },
      { x: 5, y: 7 },
      { x: 4, y: 7 },
    ];
    dirRef.current = { x: 1, y: 0 };
    setSnake(start);
    setFood(spawnFood(start));
    setScore(0);
    setOver(false);
    setRunning(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, Pt> = {
        ArrowUp: { x: 0, y: -1 },
        w: { x: 0, y: -1 },
        ArrowDown: { x: 0, y: 1 },
        s: { x: 0, y: 1 },
        ArrowLeft: { x: -1, y: 0 },
        a: { x: -1, y: 0 },
        ArrowRight: { x: 1, y: 0 },
        d: { x: 1, y: 0 },
      };
      const next = map[e.key];
      if (!next) return;
      if (e.key.startsWith('Arrow')) e.preventDefault();
      if (next.x === -dirRef.current.x && next.y === -dirRef.current.y) return;
      dirRef.current = next;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!running || over) return;
    const id = window.setInterval(() => {
      setSnake((prev) => {
        const head = { x: prev[0].x + dirRef.current.x, y: prev[0].y + dirRef.current.y };
        if (head.x < 0 || head.y < 0 || head.x >= GRID || head.y >= GRID || prev.some((p) => p.x === head.x && p.y === head.y)) {
          setOver(true);
          setRunning(false);
          return prev;
        }
        const ate = head.x === food.x && head.y === food.y;
        const next = ate ? [head, ...prev] : [head, ...prev.slice(0, -1)];
        if (ate) {
          setScore((s) => s + 10);
          setFood(spawnFood(next));
        }
        return next;
      });
    }, 150);
    return () => window.clearInterval(id);
  }, [running, over, food, spawnFood]);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center justify-between w-full max-w-[308px] text-xs font-mono">
        <span className="tabular-nums font-semibold">Score: {score}</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => !over && setRunning((r) => !r)}
            className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {over ? 'Game Over' : running ? 'Pause' : 'Resume'}
          </button>
          <button
            type="button"
            onClick={reset}
            aria-label="Restart Snake"
            className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        className="grid gap-0.5 p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#090d14]"
        style={{ gridTemplateColumns: `repeat(${GRID}, 18px)` }}
      >
        {Array.from({ length: GRID * GRID }).map((_, idx) => {
          const x = idx % GRID;
          const y = Math.floor(idx / GRID);
          const isHead = snake[0].x === x && snake[0].y === y;
          const isBody = snake.some((p, i) => i > 0 && p.x === x && p.y === y);
          const isFood = food.x === x && food.y === y;
          return (
            <div
              key={idx}
              className={`w-[18px] h-[18px] rounded-[3px] ${
                isHead
                  ? 'bg-emerald-400'
                  : isBody
                    ? 'bg-emerald-600/90'
                    : isFood
                      ? 'bg-rose-500'
                      : 'bg-slate-200/70 dark:bg-slate-800/50'
              }`}
            />
          );
        })}
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">Use Arrow keys or W/A/S/D to steer.</p>
    </div>
  );
};

/* ================= Tic-Tac-Toe (Minimax AI) ================= */
type Mark = 'X' | 'O' | null;
const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function checkWinner(board: Mark[]): Mark | 'draw' {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  return board.every(Boolean) ? 'draw' : null;
}

function minimax(board: Mark[], isAi: boolean): number {
  const res = checkWinner(board);
  if (res === 'O') return 1;
  if (res === 'X') return -1;
  if (res === 'draw') return 0;

  let best = isAi ? -Infinity : Infinity;
  for (let i = 0; i < 9; i++) {
    if (board[i]) continue;
    board[i] = isAi ? 'O' : 'X';
    const score = minimax(board, !isAi);
    board[i] = null;
    best = isAi ? Math.max(best, score) : Math.min(best, score);
  }
  return best;
}

const TicTacToeGame: React.FC = () => {
  const [board, setBoard] = useState<Mark[]>(Array(9).fill(null));
  const winner = checkWinner(board);

  const play = (idx: number) => {
    if (board[idx] || winner) return;
    const next = [...board];
    next[idx] = 'X';
    if (!checkWinner(next)) {
      let bestScore = -Infinity;
      let move = -1;
      for (let i = 0; i < 9; i++) {
        if (next[i]) continue;
        next[i] = 'O';
        const score = minimax(next, false);
        next[i] = null;
        if (score > bestScore) {
          bestScore = score;
          move = i;
        }
      }
      if (move !== -1) next[move] = 'O';
    }
    setBoard(next);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="text-xs font-mono font-semibold">
        {winner === 'draw' ? 'Draw — evenly matched.' : winner === 'X' ? 'You win!' : winner === 'O' ? 'Minimax AI wins.' : 'Your turn (X)'}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {board.map((cell, i) => (
          <button
            key={i}
            type="button"
            onClick={() => play(i)}
            className={`w-20 h-20 rounded-xl border text-2xl font-bold font-mono cursor-pointer transition-colors ${
              cell === 'X'
                ? 'border-sky-500/40 bg-sky-500/10 text-sky-500'
                : cell === 'O'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#131a26] hover:border-sky-500/60'
            }`}
          >
            {cell}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setBoard(Array(9).fill(null))}
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
      >
        <RotateCcw className="w-3.5 h-3.5" /> Reset Board
      </button>
    </div>
  );
};

/* ================= Memory Match ================= */
const SEC_TERMS = ['DAST', 'SSO', 'MFA', 'API', 'SQL', 'SSH', 'TCP', 'XSS'];

interface Card {
  id: number;
  term: string;
  matched: boolean;
}

function makeDeck(): Card[] {
  const raw = [...SEC_TERMS, ...SEC_TERMS];
  for (let i = raw.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [raw[i], raw[j]] = [raw[j], raw[i]];
  }
  return raw.map((term, id) => ({ id, term, matched: false }));
}

const MemoryGame: React.FC = () => {
  const [deck, setDeck] = useState<Card[]>(makeDeck);
  const [flipped, setFlipped] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const reset = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setDeck(makeDeck());
    setFlipped([]);
    setMoves(0);
  };

  const flipCard = (id: number) => {
    if (flipped.length === 2 || flipped.includes(id)) return;
    const card = deck.find((c) => c.id === id);
    if (!card || card.matched) return;

    const next = [...flipped, id];
    setFlipped(next);

    if (next.length === 2) {
      setMoves((m) => m + 1);
      const [aId, bId] = next;
      const a = deck.find((c) => c.id === aId)!;
      const b = deck.find((c) => c.id === bId)!;
      if (a.term === b.term) {
        setDeck((prev) => prev.map((c) => (c.id === aId || c.id === bId ? { ...c, matched: true } : c)));
        setFlipped([]);
      } else {
        timerRef.current = window.setTimeout(() => setFlipped([]), 650);
      }
    }
  };

  const allMatched = deck.every((c) => c.matched);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center justify-between w-full max-w-[320px] text-xs font-mono">
        <span className="tabular-nums">{allMatched ? `Cleared in ${moves} moves!` : `Moves: ${moves}`}</span>
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" /> New Deck
        </button>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {deck.map((c) => {
          const shown = c.matched || flipped.includes(c.id);
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => flipCard(c.id)}
              className={`w-[72px] h-[64px] rounded-xl border font-mono text-xs font-bold transition-colors cursor-pointer ${
                c.matched
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : shown
                    ? 'border-sky-500/60 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-[#131a26] hover:border-sky-500/50 text-slate-400'
              }`}
            >
              {shown ? c.term : '?'}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ================= Reaction Test ================= */
const ReactionGame: React.FC = () => {
  const [phase, setPhase] = useState<'idle' | 'waiting' | 'go' | 'early' | 'done'>('idle');
  const [ms, setMs] = useState<number | null>(null);
  const [best, setBest] = useState<number | null>(null);
  const goTimeRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handlePress = () => {
    if (phase === 'idle' || phase === 'early' || phase === 'done') {
      setPhase('waiting');
      const delay = 1400 + Math.random() * 2400;
      timerRef.current = window.setTimeout(() => {
        goTimeRef.current = performance.now();
        setPhase('go');
      }, delay);
    } else if (phase === 'waiting') {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      setPhase('early');
    } else if (phase === 'go') {
      const elapsed = Math.round(performance.now() - goTimeRef.current);
      setMs(elapsed);
      setBest((prev) => (prev === null ? elapsed : Math.min(prev, elapsed)));
      setPhase('done');
    }
  };

  const bgClass =
    phase === 'go'
      ? 'bg-emerald-600 text-white'
      : phase === 'waiting'
        ? 'bg-rose-600 text-white'
        : phase === 'early'
          ? 'bg-amber-500 text-slate-950'
          : 'bg-sky-600 text-white';

  const label =
    phase === 'idle'
      ? 'Click to Start'
      : phase === 'waiting'
        ? 'Wait for green...'
        : phase === 'go'
          ? 'CLICK NOW!'
          : phase === 'early'
            ? 'Too soon — click to retry'
            : `${ms} ms — Click to try again`;

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-sm">
      <button
        type="button"
        onClick={handlePress}
        className={`w-full h-48 rounded-2xl font-semibold text-lg transition-colors cursor-pointer tabular-nums shadow-lg ${bgClass}`}
      >
        {label}
      </button>
      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
        {best !== null ? `Session best: ${best} ms` : 'Measure your click reflex in milliseconds.'}
      </div>
    </div>
  );
};

export const ArcadeApp: React.FC = () => {
  const [activeGame, setActiveGame] = useState<GameId>('snake');

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#0d1219] text-slate-900 dark:text-slate-100">
      <div className="flex items-center gap-1 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#101620] shrink-0 overflow-x-auto os-scroll">
        {GAMES.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => setActiveGame(g.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer shrink-0 transition-colors ${
              activeGame === g.id
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
            }`}
          >
            {g.label}
          </button>
        ))}
      </div>

      <div className="os-scroll flex-1 overflow-y-auto flex items-center justify-center p-6">
        {activeGame === 'snake' && <SnakeGame />}
        {activeGame === 'tictactoe' && <TicTacToeGame />}
        {activeGame === 'memory' && <MemoryGame />}
        {activeGame === 'reaction' && <ReactionGame />}
      </div>
    </div>
  );
};
