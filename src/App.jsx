import { useState, useEffect, useCallback } from "react";

const BOARD_SIZE = 8;
const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;

const DIRECTIONS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

const WEIGHTS = [
  [120, -20,  20,  5,  5,  20, -20, 120],
  [-20, -40,  -5, -5, -5,  -5, -40, -20],
  [ 20,  -5,  15,  3,  3,  15,  -5,  20],
  [  5,  -5,   3,  3,  3,   3,  -5,   5],
  [  5,  -5,   3,  3,  3,   3,  -5,   5],
  [ 20,  -5,  15,  3,  3,  15,  -5,  20],
  [-20, -40,  -5, -5, -5,  -5, -40, -20],
  [120, -20,  20,  5,  5,  20, -20, 120],
];

const CORNERS = [[0,0],[0,7],[7,0],[7,7]];
const DANGER = [[0,1],[1,0],[1,1],[0,6],[1,6],[1,7],[6,0],[6,1],[7,1],[6,6],[6,7],[7,6]];

const STRATEGIES = [
  { id: "max",      name: "最大獲得枚数", emoji: "🔢", desc: "1手で最も多くの石を取る手を選ぶ",           color: "#4a9eff" },
  { id: "corner",   name: "角優先",       emoji: "🎯", desc: "角 → 端 → 最大獲得の順で優先",             color: "#ff6b6b" },
  { id: "avoid",    name: "危険マス回避", emoji: "⚠️", desc: "角の隣（C/Xマス）を避けながら手を選ぶ",   color: "#ffa94d" },
  { id: "minimum",  name: "最小獲得枚数", emoji: "🤏", desc: "序盤はあえて少なく取り手数を温存",         color: "#69db7c" },
  { id: "mobility", name: "手数最小化",   emoji: "🔒", desc: "相手の次の選択肢を最小化する",             color: "#da77f2" },
  { id: "weighted", name: "重み付き盤面", emoji: "⚖️", desc: "各マスの戦略的価値で評価する最強戦略",     color: "#d4af37" },
];

function createInitialBoard() {
  const b = Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(EMPTY));
  b[3][3] = WHITE; b[3][4] = BLACK; b[4][3] = BLACK; b[4][4] = WHITE;
  return b;
}

function isValid(board, row, col, player) {
  if (board[row][col] !== EMPTY) return false;
  const opp = player === BLACK ? WHITE : BLACK;
  for (const [dr, dc] of DIRECTIONS) {
    let r = row + dr, c = col + dc, flipped = 0;
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === opp) {
      r += dr; c += dc; flipped++;
    }
    if (flipped > 0 && r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === player) return true;
  }
  return false;
}

function getValidMoves(board, player) {
  const moves = [];
  for (let r = 0; r < BOARD_SIZE; r++)
    for (let c = 0; c < BOARD_SIZE; c++)
      if (isValid(board, r, c, player)) moves.push([r, c]);
  return moves;
}

function applyMove(board, row, col, player) {
  const nb = board.map(r => [...r]);
  nb[row][col] = player;
  const opp = player === BLACK ? WHITE : BLACK;
  for (const [dr, dc] of DIRECTIONS) {
    let r = row + dr, c = col + dc;
    const toFlip = [];
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && nb[r][c] === opp) {
      toFlip.push([r, c]); r += dr; c += dc;
    }
    if (toFlip.length > 0 && r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && nb[r][c] === player)
      for (const [fr, fc] of toFlip) nb[fr][fc] = player;
  }
  return nb;
}

function countPieces(board) {
  let black = 0, white = 0;
  for (let r = 0; r < BOARD_SIZE; r++)
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] === BLACK) black++;
      else if (board[r][c] === WHITE) white++;
    }
  return { black, white };
}

function flippedCount(board, row, col, player) {
  const before = countPieces(board);
  const after = countPieces(applyMove(board, row, col, player));
  return player === WHITE ? after.white - before.white : after.black - before.black;
}

function bestByScore(moves, scoreFn) {
  return moves.reduce((best, m) => scoreFn(m) > scoreFn(best) ? m : best, moves[0]);
}

function hasCorner(moves) {
  for (const [r, c] of CORNERS)
    if (moves.some(([mr, mc]) => mr === r && mc === c)) return [r, c];
  return null;
}

function aiMoveMax(board) {
  const moves = getValidMoves(board, WHITE);
  if (!moves.length) return null;
  return bestByScore(moves, m => flippedCount(board, m[0], m[1], WHITE));
}

function aiMoveCorner(board) {
  const moves = getValidMoves(board, WHITE);
  if (!moves.length) return null;
  const corner = hasCorner(moves);
  if (corner) return corner;
  const edges = moves.filter(([r, c]) => r === 0 || r === 7 || c === 0 || c === 7);
  const pool = edges.length ? edges : moves;
  return bestByScore(pool, m => flippedCount(board, m[0], m[1], WHITE));
}

function aiMoveAvoid(board) {
  const moves = getValidMoves(board, WHITE);
  if (!moves.length) return null;
  const corner = hasCorner(moves);
  if (corner) return corner;
  const safe = moves.filter(([r, c]) => !DANGER.some(([dr, dc]) => dr === r && dc === c));
  const pool = safe.length ? safe : moves;
  return bestByScore(pool, m => flippedCount(board, m[0], m[1], WHITE));
}

function aiMoveMinimum(board) {
  const moves = getValidMoves(board, WHITE);
  if (!moves.length) return null;
  const corner = hasCorner(moves);
  if (corner) return corner;
  return bestByScore(moves, m => -flippedCount(board, m[0], m[1], WHITE));
}

function aiMoveMobility(board) {
  const moves = getValidMoves(board, WHITE);
  if (!moves.length) return null;
  const corner = hasCorner(moves);
  if (corner) return corner;
  return bestByScore(moves, m => -getValidMoves(applyMove(board, m[0], m[1], WHITE), BLACK).length);
}

function aiMoveWeighted(board) {
  const moves = getValidMoves(board, WHITE);
  if (!moves.length) return null;
  return bestByScore(moves, m => {
    const nb = applyMove(board, m[0], m[1], WHITE);
    let score = 0;
    for (let r = 0; r < BOARD_SIZE; r++)
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (nb[r][c] === WHITE) score += WEIGHTS[r][c];
        else if (nb[r][c] === BLACK) score -= WEIGHTS[r][c];
      }
    return score;
  });
}

const AI_FN = { max: aiMoveMax, corner: aiMoveCorner, avoid: aiMoveAvoid, minimum: aiMoveMinimum, mobility: aiMoveMobility, weighted: aiMoveWeighted };

export default function OthelloGame() {
  const [board, setBoard] = useState(createInitialBoard());
  const [currentPlayer, setCurrentPlayer] = useState(BLACK);
  const [validMoves, setValidMoves] = useState([]);
  const [gameOver, setGameOver] = useState(false);
  const [lastMove, setLastMove] = useState(null);
  const [skipped, setSkipped] = useState(null);
  const [vsAI, setVsAI] = useState(true);
  const [strategy, setStrategy] = useState("corner");
  const [showPicker, setShowPicker] = useState(false);

  const strat = STRATEGIES.find(s => s.id === strategy);

  useEffect(() => {
    setValidMoves(getValidMoves(board, currentPlayer));
  }, [board, currentPlayer]);

  const advanceTurn = useCallback((nb, justPlayed) => {
    const next = justPlayed === BLACK ? WHITE : BLACK;
    const nextMoves = getValidMoves(nb, next);
    if (nextMoves.length) { setCurrentPlayer(next); return; }
    const currMoves = getValidMoves(nb, justPlayed);
    if (!currMoves.length) { setGameOver(true); return; }
    setSkipped(next === BLACK ? "black" : "white");
    setTimeout(() => setSkipped(null), 1600);
  }, []);

  useEffect(() => {
    if (!vsAI || currentPlayer !== WHITE || gameOver) return;
    const t = setTimeout(() => {
      const move = AI_FN[strategy](board);
      if (move) {
        const nb = applyMove(board, move[0], move[1], WHITE);
        setLastMove(move); setBoard(nb); advanceTurn(nb, WHITE);
      } else {
        if (!getValidMoves(board, BLACK).length) setGameOver(true);
        else { setCurrentPlayer(BLACK); setSkipped("white"); setTimeout(() => setSkipped(null), 1600); }
      }
    }, 550);
    return () => clearTimeout(t);
  }, [currentPlayer, board, gameOver, vsAI, strategy, advanceTurn]);

  const handleCellClick = (row, col) => {
    if (gameOver || (vsAI && currentPlayer === WHITE) || showPicker) return;
    if (!isValid(board, row, col, currentPlayer)) return;
    const nb = applyMove(board, row, col, currentPlayer);
    setLastMove([row, col]); setBoard(nb); advanceTurn(nb, currentPlayer);
  };

  const reset = () => {
    setBoard(createInitialBoard()); setCurrentPlayer(BLACK);
    setGameOver(false); setLastMove(null); setSkipped(null); setShowPicker(false);
  };

  const { black, white } = countPieces(board);
  const isValidCell = (r, c) => validMoves.some(([mr, mc]) => mr === r && mc === c);
  const winner = gameOver ? (black > white ? "黒" : white > black ? "白" : "引き分け") : null;

  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(135deg, #080810 0%, #0f0f1e 50%, #080810 100%)",
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
      fontFamily: "'Georgia', serif", padding: "16px", userSelect: "none",
    }}>
      <style>{`
        @keyframes placePiece {
          0% { transform: scale(0) rotateY(90deg); opacity: 0; }
          60% { transform: scale(1.12); }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes pulse {
          0%, 100% { opacity: 0.25; transform: scale(0.55); }
          50% { opacity: 0.65; transform: scale(0.72); }
        }
        @keyframes shimmer {
          0% { background-position: -200% center; }
          100% { background-position: 200% center; }
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(-5px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideDown {
          from { opacity: 0; transform: translateX(-50%) translateY(-8px) scale(0.97); }
          to   { opacity: 1; transform: translateX(-50%) translateY(0)    scale(1); }
        }
        .cell:hover { background: rgba(255,255,255,0.03) !important; }
        .topbtn:hover { opacity: 0.8; transform: translateY(-1px); }
        .topbtn:active { transform: translateY(0); }
        .stratrow:hover { background: rgba(255,255,255,0.04) !important; border-color: rgba(212,175,55,0.3) !important; }
      `}</style>

      {/* Title */}
      <h1 style={{
        fontSize: "2.2rem", fontWeight: "400", letterSpacing: "0.5em",
        color: "transparent",
        background: "linear-gradient(90deg, #d4af37, #f5e27a, #d4af37)",
        backgroundSize: "200% auto",
        WebkitBackgroundClip: "text", backgroundClip: "text",
        animation: "shimmer 3s linear infinite",
        margin: "0 0 2px 0", textTransform: "uppercase",
      }}>オセロ</h1>
      <div style={{ fontSize: "0.6rem", letterSpacing: "0.35em", color: "#383838", marginBottom: "18px" }}>REVERSI</div>

      {/* Mode toggle */}
      <div style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
        {[true, false].map(mode => (
          <button key={String(mode)} className="topbtn" onClick={() => { setVsAI(mode); reset(); }} style={{
            padding: "5px 16px",
            background: vsAI === mode ? "linear-gradient(135deg, #d4af37, #b8962e)" : "transparent",
            color: vsAI === mode ? "#080810" : "#444",
            border: `1px solid ${vsAI === mode ? "#d4af37" : "#222"}`,
            borderRadius: "20px", cursor: "pointer",
            fontSize: "0.7rem", letterSpacing: "0.1em",
            transition: "all 0.2s", fontFamily: "inherit",
          }}>{mode ? "vs CPU" : "2人対戦"}</button>
        ))}
      </div>

      {/* Strategy picker */}
      {vsAI && (
        <div style={{ position: "relative", marginBottom: "14px", zIndex: 20 }}>
          <button className="topbtn" onClick={() => setShowPicker(p => !p)} style={{
            display: "flex", alignItems: "center", gap: "8px",
            padding: "7px 16px",
            background: "rgba(255,255,255,0.03)",
            border: `1px solid ${strat.color}40`,
            borderRadius: "10px", cursor: "pointer",
            color: "#bbb", fontFamily: "inherit",
            fontSize: "0.78rem", letterSpacing: "0.04em",
            transition: "all 0.2s",
          }}>
            <span>{strat.emoji}</span>
            <span style={{ color: "#555" }}>CPU戦略：</span>
            <span style={{ color: strat.color, fontWeight: "bold" }}>{strat.name}</span>
            <span style={{ color: "#333", fontSize: "0.65rem" }}>{showPicker ? "▲" : "▼"}</span>
          </button>

          {showPicker && (
            <div style={{
              position: "absolute", top: "calc(100% + 8px)", left: "50%",
              transform: "translateX(-50%)",
              background: "#0e0e1c",
              border: "1px solid rgba(212,175,55,0.18)",
              borderRadius: "12px", padding: "8px",
              minWidth: "300px",
              boxShadow: "0 20px 60px rgba(0,0,0,0.95)",
              animation: "slideDown 0.2s ease",
            }}>
              {STRATEGIES.map(s => (
                <button key={s.id} className="stratrow"
                  onClick={() => { setStrategy(s.id); setShowPicker(false); reset(); }}
                  style={{
                    display: "flex", alignItems: "center", gap: "10px",
                    width: "100%", padding: "9px 11px",
                    background: strategy === s.id ? `${s.color}12` : "transparent",
                    border: `1px solid ${strategy === s.id ? s.color + "44" : "transparent"}`,
                    borderRadius: "8px", cursor: "pointer",
                    marginBottom: "3px", transition: "all 0.15s",
                    textAlign: "left", fontFamily: "inherit",
                  }}>
                  <span style={{ fontSize: "1.1rem", lineHeight: 1, minWidth: "22px" }}>{s.emoji}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ color: s.color, fontSize: "0.8rem", fontWeight: "bold", marginBottom: "1px" }}>{s.name}</div>
                    <div style={{ color: "#404040", fontSize: "0.66rem" }}>{s.desc}</div>
                  </div>
                  {strategy === s.id && <span style={{ color: s.color, fontSize: "0.75rem" }}>✓</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Score */}
      <div style={{ display: "flex", gap: "16px", marginBottom: "12px", animation: "fadeIn 0.4s ease" }}>
        {[
          { player: BLACK, count: black, label: "黒", active: currentPlayer === BLACK && !gameOver },
          { player: WHITE, count: white, label: "白", active: currentPlayer === WHITE && !gameOver },
        ].map(({ player, count, label, active }) => (
          <div key={player} style={{
            display: "flex", alignItems: "center", gap: "8px",
            padding: "7px 16px",
            background: active ? `${strat.color}0e` : "rgba(255,255,255,0.02)",
            border: `1px solid ${active ? strat.color + "40" : "rgba(255,255,255,0.04)"}`,
            borderRadius: "10px", transition: "all 0.3s",
          }}>
            <div style={{
              width: "22px", height: "22px", borderRadius: "50%",
              background: player === BLACK
                ? "radial-gradient(circle at 35% 35%, #555, #000)"
                : "radial-gradient(circle at 35% 35%, #fff, #ccc)",
              boxShadow: player === BLACK
                ? "0 2px 6px rgba(0,0,0,0.9), inset 0 1px 2px rgba(255,255,255,0.1)"
                : "0 2px 6px rgba(0,0,0,0.5), inset 0 1px 2px rgba(255,255,255,0.8)",
            }} />
            <span style={{ color: "#444", fontSize: "0.72rem" }}>{label}</span>
            <span style={{
              color: active ? strat.color : "#666",
              fontSize: "1.35rem", fontWeight: "bold",
              minWidth: "24px", textAlign: "center", transition: "color 0.3s",
            }}>{count}</span>
            {active && !gameOver && (
              <div style={{
                width: "5px", height: "5px", borderRadius: "50%",
                background: strat.color, boxShadow: `0 0 6px ${strat.color}`,
                animation: "pulse 1s ease-in-out infinite",
              }} />
            )}
          </div>
        ))}
      </div>

      {/* Banner */}
      {(skipped || gameOver) && (
        <div style={{
          marginBottom: "10px", padding: "6px 20px",
          background: gameOver ? "rgba(212,175,55,0.08)" : "rgba(255,100,80,0.07)",
          border: `1px solid ${gameOver ? "rgba(212,175,55,0.25)" : "rgba(255,100,80,0.18)"}`,
          borderRadius: "8px",
          color: gameOver ? "#d4af37" : "#ff8870",
          fontSize: "0.8rem", letterSpacing: "0.12em",
          animation: "fadeIn 0.3s ease", textAlign: "center",
        }}>
          {gameOver
            ? winner === "引き分け" ? "🤝 引き分け！" : `🏆 ${winner}の勝利！`
            : `${skipped === "black" ? "黒" : "白"}はパス`}
        </div>
      )}

      {/* Board */}
      <div onClick={() => showPicker && setShowPicker(false)} style={{
        padding: "11px",
        background: "linear-gradient(135deg, #152815, #0b1e0b)",
        borderRadius: "14px",
        boxShadow: `0 20px 60px rgba(0,0,0,0.9), 0 0 0 1px ${strat.color}1a, inset 0 1px 0 rgba(255,255,255,0.03)`,
        transition: "box-shadow 0.5s",
      }}>
        <div style={{ display: "flex", paddingLeft: "19px", marginBottom: "2px" }}>
          {"ABCDEFGH".split("").map(l => (
            <div key={l} style={{ width: "48px", textAlign: "center", fontSize: "0.52rem", color: `${strat.color}44` }}>{l}</div>
          ))}
        </div>
        {board.map((row, r) => (
          <div key={r} style={{ display: "flex", alignItems: "center" }}>
            <div style={{ width: "15px", textAlign: "center", fontSize: "0.52rem", color: `${strat.color}44`, marginRight: "4px" }}>{r+1}</div>
            {row.map((cell, c) => {
              const valid = isValidCell(r, c);
              const last = lastMove && lastMove[0] === r && lastMove[1] === c;
              return (
                <div key={c} className="cell" onClick={() => handleCellClick(r, c)} style={{
                  width: "48px", height: "48px",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  position: "relative",
                  cursor: valid && !(vsAI && currentPlayer === WHITE) && !showPicker ? "pointer" : "default",
                  background: last ? `${strat.color}0c` : "transparent",
                  borderRight: c < 7 ? "1px solid rgba(0,65,0,0.5)" : "none",
                  borderBottom: r < 7 ? "1px solid rgba(0,65,0,0.5)" : "none",
                  transition: "background 0.2s",
                }}>
                  {[2,6].includes(r) && [2,6].includes(c) && (
                    <div style={{ position: "absolute", width: "4px", height: "4px", borderRadius: "50%", background: `${strat.color}28`, pointerEvents: "none" }} />
                  )}
                  {valid && cell === EMPTY && (
                    <div style={{
                      position: "absolute", width: "12px", height: "12px", borderRadius: "50%",
                      background: currentPlayer === BLACK ? "rgba(30,30,30,0.55)" : "rgba(235,235,235,0.55)",
                      border: `2px solid ${currentPlayer === BLACK ? "rgba(100,100,100,0.45)" : "rgba(200,200,200,0.45)"}`,
                      animation: "pulse 2s ease-in-out infinite", pointerEvents: "none",
                    }} />
                  )}
                  {cell !== EMPTY && (
                    <div style={{
                      width: "38px", height: "38px", borderRadius: "50%",
                      background: cell === BLACK
                        ? "radial-gradient(circle at 35% 30%, #5a5a5a, #161616 55%, #000)"
                        : "radial-gradient(circle at 35% 30%, #ffffff, #ddd 55%, #bbb)",
                      boxShadow: cell === BLACK
                        ? "0 4px 10px rgba(0,0,0,0.95), inset 0 1px 3px rgba(255,255,255,0.12)"
                        : "0 4px 10px rgba(0,0,0,0.5), inset 0 2px 4px rgba(255,255,255,0.9)",
                      animation: last ? "placePiece 0.32s cubic-bezier(0.175,0.885,0.32,1.275)" : undefined,
                    }} />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <button className="topbtn" onClick={reset} style={{
        marginTop: "18px", padding: "8px 28px",
        background: `linear-gradient(135deg, ${strat.color}, ${strat.color}cc)`,
        color: "#080810", border: "none", borderRadius: "20px", cursor: "pointer",
        fontSize: "0.78rem", fontWeight: "bold", letterSpacing: "0.2em",
        fontFamily: "inherit", textTransform: "uppercase",
        transition: "all 0.2s", boxShadow: `0 4px 14px ${strat.color}38`,
      }}>リセット</button>

      <div style={{ marginTop: "10px", fontSize: "0.58rem", color: "#2e2e2e", letterSpacing: "0.1em", textAlign: "center" }}>
        {vsAI ? `黒 = あなた　白 = CPU（${strat.name}）` : "黒 → 白 → 交互にプレイ"}
      </div>
    </div>
  );
}