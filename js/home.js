// 主页：渲染页头 + 岛屿地图，并处理开始游戏 / 查看卡片的跳转
// 对应原 src/views/HomeView.vue + TheHeader.vue + MapDecoration.vue + IslandNode.vue
// 依赖 js/progress.js（经典脚本全局作用域，先于本文件加载）
const titleImg = "assets/common/game_title.png";

const GAME_PAGES = {
  game1: "game1.html",
  game2: "game2.html",
  game3: "game3.html",
  game4: "game4.html",
};

// ============================================================
// 进入游戏前的资源预加载
// 素材放在服务器上时，先确认图片、音效下载完成再跳转，避免游戏内出现空白素材
// ============================================================

// 从 js/<gameId>/assets.js 中提取实际引用到的资源路径
function extractAssetUrls(source) {
  // 去掉注释，避免把注释里“待补素材”的路径也当成真实资源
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
      img.onerror = resolve; // 单个素材失败不阻塞整体加载
      img.src = url;
    } else {
      fetch(url)
        .then((res) => res.blob())
        .catch(() => null)
        .then(resolve);
    }
  });
}

// 资源清单缓存：主页空闲时预取，点卡片时直接用，省掉点击后的那次网络往返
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

// 限制并发数，逐个加载并在每次完成后回报进度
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

// 加载很快（多为缓存命中）时根本不显示进度界面，避免“闪一下加载页”的拖沓感
const PRELOAD_SHOW_DELAY = 300;

async function enterGame(game) {
  const page = GAME_PAGES[game.id];
  if (!page) return;

  sessionStorage.setItem("fromHome", "true");

  // 只有超过阈值还没加载完，才显示进度界面
  const overlayTimer = setTimeout(() => {
    showPreloadOverlay(game.title);
    updatePreloadProgress(0);
  }, PRELOAD_SHOW_DELAY);

  try {
    const urls = await collectGameAssets(game.id);
    // 兜底：极端情况下最多等 20 秒，避免一直卡在加载页
    await Promise.race([preloadAssets(urls, updatePreloadProgress), wait(20000)]);
  } catch (error) {
    // 本地 file:// 打开或读取失败时直接进入，不阻塞游玩
  }

  clearTimeout(overlayTimer);
  updatePreloadProgress(1);
  // 已显示的进度界面无需手动移除：页面跳转时会随之卸载，避免闪回主页
  window.location.href = page;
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
        <p><strong>看清网络世界的每一个角落。</strong></p>
      </div>
    </header>
  `;
}

function renderMapDecoration() {
  return `
    <div class="map-decoration">
      <div class="roadmap-path"></div>
      <div class="bubble-group">
        <div class="bubble bubble-1"></div>
        <div class="bubble bubble-2"></div>
        <div class="bubble bubble-3"></div>
        <div class="bubble bubble-4"></div>
      </div>
    </div>
  `;
}

function renderIslandNode(game, index) {
  const tagsHtml =
    !game.comingSoon &&
    game.status !== "locked" &&
    game.tags &&
    game.tags.length > 0
      ? `
        <div class="tag-group">
          ${game.tags
            .map(
              (tag, tagIndex) =>
                `<span class="tag tag-color-${(tagIndex % 4) + 1}">${tag}</span>`,
            )
            .join("")}
        </div>`
      : "";

  const iconHtml = game.iconImg
    ? `<div class="island-icon-img"><img src="${game.iconImg}" alt="icon" /></div>`
    : `<div class="island-icon">${game.icon}</div>`;

  const titleHtml = game.titleImg
    ? `<div class="island-title-img"><img src="${game.titleImg}" alt="title" /></div>`
    : `<h3>${game.title}</h3>`;

  // 元信息：时长、难度（星级）各占一行
  const metaItems = [];
  if (!game.comingSoon) {
    if (game.time) metaItems.push(`<p class="meta">⏱️ ${game.time}</p>`);
    if (game.level) {
      const stars = `<span class="meta-stars">${"⭐".repeat(game.level)}</span>`;
      metaItems.push(
        `<p class="meta meta-level"><span class="meta-label">难度</span>${stars}</p>`,
      );
    }
  }
  const metaHtml =
    metaItems.length > 0 ? `<div class="meta-row">${metaItems.join("")}</div>` : "";

  let buttonHtml;
  if (game.comingSoon) {
    buttonHtml = `
      <div class="button-group single-btn">
        <button class="start-btn locked-only-btn" disabled>尚未解锁</button>
      </div>`;
  } else {
    const buttonText =
      game.status === "locked"
        ? "尚未解锁"
        : game.status === "completed"
          ? "再次挑战"
          : "进入调查";
    buttonHtml = `
      <div class="button-group">
        <button
          class="start-btn"
          data-action="start"
          data-index="${index}"
          ${game.status === "locked" ? "disabled" : ""}
        >${buttonText}</button>
        <button
          class="card-btn"
          data-action="cards"
          data-index="${index}"
          ${game.status === "locked" || !game.cards.length ? "disabled" : ""}
        >🎴 卡片知识</button>
      </div>`;
  }

  return `
    <div class="island-node ${game.status}" data-index="${index}">
      <div class="island-card">
        <div class="island-number">${index + 1}</div>
        ${iconHtml}
        ${titleHtml}
        ${metaHtml}
        ${tagsHtml}
        <p class="desc">${game.desc}</p>
        ${buttonHtml}
      </div>
    </div>
  `;
}

function renderHome() {
  const games = getGames();

  document.querySelector("#app").innerHTML = `
    <div class="app-wrapper">
      ${renderHeader()}
      <div class="map-container">
        ${renderMapDecoration()}
        ${games.map((game, index) => renderIslandNode(game, index)).join("")}
      </div>
    </div>
  `;

  // 事件代理：开始游戏 / 查看卡片
  document.querySelector("#app").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;

    const index = Number(btn.dataset.index);
    const game = games[index];
    if (!game) return;

    const action = btn.dataset.action;
    if (action === "start") {
      if (game.status === "active" || game.status === "completed") {
        enterGame(game);
      }
    } else if (action === "cards") {
      if (game.status !== "locked") {
        window.location.href = `cards.html?game=${game.id}`;
      }
    }
  });

  // 主页渲染完就空闲预取四个游戏的资源清单，点击卡片时无需再等这次请求
  if (typeof requestIdleCallback === "function") {
    requestIdleCallback(prefetchAssetLists, { timeout: 2000 });
  } else {
    setTimeout(prefetchAssetLists, 300);
  }
}

// 从游戏页按手机返回键回到首页时，浏览器可能用 bfcache 恢复页面，
// 此时 enterGame 之前追加的预加载遮罩（#preload-overlay）还残留在 DOM 里，
// 导致页面一直卡在“正在进入调查现场…100%”的加载界面。
// 每次页面显示（含 bfcache 恢复）时清掉残留遮罩，恢复正常首页。
function clearStalePreloadOverlay() {
  const overlay = document.getElementById("preload-overlay");
  if (overlay) overlay.remove();
}
window.addEventListener("pageshow", clearStalePreloadOverlay);
clearStalePreloadOverlay();
