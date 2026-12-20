// Gemeinsame Spiellogik (Browser + Server). Spieler: 1 = X, 2 = O, 0 = leer.
export const GAMES = {
  tictactoe: { name: 'Tic-Tac-Toe', cols: 3, rows: 3 },
  connect4: { name: 'Vier gewinnt', cols: 7, rows: 6 },
};

export function newBoard(game) {
  const g = GAMES[game];
  return Array(g.cols * g.rows).fill(0);
}

// Gibt "Züge" zurück: Tic-Tac-Toe = Zellen 0-8, Vier gewinnt = Spalten 0-6
export function legalMoves(game, board) {
  const g = GAMES[game];
  const out = [];
  if (game === 'tictactoe') {
    board.forEach((v, i) => v === 0 && out.push(i));
  } else {
    for (let c = 0; c < g.cols; c++) if (board[c] === 0) out.push(c);
  }
  return out;
}

// Gibt { board, cell } zurück (cell = tatsächlich belegte Zelle)
export function applyMove(game, board, move, player) {
  const g = GAMES[game];
  const b = board.slice();
  let cell = move;
  if (game === 'connect4') {
    cell = -1;
    for (let r = g.rows - 1; r >= 0; r--) {
      if (b[r * g.cols + move] === 0) { cell = r * g.cols + move; break; }
    }
    if (cell < 0) throw new Error('Spalte voll');
  } else if (b[move] !== 0) {
    throw new Error('Feld belegt');
  }
  b[cell] = player;
  return { board: b, cell };
}

const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];

// { winner: 1|2|0(unentschieden)|null, line: [cells] }
export function result(game, board) {
  const g = GAMES[game];
  const need = game === 'tictactoe' ? 3 : 4;
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const p = board[r * g.cols + c];
      if (!p) continue;
      for (const [dc, dr] of DIRS) {
        const line = [];
        for (let k = 0; k < need; k++) {
          const cc = c + dc * k, rr = r + dr * k;
          if (cc < 0 || cc >= g.cols || rr < 0 || rr >= g.rows) break;
          if (board[rr * g.cols + cc] !== p) break;
          line.push(rr * g.cols + cc);
        }
        if (line.length === need) return { winner: p, line };
      }
    }
  }
  if (board.every((v) => v !== 0)) return { winner: 0, line: [] };
  // Vier gewinnt: Brett ist erst voll, wenn die oberste Reihe voll ist (deckt obiges ab)
  return { winner: null, line: [] };
}

const SYM = { 0: '.', 1: 'X', 2: 'O' };

// Textdarstellung fürs Modell. Züge werden 1-basiert angezeigt.
export function renderBoard(game, board) {
  const g = GAMES[game];
  const lines = [];
  if (game === 'connect4') lines.push('1 2 3 4 5 6 7');
  for (let r = 0; r < g.rows; r++) {
    const row = [];
    for (let c = 0; c < g.cols; c++) {
      const v = board[r * g.cols + c];
      row.push(game === 'tictactoe' && v === 0 ? String(r * g.cols + c + 1) : SYM[v]);
    }
    lines.push(row.join(' '));
  }
  return lines.join('\n');
}

export function buildPrompt(game, board, player) {
  const legal = legalMoves(game, board).map((m) => m + 1);
  const me = SYM[player];
  const rules = game === 'tictactoe'
    ? 'Tic-Tac-Toe auf 3x3. Wer zuerst 3 Zeichen in einer Reihe, Spalte oder Diagonale hat, gewinnt. Leere Felder zeigen ihre Nummer (1-9).'
    : 'Vier gewinnt auf 7 Spalten x 6 Reihen. Steine fallen in der gewählten Spalte nach unten. Wer zuerst 4 Steine in einer Reihe (waagerecht, senkrecht, diagonal) hat, gewinnt. "." ist leer. Du wählst eine Spalte (1-7).';
  const system = `Du spielst ${GAMES[game].name} gegen einen anderen KI-Gegner. ${rules} Antworte mit höchstens einem kurzen Satz Begründung (Deutsch) und schreibe in die letzte Zeile exakt: MOVE: <Zahl>`;
  const user = `Aktuelles Brett:\n${renderBoard(game, board)}\n\nDu spielst ${me}. Erlaubte Züge: ${legal.join(', ')}.\nDein Zug?`;
  return { system, user, legal };
}

// Extrahiert den Zug (0-basiert) aus der Modellantwort oder null
export function parseMove(text, legal0) {
  const clean = String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '');
  let m = [...clean.matchAll(/MOVE:\s*\**\s*(\d+)/gi)].pop();
  if (!m) m = [...clean.matchAll(/(\d+)/g)].pop();
  if (!m) return null;
  const mv = parseInt(m[1], 10) - 1;
  return legal0.includes(mv) ? mv : null;
}
