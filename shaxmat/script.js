const splashEl = document.getElementById("splash");
const menuScreen = document.getElementById("menuScreen");
const gameScreen = document.getElementById("gameScreen");
const gameTitleEl = document.getElementById("gameTitle");
const modeBadgeEl = document.getElementById("modeBadge");
const statusBarEl = document.getElementById("statusBar");
const onlinePanel = document.getElementById("onlinePanel");
const createRoomBtn = document.getElementById("createRoomBtn");
const roomCodeText = document.getElementById("roomCodeText");
const joinCodeInput = document.getElementById("joinCodeInput");
const joinRoomBtn = document.getElementById("joinRoomBtn");
const boardEl = document.getElementById("board");
const flyLayer = document.getElementById("flyLayer");
const backBtn = document.getElementById("backBtn");
const flipBtn = document.getElementById("flipBtn");
const undoBtn = document.getElementById("undoBtn");
const resetBtn = document.getElementById("resetBtn");

// Kirish animatsiyasini yopish
setTimeout(() => {
  splashEl.classList.add("fade-out");
  menuScreen.classList.remove("hidden");
}, 2200);

const chessPieces = {
  p: "♟", r: "♜", n: "♞", b: "♝", q: "♛", k: "♚",
  P: "♙", R: "♖", N: "♘", B: "♗", Q: "♕", K: "♔"
};

let currentGame = "chess"; // "chess" | "checkers"
let currentMode = "local"; // "local" | "online" | "bot"
let flipped = false;
let isAnimating = false;

// Chess holati
const chess = new Chess();
let chessHistory = [];
let selectedChess = null;
let chessHints = [];

// Checkers holati
let checkersBoard = [];
let checkersHistory = [];
let checkersTurn = "w";
let selectedChecker = null;
let checkerHints = [];

// PeerJS onlayn
let peer = null;
let conn = null;
let myColor = "w";
let onlineReady = false;

function initCheckers() {
  checkersBoard = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) checkersBoard[r][c] = { color: "b", king: false };
    }
  }
  for (let r = 5; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) checkersBoard[r][c] = { color: "w", king: false };
    }
  }
  checkersTurn = "w";
  selectedChecker = null;
  checkerHints = [];
  checkersHistory = [];
}

function cloneCheckers() {
  return checkersBoard.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function getCheckerMoves(r, c) {
  const piece = checkersBoard[r][c];
  if (!piece) return [];
  const dirs = piece.king
    ? [[-1, -1], [-1, 1], [1, -1], [1, 1]]
    : piece.color === "w"
      ? [[-1, -1], [-1, 1]]
      : [[1, -1], [1, 1]];

  const moves = [];
  for (const [dr, dc] of dirs) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      if (!checkersBoard[nr][nc]) {
        moves.push({ r: nr, c: nc, capture: null });
      } else if (checkersBoard[nr][nc].color !== piece.color) {
        const jr = nr + dr;
        const jc = nc + dc;
        if (jr >= 0 && jr < 8 && jc >= 0 && jc < 8 && !checkersBoard[jr][jc]) {
          moves.push({ r: jr, c: jc, capture: { r: nr, c: nc } });
        }
      }
    }
  }
  return moves;
}

function getAllCheckerMoves(color) {
  const all = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (checkersBoard[r][c]?.color === color) {
        for (const m of getCheckerMoves(r, c)) {
          all.push({ from: { r, c }, to: m });
        }
      }
    }
  }
  return all;
}

// Silliq siljish animatsiyasi
function animateMove(fromRow, fromCol, toRow, toCol, contentHtml, onDone) {
  const rect = boardEl.getBoundingClientRect();
  const cellW = rect.width / 8;
  const cellH = rect.height / 8;

  const vFromR = flipped ? 7 - fromRow : fromRow;
  const vFromC = flipped ? 7 - fromCol : fromCol;
  const vToR = flipped ? 7 - toRow : toRow;
  const vToC = flipped ? 7 - toCol : toCol;

  const el = document.createElement("div");
  el.className = "fly-piece";
  el.style.width = `${cellW}px`;
  el.style.height = `${cellH}px`;
  el.style.transform = `translate(${vFromC * cellW}px, ${vFromR * cellH}px)`;
  el.innerHTML = contentHtml;

  flyLayer.innerHTML = "";
  flyLayer.appendChild(el);
  isAnimating = true;

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      el.style.transform = `translate(${vToC * cellW}px, ${vToR * cellH}px)`;
    });
  });

  setTimeout(() => {
    flyLayer.innerHTML = "";
    isAnimating = false;
    onDone();
  }, 430);
}

function squareToRC(sq) {
  const col = sq.charCodeAt(0) - 97;
  const row = 8 - Number(sq[1]);
  return { row, col };
}

function render() {
  boardEl.innerHTML = "";

  for (let vR = 0; vR < 8; vR++) {
    for (let vC = 0; vC < 8; vC++) {
      const r = flipped ? 7 - vR : vR;
      const c = flipped ? 7 - vC : vC;
      const cell = document.createElement("div");
      const isLight = (r + c) % 2 === 0;
      cell.className = `square ${isLight ? "light" : "dark"}`;

      if (currentGame === "chess") {
        const sq = String.fromCharCode(97 + c) + (8 - r);
        if (selectedChess === sq) cell.classList.add("selected");
        if (chessHints.includes(sq)) cell.classList.add("hint");

        const p = chess.board()[r][c];
        if (p) {
          const key = p.color === "w" ? p.type.toUpperCase() : p.type;
          cell.textContent = chessPieces[key];
        }
        cell.addEventListener("click", () => onChessClick(sq));
      } else {
        if (selectedChecker && selectedChecker.r === r && selectedChecker.c === c) {
          cell.classList.add("selected");
        }
        if (checkerHints.some((h) => h.r === r && h.c === c)) {
          cell.classList.add("hint");
        }

        const p = checkersBoard[r][c];
        if (p) {
          const disc = document.createElement("div");
          disc.className = `checker ${p.color}`;
          if (p.king) disc.textContent = "♛";
          cell.appendChild(disc);
        }
        cell.addEventListener("click", () => onCheckerClick(r, c));
      }

      boardEl.appendChild(cell);
    }
  }

  updateStatus();
}

function canControlColor(color) {
  if (isAnimating) return false;
  if (currentMode === "local") return true;
  if (currentMode === "bot") return color === "w";
  if (currentMode === "online") return onlineReady && color === myColor;
  return false;
}

// --- CHESS ---
function onChessClick(sq) {
  if (isAnimating || chess.game_over()) return;

  if (selectedChess && chessHints.includes(sq)) {
    const moveObj = { from: selectedChess, to: sq, promotion: "q" };
    const piece = chess.get(selectedChess);
    if (!piece || !canControlColor(piece.color) || chess.turn() !== piece.color) return;

    const fromRC = squareToRC(selectedChess);
    const toRC = squareToRC(sq);
    const key = piece.color === "w" ? piece.type.toUpperCase() : piece.type;

    selectedChess = null;
    chessHints = [];
    render();

    animateMove(fromRC.row, fromRC.col, toRC.row, toRC.col, `<span style="font-size:34px">${chessPieces[key]}</span>`, () => {
      const res = chess.move(moveObj);
      if (!res) return;
      chessHistory.push(moveObj);
      render();

      if (currentMode === "online" && conn?.open) {
        conn.send({ game: "chess", type: "move", move: moveObj });
      } else if (currentMode === "bot" && !chess.game_over() && chess.turn() === "b") {
        setTimeout(makeChessBotMove, 220);
      }
    });
    return;
  }

  const piece = chess.get(sq);
  if (piece && piece.color === chess.turn() && canControlColor(piece.color)) {
    selectedChess = sq;
    chessHints = chess.moves({ square: sq, verbose: true }).map((m) => m.to);
  } else {
    selectedChess = null;
    chessHints = [];
  }
  render();
}

function makeChessBotMove() {
  const moves = chess.moves({ verbose: true });
  if (!moves.length) return;
  const captureMoves = moves.filter((m) => m.captured);
  const chosen = captureMoves.length
    ? captureMoves[Math.floor(Math.random() * captureMoves.length)]
    : moves[Math.floor(Math.random() * moves.length)];

  const fromRC = squareToRC(chosen.from);
  const toRC = squareToRC(chosen.to);
  const key = chosen.color === "w" ? chosen.piece.toUpperCase() : chosen.piece;

  animateMove(fromRC.row, fromRC.col, toRC.row, toRC.col, `<span style="font-size:34px">${chessPieces[key]}</span>`, () => {
    chess.move(chosen);
    render();
  });
}

// --- CHECKERS ---
function onCheckerClick(r, c) {
  if (isAnimating) return;

  if (selectedChecker) {
    const target = checkerHints.find((h) => h.r === r && h.c === c);
    if (target) {
      executeCheckerMove(selectedChecker.r, selectedChecker.c, target, true);
      return;
    }
  }

  const piece = checkersBoard[r][c];
  if (piece && piece.color === checkersTurn && canControlColor(piece.color)) {
    selectedChecker = { r, c };
    checkerHints = getCheckerMoves(r, c);
  } else {
    selectedChecker = null;
    checkerHints = [];
  }
  render();
}

function executeCheckerMove(fromR, fromC, target, sendOnline) {
  const piece = checkersBoard[fromR][fromC];
  if (!piece) return;

  checkersHistory.push({ board: cloneCheckers(), turn: checkersTurn });
  const discHtml = `<div class="checker ${piece.color}">${piece.king ? "♛" : ""}</div>`;

  selectedChecker = null;
  checkerHints = [];
  render();

  animateMove(fromR, fromC, target.r, target.c, discHtml, () => {
    checkersBoard[target.r][target.c] = { ...piece };
    checkersBoard[fromR][fromC] = null;

    if (target.capture) {
      checkersBoard[target.capture.r][target.capture.c] = null;
    }

    if (piece.color === "w" && target.r === 0) checkersBoard[target.r][target.c].king = true;
    if (piece.color === "b" && target.r === 7) checkersBoard[target.r][target.c].king = true;

    checkersTurn = checkersTurn === "w" ? "b" : "w";
    render();

    if (sendOnline && currentMode === "online" && conn?.open) {
      conn.send({ game: "checkers", type: "move", from: { r: fromR, c: fromC }, target });
    } else if (currentMode === "bot" && checkersTurn === "b") {
      setTimeout(makeCheckersBotMove, 250);
    }
  });
}

function makeCheckersBotMove() {
  const moves = getAllCheckerMoves("b");
  if (!moves.length) return;
  const captures = moves.filter((m) => m.to.capture);
  const chosen = captures.length
    ? captures[Math.floor(Math.random() * captures.length)]
    : moves[Math.floor(Math.random() * moves.length)];

  executeCheckerMove(chosen.from.r, chosen.from.c, chosen.to, false);
}

// --- ONLAYN ---
function initPeer(customId = null) {
  if (peer) peer.destroy();
  peer = customId ? new Peer(customId) : new Peer();

  peer.on("open", (id) => {
    roomCodeText.textContent = `Kod: ${id}`;
    statusBarEl.textContent = "Xona tayyor. Kodni do‘stingizga yuboring.";
  });

  peer.on("connection", (incoming) => {
    conn = incoming;
    myColor = "w";
    flipped = false;
    bindConn();
  });
}

function bindConn() {
  onlineReady = true;
  resetCurrentGame(false);
  statusBarEl.textContent = "Ulandi! O‘yin boshlandi.";

  conn.on("data", (data) => {
    if (data.game !== currentGame) return;
    if (data.type === "reset") {
      resetCurrentGame(false);
    } else if (data.type === "move" && currentGame === "chess") {
      const fromRC = squareToRC(data.move.from);
      const toRC = squareToRC(data.move.to);
      const p = chess.get(data.move.from);
      const key = p ? (p.color === "w" ? p.type.toUpperCase() : p.type) : "P";
      animateMove(fromRC.row, fromRC.col, toRC.row, toRC.col, `<span style="font-size:34px">${chessPieces[key]}</span>`, () => {
        chess.move(data.move);
        render();
      });
    } else if (data.type === "move" && currentGame === "checkers") {
      executeCheckerMove(data.from.r, data.from.c, data.target, false);
    }
  });
}

createRoomBtn.addEventListener("click", () => {
  const code = "AR-" + Math.random().toString(36).substring(2, 6).toUpperCase();
  initPeer(code);
});

joinRoomBtn.addEventListener("click", () => {
  const code = joinCodeInput.value.trim();
  if (!code) return;
  if (!peer) peer = new Peer();
  peer.on("open", () => {
    conn = peer.connect(code);
    myColor = "b";
    flipped = true;
    bindConn();
  });
});

// --- NAVIGATSIYA ---
document.querySelectorAll(".menu-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentGame = btn.dataset.game;
    currentMode = btn.dataset.mode;
    flipped = false;
    onlineReady = false;

    gameTitleEl.textContent = currentGame === "chess" ? "Shaxmat" : "Shashka";
    modeBadgeEl.textContent =
      currentMode === "local" ? "2 kishilik" : currentMode === "online" ? "Onlayn" : "Bot bilan o‘ynash";

    onlinePanel.classList.toggle("hidden", currentMode !== "online");
    menuScreen.classList.add("hidden");
    gameScreen.classList.remove("hidden");

    resetCurrentGame(false);
  });
});

backBtn.addEventListener("click", () => {
  gameScreen.classList.add("hidden");
  menuScreen.classList.remove("hidden");
});

flipBtn.addEventListener("click", () => {
  flipped = !flipped;
  render();
});

function resetCurrentGame(notifyOnline = true) {
  if (currentGame === "chess") {
    chess.reset();
    chessHistory = [];
    selectedChess = null;
    chessHints = [];
  } else {
    initCheckers();
  }
  if (notifyOnline && currentMode === "online" && conn?.open) {
    conn.send({ game: currentGame, type: "reset" });
  }
  render();
}

resetBtn.addEventListener("click", () => resetCurrentGame(true));

undoBtn.addEventListener("click", () => {
  if (currentMode === "online" || isAnimating) return;
  if (currentGame === "chess") {
    chess.undo();
    if (currentMode === "bot") chess.undo();
    selectedChess = null;
    chessHints = [];
  } else if (checkersHistory.length) {
    const prev = checkersHistory.pop();
    checkersBoard = prev.board;
    checkersTurn = prev.turn;
    selectedChecker = null;
    checkerHints = [];
  }
  render();
});

function updateStatus() {
  if (currentGame === "chess") {
    if (chess.in_checkmate()) {
      statusBarEl.textContent = chess.turn() === "w" ? "Mat! Qora yutdi." : "Mat! Oq yutdi.";
      return;
    }
    if (chess.in_draw()) {
      statusBarEl.textContent = "Durang!";
      return;
    }
    statusBarEl.textContent = `Shaxmat — Navbat: ${chess.turn() === "w" ? "Oq" : "Qora"}${chess.in_check() ? " (Shax!)" : ""}`;
  } else {
    const wMoves = getAllCheckerMoves("w").length;
    const bMoves = getAllCheckerMoves("b").length;
    if (wMoves === 0) {
      statusBarEl.textContent = "Shashka — Qora g‘alaba qozondi!";
      return;
    }
    if (bMoves === 0) {
      statusBarEl.textContent = "Shashka — Oq g‘alaba qozondi!";
      return;
    }
    statusBarEl.textContent = `Shashka — Navbat: ${checkersTurn === "w" ? "Oq" : "Qora"}`;
  }
}

initCheckers();