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

// 返回该关卡里第一个还没被点出的破绽 [id, tip]
function nextUnfoundFlaw4(level, foundFlaws) {
  const tips = FLAW_HINT_TIPS[level] || [];
  for (const pair of tips) {
    if (!foundFlaws.includes(pair[0])) return pair;
  }
  return null;
}

// 把「✅ 找到破绽：xxx」转成纯说明，避免对话框出现「发现破绽：✅ 找到破绽：」重复前缀
function g4ReviewText(tip) {
  return String(tip || "")
    .replace(/^✅\s*(发现|找到)破绽[：:]\s*/, "")
    .replace(/^✅\s*/, "");
}

// ----- 聚光灯引导计时/计数（三场景）-----
let g4ChatGuideTimer = null;
let g4InspectIdleTimer = null;
let g4WrongClickCount = 0;

function clearGuideTimers4() {
  if (g4ChatGuideTimer) { clearTimeout(g4ChatGuideTimer); g4ChatGuideTimer = null; }
  if (g4InspectIdleTimer) { clearTimeout(g4InspectIdleTimer); g4InspectIdleTimer = null; }
  g4WrongClickCount = 0;
  if (typeof GuideTip !== "undefined") GuideTip.hide();
}

// 场景1：群聊截图出现后 8 秒仍未点 → 聚光灯高亮该截图
function scheduleChatImageGuide4(level) {
  if (g4ChatGuideTimer) clearTimeout(g4ChatGuideTimer);
  g4ChatGuideTimer = setTimeout(() => {
    g4ChatGuideTimer = null;
    const s = store.state;
    if (s.scriptPlaying || s.overlay !== "none") return;
    if (s.level !== level) return;
    const def = GAME_STORY.levels[level];
    const key = def && def.imageKey;
    if (!key || s.triggeredImages.includes(key)) return;
    const target =
      document.querySelector(`.msg-image[data-image-key="${key}"]`) ||
      document.querySelector(`.g4-image-placeholder[data-image-key="${key}"]`);
    if (!target) return;
    GuideTip.show(target, {
      text: def.hint || "点击群里发的截图，找出破绽吧~",
      mode: "clickTarget",
      pad: 12,
      onTargetClick: () => openInspect(level),
      // 点「关闭」只关本次提示，8 秒后重新引导；连点 5 次的计数独立保留
      onClose: () => scheduleChatImageGuide4(level),
    });
  }, 8000);
}

// 场景3：找茬页 8 秒无操作 → 高亮一个未点到的破绽
function resetInspectIdle4() {
  if (g4InspectIdleTimer) clearTimeout(g4InspectIdleTimer);
  g4InspectIdleTimer = null;
  if (store.state.scriptPlaying || store.state.overlay !== "inspect") return;
  g4InspectIdleTimer = setTimeout(() => {
    g4InspectIdleTimer = null;
    showInspectTargetGuide4();
  }, 8000);
}

// 新规则：不再「点错 5 次立即弹」，只按 8 秒无操作计时触发
function onInspectWrongClick4() {
  // 8 秒计时由 resetInspectIdle4 管理，点错不触发即时提示
}

function showInspectTargetGuide4() {
  const s = store.state;
  if (s.scriptPlaying || s.overlay !== "inspect" || s.inspectViewOnly) return;
  const pair = nextUnfoundFlaw4(s.inspectLevel, s.foundFlaws);
  if (!pair) return;
  const [key, tip] = pair;
  // 同一破绽可能有多个独立热区（如 inside 的「内部消息/看完删除」是两块），
  // 全部高亮：第一个作为 target，其余作为 relatedTargets 一起框出来。
  const allTargets = Array.from(
    document.querySelectorAll(
      `.g4-hotspot[data-flaw="${key}"], .g4-mock-block[data-flaw="${key}"]`,
    ),
  );
  const target = allTargets[0];
  if (!target) return;
  const relatedTargets = allTargets.slice(1);
  const flawDef = (GAME_STORY.levels[s.inspectLevel] || {}).flaws || [];
  const flawDetail = flawDef.find((f) => f.id === key);
  GuideTip.show(target, {
    text: tip,
    mode: "clickTarget",
    relatedTargets,
    pad: 14,
    // 点击高亮目标后弹「发现破绽：xxx」带确定对话框，点确定后才画红框
    confirmText: `发现破绽：${g4ReviewText((flawDetail && flawDetail.tip) || tip)}`,
    onTargetClick: () => {
      // 由引导点亮区域并点确定后：判定破绽，不再重复弹确认框
      findFlaw._skipConfirm = true;
      findFlaw(key);
    },
    // 点「关闭」只关本次提示，8 秒后重新引导；连点 5 次的计数独立保留
    onClose: resetInspectIdle4,
  });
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
        <button id="new-msg-pill" class="new-msg-pill" data-action="scroll-bottom">
          <span class="new-msg-arrow">↓</span> 新消息
        </button>
        <div id="chapter-gate-hint" class="chapter-gate-hint">
          <img class="gate-hand" src="assets/common/guide-hand.svg" alt="" />
          <span class="gate-label">点击屏幕继续闯关</span>
        </div>

        <div id="choice-dim" class="task-bar-dim" style="display:none"></div>
        <div id="choice-bar" class="task-bar choice-bar" style="display:none"></div>
        <div id="page-overlay" class="page-overlay-host" style="display:none"></div>

        <div class="wechat-bottom">
          <img src="${ASSETS.ICONS.voice_icon}" class="bottom-icon" alt="" />
          <div class="input-wrapper"><input type="text" class="input-box" disabled placeholder=" " /></div>
          <img src="${ASSETS.ICONS.emoji_icon}" class="bottom-icon" alt="" />
          <img src="${ASSETS.ICONS.plus_icon}" class="bottom-icon" alt="" />
        </div>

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
  // 图片始终可点击查看；「触发剧情后」的区分改在点击时判断，进入纯查看模式（只看图，无红框/剧情）
  const action = msg.action ? `data-action="${msg.action}"` : "";
  const imageAction = action;
  const imageKeyAttr = `data-image-key="${msg.imageKey || ""}"`;
  const clickable = "clickable";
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
let chatScrollWatchInited = false;
// 玩家是否停留在聊天底部：上滑回看时不被新消息顶走，只显示「新消息」提醒（同 game1/game3）
let chatPinnedToBottom = true;
let newMsgPillShown = false;

function chatAtBottom(chat) {
  return chat.scrollHeight - chat.scrollTop - chat.clientHeight < 60;
}
function setNewMsgPill(show) {
  const pill = document.getElementById("new-msg-pill");
  if (pill) pill.classList.toggle("show", !!show);
  newMsgPillShown = !!show;
}
function scrollChatToBottom() {
  const chat = document.getElementById("chat-container");
  if (!chat) return;
  chat.scrollTop = chat.scrollHeight;
  chatPinnedToBottom = true;
  setNewMsgPill(false);
}

function renderMessages() {
  const chat = document.getElementById("chat-container");
  if (!chat) return;
  initChatScrollWatch();
  const visible = store.state.messages.filter((m) => !m.hidden);
  const ids = visible.map((m) => m.id);
  const samePrefix =
    ids.length >= renderedIds.length && renderedIds.every((id, i) => id === ids[i]);

  const wasAtBottom = chatPinnedToBottom && chatAtBottom(chat);
  const prevScrollTop = chat.scrollTop;

  if (samePrefix) {
    const fresh = visible.slice(renderedIds.length);
    if (fresh.length) chat.insertAdjacentHTML("beforeend", fresh.map(messageHtml).join(""));
  } else {
    chat.innerHTML = visible.map(messageHtml).join("");
  }
  renderedIds = ids;

  if (wasAtBottom) {
    scrollChatToBottom();
    // 图片刚插入时高度还是 0，加载完成后会撑高内容；仅在玩家仍在底部时补滚一次
    chat.querySelectorAll("img.msg-image").forEach((img) => {
      if (img.complete) return;
      const onImgReady = () => {
        // 图片撑高后：只要玩家没有主动上滑回看（pinned 仍为 true）就补滚到底。
        // 不能再用 chatAtBottom 判断——图片加载瞬间高度刚增加，此刻必然"不在底部"，
        // 用它会卡在半路导致图片只露出一截。
        if (chatPinnedToBottom) scrollChatToBottom();
      };
      img.addEventListener("load", onImgReady, { once: true });
      img.addEventListener("error", onImgReady, { once: true });
    });
  } else {
    // 玩家正在上滑回看：保留滚动位置，只提示有新消息
    chat.scrollTop = prevScrollTop;
    setNewMsgPill(true);
  }
}

// ============================================================
// 截图核查面板
// ============================================================
// 选章节跳过的前置关卡（或剧情已触发过的关卡）：视为全部破绽已找到，
// 这样点开图能看到红框、并点击回看「发现破绽」确认框。
// 渲染与增量更新必须共用同一判定，否则 updateInspectState 会把红框按「未找到」覆盖掉。
function g4InspectFoundIds(level) {
  const def = GAME_STORY.levels[level];
  if (!def) return store.state.foundFlaws;
  const viewOnly = store.state.inspectViewOnly;
  const isCompletedChapter = level < store.state.level || (viewOnly && level === store.state.level);
  return isCompletedChapter ? def.flaws.map((f) => f.id) : store.state.foundFlaws;
}

function inspectPageHtml() {
  const level = store.state.inspectLevel;
  const def = GAME_STORY.levels[level];
  if (!def) return "";

  const viewOnly = store.state.inspectViewOnly;
  const image = ASSETS.IMAGES[def.imageKey];
  const found = g4InspectFoundIds(level);
  let shot;

  if (image) {
    // 图片到位后的模式：按标注图的像素测量覆盖热区；点中后显示红色方框（参照 game2 的 red box）
    // 纯查看模式（剧情已触发/选章节前置剧情）：仍渲染「已找到」的热区（带红框），
    // 供点击回看「发现破绽」说明框；未找到的热区不显示。
    const zones = (ASSETS.HOTSPOTS[def.imageKey] || [])
      .filter((z) => !viewOnly || found.includes(z.flaw))
      .map((z) => {
        const isFound = found.includes(z.flaw);
        return `<div class="g4-hotspot ${isFound ? "found" : ""}"
          data-flaw="${z.flaw}"
          style="left:${z.left}%;top:${z.top}%;width:${z.width}%;height:${z.height}%"
          data-action="find-flaw"></div>`;
      })
      .join("");
    shot = `<div class="g4-shot-image"><img src="${image}" alt="${def.caption}" />${zones}</div>`;
  } else {
    // 图片仍在设计中：用剧本文字渲染“截图占位板”，破绽块可直接点选
    const mock = def.mock;
    // 纯查看模式仍渲染「已找到」的破绽块（带红框 + 可点回看），未找到的不显示
    const blocks = (mock.blocks || [])
      .filter((b) => !viewOnly || found.includes(b.id))
      .map((b) => {
        const isFound = found.includes(b.id);
        return `<div class="g4-mock-block ${isFound ? "found" : ""}"
          data-flaw="${b.id}"
          data-action="find-flaw">${b.text}${isFound ? " ✅" : ""}</div>`;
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

  // 纯查看模式：无警示横幅、无进度/按钮；保留大图与科普参考
  const warningBar = viewOnly
    ? ""
    : `<div class="g4-inspect-warning ${store.state.inspectFeedback ? "is-feedback" : ""}">${store.state.inspectFeedback || def.warning}</div>`;
  const footer = viewOnly
    ? ""
    : `<div class="g4-inspect-footer">
        <div class="g4-progress">已找到 <strong>${found.length} / ${def.flaws.length}</strong> 处破绽</div>
        <div class="g4-progress-dots">
          ${def.flaws
            .map(
              (f) =>
                `<span class="g4-dot ${found.includes(f.id) ? "done" : ""}"></span>`,
            )
            .join("")}
        </div>
      </div>`;

  return `
    <div class="page-sheet g4-inspect-sheet">
      <div class="page-topbar photo-topbar">
        <div class="page-topbar-back" data-action="close-inspect">返回聊天</div>
        <div class="page-topbar-title"></div>
        <div class="page-topbar-right"></div>
      </div>
      ${warningBar}
      <div class="g4-inspect-body">
        <div class="g4-shot-wrap">${shot}</div>
        ${reference}
      </div>
      ${footer}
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
            <button class="ctrl-btn retry-btn" data-action="cert-home">⬅ 返回主页</button>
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
            <button class="ctrl-btn home-fail-btn" data-action="home">⬅ 返回主页</button>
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
  const key = [s.overlay, s.inspectLevel, s.inspectViewOnly, s.failTitle, s.failText].join("|");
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
  const found = g4InspectFoundIds(store.state.inspectLevel);

  // 1) 红框 / mock 破绽块：只切 class 与可点性
  el.querySelectorAll(".g4-hotspot[data-flaw], .g4-mock-block[data-flaw]").forEach((node) => {
    const isFound = found.includes(node.dataset.flaw);
    node.classList.toggle("found", isFound);
    // 已找到的红框也保留可点：再次点击弹「发现破绽」说明框（找茬/回看都可）
    node.setAttribute("data-action", "find-flaw");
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

function updateContinueGate() {
  const gate = document.getElementById("chapter-gate-hint");
  if (!gate) return;
  const s = store.state;
  const blocked =
    s.overlay !== "none" ||
    s.choice.show ||
    (typeof GuideTip !== "undefined" && GuideTip.isActive());
  gate.classList.toggle("show", !!s.awaitingContinue && !blocked);
}

function syncUI() {
  const gn = document.getElementById("groupName");
  if (gn) gn.textContent = store.state.groupName;
  renderMessages();
  updateContinueGate();
  updateChoice();
  updatePage();
}

// ============================================================
// 游戏流程
// ============================================================
function startGame() {
  store.resetGame();
  clearGuideTimers4();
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
    scheduleChatImageGuide4(1);
    return;
  }
  store.playScript(GAME_STORY.levelOpenings[level], () => {
    scheduleChatImageGuide4(level);
  });
}

// 从指定章节开始：前面章节的引出剧情 + 正确结局剧情铺成聊天记录，目标章节正常游玩
function startFromChapter(chapter) {
  store.resetGame();
  clearGuideTimers4();
  store.tryPlayBGM();
  store.playSound("click");
  store.pushMessage({ type: "time", text: "刚刚" });

  // 依次把目标章节之前的所有环节剧情铺成静态聊天记录
  for (let lv = 1; lv < chapter; lv += 1) {
    const intro = lv === 1 ? GAME_STORY.opening : GAME_STORY.levelOpenings[lv];
    if (intro) store.seedHistory(intro);
    const success = GAME_STORY.levels[lv] && GAME_STORY.levels[lv].success;
    if (success && success.chat) store.seedHistory(success.chat);
  }

  // 从目标章节开始：level1 无引出剧情（已在 opening），其余播对应 levelOpenings
  store.state.level = chapter;
  if (chapter === 1) {
    scheduleChatImageGuide4(1);
  } else {
    store.playScript(GAME_STORY.levelOpenings[chapter], () => {
      scheduleChatImageGuide4(chapter);
    });
  }
}

function openInspect(level) {
  if (store.state.level !== level) return; // 剧情未播完时截图不可点
  store.playSound("click");
  // 玩家已点图：取消群聊引导计时
  if (g4ChatGuideTimer) { clearTimeout(g4ChatGuideTimer); g4ChatGuideTimer = null; }
  if (typeof GuideTip !== "undefined") GuideTip.hide();
  store.state.inspectViewOnly = false;
  store.openOverlay("inspect", level);
  resetInspectIdle4();
}

// 纯查看模式：图片已触发过剧情（或关卡已推进过去），点开只看大图，无红框、不触发剧情
function openImageView(level) {
  store.playSound("click");
  if (g4ChatGuideTimer) { clearTimeout(g4ChatGuideTimer); g4ChatGuideTimer = null; }
  if (typeof GuideTip !== "undefined") GuideTip.hide();
  store.state.inspectViewOnly = true;
  store.openOverlay("inspect", level);
}

// 找齐破绽后触发剧情
function onAllFlawsFound(def) {
  if (g4InspectIdleTimer) { clearTimeout(g4InspectIdleTimer); g4InspectIdleTimer = null; }
  if (typeof GuideTip !== "undefined") GuideTip.hide();
  const level = store.state.inspectLevel;
  // 找齐 3 处后 2.5 秒自动关闭截图，再提示 1.5 秒弹出作答面板
  store.setGameTimeout(() => {
    store.closeOverlay();
    store.setGameTimeout(() => {
      store.showChoice(def.choice.title, def.choice.options);
    }, 1500);
  }, 2500);
}

// 场景2：点中破绽时先弹带「确定」的引导框，点确定后才真正标红
function findFlaw(id) {
  if (store.state.overlay !== "inspect") return;
  const def = GAME_STORY.levels[store.state.inspectLevel];
  const flaw = def.flaws.find((f) => f.id === id);
  if (!flaw) return;

  // 已找到的破绽再次点击：弹「发现破绽」聚光灯说明框（找茬进行中/回看都可以）。
  // 选章节跳过的前置关卡同样视为已找到，点红框只回看、不重新判定。
  const inspectLv = store.state.inspectLevel;
  const lvDef = GAME_STORY.levels[inspectLv];
  const completedChapter = inspectLv < store.state.level ||
    (store.state.inspectViewOnly && inspectLv === store.state.level);
  const treatedFound = store.state.foundFlaws.includes(id) ||
    (completedChapter && lvDef && lvDef.flaws.some((f) => f.id === id));
  if (treatedFound) {
    const target =
      document.querySelector(`.g4-hotspot[data-flaw="${id}"]`) ||
      document.querySelector(`.g4-mock-block[data-flaw="${id}"]`);
    if (target && typeof GuideTip !== "undefined") {
      if (g4InspectIdleTimer) clearTimeout(g4InspectIdleTimer);
      g4InspectIdleTimer = null;
      store.playSound("click");
      GuideTip.showReview(target, `发现破绽：${g4ReviewText(flaw.tip) || "这里有问题"}`, () => {
        if (!store.state.inspectViewOnly) resetInspectIdle4();
      });
    }
    return;
  }

  // 有效点击，重启 8 秒无操作计时
  resetInspectIdle4();

  const fromGuide = findFlaw._skipConfirm === true;
  findFlaw._skipConfirm = false;

  const allTargets = Array.from(
    document.querySelectorAll(
      `.g4-hotspot[data-flaw="${id}"], .g4-mock-block[data-flaw="${id}"]`,
    ),
  );
  const target = allTargets[0];
  const relatedTargets = allTargets.slice(1);
  if (!fromGuide && target && typeof GuideTip !== "undefined") {
    // 带「确定」的对话框出现时清掉无操作计时，避免 8 秒后再弹无确定的聚光灯提示
    if (g4InspectIdleTimer) clearTimeout(g4InspectIdleTimer);
    g4InspectIdleTimer = null;
    store.playSound("click");
    GuideTip.show(target, {
      text: `发现破绽：${g4ReviewText(flaw.tip) || "这里有问题"}`,
      mode: "confirm",
      relatedTargets,
      pad: 14,
      onConfirm: () => doFindFlaw(id, def, flaw),
    });
    return;
  }
  doFindFlaw(id, def, flaw);
}

function doFindFlaw(id, def, flaw) {
  if (store.state.overlay !== "inspect") return;
  if (store.state.foundFlaws.includes(id)) return;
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
    onAllFlawsFound(def);
  } else {
    // 点确定确认破绽后重新数 8 秒无操作计时
    resetInspectIdle4();
  }
}

function handleChoice(value) {
  if (!store.state.choice.show) return;
  const level = store.state.level;
  const def = GAME_STORY.levels[level];
  if (!def) return;
  // 音效由事件代理开头统一播放；withPress 延迟 180ms 会超过 store 的 80ms 去重窗口，
  // 这里不能再播，否则选项按钮会响两声。
  store.hideChoice();
  // 选完选项后剧情要一次性滚到新消息位置：强制恢复跟随并滚到底，
  // 之后玩家自己上滑回看时不会再被弹回（chatPinnedToBottom 会变 false）。
  scrollChatToBottom();

  if (value === "A") {
    store.playScript(def.fail.chat, () => {
      store.openFail(def.fail.title, def.fail.text, level);
    });
    return;
  }

  store.playScript(def.success.chat, () => {
    store.awardBadge(def.success.badge);
    // 本章剧情播完 → 章节卡点：点任意位置才进入下一章/通关
    store.gateBeforeChapter(() => {
      if (level < 3) startLevel(level + 1);
      else finishGame();
    });
  });
}

function retryFail() {
  // 音效由事件代理开头统一播放，避免 withPress 延迟后二次触发双响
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
  clearGuideTimers4();
  store.clearAllTimers();
  store.stopAllAudio();
}
// 返回对应关卡详情页（游戏内左上角返回键）
function goDetail() {
  leaveGame();
  AppBack.navigate("level.html?game=game4");
}
function goHome() {
  leaveGame();
  AppBack.navigate("index.html");
}
function goCards() {
  leaveGame();
  AppBack.navigate("cards.html?game=game4");
}

// ============================================================
// 事件代理
// ============================================================
app4.addEventListener("click", (e) => {
  const target = e.target.closest("[data-action]");
  if (!target) {
    // 找茬页：点到图但没点中破绽热区 → 累计一次错误点击
    if (
      store.state.overlay === "inspect" &&
      !store.state.inspectViewOnly &&
      e.target.closest(".g4-shot-image")
    ) {
      onInspectWrongClick4();
      resetInspectIdle4();
    }
    return;
  }
  const action = target.dataset.action;

  // 所有按钮点击统一播放按键音（store 内 80ms 去重，避免与分支内调用重叠）
  store.playSound("click");

  switch (action) {
    case "scroll-bottom":
      scrollChatToBottom();
      break;
    case "back":
      clearGuideTimers4();
      goDetail();
      break;
    case "inspect": {
      const key = target.dataset.imageKey;
      if (!key || !IMAGE_LEVELS[key]) break;
      const imgLevel = IMAGE_LEVELS[key];
      // 选章节跳过的关卡是历史回看：即使目标章节开场剧情还在播，也允许点开回看红框，
      // 和 game1 的前置水怪图一致；本关卡的图片仍等剧情走完才能点。
      const isPriorChapter = imgLevel < store.state.level;
      if (store.state.scriptPlaying && !isPriorChapter) break;
      // 图片已触发过剧情 / 所属关卡已推进过去 → 纯查看（只看图，无红框、无剧情）
      const triggered = store.state.triggeredImages.includes(key) || store.state.level > imgLevel;
      if (triggered) openImageView(imgLevel);
      else openInspect(imgLevel);
      break;
    }
    case "close-inspect": {
      if (g4InspectIdleTimer) { clearTimeout(g4InspectIdleTimer); g4InspectIdleTimer = null; }
      if (typeof GuideTip !== "undefined") GuideTip.hide();
      const closedLevel = store.state.level;
      store.closeOverlay();
      // 没找完破绽就返回聊天：重新数聊天里「点截图」的引导
      scheduleChatImageGuide4(closedLevel);
      break;
    }
    case "find-flaw":
      findFlaw(target.dataset.flaw);
      break;
    // 选项与结算按钮：先显示按下效果再执行，避免瞬间关闭看不到反馈
    case "choice-option":
      withPress(target, () => handleChoice(target.dataset.choice));
      break;
    case "retry-fail":
      withPress(target, retryFail);
      break;
    case "home":
      withPress(target, goHome);
      break;
    case "cert-cards":
      withPress(target, goCards);
      break;
    case "cert-home":
      withPress(target, goHome);
      break;
    default:
      break;
  }
});

// 刷新 / 关闭页面时停止 BGM；物理返回键统一交给 AppBack 处理
window.addEventListener("pagehide", () => store.stopAllAudio());

// ============================================================
// 启动
// ============================================================
renderApp();

// 章节闸门：点屏幕任意位置（滑动不算）推进到下一章
ChapterTapGate.install(document.getElementById("game4-app"), () => store.state, () => {
  store.playSound("click");
  store.continueScript();
});

store.subscribe(syncUI);
syncUI();

const fromHome = sessionStorage.getItem("fromHome");
if (!fromHome) {
  AppBack.navigate("index.html");
} else {
  sessionStorage.removeItem("fromHome");
  const startChapter = Number(sessionStorage.getItem("startChapter"));
  sessionStorage.removeItem("startChapter");
  if (startChapter >= 1 && startChapter <= 3) {
    startFromChapter(startChapter);
  } else {
    startGame();
  }
}

// 玩家手动滚动聊天区：滑到底部就恢复「跟随新消息」并收起提醒；上滑则进入回看模式
function initChatScrollWatch() {
  if (chatScrollWatchInited) return;
  const chat = document.getElementById("chat-container");
  if (!chat) return; // DOM 骨架尚未生成，等 renderMessages 再次调用
  chatScrollWatchInited = true;
  chat.addEventListener("scroll", () => {
    if (chatAtBottom(chat)) {
      chatPinnedToBottom = true;
      if (newMsgPillShown) setNewMsgPill(false);
    } else {
      chatPinnedToBottom = false;
    }
  }, { passive: true });
}

// 手机物理返回键：提示 → 选项面板 → 图片/结算覆盖层 → 退出游戏主界面
AppBack.install(() => {
  if (typeof GuideTip !== "undefined" && GuideTip.isActive()) {
    GuideTip.hide();
    if (typeof resetInspectIdle4 === "function") resetInspectIdle4();
    return true;
  }
  const s = store.state;
  if (s.choice.show) {
    store.hideChoice();
    return true;
  }
  if (s.overlay !== "none") {
    const closedLevel = s.level;
    clearGuideTimers4();
    store.closeOverlay();
    // 没找完破绽就返回聊天：聊天引导继续有效
    scheduleChatImageGuide4(closedLevel);
    return true;
  }
  clearGuideTimers4();
  // 游戏主界面：直接回关卡详情，不把当前页留在历史栈里
  return "level.html?game=game4";
});
