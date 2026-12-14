// game4 入口：渲染邻里节筹备群聊界面，驱动三关“看截图找破绽 + 选回复方式”流程
// 依赖 js/game4/store.js、js/game4/story.js、js/game4/assets.js、js/progress.js

const meImg4 = ASSETS.AVATARS.me;
const app4 = document.getElementById("game4-app");

// 图片文件名 → 关卡号（真实截图到位后仍按此对应关系进入核查面板）
const IMAGE_LEVELS = { shiwu: 1, tongzhi: 2, jietu: 3 };

// 每个截图关卡的每个破绽对应的专属提示；按数组顺序，只提示还没被点出来的破绽。
// 注意 subject 在 level1 / level2 都存在但文案不同，所以按关卡分组。
const FLAW_HINT_TIPS = {
  1: [
    ["subject", "食品局是什么国家行政机关？"],
    ["scare", "食物相克的内容说得这么绝对？"],
    ["source", "这张图片内容的来源是？"],
  ],
  2: [
    ["title", "红头怎么是“紧急通知”？"],
    ["subject", "微信群管理办公室这个主体规范吗？"],
    ["scope", "怎么文件里还会有最终解释权的说法？"],
    ["document", "公章怎么这么模糊？"],
  ],
  3: [
    ["time", "公共气象预警怎么只会内部通知？"],
    ["level", "气象预警怎么会蓝色红色乱用？"],
    ["inside", "公共气象预警信息怎么会说看完删除？"],
  ],
};

// 返回该关卡里第一个还没被点出的破绽提示；已点出的跳过，全部找到则返回 null
function nextUnfoundFlawHint(level, foundFlaws) {
  const tips = FLAW_HINT_TIPS[level] || [];
  for (const [key, tip] of tips) {
    if (!foundFlaws.includes(key)) return tip;
  }
  return null;
}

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
        ${hintButtonHtml()}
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
  // 图片所在关卡的剧情已推进过去后彻底锁定（与 game3 的 duibi 图一致）：
  // 不再渲染 clickable / data-action / data-image-key，无法再点击放大或重复触发剧情。
  const imgLevel = msg.imageKey ? IMAGE_LEVELS[msg.imageKey] : 0;
  const imageLocked =
    (!!imgLevel && store.state.level > imgLevel) ||
    store.state.triggeredImages.includes(msg.imageKey);
  const imageAction = imageLocked ? "" : action;
  const imageKeyAttr = imageLocked ? "" : `data-image-key="${msg.imageKey || ""}"`;
  const clickable = imageLocked ? "" : "clickable";
  let content;
  if (msg.type === "image") {
    // 截图素材尚未设计完成：没有图片链接时渲染可点击的文字占位图卡
    content = msg.image
      ? `<img src="${msg.image}" class="msg-image ${clickable}" ${imageAction} ${imageKeyAttr} alt="${msg.caption || ""}" />`
      : `<div class="g4-image-placeholder ${clickable}" ${imageAction} ${imageKeyAttr}>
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
function scrollChatToBottom() {
  const chat = document.getElementById("chat-container");
  if (chat) chat.scrollTop = chat.scrollHeight;
}

// 消息是增量追加的，level 推进时旧图片 DOM 不会重渲染。
// 参照 game3 的 lockDuibiMessageImage：剧情已过去的图片直接移除点击能力。
function lockRenderedImages() {
  const chat = document.getElementById("chat-container");
  if (!chat) return;
  chat.querySelectorAll("[data-image-key]").forEach((el) => {
    const key = el.dataset.imageKey;
    const imgLevel = IMAGE_LEVELS[key];
    // 关卡已推进，或该图已触发剧情：都锁定，不能再点开
    if (
      (imgLevel && store.state.level > imgLevel) ||
      store.state.triggeredImages.includes(key)
    ) {
      el.removeAttribute("data-action");
      el.removeAttribute("data-image-key");
      el.classList.remove("clickable");
    }
  });
}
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
  lockRenderedImages();

  // 图片刚插入时高度还是 0，加载完成后会撑高内容；等它加载完再滚一次，
  // 保证图片消息像 game3 一样完整显示，不必玩家自己滚动。
  chat.querySelectorAll("img.msg-image").forEach((img) => {
    if (img.complete) return;
    img.addEventListener("load", scrollChatToBottom, { once: true });
    img.addEventListener("error", scrollChatToBottom, { once: true });
  });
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
    // 图片到位后的模式：按标注图的像素测量覆盖热区；点中后显示红色方框（参照 game2 的 red box）
    const zones = (ASSETS.HOTSPOTS[def.imageKey] || [])
      .map((z, i) => {
        const isFound = found.includes(z.flaw);
        return `<div class="g4-hotspot ${isFound ? "found" : ""}"
          data-flaw="${z.flaw}"
          style="left:${z.left}%;top:${z.top}%;width:${z.width}%;height:${z.height}%"
          ${isFound ? "" : `data-action="find-flaw"`}></div>`;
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
          data-flaw="${b.id}"
          ${isFound ? "" : `data-action="find-flaw"`}>${b.text}${isFound ? " ✅" : ""}</div>`;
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
        <div class="page-topbar-title"></div>
        <div class="page-topbar-right"></div>
      </div>
      <div class="g4-inspect-warning ${store.state.inspectFeedback ? "is-feedback" : ""}">${store.state.inspectFeedback || def.warning}</div>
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
  // key 只含决定页面骨架的字段。破绽命中状态(foundFlaws/inspectFeedback)不进 key，
  // 改由 updateInspectState() 增量更新，避免点红框时整页 innerHTML 重建导致图片闪烁。
  const key = [s.overlay, s.inspectLevel, s.failTitle, s.failText].join("|");
  if (key === renderedPageKey) {
    // 骨架未变时，只增量刷新破绽相关 UI（红框 / 横幅 / 进度），不碰 <img>
    updateInspectState();
    return;
  }
  renderedPageKey = key;
  el.innerHTML =
    s.overlay === "inspect" ? inspectPageHtml() : s.overlay === "certificate" ? certificateHtml() : failPageHtml();
  // 重建后立即按当前状态补齐增量部分
  updateInspectState();
}

// 增量更新核查页的破绽相关 UI，不重建图片 DOM（防止点红框时图片闪一下）
function updateInspectState() {
  if (store.state.overlay !== "inspect") return;
  const el = document.getElementById("page-overlay");
  if (!el) return;
  const def = GAME_STORY.levels[store.state.inspectLevel];
  if (!def) return;
  const found = store.state.foundFlaws;

  // 1) 红框 / mock 破绽块：只切 class 与可点性
  el.querySelectorAll(".g4-hotspot[data-flaw], .g4-mock-block[data-flaw]").forEach((node) => {
    const isFound = found.includes(node.dataset.flaw);
    node.classList.toggle("found", isFound);
    if (isFound) node.removeAttribute("data-action");
    else node.setAttribute("data-action", "find-flaw");
    // mock 块命中后带 " ✅"
    if (node.classList.contains("g4-mock-block")) {
      const b = (def.mock?.blocks || []).find((x) => x.id === node.dataset.flaw);
      if (b) node.textContent = b.text + (isFound ? " ✅" : "");
    }
  });

  // 2) 顶部横幅：反馈文字替换警示语
  const warn = el.querySelector(".g4-inspect-warning");
  if (warn) {
    warn.textContent = store.state.inspectFeedback || def.warning;
    warn.classList.toggle("is-feedback", !!store.state.inspectFeedback);
  }

  // 3) 底部进度：数字 + 圆点
  const strong = el.querySelector(".g4-progress strong");
  if (strong) strong.textContent = `${found.length} / ${def.flaws.length}`;
  el.querySelectorAll(".g4-progress-dots .g4-dot").forEach((dot, i) => {
    dot.classList.toggle("done", found.includes(def.flaws[i].id));
  });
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
  // 点击破绽的反馈改为在顶部横幅替换显示（不再弹绿色气泡）
  store.state.inspectFeedback = flaw.tip;
  // 找齐破绽即触发剧情：先记录该图，渲染时（下方 notify）据此锁定聊天里的截图，
  // 剧情播放期间及之后都不能再点开
  if (store.allFlawsFound() && def.imageKey && !store.state.triggeredImages.includes(def.imageKey)) {
    store.state.triggeredImages.push(def.imageKey);
  }
  store.notify();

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

  // 所有按钮点击统一播放按键音（store 内 80ms 去重，避免与分支内调用重叠）
  store.playSound("click");

  switch (action) {
    case "back":
      goHome();
      break;
    case "inspect": {
      // 剧情仍在播放时禁止打开图片，必须等这一阶段剧情走完
      if (store.state.scriptPlaying) break;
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
// 悬浮提示按钮：根据当前关卡给出上下文提示
// ============================================================
function hintLogic() {
  store.playSound("click");
  const s = store.state;
  // 剧情正在自动播放时不剧透后续操作，先引导玩家看完聊天
  if (s.scriptPlaying) {
    store.triggerHint("💡 提示：先看看大家在聊什么~", 2500);
    return;
  }
  if (s.level === 0) {
    store.triggerHint("💡 提示：先看看群里聊什么吧~", 2800);
  } else if (s.level >= 1 && s.level <= 3) {
    const def = GAME_STORY.levels[s.level];
    if (s.overlay === "inspect") {
      // 专属提示：按关卡顺序只提示还没被点出来的破绽，已点出的跳过。
      const tip = nextUnfoundFlawHint(s.inspectLevel, s.foundFlaws);
      store.triggerHint(
        `💡 提示：${tip || "破绽都找到啦，接下来在群里回复吧~"}`,
        tip ? 3200 : 2500,
      );
    } else if (s.choice.show) {
      store.triggerHint("💡 提示：结合刚才找到的破绽，选择理性辟谣的那一项~", 3000);
    } else {
      store.triggerHint(def && def.hint ? "💡 提示：" + def.hint : `💡 提示：点击群里发的截图，找出 ${def ? def.flaws.length : 3} 处破绽吧~`, 3000);
    }
  } else {
    store.triggerHint("💡 提示：已经通关啦，可以查看知识卡片或返回主页~", 2800);
  }
}

// ============================================================
// 启动
// ============================================================
renderApp();
bindHintDrag(hintLogic);
store.subscribe(syncUI);
syncUI();

const fromHome = sessionStorage.getItem("fromHome");
if (!fromHome) {
  window.location.href = "index.html";
} else {
  sessionStorage.removeItem("fromHome");
  startGame();
}
