// 知识卡片页：卡片堆叠翻页效果
// 对应原 src/views/KnowledgeCardsView.vue
// 依赖 js/progress.js（经典脚本全局作用域，先于本文件加载）
const backImg = "assets/common/back.svg";

// 点击音效：卡片页不加载 home.js，故在此独立定义（复用同一份 click.mp3）
const CLICK_SFX_URL = "assets/game1/audio/click.mp3";
let cardsClickAudio = null;
try {
  cardsClickAudio = new Audio(CLICK_SFX_URL);
  cardsClickAudio.volume = 0.7;
} catch (e) {}

function playCardsClickSfx() {
  try {
    if (!cardsClickAudio) {
      cardsClickAudio = new Audio(CLICK_SFX_URL);
      cardsClickAudio.volume = 0.7;
    }
    cardsClickAudio.currentTime = 0;
    cardsClickAudio.play().catch(() => {});
  } catch (e) {}
}

// 堆叠效果参数
// 后面的卡片只露出右侧窄边；超过 3 张的卡片直接隐藏，避免整排卡片文字透过边缘。
// 卡片以中心缩放，右边缘会随缩小往左收；偏移略大于「缩小量的一半」即可露出干净边。
const SCALE_STEP = 0.04;
const MIN_SCALE = 0.88;
const MAX_VISIBLE_DEPTH = 3;
const OFFSET_PCT = 5;

const SWIPE_THRESHOLD = 30;

let cards = [];
let totalCards = 0;
let currentIndex = 0;
let gameData = null;
let currentGameId = "";

// 记住每张卡片停留的位置：点来源跳到外部网页后返回，仍停在同一张。
// 用 sessionStorage（同一浏览器会话有效），并按 gameId 区分，避免不同关卡串位。
const cardIndexStorageKey = (gameId) => `cardsCurrentIndex_${gameId || "default"}`;

function loadCardIndex(gameId) {
  try {
    const saved = parseInt(sessionStorage.getItem(cardIndexStorageKey(gameId)), 10);
    return Number.isFinite(saved) && saved >= 0 ? saved : 0;
  } catch (e) {
    return 0;
  }
}

function saveCardIndex() {
  try {
    sessionStorage.setItem(cardIndexStorageKey(currentGameId), String(currentIndex));
  } catch (e) {}
}

function getDepth(index) {
  if (totalCards === 0) return 0;
  return (index - currentIndex + totalCards) % totalCards;
}

function getCardStyle(index) {
  if (totalCards === 0) return "display:none;";

  const depth = getDepth(index);

  if (depth === 0) {
    return "opacity:1; transform:translateX(0) scale(1); z-index:100; pointer-events:auto; visibility:visible;";
  }

  // 只保留最近 3 张作为背景叠层，更深的卡片直接隐藏，避免一大排文字透出来
  if (depth > MAX_VISIBLE_DEPTH) {
    return "opacity:0; transform:translateX(0) scale(1); z-index:0; pointer-events:none; visibility:hidden;";
  }

  const translateX = depth * OFFSET_PCT;
  const scale = Math.max(1 - depth * SCALE_STEP, MIN_SCALE);
  const zIndex = 100 - depth;

  return `opacity:1; transform:translateX(${translateX}%) scale(${scale}); z-index:${zIndex}; pointer-events:none; visibility:visible;`;
}

function prevCard() {
  if (totalCards === 0) return;
  currentIndex = (currentIndex - 1 + totalCards) % totalCards;
  saveCardIndex();
  applyStyles();
}

function nextCard() {
  if (totalCards === 0) return;
  currentIndex = (currentIndex + 1) % totalCards;
  saveCardIndex();
  applyStyles();
}

function applyStyles() {
  document.querySelectorAll(".knowledge-card").forEach((el, index) => {
    el.style.cssText = getCardStyle(index);
    // 背景卡片只作为白色纸边，内容隐藏，避免文字透叠
    el.classList.toggle("deck-behind", getDepth(index) > 0);
  });
}

let touchStartX = 0;

function handleTouchStart(e) {
  touchStartX = e.touches[0].clientX;
}

function handleTouchEnd(e) {
  const touchEndX = e.changedTouches[0].clientX;
  const deltaX = touchEndX - touchStartX;
  if (Math.abs(deltaX) < SWIPE_THRESHOLD) return;
  // 向左滑 → 下一张；向右滑 → 上一张
  if (deltaX < 0) nextCard();
  else prevCard();
}

function handleKeyDown(e) {
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    prevCard();
  } else if (e.key === "ArrowRight") {
    e.preventDefault();
    nextCard();
  }
}

function renderCards() {
  const params = new URLSearchParams(window.location.search);
  const gameId = params.get("game");

  const games = getGames();
  gameData = games.find((g) => g.id === gameId);
  cards = gameData ? gameData.cards || [] : [];
  totalCards = cards.length;
  currentGameId = gameId;
  // 恢复上次停留的卡片；越界时回退到第一张
  const savedIndex = loadCardIndex(gameId);
  currentIndex = totalCards > 0 ? Math.min(savedIndex, totalCards - 1) : 0;

  const titleImg = "assets/common/cards-title.png";

  const bodyHtml = `
    <div class="cards-view-root">
      <div class="header-bar">
        <button class="back-icon-btn" id="back-btn" title="返回关卡详情">
          <img src="${backImg}" alt="返回" style="width: 56px; height: 56px" />
        </button>
        <div class="title"><img class="cards-title-img" src="${titleImg}" alt="知识卡片" /></div>
      </div>
      ${
        totalCards === 0
          ? `<div class="empty-state">该关卡暂未收录卡片哦~</div>`
          : `
        <div class="stack-main" id="stack-main">
          <div class="stack-container">
            ${cards
              .map(
                (card, index) => `
              <div class="knowledge-card ${getDepth(index) > 0 ? "deck-behind" : ""}" style="${getCardStyle(index)}">
                <div class="card-inner">
                  <div class="card-badge">卡片 ${index + 1} / ${totalCards}</div>
                  <h2 class="card-title">${card.title}</h2>
                  <div class="card-divider"></div>
                  <p class="card-content">${card.content}</p>
                  <div class="card-source">
                    来源：${
                      card.link
                        ? `<a class="card-source-link" href="${card.link}" target="_blank" rel="noopener noreferrer">${card.source || "—"}</a>`
                        : card.source || "—"
                    }
                  </div>
                </div>
              </div>`,
              )
              .join("")}
          </div>
        </div>`
      }
    </div>
  `;

  document.querySelector("#app").innerHTML = bodyHtml;

  document.getElementById("back-btn").addEventListener("click", () => {
    playCardsClickSfx();
    setTimeout(() => {
      AppBack.navigate(`level.html?game=${gameId}`);
    }, 180);
  });

  const stackMain = document.getElementById("stack-main");
  if (stackMain) {
    stackMain.addEventListener("touchstart", handleTouchStart, {
      passive: true,
    });
    stackMain.addEventListener("touchend", handleTouchEnd, { passive: true });
  }

  window.addEventListener("keydown", handleKeyDown);

  // 手机物理返回键：回到对应关卡详情页（与左上角返回按钮一致）
  AppBack.install(() => {
    playCardsClickSfx();
    return `level.html?game=${gameId}`;
  });
}
