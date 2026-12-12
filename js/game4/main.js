// game4 入口：渲染邻里节筹备群聊界面，驱动三关“看截图找破绽 + 选回复方式”流程
// 依赖 js/game4/store.js、js/game4/story.js、js/game4/assets.js、js/progress.js

const meImg4 = ASSETS.AVATARS.me;
const app4 = document.getElementById("game4-app");

// 图片文件名 → 关卡号（真实截图到位后仍按此对应关系进入核查面板）
const IMAGE_LEVELS = { shiwu: 1, tongzhi: 2, jietu: 3 };

// ============================================================
// 骨架渲染
// ============================================================
function renderApp() {
  app4.innerHTML = `
    <div class="game3-fullscreen-wrapper">
      <div class="game3-app-container">
        <div class="wechat-header">
          <div class="back-btn" data-action="back"><img src="${ASSETS.ICONS.back}" class="icon-img" alt="返回" /></div>
          <div id="groupName">${store.state.groupName}</div>
          <div class="more-btn"><img src="${ASSETS.ICONS.more}" class="icon-img" alt="" /></div>
        </div>

        <div id="chat-container" class="chat-container"></div>

        <div id="choice-dim" class="task-bar-dim" style="display:none"></div>
        <div id="choice-bar" class="task-bar choice-bar" style="display:none"></div>
        <div id="page-overlay" class="page-overlay-host" style="display:none"></div>

        <div class="wechat-bottom">
          <img src="${ASSETS.ICONS.voice_icon}" class="bottom-icon" alt="" />
          <div class="input-wrapper"><input type="text" class="input-box" disabled placeholder=" " /></div>
          <img src="${ASSETS.ICONS.emoji_icon}" class="bottom-icon" alt="" />
          <img src="${ASSETS.ICONS.plus_icon}" class="bottom-icon" alt="" />
        </div>

        <div id="systemToast" class="system-hint-toast"><span id="toast-text"></span></div>
      </div>
    </div>`;
}

// ============================================================
// 消息渲染
// ============================================================
function messageHtml(msg) {
  if (msg.type === "time" || msg.type === "sys") {
    return `<div class="sys-msg ${msg.extraClass || ""}"><span>${msg.text}</span></div>`;
  }

  const avatar = msg.avatar || meImg4;
  const action = msg.action ? `data-action="${msg.action}"` : "";
  let content;
  if (msg.type === "image") {
    // 截图素材尚未设计完成：没有图片链接时渲染可点击的文字占位图卡
    content = msg.image
      ? `<img src="${msg.image}" class="msg-image clickable" ${action} data-image-key="${msg.imageKey || ""}" alt="${msg.caption || ""}" />`
      : `<div class="g4-image-placeholder clickable" ${action} data-image-key="${msg.imageKey || ""}">
           <div class="g4-ph-thumb">🖼️</div>
           <div class="g4-ph-meta"><strong>${msg.caption || "图片"}</strong><span>点击查看大图</span></div>
         </div>`;
  } else {
    content = `<span>${msg.text}</span>`;
  }
  const noTail = msg.type === "image" ? "no-tail" : "";

  if (!msg.isMe) {
    return `
      <div class="msg-row msg-left ${msg.extraClass || ""}">
        <div class="avatar"><img src="${avatar}" alt="" /></div>
        <div class="msg-wrapper">
          <div class="msg-name">${msg.sender || ""}</div>
          <div class="msg-content ${noTail}">${content}</div>
        </div>
      </div>`;
  }

  return `
    <div class="msg-row msg-right ${msg.extraClass || ""}">
      <div class="msg-content ${noTail}">${content}</div>
      <div class="avatar"><img src="${avatar}" alt="" /></div>
    </div>`;
}

let renderedIds = [];
function renderMessages() {
  const chat = document.getElementById("chat-container");
  if (!chat) return;
  const visible = store.state.messages.filter((m) => !m.hidden);
  const ids = visible.map((m) => m.id);
  const samePrefix =
    ids.length >= renderedIds.length && renderedIds.every((id, i) => id === ids[i]);
  if (samePrefix) {
    const fresh = visible.slice(renderedIds.length);
    if (fresh.length) chat.insertAdjacentHTML("beforeend", fresh.map(messageHtml).join(""));
  } else {
    chat.innerHTML = visible.map(messageHtml).join("");
  }
  renderedIds = ids;
  chat.scrollTop = chat.scrollHeight;
}

// ============================================================
// 截图核查面板
// ============================================================
function inspectPageHtml() {
  const level = store.state.inspectLevel;
  const def = GAME_STORY.levels[level];
  if (!def) return "";

  const image = ASSETS.IMAGES[def.imageKey];
  const found = store.state.foundFlaws;
  let shot;

  if (image) {
    // 图片到位后的模式：按 ASSETS.HOTSPOTS 百分比坐标覆盖可点击热区
    const zones = def.flaws
      .map((flaw, i) => {
        const z = (ASSETS.HOTSPOTS[def.imageKey] || [])[i];
        if (!z) return "";
        const isFound = found.includes(flaw.id);
        return `<div class="g4-hotspot ${isFound ? "found" : ""}"
          style="left:${z.left}%;top:${z.top}%;width:${z.width}%;height:${z.height}%"
          ${isFound ? "" : `data-action="find-flaw" data-flaw="${flaw.id}"`}>
          ${isFound ? "✅" : ""}
        </div>`;
      })
      .join("");
    shot = `<div class="g4-shot-image"><img src="${image}" alt="${def.caption}" />${zones}</div>`;
  } else {
    // 图片仍在设计中：用剧本文字渲染“截图占位板”，破绽块可直接点选
    const mock = def.mock;
    const blocks = (mock.blocks || [])
      .map((b) => {
        const isFound = found.includes(b.id);
        return `<div class="g4-mock-block ${isFound ? "found" : ""}"
          ${isFound ? "" : `data-action="find-flaw" data-flaw="${b.id}"`}>${b.text}${isFound ? " ✅" : ""}</div>`;
      })
      .join("");
    shot = `
      <div class="g4-mock-sheet">
        <div class="g4-mock-head">
          <span class="g4-mock-badge">转发截图</span>
          <span class="g4-mock-title">${mock.title}</span>
        </div>
        <div class="g4-mock-meta">${mock.meta}</div>
        ${mock.static ? `<div class="g4-mock-static">${mock.static}</div>` : ""}
        <div class="g4-mock-blocks">${blocks}</div>
        <div class="g4-mock-footer">${mock.footer}</div>
      </div>`;
  }

  const reference = def.reference
    ? `<div class="g4-reference">
        <div class="g4-ref-title">${def.reference.title}</div>
        ${def.reference.rows
          .map(
            (r) => `<div class="g4-ref-row"><span>${r.label}</span><p>${r.text}</p></div>`,
          )
          .join("")}
      </div>`
    : "";

  return `
    <div class="page-sheet g4-inspect-sheet">
      <div class="page-topbar photo-topbar">
        <div class="page-topbar-back" data-action="close-inspect">返回聊天</div>
        <div class="page-topbar-title">${def.chapter} · 找出 3 处问题</div>
        <div class="page-topbar-right"></div>
      </div>
      <div class="g4-inspect-warning">${def.warning}</div>
      <div class="g4-inspect-body">
        <div class="g4-shot-wrap">${shot}</div>
        ${reference}
      </div>
      <div class="g4-inspect-footer">
        <div class="g4-progress">已找到 <strong>${found.length} / ${def.flaws.length}</strong> 处破绽</div>
        <div class="g4-progress-dots">
          ${def.flaws
            .map(
              (f) =>
                `<span class="g4-dot ${found.includes(f.id) ? "done" : ""}"></span>`,
            )
            .join("")}
        </div>
      </div>
    </div>`;
}

// 成功 / 失败弹窗
function certificateHtml() {
  const cert = GAME_STORY.finalCertificate;
  return `
    <div class="result-popup-overlay">
      <div class="result-popup-card">
        <div class="popup-inner">
          <div class="success-header">
            <svg xmlns="http://www.w3.org/2000/svg" width="60" height="60" viewBox="0 0 24 24">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm4.59-12.42L10 14.17l-2.59-2.58L6 13l4 4 8-8z" />
            </svg>
            <h2>${cert.title}</h2>
          </div>
          <div class="popup-divider"></div>
          <div class="cert-subtitle">${cert.subtitle}</div>
          <div class="controls-group">
            <button class="ctrl-btn card-btn" data-action="cert-cards">🎴 查看知识卡片</button>
            <button class="ctrl-btn retry-btn" data-action="cert-home">⬅ 返回主页地图</button>
          </div>
        </div>
      </div>
    </div>`;
}

function failPageHtml() {
  return `
    <div class="result-popup-overlay">
      <div class="result-popup-card">
        <div class="popup-inner">
          <div class="fail-header">
            <div class="fail-icon">⚠️</div>
            <h2>${store.state.failTitle}</h2>
          </div>
          <div class="popup-divider-fail"></div>
          <div class="fail-text">${store.state.failText}</div>
          <div class="controls-group">
            <button class="ctrl-btn retry-fail-btn" data-action="retry-fail">🔄 重新选择</button>
            <button class="ctrl-btn home-fail-btn" data-action="home">⬅ 返回主页地图</button>
          </div>
        </div>
      </div>
    </div>`;
}

let renderedPageKey = "";
function updatePage() {
  const el = document.getElementById("page-overlay");
  if (!el) return;
  const show = store.state.overlay !== "none";
  el.style.display = show ? "" : "none";
  if (!show) {
    el.innerHTML = "";
    renderedPageKey = "";
    return;
  }
  const s = store.state;
  const key = [s.overlay, s.inspectLevel, s.foundFlaws.join(","), s.failTitle, s.failText].join("|");
  if (key === renderedPageKey) return;
  renderedPageKey = key;
  el.innerHTML =
    s.overlay === "inspect" ? inspectPageHtml() : s.overlay === "certificate" ? certificateHtml() : failPageHtml();
}

function updateChoice() {
  const el = document.getElementById("choice-bar");
  const dim = document.getElementById("choice-dim");
  if (!el) return;
  const c = store.state.choice;
  el.style.display = c.show ? "" : "none";
  if (dim) dim.style.display = c.show ? "" : "none";
  if (!c.show) return;
  el.innerHTML = `
    <div class="task-bar-title">${c.title}</div>
    <div class="task-bar-list choice-list">
      ${c.options
        .map(
          (o) =>
            `<button class="task-bar-btn choice-btn" data-action="choice-option" data-choice="${o.value}">${o.label}</button>`,
        )
        .join("")}
    </div>`;
}

function updateToast() {
  const toast = document.getElementById("systemToast");
  const text = document.getElementById("toast-text");
  if (toast) toast.classList.toggle("show", store.state.showToast);
  if (text) text.textContent = store.state.toastText;
}

function syncUI() {
  const gn = document.getElementById("groupName");
  if (gn) gn.textContent = store.state.groupName;
  renderMessages();
  updateChoice();
  updatePage();
  updateToast();
}

// ============================================================
// 游戏流程
// ============================================================
function startGame() {
  store.resetGame();
  store.tryPlayBGM(); // 进入游戏即循环播放 BGM
  store.playSound("click");
  store.pushMessage({ type: "time", text: "刚刚" });
  store.playScript(GAME_STORY.opening, () => {
    startLevel(1);
  });
}

function startLevel(level) {
  store.state.level = level;
  if (level === 1) {
    store.triggerHint(GAME_STORY.levels[1].hint, 4000);
    return;
  }
  store.pushMessage({ type: "sys", text: GAME_STORY.levels[level - 1].success.transition });
  store.playScript(GAME_STORY.levelOpenings[level], () => {
    store.triggerHint(GAME_STORY.levels[level].hint, 4000);
  });
}

function openInspect(level) {
  if (store.state.level !== level) return; // 剧情未播完时截图不可点
  store.playSound("click");
  store.clearHint();
  store.openOverlay("inspect", level);
}

function findFlaw(id) {
  if (store.state.overlay !== "inspect") return;
  const def = GAME_STORY.levels[store.state.inspectLevel];
  const flaw = def.flaws.find((f) => f.id === id);
  if (!flaw || store.state.foundFlaws.includes(id)) return;
  store.playSound("click");
  store.markFlaw(id);
  store.triggerHint(flaw.tip, 3200);

  if (store.allFlawsFound()) {
    const level = store.state.inspectLevel;
    // 找齐 3 处后 2.5 秒自动关闭截图，再提示 1.5 秒弹出作答面板
    store.setGameTimeout(() => {
      store.closeOverlay();
      store.triggerHint(def.foundHint, 1800);
      store.setGameTimeout(() => {
        store.showChoice(def.choice.title, def.choice.options);
      }, 1500);
    }, 2500);
  }
}

function handleChoice(value) {
  if (!store.state.choice.show) return;
  const level = store.state.level;
  const def = GAME_STORY.levels[level];
  if (!def) return;
  store.playSound("click");
  store.hideChoice();
  store.clearHint();

  if (value === "A") {
    store.playScript(def.fail.chat, () => {
      store.openFail(def.fail.title, def.fail.text, level);
    });
    return;
  }

  store.playScript(def.success.chat, () => {
    store.awardBadge(def.success.badge);
    if (level < 3) startLevel(level + 1);
    else finishGame();
  });
}

function retryFail() {
  store.playSound("click");
  store.clearAllTimers();
  const level = store.state.failContext || store.state.level;
  store.state.failContext = null;
  store.state.level = level;
  // 清掉失败分支的发言，回到作答面板重新选择
  store.state.messages = store.state.messages.filter(
    (m) => !(m.extraClass || "").includes("fail-msg"),
  );
  store.closeOverlay();
  const def = GAME_STORY.levels[level];
  store.showChoice(def.choice.title, def.choice.options);
}

function finishGame() {
  store.state.level = 4;
  completeLevel(3); // game4 在主页地图中的下标为 3
  store.openOverlay("certificate");
  store.playSound("confetti");
  store.fireConfetti();
  store.setGameTimeout(store.fireConfetti, 600);
}

// ============================================================
// 离开 / 返回（BGM 必须停止）
// ============================================================
function leaveGame() {
  store.clearAllTimers();
  store.stopAllAudio();
}
function goHome() {
  leaveGame();
  window.location.href = "index.html";
}
function goCards() {
  leaveGame();
  window.location.href = "cards.html?game=game4";
}

// ============================================================
// 事件代理
// ============================================================
app4.addEventListener("click", (e) => {
  const target = e.target.closest("[data-action]");
  if (!target) return;
  const action = target.dataset.action;
  switch (action) {
    case "back":
      goHome();
      break;
    case "inspect": {
      const key = target.dataset.imageKey;
      if (key && IMAGE_LEVELS[key]) openInspect(IMAGE_LEVELS[key]);
      break;
    }
    case "close-inspect":
      store.playSound("click");
      store.closeOverlay();
      break;
    case "find-flaw":
      findFlaw(target.dataset.flaw);
      break;
    case "choice-option":
      handleChoice(target.dataset.choice);
      break;
    case "retry-fail":
      retryFail();
      break;
    case "home":
      goHome();
      break;
    case "cert-cards":
      goCards();
      break;
    case "cert-home":
      goHome();
      break;
    default:
      break;
  }
});

// 浏览器返回 / 刷新 / 关闭页面时也停止 BGM
window.addEventListener("pagehide", () => store.stopAllAudio());
window.addEventListener("popstate", () => leaveGame());

// ============================================================
// 启动
// ============================================================
renderApp();
store.subscribe(syncUI);
syncUI();

const fromHome = sessionStorage.getItem("fromHome");
if (!fromHome) {
  window.location.href = "index.html";
} else {
  sessionStorage.removeItem("fromHome");
  startGame();
}
