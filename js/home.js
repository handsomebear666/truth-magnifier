// 主页：渲染页头 + 12 个 3D 圆形数字关卡按钮
// 前 4 个关卡已解锁，点击后进入 level.html 关卡详情页；后 8 个为灰色上锁状态。
// 依赖 js/progress.js（经典脚本全局作用域，先于本文件加载）
const titleImg = "assets/common/game_title.png";

// ============================================================
// 点击音效：主页数字按钮、详情页各按钮共用（level.html 也加载本文件）
// ============================================================
const CLICK_SFX_URL = "assets/game1/audio/click.mp3";
let clickSfxAudio = null;
try {
  // 页面加载即预载，点击时能立即发声
  clickSfxAudio = new Audio(CLICK_SFX_URL);
  clickSfxAudio.volume = 0.7;
} catch (e) {}

function playClickSfx() {
  try {
    if (!clickSfxAudio) {
      clickSfxAudio = new Audio(CLICK_SFX_URL);
      clickSfxAudio.volume = 0.7;
    }
    clickSfxAudio.currentTime = 0;
    clickSfxAudio.play().catch(() => {});
  } catch (e) {}
}

// 带音效的跳转：先让短促的点击声响起，再用 replace 切换页面。
// 用 replace 而非 href，避免页面间互相压栈；页面内的逐层返回由 AppBack 接管。
// 回到主页（index.html）后没有返回哨兵，按手机返回键会直接退出网页。
function gotoWithSfx(url, delay = 180) {
  playClickSfx();
  setTimeout(() => {
    AppBack.navigate(url);
  }, delay);
}

const GAME_PAGES = {
  game1: "game1.html",
  game2: "game2.html",
  game3: "game3.html",
  game4: "game4.html",
};

// 主页固定开放 4 个关卡，其余 8 个按钮显示为锁定态
const TOTAL_LEVELS = 12;
const UNLOCKED_LEVELS = 4;

// ============================================================
// 进入游戏前的资源预加载（详情页「开始挑战」复用同一套逻辑）
// ============================================================

function extractAssetUrls(source) {
  const stripped = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  const urls = new Set();
  const re =
    /["'`]([^"'`\s]+?\.(?:png|jpe?g|gif|webp|svg|ico|mp3|wav|m4a|ogg|mp4|webm))["'`]/gi;
  let match;
  while ((match = re.exec(stripped))) urls.add(match[1]);
  return [...urls];
}

function loadOneAsset(url) {
  return new Promise((resolve) => {
    if (/\.(png|jpe?g|gif|webp|svg|ico)(\?|$)/i.test(url)) {
      const img = new Image();
      img.onload = resolve;
      img.onerror = resolve;
      img.src = url;
    } else {
      fetch(url)
        .then((res) => res.blob())
        .catch(() => null)
        .then(resolve);
    }
  });
}

const assetListCache = new Map();

async function collectGameAssets(gameId) {
  if (assetListCache.has(gameId)) return assetListCache.get(gameId);
  const res = await fetch(`js/${gameId}/assets.js`);
  if (!res.ok) return [];
  const urls = extractAssetUrls(await res.text());
  assetListCache.set(gameId, urls);
  return urls;
}

function prefetchAssetLists() {
  Object.keys(GAME_PAGES).forEach((id) => {
    collectGameAssets(id).catch(() => {});
  });
}

function preloadAssets(urls, onProgress) {
  const total = urls.length;
  if (total === 0) return Promise.resolve();
  const queue = [...urls];
  let done = 0;
  const worker = async () => {
    while (queue.length > 0) {
      await loadOneAsset(queue.shift());
      done += 1;
      onProgress(done / total);
    }
  };
  return Promise.all(Array.from({ length: Math.min(6, total) }, () => worker()));
}

function showPreloadOverlay(gameTitle) {
  const overlay = document.createElement("div");
  overlay.className = "preload-overlay";
  overlay.id = "preload-overlay";
  overlay.innerHTML = `
    <div class="bubble-group">
      <div class="bubble bubble-1"></div>
      <div class="bubble bubble-2"></div>
      <div class="bubble bubble-3"></div>
      <div class="bubble bubble-4"></div>
    </div>
    <div class="preload-panel">
      <div class="preload-icon">🔍</div>
      <div class="preload-title">正在进入调查现场…</div>
      <div class="preload-game-name">${gameTitle}</div>
      <div class="preload-bar"><div class="preload-bar-fill" id="preload-fill"></div></div>
      <div class="preload-percent" id="preload-percent">0%</div>
      <div class="preload-tip" id="preload-tip">正在加载图片与音效…</div>
    </div>`;
  document.body.appendChild(overlay);
}

function updatePreloadProgress(ratio) {
  const fill = document.getElementById("preload-fill");
  const percent = document.getElementById("preload-percent");
  const tip = document.getElementById("preload-tip");
  const value = Math.round(ratio * 100);
  if (fill) fill.style.width = `${value}%`;
  if (percent) percent.textContent = `${value}%`;
  if (tip && value >= 100) tip.textContent = "加载完成，马上开始！";
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const PRELOAD_SHOW_DELAY = 300;

async function enterGame(game) {
  const page = GAME_PAGES[game.id];
  if (!page) return;

  playClickSfx();
  sessionStorage.setItem("fromHome", "true");

  const overlayTimer = setTimeout(() => {
    showPreloadOverlay(game.title);
    updatePreloadProgress(0);
  }, PRELOAD_SHOW_DELAY);

  try {
    const urls = await collectGameAssets(game.id);
    await Promise.race([preloadAssets(urls, updatePreloadProgress), wait(20000)]);
  } catch (error) {
    // 本地 file:// 打开或读取失败时直接进入，不阻塞游玩
  }

  clearTimeout(overlayTimer);
  updatePreloadProgress(1);
  AppBack.navigate(page);
}

function renderHeader() {
  return `
    <header>
      <div class="logo-title">
        <img src="${titleImg}" alt="真相放大镜" class="title-img" />
      </div>
      <div class="slogan-card">
        <p>在这个信息爆炸的数字时代，</p>
        <p>让我们用真相放大镜</p>
        <p>看清网络世界的每一个角落。</p>
        <p class="slogan-tip">点击下方的关卡按钮，<br />开始闯关吧~</p>
      </div>
    </header>
  `;
}

function renderBubbles() {
  return `
    <div class="bubble-group">
      <div class="bubble bubble-1"></div>
      <div class="bubble bubble-2"></div>
      <div class="bubble bubble-3"></div>
      <div class="bubble bubble-4"></div>
    </div>
  `;
}

// 渲染 4×3 圆形数字按钮：前 4 个黄色可点击，后 8 个灰色带锁不可点击
function renderLevelGrid() {
  // 读取各关通关状态：已通关的解锁按钮显示为绿色
  const games = typeof getGames === "function" ? getGames() : [];
  const completedIds = new Set(
    games.filter((g) => g.status === "completed").map((g) => g.id)
  );

  let html = "";
  for (let i = 0; i < TOTAL_LEVELS; i += 1) {
    const unlocked = i < UNLOCKED_LEVELS;
    const number = i + 1;
    if (unlocked) {
      const completed = completedIds.has(`game${number}`);
      html += `
        <button class="level-btn unlocked${completed ? " completed" : ""}" data-level="${number}" style="--delay:${(i % 4) * 0.12}s" aria-label="第 ${number} 关${completed ? " 已通关" : ""}">
          <span class="level-btn-face">${number}</span>
        </button>`;
    } else {
      html += `
        <button class="level-btn locked" disabled style="--delay:${(i % 4) * 0.12}s" aria-label="第 ${number} 关 未解锁">
          <span class="level-btn-face lock-face">🔒</span>
        </button>`;
    }
  }
  return `<div class="level-grid">${html}</div>`;
}

function renderHome() {
  document.querySelector("#app").innerHTML = `
    <div class="app-wrapper">
      ${renderBubbles()}
      ${renderHeader()}
      <main class="levels-section">
        ${renderLevelGrid()}
      </main>
    </div>
  `;

  // 让按钮网格的左右边界与上方标语框对齐（标语框宽度由内容撑开，需实测同步）
  const syncGridWidth = () => {
    const slogan = document.querySelector(".slogan-card");
    const grid = document.querySelector(".level-grid");
    if (!slogan || !grid) return;
    grid.style.maxWidth = `${slogan.getBoundingClientRect().width}px`;
  };
  syncGridWidth();
  window.addEventListener("resize", syncGridWidth);

  // 事件代理：点击已解锁的数字按钮，进入对应的关卡详情页
  document.querySelector("#app").addEventListener("click", (e) => {
    const btn = e.target.closest(".level-btn.unlocked");
    if (!btn) return;
    const level = Number(btn.dataset.level);
    if (level >= 1 && level <= UNLOCKED_LEVELS) {
      gotoWithSfx(`level.html?game=game${level}`);
    }
  });

  // 空闲时预取四个游戏的资源清单，进入游戏时无需再等这次请求
  if (typeof requestIdleCallback === "function") {
    requestIdleCallback(prefetchAssetLists, { timeout: 2000 });
  } else {
    setTimeout(prefetchAssetLists, 300);
  }
}

// bfcache 恢复时清掉残留的预加载遮罩，避免卡在加载界面
function clearStalePreloadOverlay() {
  const overlay = document.getElementById("preload-overlay");
  if (overlay) overlay.remove();
}
window.addEventListener("pageshow", clearStalePreloadOverlay);
clearStalePreloadOverlay();
