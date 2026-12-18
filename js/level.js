// 关卡详情页：全屏展示单个关卡信息，底部进入游戏 / 知识卡片
// 依赖 js/progress.js、js/home.js（复用 enterGame 预加载逻辑）

// 各游戏的章节名称（对应游戏内的 3 个环节）；章节序号 = 环节号 1~3
const GAME_CHAPTERS = {
  game1: ["辨别 AI 假图", "辨别钓鱼链接", "辨别共享视频诈骗"],
  game2: ["辨别高仿公众号", "辨别钓鱼网页", "辨别冒牌好友"],
  game3: ["辨别虚假养生号", "辨别虚假健康广告", "辨别专利、器械号"],
  game4: ["辨别健康谣言", "辨别虚假通知", "辨别气象谣言"],
};

function renderLevel() {
  const params = new URLSearchParams(window.location.search);
  const gameId = params.get("game") || "game1";

  const games = getGames();
  const game = games.find((g) => g.id === gameId) || games[0];
  const levelNum = Number(game.id.replace("game", "")) || 1;
  const completed = game.status === "completed";
  const badgeHtml = completed ? '<div class="detail-completed">✅ 已通关</div>' : "";
  const startText = completed ? "🔄 再次挑战" : "▶ 开始挑战";

  const backImg = "assets/common/back.svg";

  const chapterListHtml = (GAME_CHAPTERS[game.id] || [])
    .map(
      (name, idx) =>
        `<button class="action-btn chapter-item" data-chapter="${idx + 1}">第${["一", "二", "三", "四"][idx] || idx + 1}章 · ${name}</button>`,
    )
    .join("");

  const tagsHtml = (game.tags || [])
    .map((tag) => `<span class="detail-tag">${tag}</span>`)
    .join("");

  // 关卡标题艺术字（已裁掉透明空白），第一~四关各一张
  const chapterImg = `assets/common/level${levelNum}-title.png`;

  const stars = `<span class="stars">${"⭐".repeat(game.level || 0)}</span>`;
  const titleHtml = game.titleImg
    ? `<img class="detail-title-img" src="${game.titleImg}" alt="${game.title}" />`
    : `<h1 class="detail-title-text">${game.title}</h1>`;

  document.getElementById("level-app").innerHTML = `
    <div class="level-root">
      <div class="level-topbar">
        <button class="level-back" id="level-back" aria-label="返回关卡选择">
          <img src="${backImg}" alt="返回" />
        </button>
        <img class="level-chapter-img" src="${chapterImg}" alt="第${levelNum}关" />
      </div>
      <div class="detail-card">
        ${badgeHtml}
        <div class="detail-body">
          ${titleHtml}
          <div class="detail-meta-row">
            <p class="detail-meta">⏱️ ${game.time}</p>
            <span class="detail-level"><span>难度</span>${stars}</span>
          </div>
          <div class="detail-tags">${tagsHtml}</div>
          <p class="detail-desc">${game.desc}</p>
        </div>
        <div class="detail-actions">
          <button class="action-btn start" id="level-start">${startText}</button>
          <button class="action-btn chapter" id="level-chapter-btn">📖 选择章节</button>
          <button class="action-btn cards" id="level-cards">📕 卡片知识</button>
        </div>
      </div>
      <div class="chapter-overlay" id="chapter-overlay" style="display:none">
        <div class="chapter-dialog">
          <div class="chapter-dialog-title"><img class="dialog-title-img" src="assets/common/chapters-title.png" alt="选择章节" /></div>
          <div class="chapter-dialog-list">${chapterListHtml}</div>
          <button class="chapter-dialog-close" id="chapter-close">返回</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById("level-back").addEventListener("click", () => {
    gotoWithSfx("index.html");
  });

  document.getElementById("level-start").addEventListener("click", () => {
    if (typeof enterGame === "function") {
      enterGame(game); // enterGame 内部会播放点击音效
    } else {
      sessionStorage.setItem("fromHome", "true");
      gotoWithSfx(`game${levelNum}.html`);
    }
  });

  document.getElementById("level-cards").addEventListener("click", () => {
    gotoWithSfx(`cards.html?game=${game.id}`);
  });

  // 选择章节弹窗
  const chapterOverlay = document.getElementById("chapter-overlay");
  document.getElementById("level-chapter-btn").addEventListener("click", () => {
    playClickSfx();
    chapterOverlay.style.display = "flex";
  });
  document.getElementById("chapter-close").addEventListener("click", (e) => {
    playClickSfx();
    const btn = e.currentTarget;
    // 先保持按下状态让动画可见，稍后再关闭弹窗
    btn.classList.add("pressed");
    setTimeout(() => {
      btn.classList.remove("pressed");
      chapterOverlay.style.display = "none";
    }, 180);
  });
  chapterOverlay.addEventListener("click", (e) => {
    if (e.target === chapterOverlay) chapterOverlay.style.display = "none";
  });
  chapterOverlay.querySelectorAll(".chapter-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const chapter = Number(btn.dataset.chapter);
      // 告诉游戏页从该章节开始（前置章节剧情铺成聊天记录）
      sessionStorage.setItem("startChapter", String(chapter));
      if (typeof enterGame === "function") {
        enterGame(game); // 复用预加载；内部会读取 startChapter
      } else {
        sessionStorage.setItem("fromHome", "true");
        gotoWithSfx(`game${levelNum}.html`);
      }
    });
  });

  // 手机物理返回键：先关选择章节弹窗，否则回到主页
  AppBack.install(() => {
    if (chapterOverlay.style.display === "flex") {
      chapterOverlay.style.display = "none";
      return true;
    }
    playClickSfx();
    return "index.html";
  });
}
