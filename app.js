import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  ref,
  set,
  get,
  update,
  onValue
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyBGKIBI-_9QI-nbXb8pevvdZzcdzxj9cvI",
  authDomain: "kkomiyamigames-fede4.firebaseapp.com",
  databaseURL: "https://kkomiyamigames-fede4-default-rtdb.firebaseio.com",
  projectId: "kkomiyamigames-fede4",
  storageBucket: "kkomiyamigames-fede4.firebasestorage.app",
  messagingSenderId: "375803207691",
  appId: "1:375803207691:web:31bc407b2b37cbd9e5270e"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

const BOARD_SIZE = 15;
const CELL_SIZE = 36;
const PADDING = 28;

let currentRoomCode = null;
let myRole = null; // 'host' | 'guest'
let roomData = null;
let timerInterval = null;
let remainingTime = 0;

const lobbyScreen = document.getElementById("lobby-screen");
const gameScreen = document.getElementById("game-screen");
const roomBadge = document.getElementById("room-badge");
const displayRoomCode = document.getElementById("display-room-code");
const lobbyMsg = document.getElementById("lobby-msg");
const canvas = document.getElementById("omok-board");
const ctx = canvas.getContext("2d");

const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get("room")) {
  document.getElementById("room-code-input").value = urlParams.get("room").toUpperCase();
}

function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function createEmptyBoard() {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(0));
}

document.getElementById("create-room-btn").addEventListener("click", async () => {
  const nickname = document.getElementById("nickname-input").value.trim() || "스트리머";
  const hostTime = Math.max(3, Number(document.getElementById("host-time").value) || 10);
  const guestTime = Math.max(3, Number(document.getElementById("guest-time").value) || 15);

  const code = generateRoomCode();
  const roomRef = ref(db, `rooms/${code}`);

  const initialData = {
    status: "waiting",
    host: { name: nickname, wins: 0, timeLimit: hostTime, stone: 1 },
    guest: null,
    guestTimeLimit: guestTime,
    board: createEmptyBoard(),
    turn: 1,
    lastMove: null,
    winner: null,
    turnStartedAt: Date.now()
  };

  await set(roomRef, initialData);
  myRole = "host";
  enterRoom(code);
});

document.getElementById("join-room-btn").addEventListener("click", async () => {
  const nickname = document.getElementById("nickname-input").value.trim() || "도전자";
  const code = document.getElementById("room-code-input").value.trim().toUpperCase();

  if (code.length !== 5) {
    lobbyMsg.textContent = "5자리 방 코드를 정확히 입력해주세요.";
    return;
  }

  const roomRef = ref(db, `rooms/${code}`);
  const snapshot = await get(roomRef);

  if (!snapshot.exists()) {
    lobbyMsg.textContent = "존재하지 않는 방 코드입니다.";
    return;
  }

  const data = snapshot.val();
  if (data.guest) {
    lobbyMsg.textContent = "이미 도전자가 입장한 방입니다.";
    return;
  }

  const guestTime = data.guestTimeLimit || Number(document.getElementById("guest-time").value) || 15;
  await update(roomRef, {
    status: "playing",
    guest: { name: nickname, wins: 0, timeLimit: guestTime, stone: 2 },
    turnStartedAt: Date.now()
  });

  myRole = "guest";
  enterRoom(code);
});

function enterRoom(code) {
  currentRoomCode = code;
  lobbyScreen.classList.add("hidden");
  gameScreen.classList.remove("hidden");
  roomBadge.classList.remove("hidden");
  displayRoomCode.textContent = code;

  const newUrl = `${window.location.pathname}?room=${code}`;
  window.history.replaceState({}, "", newUrl);

  const roomRef = ref(db, `rooms/${code}`);
  onValue(roomRef, (snapshot) => {
    if (!snapshot.exists()) {
      alert("방이 종료되었습니다.");
      window.location.href = window.location.pathname;
      return;
    }
    roomData = snapshot.val();
    renderGame();
  });
}

document.getElementById("copy-link-btn").addEventListener("click", () => {
  navigator.clipboard.writeText(window.location.href);
  alert("초대 링크가 복사되었습니다!");
});

document.getElementById("leave-btn").addEventListener("click", () => {
  window.location.href = window.location.pathname;
});

function renderGame() {
  if (!roomData) return;

  const { host, guest, board, turn, status, winner, lastMove } = roomData;

  document.getElementById("p1-name").textContent = `${host.name} (${host.stone === 1 ? "흑" : "백"})`;
  document.getElementById("p1-wins").textContent = host.wins;
  document.querySelector("#player1-card .stone-icon").className = `stone-icon ${host.stone === 1 ? "black" : "white"}`;

  if (guest) {
    document.getElementById("p2-name").textContent = `${guest.name} (${guest.stone === 1 ? "흑" : "백"})`;
    document.getElementById("p2-wins").textContent = guest.wins;
    document.querySelector("#player2-card .stone-icon").className = `stone-icon ${guest.stone === 1 ? "black" : "white"}`;
  } else {
    document.getElementById("p2-name").textContent = "도전자 대기 중...";
  }

  const p1Card = document.getElementById("player1-card");
  const p2Card = document.getElementById("player2-card");
  p1Card.classList.toggle("active-turn", status === "playing" && host.stone === turn);
  p2Card.classList.toggle("active-turn", status === "playing" && guest && guest.stone === turn);

  const banner = document.getElementById("turn-banner");
  const restartBtn = document.getElementById("restart-btn");

  if (status === "waiting") {
    banner.textContent = "초대 링크를 공유해 도전자를 기다리세요!";
    restartBtn.classList.add("hidden");
    clearInterval(timerInterval);
  } else if (status === "playing") {
    const turnOwner = host.stone === turn ? host.name : guest.name;
    banner.textContent = `${turn === 1 ? "⚫ 흑돌" : "⚪ 백돌"} 차례 (${turnOwner})`;
    restartBtn.classList.add("hidden");
    startTurnTimer();
  } else if (status === "finished") {
    clearInterval(timerInterval);
    banner.textContent = `🏆 ${winner} 승리!`;
    if (myRole === "host") {
      restartBtn.classList.remove("hidden");
    }
  }

  drawBoard(board, lastMove);
}

function startTurnTimer() {
  clearInterval(timerInterval);
  const { host, guest, turn, turnStartedAt } = roomData;
  const activePlayer = host.stone === turn ? host : guest;
  const limit = activePlayer.timeLimit;

  timerInterval = setInterval(async () => {
    const elapsed = Math.floor((Date.now() - turnStartedAt) / 1000);
    remainingTime = Math.max(0, limit - elapsed);

    document.getElementById("p1-timer").textContent = host.stone === turn ? remainingTime : host.timeLimit;
    document.getElementById("p2-timer").textContent = guest.stone === turn ? remainingTime : guest.timeLimit;

    if (remainingTime === 0 && myRole === "host" && roomData.status === "playing") {
      clearInterval(timerInterval);
      const winnerPlayer = host.stone === turn ? guest : host;
      const winnerKey = host.stone === turn ? "guest" : "host";

      await update(ref(db, `rooms/${currentRoomCode}`), {
        status: "finished",
        winner: `${winnerPlayer.name} (시간 초과 승)`,
        [`${winnerKey}/wins`]: winnerPlayer.wins + 1
      });
    }
  }, 250);
}

function drawBoard(board, lastMove) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "#3b2f1e";
  ctx.lineWidth = 1.2;
  for (let i = 0; i < BOARD_SIZE; i++) {
    const pos = PADDING + i * CELL_SIZE;
    ctx.beginPath();
    ctx.moveTo(PADDING, pos);
    ctx.lineTo(PADDING + (BOARD_SIZE - 1) * CELL_SIZE, pos);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pos, PADDING);
    ctx.lineTo(pos, PADDING + (BOARD_SIZE - 1) * CELL_SIZE);
    ctx.stroke();
  }

  const stars = [3, 7, 11];
  ctx.fillStyle = "#3b2f1e";
  for (const r of stars) {
    for (const c of stars) {
      ctx.beginPath();
      ctx.arc(PADDING + c * CELL_SIZE, PADDING + r * CELL_SIZE, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const stone = board[r][c];
      if (stone === 0) continue;

      const x = PADDING + c * CELL_SIZE;
      const y = PADDING + r * CELL_SIZE;

      ctx.beginPath();
      ctx.arc(x, y, 15, 0, Math.PI * 2);
      ctx.fillStyle = stone === 1 ? "#111827" : "#f8fafc";
      ctx.fill();
      ctx.strokeStyle = stone === 1 ? "#000" : "#94a3b8";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (lastMove && lastMove.r === r && lastMove.c === c) {
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fillStyle = "#ef4444";
        ctx.fill();
      }
    }
  }
}

canvas.addEventListener("click", async (e) => {
  if (!roomData || roomData.status !== "playing") return;

  const myPlayer = roomData[myRole];
  if (!myPlayer || myPlayer.stone !== roomData.turn) return;

  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  const c = Math.round((x - PADDING) / CELL_SIZE);
  const r = Math.round((y - PADDING) / CELL_SIZE);

  if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return;
  if (roomData.board[r][c] !== 0) return;

  const newBoard = roomData.board.map((row) => [...row]);
  newBoard[r][c] = myPlayer.stone;

  if (checkWin(newBoard, r, c, myPlayer.stone)) {
    await update(ref(db, `rooms/${currentRoomCode}`), {
      board: newBoard,
      lastMove: { r, c },
      status: "finished",
      winner: myPlayer.name,
      [`${myRole}/wins`]: myPlayer.wins + 1
    });
  } else {
    await update(ref(db, `rooms/${currentRoomCode}`), {
      board: newBoard,
      lastMove: { r, c },
      turn: roomData.turn === 1 ? 2 : 1,
      turnStartedAt: Date.now()
    });
  }
});

function checkWin(board, r, c, stone) {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ];

  for (const [dr, dc] of dirs) {
    let count = 1;

    for (let step = 1; step < 5; step++) {
      const nr = r + dr * step;
      const nc = c + dc * step;
      if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc] === stone) {
        count++;
      } else break;
    }

    for (let step = 1; step < 5; step++) {
      const nr = r - dr * step;
      const nc = c - dc * step;
      if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc] === stone) {
        count++;
      } else break;
    }

    if (count >= 5) return true;
  }
  return false;
}

document.getElementById("restart-btn").addEventListener("click", async () => {
  if (myRole !== "host" || !roomData) return;

  const nextHostStone = roomData.host.stone === 1 ? 2 : 1;
  const nextGuestStone = roomData.guest.stone === 1 ? 2 : 1;

  await update(ref(db, `rooms/${currentRoomCode}`), {
    status: "playing",
    board: createEmptyBoard(),
    turn: 1,
    lastMove: null,
    winner: null,
    turnStartedAt: Date.now(),
    "host/stone": nextHostStone,
    "guest/stone": nextGuestStone
  });
});
