// game3 入口：渲染家族群聊界面，驱动三关剧情与查证互动
// 依赖 js/game3/store.js、js/game3/story.js、js/game3/assets.js、
// js/progress.js（均先于本文件加载）

const meImg = ASSETS.AVATARS.me;
const app = document.getElementById("game3-app");

// 推文中可点击的关键词总数：需全部点完才会出现“伪科学缝合怪”引导气泡
const articleWordsTotal = Object.keys(GAME_STORY.article.words).length;
// ---- 推文可疑词聚光灯找茬控制器（水怪关卡同款「8秒提示+确认框+回看」）----
// 短提示取自 tip 的前半句，确认说明用完整 tip
function g3ArticleShortHint(tip) {
  const s = String(tip || "").replace(/^✅\s*/, "");
  return s.length > 16 ? s.slice(0, 16) + "…" : s;
}
let g3ArticleGuide = null;
function initG3ArticleGuide() {
  const wordIds = Object.keys(GAME_STORY.article.words);
  g3ArticleGuide = GuideTip.createFlawGuide({
    isActive: () => store.state.overlay === "article" && store.state.level === 1,
    isViewOnly: () => store.state.level > 1,
    getUnfound: () =>
      wordIds
        .filter((id) => !store.state.articleWords.includes(id))
        .map((id) => {
          const tip = GAME_STORY.article.words[id].tip;
          return {
            key: id,
            hint: g3ArticleShortHint(tip),
            detail: tip,
            el: document.querySelector(`.article-word[data-word="${id}"]`),
          };
        })
        .filter((x) => x.el),
    isFound: (id) => store.state.articleWords.includes(id),
    reviewText: (id) => String(GAME_STORY.article.words[id].tip || "").replace(/^✅\s*/, ""),
    doReveal: (id) => {
      // 走与原点击一致的判定逻辑，但跳过确认（复用 clickArticleWord 的 core）
      revealArticleWordCore(id);
      g3ArticleGuide.resetIdle();
    },
  });
}

// ============================================================
// 分场景「聚光灯提示」：按需求文档在刘姨推文、公众号主体、
// 对比图 / 专家图 / 专利图及其热区给出一次性高亮引导。
// ============================================================
const g3ShownHints = new Set();
let g3SubjectConfirmed = false;

// ---- 场景引导：统一 8 秒内没点到目标才提示（特殊场景另行指定） ----
const G3_HINT_IDLE_MS = 8000;          // 统一 8 秒未点到目标才提示（聊天界面也 8 秒）
const G3_HINT_OTHER_IDLE_MS = 8000;    // 其他场景同样 8 秒
const G3_HINT_WRONG_THRESHOLD = Infinity; // 取消「点错 5 次立即弹」
let g3PendingHint = null;  // { key, target, text, opts, delayMs, wrongThreshold } 等待触发的引导
let g3HintTimer = null;
let g3WrongCount = 0;

// 清除等待中的引导（点中目标 / 场景切换时）
function g3ClearPendingHint() {
  g3PendingHint = null;
  g3WrongCount = 0;
  if (g3HintTimer) clearTimeout(g3HintTimer);
  g3HintTimer = null;
}
// 按 key 重新查询引导目标（等待期间消息 DOM 可能被重建，旧引用会失效）
function g3FindHintTarget(key) {
  switch (key) {
    case "chat-article": return document.querySelector('.msg-share[data-action="open-article"]');
    case "chat-duibi": return document.querySelector('#chat-container img[data-hotspot="duibi"]');
    case "chat-zhuanjia": return document.querySelector('#chat-container img[data-hotspot="zhuanjia"]');
    case "chat-patent": return document.querySelector('#chat-container img[data-hotspot="zhuanli"]');
    case "article-oa": return document.querySelector('.article-oa');
    case "oa-intro": return document.querySelector('.oa-share-row');
    case "oa-subject-row": return document.querySelector('.oa-info-row[data-action="to-quiz"]');
    case "hotspot-duibi": case "hotspot-zhuanjia": case "hotspot-zhuanli":
      return document.querySelector('.hotspot-zone');
    default:
      // expert-xxx：按 value 查
      if (key.indexOf("expert-") === 0) {
        return document.querySelector('.multi-option[data-value="' + key.slice(7) + '"]');
      }
      return null;
  }
}
// 真正显示等待中的引导
function g3FlushPendingHint() {
  const h = g3PendingHint;
  if (!h) return;
  g3PendingHint = null;
  // 等待期间若消息列表被重渲染，旧 target 已失效 → 按 key 重新查询
  let target = h.target;
  if (!target || !document.contains(target)) {
    target = g3FindHintTarget(h.key);
  }
  if (!target) return;
  // g3SceneHint 内部会检查 g3ShownHints，必须在它成功显示后再标记
  if (g3SceneHint(h.key, target, h.text, h.opts)) {
    g3ShownHints.add(h.key);
  }
}
// 重置计时：剧情播放中 / 等待继续 / 通关时每 delayMs 复查一次，
// 剧情结束后再等满 delayMs 才弹（不把剧情时间算进去）。默认 8s，特殊场景另行指定
function g3ResetHintTimer() {
  if (g3HintTimer) clearTimeout(g3HintTimer);
  g3HintTimer = null;
  if (!g3PendingHint) return;
  const delay = g3PendingHint.delayMs || G3_HINT_IDLE_MS;
  function check() {
    if (!g3PendingHint) { g3HintTimer = null; return; }
    const s = store.state;
    if (s.scriptPlaying || s.awaitingContinue || s.level === 4) {
      g3HintTimer = setTimeout(check, delay); // 剧情未完，重新数
      return;
    }
    g3HintTimer = null;
    g3FlushPendingHint();
  }
  g3HintTimer = setTimeout(check, delay);
}
// 登记一个延迟引导：8 秒内没点到目标才弹（特殊场景可指定 delayMs）
function g3SceneHintDeferred(key, target, text, opts) {
  if (!target || g3ShownHints.has(key)) return;
  // 已在等待则不重复登记、也不重置计时（否则频繁 notify 会让计时永远走不完）
  if (g3PendingHint && g3PendingHint.key === key) return;
  const delayMs = opts && opts.delayMs ? opts.delayMs : G3_HINT_IDLE_MS;
  const wrongThreshold = opts && opts.wrongThreshold !== undefined
    ? opts.wrongThreshold
    : G3_HINT_WRONG_THRESHOLD;
  g3PendingHint = { key, target, text, opts, delayMs, wrongThreshold };
  g3ResetHintTimer();
}
// 新规则：点错不立即弹、也不重置 8 秒计时；特殊场景（如 article-oa 1 秒）另走自己的 flush
function g3OnWrongClick() {
  // 保留空函数以兼容调用点
}

function g3PauseArticleGuide() {
  if (g3ArticleGuide) g3ArticleGuide.clear();
}
function g3ResumeArticleGuide() {
  if (g3ArticleGuide) g3ArticleGuide.resetIdle();
}

function g3SceneHint(key, target, text, opts = {}) {
  if (!target || g3ShownHints.has(key)) return false;
  g3ShownHints.add(key);
  g3PauseArticleGuide();
  GuideTip.show(target, {
    text,
    mode: opts.mode || "clickTarget",
    pad: opts.pad ?? 6,
    onTargetClick:
      opts.onTargetClick ||
      (() => {
        target.click();
        g3ResumeArticleGuide();
      }),
    onClose: () => g3ResumeArticleGuide(),
  });
  return true;
}

// 公众号主体类型：先看「个人」再弹确认框，点确定才进入题目
function g3SubjectConfirm(target) {
  if (g3SubjectConfirmed || store.state.level > 1) return false;
  g3PauseArticleGuide();
  GuideTip.show(target, {
    text: "发现破绽：这个公众号的主体类型是个人！",
    mode: "confirm",
    pad: 6,
    onConfirm: () => {
      g3SubjectConfirmed = true;
      store.closeOverlay();
      store.showQuiz("L1_subject");
      g3ResumeArticleGuide();
    },
  });
  return true;
}

const G3_EXPERT_HINTS = {
  reverse: "用专家照片搜一搜，看看是否真有其人。",
  ai: "看看图里有没有 AI 生成的破绽。",
  name: "搜一下专家姓名，确认专家是否存在。",
  award: "检索一下这些奖项是否真实。",
};

function g3SyncSceneHints() {
  if (typeof GuideTip === "undefined" || GuideTip.isActive()) return;
  // 等玩家点「继续」期间不弹场景引导，避免遮住继续按钮、抢走操作焦点
  if (store.state.scriptPlaying || store.state.awaitingContinue || store.state.level === 4) return;
  const s = store.state;

  if (s.overlay === "none") {
    // 群聊里的推文卡片
    if (s.level === 1) {
      g3SceneHintDeferred(
        "chat-article",
        document.querySelector('.msg-share[data-action="open-article"]'),
        "点击刘姨发的公众号推文看看。",
      );
    } else if (s.level === 2 && level2Stage === "duibi") {
      g3SceneHintDeferred(
        "chat-duibi",
        document.querySelector('#chat-container img[data-hotspot="duibi"]'),
        "点击梅姨发的图片看看。",
      );
    } else if (s.level === 2 && level2Stage === "zhuanjia") {
      g3SceneHintDeferred(
        "chat-zhuanjia",
        document.querySelector('#chat-container img[data-hotspot="zhuanjia"]'),
        "点击老周发的图片看看。",
      );
    } else if (s.level === 3) {
      g3SceneHintDeferred(
        "chat-patent",
        document.querySelector('#chat-container img[data-hotspot="zhuanli"]'),
        "点击老周发的专利截图看看。",
      );
    }
    return;
  }

  if (s.overlay === "article") {
    // 可疑词全部圈出后，提示点击文章顶部的公众号名称
    if (s.level === 1 && s.articleWords.length >= articleWordsTotal) {
      // 特殊：这个提示只等 1 秒就出现，不走 5 次错点/8 秒规则
      g3SceneHintDeferred(
        "article-oa",
        document.querySelector(".article-oa"),
        "进入公众号，看看公众号主体类型。",
        { delayMs: 1000, wrongThreshold: Infinity },
      );
    }
    return;
  }

  if (s.overlay === "oa") {
    if (s.oaSub === "profile" && s.level === 1) {
      g3SceneHintDeferred(
        "oa-intro",
        document.querySelector(".oa-share-row"),
        "查看公众号主体类型。",
        { delayMs: G3_HINT_OTHER_IDLE_MS },
      );
    } else if (s.oaSub === "subject" && s.level === 1) {
      g3SceneHintDeferred(
        "oa-subject-row",
        document.querySelector('.oa-info-row[data-action="to-quiz"]'),
        "看看主体类型这里写了什么？",
        {
          delayMs: G3_HINT_OTHER_IDLE_MS,
          onTargetClick: () => g3SubjectConfirm(document.querySelector('.oa-info-row[data-action="to-quiz"]')),
        },
      );
    }
    return;
  }

  if (s.overlay === "photo" && s.hotspot.active && !s.hotspot.hit) {
    const zone = document.querySelector(".hotspot-zone");
    const hint =
      s.hotspot.key === "zhuanli"
        ? "描述里怎么说的是外观设计产品？"
        : "血压的数据怎么是直接写在图片上的？";
    g3SceneHintDeferred(`hotspot-${s.hotspot.key}`, zone, hint, {
      delayMs: G3_HINT_OTHER_IDLE_MS,
      onTargetClick: () => {
        if (zone) zone.click();
        g3ResumeArticleGuide();
      },
    });
  }
}

function g3SyncMultiHints() {
  if (typeof GuideTip === "undefined" || GuideTip.isActive()) return;
  const s = store.state;
  if (!s.multiQuiz.show || s.scriptPlaying || s.awaitingContinue) return;
  const correctValues = (GAME_STORY.level2Multi.options || [])
    .filter((o) => o.correct)
    .map((o) => o.value)
    .filter((v) => {
      const opt = s.multiQuiz.options.find((o) => o.value === v);
      return opt && !opt.selected;
    });
  if (!correctValues.length) return;
  const value = correctValues[0];
  const target = document.querySelector(`.multi-option[data-value="${value}"]`);
  g3SceneHintDeferred(`expert-${value}`, target, G3_EXPERT_HINTS[value] || "这个选项看起来更可靠，点我看看。", {
    delayMs: G3_HINT_OTHER_IDLE_MS,
  });
}

// ============================================================
// 骨架渲染
// ============================================================
function renderApp() {
  app.innerHTML = `
    <div class="game3-fullscreen-wrapper">
      <div class="game3-app-container">
        <div class="wechat-header">
          <div class="back-btn" data-action="back"><img src="${ASSETS.ICONS.back}" class="icon-img" alt="" /></div>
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

        <div id="task-bar-dim" class="task-bar-dim" style="display:none"></div>
        <div id="task-bar" class="task-bar" style="display:none"></div>
        <div id="choice-dim" class="task-bar-dim" style="display:none"></div>
        <div id="choice-bar" class="task-bar choice-bar" style="display:none"></div>
        <div id="quiz-overlay" class="quiz-overlay" style="display:none"></div>
        <div id="multi-quiz-overlay" class="quiz-overlay" style="display:none"></div>
        <div id="page-overlay" class="page-overlay-host" style="display:none"></div>

        <div class="wechat-bottom">
          <img src="${ASSETS.ICONS.voice_icon}" class="bottom-icon" alt="" />
          <div class="input-wrapper">
            <input type="text" class="input-box" disabled placeholder=" " />
          </div>
          <img src="${ASSETS.ICONS.emoji_icon}" class="bottom-icon" alt="" />
          <img src="${ASSETS.ICONS.plus_icon}" class="bottom-icon" alt="" />
        </div>

        ${hintButtonHtml()}
      </div>
    </div>
  `;
}

// ============================================================
// 消息渲染
// ============================================================
function messageHtml(msg) {
  if (msg.type === "time" || msg.type === "sys") {
    return `<div class="sys-msg ${msg.extraClass || ""}"><span>${msg.text}</span></div>`;
  }

  const avatar = msg.avatar || meImg;
  // 血压图(duibi)触发过剧情（stage 离开 duibi）、专家图(zhuanjia)作答完成（stage=done）、
  // 专利图(zhuanli)点中红框触发剧情后，都彻底锁定：不再渲染 data-action/data-hotspot/clickable，
  // 无法再放大或重复触发剧情。
  const imageLocked =
    (msg.hotspot === "duibi" && level2Stage !== "duibi") ||
    (msg.hotspot === "zhuanjia" && level2Stage === "done") ||
    (msg.hotspot === "zhuanli" && patentTriggered);
  const action = msg.action && !imageLocked ? `data-action="${msg.action}"` : "";
  const hotspot = msg.hotspot && !imageLocked ? `data-hotspot="${msg.hotspot}"` : "";
  let content;
  if (msg.type === "image") {
    content = `<img src="${msg.image}" class="msg-image ${action ? "clickable" : ""}" ${action} ${hotspot} alt="" />`;
  } else if (msg.type === "share") {
    content = `
      <div class="msg-share ${msg.action ? "clickable" : ""}" ${action}>
        <div class="share-title">${msg.title || ""}</div>
        <div class="share-body">
          <div class="share-desc">${msg.desc || ""}</div>
          <img class="share-thumb" src="${msg.cover || ""}" alt="" />
        </div>
        <div class="share-source">
          <img class="share-oa" src="${ASSETS.ICONS.oa_icon}" alt="" />
          <span>${msg.source || ""}</span>
        </div>
      </div>`;
  } else {
    content = `<span>${msg.text}</span>`;
  }
  const noTail = msg.type === "image" || msg.type === "share" ? "no-tail" : "";

  if (!msg.isMe) {
    return `
      <div class="msg-row msg-left ${msg.extraClass || ""}">
        <div class="avatar"><img src="${avatar}" alt="" /></div>
        <div class="msg-wrapper">
          <div class="msg-name">${msg.sender}</div>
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

// 已渲染的消息 id 列表：只把新消息追加进聊天区，保证“逐条弹出”的动画
let renderedIds = [];
let chatScrollWatchInited = false;
// 玩家是否停留在聊天底部。上滑回看旧消息时不再强制拉回底部，避免被新消息顶掉正在看的内容。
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

  // 推文卡片只在环节一可点：开场剧情未结束前、以及答完主体题进入后续环节后都禁用
  chat.classList.toggle("article-locked", store.state.level !== 1);

  const visible = store.state.messages.filter((m) => !m.hidden);
  const ids = visible.map((m) => m.id);
  const samePrefix =
    ids.length >= renderedIds.length &&
    renderedIds.every((id, i) => id === ids[i]);

  const wasAtBottom = chatPinnedToBottom && chatAtBottom(chat);
  const prevScrollTop = chat.scrollTop;

  if (samePrefix) {
    const fresh = visible.slice(renderedIds.length);
    if (fresh.length) {
      chat.insertAdjacentHTML("beforeend", fresh.map(messageHtml).join(""));
    }
  } else {
    chat.innerHTML = visible.map(messageHtml).join("");
  }

  renderedIds = ids;

  if (wasAtBottom) {
    scrollChatToBottom();
    // 图片刚插入时高度还是 0，加载完成后会撑高内容；等它加载完再滚一次，
    // 保证图片消息像普通消息一样完整显示，不必玩家自己滚动。
    chat.querySelectorAll("img.msg-image").forEach((img) => {
      if (img.complete) return;
      // 图片加载完撑高内容：仅在玩家仍停留在底部时补滚一次；
      // 若玩家已上滑回看，不能把人拉回底部（新消息只显示提醒）。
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
    chat.scrollTop = prevScrollTop;
    setNewMsgPill(true);
  }
}

// ============================================================
// 覆盖层页面渲染
// ============================================================
function articleWordHtml(id, label) {
  const done = store.state.articleWords.includes(id);
  return `<span class="article-word ${done ? "done" : ""}" data-action="article-word" data-word="${id}">${label}</span>`;
}

function renderArticleBody() {
  return GAME_STORY.article.body.replace(
    /\[\[(\w+)\|([^\]]+)\]\]/g,
    (_, id, label) => articleWordHtml(id, label),
  );
}

function articlePageHtml() {
  const a = GAME_STORY.article;
  const count = store.state.articleWords.length;
  // 关键词全部圈出后不再展示底部文案，只保留未找齐时的进度提示
  const footer =
    count >= articleWordsTotal
      ? ""
      : `<div class="page-footer"><div class="article-progress">已圈出 ${count} / ${articleWordsTotal} 个可疑词，再找找看~</div></div>`;

  return `
    <div class="page-sheet">
      <div class="article-topbar">
        <img class="at-icon" src="${ASSETS.ICONS.back}" data-action="close-page" alt="返回" />
        <img class="at-icon at-more" src="${ASSETS.ICONS.more}" alt="更多" />
      </div>
      <div class="page-scroll article-page">
        <h2 class="article-title">${a.title}</h2>
        <div class="article-meta">
          <span class="article-oa" data-action="open-oa">${a.source}</span>
          <span class="article-time">${a.time}</span>
          <span class="article-region">${GAME_STORY.oa.region}</span>
        </div>
        <div class="article-body">${renderArticleBody()}</div>
      </div>
      ${footer}
    </div>`;
}

// 公众号覆盖层：profile 资料页（仿 game2 公众号主页）/ subject 主体资料页（参考图中的公众号资料样式）
function oaPageHtml() {
  return store.state.oaSub === "subject" ? oaSubjectHtml() : oaProfileHtml();
}

// 公众号资料页：点击文章里的公众号名称后进入，点击其中的名称继续查看主体
function oaProfileHtml() {
  const oa = GAME_STORY.oa;
  return `
    <div class="page-sheet oa-profile-page">
      <div class="oa-topbar">
        <img class="at-icon" src="${ASSETS.ICONS.back}" data-action="open-article" alt="返回" />
        <img class="at-icon at-more" src="${ASSETS.ICONS.more}" alt="更多" />
      </div>
      <div class="oa-profile-content">
        <div class="oa-top-section">
          <div class="oa-basic-info">
            <img class="oa-round-logo" src="${ASSETS.IMAGES.oa_icon}" alt="" />
            <div class="oa-titles" data-action="oa-subject">
              <div class="oa-name">${oa.name}</div>
              <div class="oa-sub">${oa.region}</div>
            </div>
          </div>
          <div class="oa-share-row" data-action="oa-subject">
            <span>${oa.intro}</span><span class="oa-arrow">›</span>
          </div>
          <div class="oa-actions">
            <button class="oa-btn">已关注公众号</button>
            <button class="oa-btn">私信</button>
          </div>
          <div class="oa-tabs">
            <span class="active">全部</span><span>贴图</span><span>视频</span><span>服务</span>
          </div>
        </div>
        <div class="oa-posts-container">
          <div class="oa-post-card" data-action="open-article">
            <div class="post-date">今天</div>
            <div class="post-content-row">
              <div class="post-text-col">
                <div class="post-title">${GAME_STORY.article.title}</div>
                <div class="post-meta">阅读 10万+ &nbsp; 赞 999+</div>
              </div>
              <div class="post-img-col">
                <img src="${ASSETS.COVERS.article_cover}" alt="" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>`;
}

// 公众号主体资料页：灰色账号头部 + 白色资料面板（公众号简介 / 基础信息 / 名称记录）
function oaSubjectHtml() {
  const oa = GAME_STORY.oa;
  const rows = oa.about
    .map((row) => {
      const act = row.action
        ? ` data-action="${row.action}" data-quiz="${row.quiz || ""}"`
        : "";
      return `
      <div class="oa-info-row ${row.key ? "key" : ""} ${row.action ? "clickable" : ""}"${act}>
        <span class="oa-info-label">${row.label}</span>
        <span class="oa-info-val">${row.value}</span>
      </div>`;
    })
    .join("");
  const records = (store.state.oaNameExpanded
    ? oa.nameRecords
    : oa.nameRecords.slice(0, 1)
  )
    .map((r) => `<div class="oa-record">${r}</div>`)
    .join("");
  const expandText = store.state.oaNameExpanded ? "收起⌃" : "展开⌄";

  return `
    <div class="page-sheet oa-subject-sheet">
      <div class="oa-grey-head">
        <div class="oa-grey-topbar">
          <img class="at-icon" src="${ASSETS.ICONS.back}" data-action="oa-profile" alt="返回" />
          <div class="oa-grey-right">
            <img class="at-icon" src="${ASSETS.ICONS.search}" alt="搜索" />
            <img class="at-icon at-more" src="${ASSETS.ICONS.more}" alt="更多" />
          </div>
        </div>
        <div class="oa-grey-info">
          <img class="oa-grey-logo" src="${ASSETS.IMAGES.oa_icon}" alt="" />
          <div>
            <div class="oa-grey-name">${oa.name}</div>
            <div class="oa-grey-region">${oa.region}</div>
          </div>
        </div>
        <div class="oa-grey-sign">${oa.intro}</div>
      </div>
      <div class="oa-sheet">
        <div class="oa-drag-bar"></div>
        <div class="oa-sheet-scroll">
          <div class="oa-sec">
            <div class="oa-sec-title">公众号简介</div>
            <div class="oa-sec-text">${oa.intro}</div>
          </div>
          <div class="oa-sec">
            <div class="oa-sec-title">基础信息</div>
            <div class="oa-info-rows">${rows}</div>
          </div>
          <div class="oa-sec">
            <div class="oa-sec-title">名称记录</div>
            ${records}
            <div class="oa-expand" data-action="oa-name-toggle">${expandText}</div>
          </div>
        </div>
      </div>
    </div>`;
}

function photoPageHtml() {
  const hs = store.state.hotspot;
  const inHotspot = hs.active; // 需要玩家点击红框位置的图片
  const hit = hs.hit;
  const hotspotDefs = inHotspot ? ASSETS.HOTSPOTS[hs.key] || [] : [];
  // 热区矩形：未命中时透明可点，命中后显示红框高亮
  const zones = hotspotDefs
    .map(
      (z) => `
      <div class="hotspot-zone ${hit ? "hit" : ""}"
        style="left:${z.left}%;top:${z.top}%;width:${z.width}%;height:${z.height}%"
        ${hit ? "" : `data-action="hotspot-zone"`}></div>`,
    )
    .join("");

  // 破绽数量进度（与 game4 一致：已找到 X / N 处破绽 + 圆点）
  // 每张图按 HOTSPOT_FLAWS 记破绽数：专利图虽有两个红框，但同属一处破绽（N=1）。
  // 点中任一热区即整体命中，故命中数=总数。
  const flawCount = ASSETS.HOTSPOT_FLAWS[hs.key] ?? hotspotDefs.length;
  const foundCount = hit ? flawCount : 0;
  const progressFooter = inHotspot
    ? `<div class="g3-photo-footer">
        <div class="g3-photo-progress">已找到 <strong>${foundCount} / ${flawCount}</strong> 处破绽</div>
        <div class="g3-photo-dots">
          ${Array.from({ length: flawCount })
            .map(() => `<span class="g3-photo-dot ${hit ? "done" : ""}"></span>`)
            .join("")}
        </div>
      </div>`
    : "";

  return `
    <div class="page-sheet photo-sheet">
      <div class="page-topbar photo-topbar">
        <div class="page-topbar-back" data-action="close-page">返回聊天</div>
        ${store.state.overlayImageCaption ? `<div class="page-topbar-title">${store.state.overlayImageCaption}</div>` : ""}
        <div class="page-topbar-right"></div>
      </div>
      ${inHotspot ? `<div class="hotspot-tip ${hit ? "tip-hidden" : ""}">仔细看图，点一点可疑的位置</div>` : ""}
      <div class="photo-stage">
        <div class="photo-box">
          <img src="${store.state.overlayImage}" alt="" />
          ${zones}
        </div>
      </div>
      ${progressFooter}
    </div>`;
}

// 通关成功弹窗：与 game1 保持一致的外观，展示新剧本的通关证书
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
            <h2>🎉成功通关！🎉</h2>
          </div>
          <div class="popup-divider"></div>
          ${cert.subtitle ? `<div class="cert-subtitle">${cert.subtitle}</div>` : ""}
          <div class="controls-group">
            <button class="ctrl-btn card-btn" data-action="cert-cards">🎴 查看知识卡片</button>
            <button class="ctrl-btn retry-btn" data-action="cert-home">⬅ 返回主页</button>
          </div>
        </div>
      </div>
    </div>`;
}

// 失败提示弹窗：错选后给“重新选择 / 返回主页”两个出口（样式参考 game1）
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

function pageHtml() {
  switch (store.state.overlay) {
    case "article":
      return articlePageHtml();
    case "oa":
      return oaPageHtml();
    case "photo":
      return photoPageHtml();
    case "certificate":
      return certificateHtml();
    case "fail":
      return failPageHtml();
    default:
      return "";
  }
}

// ============================================================
// 任务栏 / 答题 / 提示
// ============================================================
function updateTaskBar() {
  const el = document.getElementById("task-bar");
  if (!el) return;
  const dim = document.getElementById("task-bar-dim");
  const tb = store.state.taskBar;
  el.style.display = tb.show ? "" : "none";
  if (dim) dim.style.display = tb.show ? "" : "none";
  if (!tb.show) return;
  el.innerHTML = `
    <div class="task-bar-title">${tb.title}</div>
    <div class="task-bar-list">
      ${tb.items
        .map(
          (it) => `
        <button class="task-bar-btn ${it.done ? "done" : ""}"
          data-action="task" data-task="${it.id}">
          ${it.label}${it.done ? ' <span class="task-done">✅</span>' : ""}
        </button>`,
        )
        .join("")}
    </div>`;
}

// 开场分支选项抽屉（复用任务栏的抽屉样式）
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

// 已渲染的答题面板标识：内容不变时不重建 DOM，避免重复播放滑入动画
let renderedQuizKey = "";

function updateQuiz() {
  const el = document.getElementById("quiz-overlay");
  if (!el) return;
  const q = store.state.quiz;
  el.style.display = q.show ? "" : "none";
  if (!q.show) {
    el.innerHTML = "";
    renderedQuizKey = "";
    return;
  }

  // 内容没变化就不重建 DOM，避免每次 notify 都重放面板的滑入动画
  const key = `${q.id}`;
  if (key === renderedQuizKey) return;
  renderedQuizKey = key;

  const body = `
      <div class="quiz-title">${q.title}</div>
      <div class="quiz-options">
        ${q.options
          .map(
            (o) => `
          <button class="quiz-option" data-action="quiz-option" data-value="${o.value}">${o.label}</button>`,
          )
          .join("")}
      </div>`;

  // 面板已存在时只替换内部内容：保留 .quiz-panel 元素本身，动画不会重播
  const panel = el.querySelector(".quiz-panel");
  if (panel) {
    panel.innerHTML = body;
  } else {
    el.innerHTML = `<div class="quiz-dim"></div><div class="quiz-panel">${body}</div>`;
  }
}

// 多选题面板（逐项点击即时反馈：对✅锁定绿色，错✗锁定红色）
let renderedMultiKey = "";

function updateMultiQuiz() {
  const el = document.getElementById("multi-quiz-overlay");
  if (!el) return;
  const mq = store.state.multiQuiz;
  el.style.display = mq.show ? "" : "none";
  if (!mq.show) {
    el.innerHTML = "";
    renderedMultiKey = "";
    return;
  }
  const key = `${mq.title}|${mq.options.map((o) => `${o.value}:${o.selected}:${o.right}`).join(",")}|${mq.done}`;
  if (key === renderedMultiKey) return;
  renderedMultiKey = key;

  const options = mq.options
    .map((o) => {
      const cls = !o.selected ? "" : o.right ? "mopt-right" : "mopt-wrong";
      return `<button class="quiz-option multi-option ${cls}" data-action="multi-option" data-value="${o.value}" ${o.selected ? "disabled" : ""}>${o.label}</button>`;
    })
    .join("");

  const body = `
    <div class="quiz-title">${mq.title}</div>
    <div class="multi-quiz-body">
      ${
        mq.image
          ? `<div class="multi-quiz-image" data-action="multi-zoom"><img src="${mq.image}" alt="专家介绍图" /><span class="multi-zoom-hint" data-action="multi-zoom">点击放大查看</span></div>`
          : ""
      }
      <div class="quiz-options multi-options">${options}</div>
    </div>`;

  const panel = el.querySelector(".quiz-panel");
  if (panel) {
    // 点击选项会重建面板，先记住滚动位置再还原，避免下方按钮点一下就跳回顶部
    const prevScroll = panel.querySelector(".multi-quiz-body")?.scrollTop || 0;
    panel.innerHTML = body;
    const newBody = panel.querySelector(".multi-quiz-body");
    if (newBody) newBody.scrollTop = prevScroll;
  } else {
    el.innerHTML = `<div class="quiz-dim"></div><div class="quiz-panel">${body}</div>`;
  }
}

// 已渲染的弹层标识：内容不变时不重建 DOM，避免每次 notify 都重放入场动画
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
  // key 只含决定页面骨架的字段。hotspot.hit 不进 key，改由 updatePhotoState() 增量更新，
  // 避免点中红框时整页 innerHTML 重建导致图片闪烁。
  const key = [
    s.overlay,
    s.failTitle,
    s.failText,
    s.oaSub,
    s.oaNameExpanded,
    s.overlayImage,
    s.overlayImageCaption,
    s.hotspot.active,
    s.articleWords.join(","),
  ].join("|");
  if (key === renderedPageKey) {
    updatePhotoState();
    return;
  }
  renderedPageKey = key;
  el.innerHTML = pageHtml();
  updatePhotoState();
}

// 增量更新图片核查页的热区命中 UI，不重建 <img>（防止点红框时图片闪一下）
function updatePhotoState() {
  const hs = store.state.hotspot;
  if (store.state.overlay !== "photo" || !hs.active) return;
  const el = document.getElementById("page-overlay");
  if (!el) return;
  const hit = !!hs.hit;

  // 1) 所有热区：只切 hit class 与可点性
  el.querySelectorAll(".hotspot-zone").forEach((node) => {
    node.classList.toggle("hit", hit);
    if (hit) node.removeAttribute("data-action");
    else node.setAttribute("data-action", "hotspot-zone");
  });
  // 2) 提示语命中后隐藏
  const tip = el.querySelector(".hotspot-tip");
  if (tip) tip.classList.toggle("tip-hidden", hit);
  // 3) 进度数字 + 圆点
  const flawCount = ASSETS.HOTSPOT_FLAWS[hs.key] ?? (ASSETS.HOTSPOTS[hs.key] || []).length;
  const strong = el.querySelector(".g3-photo-progress strong");
  if (strong) strong.textContent = `${hit ? flawCount : 0} / ${flawCount}`;
  el.querySelectorAll(".g3-photo-dots .g3-photo-dot").forEach((dot) => {
    dot.classList.toggle("done", hit);
  });
}

// 通关/失败界面是大面积全屏弹窗，此时隐藏悬浮提示按钮，避免遮挡与误触
function updateHintButton() {
  const btn = document.getElementById("hint-btn");
  if (!btn) return;
  const resultScreen =
    store.state.overlay === "certificate" || store.state.overlay === "fail";
  btn.style.display = resultScreen ? "none" : "";
}

// ============================================================
// 界面同步
// ============================================================
function updateContinueGate() {
  const gate = document.getElementById("chapter-gate-hint");
  if (!gate) return;
  const s = store.state;
  // 只在章节卡点等待、且没有被核查页/题目/选项/结算弹窗遮挡时显示
  const blocked =
    s.overlay !== "none" ||
    s.choice.show ||
    s.quiz.show ||
    s.multiQuiz.show ||
    s.level === 4 ||
    (typeof GuideTip !== "undefined" && GuideTip.isActive());
  gate.classList.toggle("show", !!s.awaitingContinue && !blocked);
}

function syncUI() {
  const gn = document.getElementById("groupName");
  if (gn) gn.textContent = store.state.groupName;
  renderMessages();
  updateContinueGate();
  updateTaskBar();
  updateChoice();
  updateQuiz();
  updateMultiQuiz();
  updatePage();
  updateHintButton();
  g3SyncSceneHints();
  g3SyncMultiHints();
}

// ============================================================
// 游戏流程
// ============================================================
function startGame() {
  store.resetGame();
  chatPinnedToBottom = true;
  setNewMsgPill(false);
  store.tryPlayBGM(); // 进入游戏即循环播放背景音乐
  renderedIds = [];
  store.playSound("click");
  store.pushMessage({ type: "time", text: "刚刚" });
  store.playScript(GAME_STORY.opening, () => {
    // 刘姨说完团购价后，停顿一个消息发出的时间再弹出选项
    // （playScript 完成回调本身就在末条消息后约一个消息间隔触发）
    const c = GAME_STORY.openingChoice;
    store.showChoice(c.title, c.options);
  });
}

// 从指定章节开始：前面章节的引出剧情 + 正确结局剧情铺成聊天记录，目标章节正常游玩
function startFromChapter(chapter) {
  store.resetGame();
  chatPinnedToBottom = true;
  setNewMsgPill(false);
  store.tryPlayBGM();
  renderedIds = [];
  store.playSound("click");
  store.pushMessage({ type: "time", text: "刚刚" });

  if (chapter >= 2) {
    // 第1章：引出剧情（开场 + 正确分支）+ 正确结局
    store.seedHistory(GAME_STORY.opening);
    store.seedHistory(GAME_STORY.openingWait);
    store.seedHistory(GAME_STORY.level1BadgeChat);
  }
  if (chapter >= 3) {
    // 第2章：引出剧情 + 正确结局（对比图揭穿 → 多选核查 → 收尾）
    store.seedHistory(GAME_STORY.level2Opening);
    store.seedHistory(GAME_STORY.level2AfterDuibi);
    store.seedHistory(GAME_STORY.level2MultiCorrect);
    store.seedHistory(GAME_STORY.level2End);
  }

  // 选章节跳过的前置关卡：推文里的可疑词视为全部已找到并圈红，
  // 点开推文可回看每个词的「发现破绽」聚光确认框（和 game1 / game4 一致）。
  if (chapter >= 2) {
    Object.keys(GAME_STORY.article.words).forEach((id) => {
      if (!store.state.articleWords.includes(id)) store.state.articleWords.push(id);
    });
  }

  // 从目标章节正常开始
  if (chapter === 1) {
    store.playScript(GAME_STORY.opening, () => {
      store.showChoice(GAME_STORY.openingChoice.title, GAME_STORY.openingChoice.options);
    });
  } else if (chapter === 2) {
    startLevel2();
  } else if (chapter === 3) {
    startLevel3();
  }
}

// ----- 开场分支：买 / 再看看 -----
function handleOpeningChoice(value) {
  // 音效由事件代理开头统一播放；这里不再重复播（withPress 延迟 180ms 会超过 store 的 80ms 去重窗口导致双响）
  scrollChatToBottom(); // 选项后剧情一次性滚到底
  store.hideChoice();

  if (value === "buy") {
    // “买！”：两句对话播完后，停顿一个消息的时间弹出失败提示
    store.playScript(GAME_STORY.openingBuy.chat, () => {
      const fail = GAME_STORY.openingBuy;
      store.openFail(fail.failTitle, fail.failText);
    });
    return;
  }

  // “先别急，咱们查一查再说。”：播完等待剧情，再进入环节一
  store.playScript(GAME_STORY.openingWait, () => startLevel1());
}

// ----- 环节一：文章分词 + 主体大起底 -----
function startLevel1() {
  store.state.level = 1;
}

function openArticle() {
  // 开场剧情播放期间不允许提前打开推文（防止跳剧透）；
  // 选章节跳过后推文是历史回看（level>1），即使目标章节剧情在播也允许打开。
  if (store.state.level === 0) return;
  if (store.state.scriptPlaying && store.state.level === 1) return;
  store.playSound("click");
  store.openOverlay("article");
  // 剧情触发后的回看模式：可疑词已全部圈出，不再弹找茬引导
  if (store.state.articleWords.length < articleWordsTotal) {
    // 页面渲染完成后启动 8 秒无操作聚光灯引导
    requestAnimationFrame(() => {
      if (g3ArticleGuide) g3ArticleGuide.resetIdle();
    });
  }
}

// 真正判定一个可疑词：圈出、提示、全部圈出后给常驻引导（跳过确认框的那一步）
function revealArticleWordCore(id) {
  const def = GAME_STORY.article.words[id];
  if (!def) return;
  store.playSound("click");
  if (!store.state.articleWords.includes(id)) {
    store.state.articleWords.push(id);
  }
  store.notify();
}

function clickArticleWord(id, targetEl) {
  const def = GAME_STORY.article.words[id];
  if (!def) return;

  const target =
    targetEl || document.querySelector(`.article-word[data-word="${id}"]`);

  // 聚光灯接管：回看→说明框；未找到→确认框；返回 false 走普通流程
  if (g3ArticleGuide && g3ArticleGuide.handleReveal(id, target)) return;

  // 关键词已全部圈出但剧情未触发（尚未进公众号答题）：气泡为常驻引导，再点词不再覆盖
  if (store.state.articleWords.length >= articleWordsTotal) return;
  revealArticleWordCore(id);
}

function openOa() {
  store.playSound("click");
  store.state.oaSub = "profile";
  store.openOverlay("oa");
}

// 答对后：直接关闭题目面板并推进剧情，不再展示“回答正确”弹窗
function handleQuizNext(id = store.state.quiz.id) {
  store.playSound("click");
  store.hideQuiz();

  if (id === "L1_subject") {
    onLevel1Passed();
  } else if (id === "L3_platform") {
    // 答对：播查专利剧情（含专利截图），聚光灯会引导玩家去点截图里的红框
    store.playScript(GAME_STORY.level3Correct);
  } else if (id === "L3_type") {
    // 答对“专利类型”后立刻进入题目二（外观设计专利是什么意思）
    store.showQuiz("L3_what");
  } else if (id === "L3_what") {
    // 答对题目二后再播说明剧情，然后进入药监平台题
    store.playScript(GAME_STORY.level3AfterWhat, () => store.showQuiz("L3_device"));
  } else if (id === "L3_device") {
    // 答对：播药监局查询剧情（含结果截图），再播收尾剧情并通关
    store.playScript(GAME_STORY.level3DeviceCorrect, () => {
      store.playScript(GAME_STORY.level3End, () => {
        store.awardBadge("专利药监核查员");
        finishGame();
      });
    });
  }
}

function handleQuizOption(value) {
  // 选完选项后剧情一次性滚到底；之后上滑回看不会被弹回
  scrollChatToBottom();
  const id = store.state.quiz.id;
  const fail = store.state.quiz.fail; // hideQuiz 会清空，先捕获
  const wrongHint = store.state.quiz.wrongHint; // 同上，先捕获
  const correct = store.answerQuiz(value);
  if (correct) {
    handleQuizNext(id); // 答对即进入剧情，不再显示正确弹窗
    return;
  }

  // 两个“官方平台”题答错：直接弹失败窗，可“重新选择”回到本题
  if ((id === "L3_platform" || id === "L3_device") && fail && fail[value]) {
    const f = fail[value];
    store.hideQuiz();
    store.openFail(f.title, f.text, { quizId: id });
    return;
  }

}

// 多选题：选齐所有正确项后立即收起面板并继续剧情，不再显示“继续”按钮
function handleMultiOption(value) {
  const done = store.answerMulti(value);
  if (!done) return;
  scrollChatToBottom(); // 选项后剧情一次性滚到底
  // 作答完成即推进剧情：锁死群聊里的专家图，剧情触发后不能再点开放大
  lockZhuanjiaMessageImage();
  level2Stage = "done";
  store.hideMultiQuiz();
  finishLevel2();
}

// 失败弹窗点“重新选择”：回到出错处重新作答
function retryFail() {
  // 音效由事件代理开头统一播放，避免 withPress 延迟后二次触发双响
  store.clearAllTimers();
  const ctx = store.state.failContext;
  store.state.failContext = null;
  // 清掉可能残留的失败剧情消息
  store.state.messages = store.state.messages.filter(
    (m) => !(m.extraClass || "").includes("fail-msg"),
  );
  store.closeOverlay();
  // 开场分支失败（买理疗仪）：重新弹出选项
  if (!ctx) {
    const c = GAME_STORY.openingChoice;
    store.showChoice(c.title, c.options);
    return;
  }
  // 官方平台题失败：回到对应题目重新作答
  if (ctx.quizId) store.showQuiz(ctx.quizId);
}

function onLevel1Passed() {
  // 立即离开环节一：徽章过渡剧情期间聊天区已恢复可见，
  // 若等到 startLevel2 才把 level 改为 2，推文卡片会在这段间隙仍可点击
  store.state.level = 2;
  store.awardBadge("主体核查小能手");
  store.closeOverlay();
  // 第一章（虚假养生号）收尾剧情播完 → 章节卡点：点任意位置才进入第二章
  store.playScript(GAME_STORY.level1BadgeChat, () => {
    store.gateBeforeChapter(() => startLevel2());
  });
}

// ----- 环节二：识别健康广告里的“权威背书”套路 -----
// 流程：群聊开场 → 点 duibi 图框选血压文字 → 剧情 → 点 zhuanjia 图 → 多选题 → 剧情 → 收尾
// level2Stage: "duibi" 等玩家点对比图 / "zhuanjia" 等玩家点专家图 / "done"
let level2Stage = "duibi";
// 专利图热区是否已触发剧情（触发后锁定该图，不能再点击放大或重复进入热区）
let patentTriggered = false;

function startLevel2() {
  store.state.level = 2;
  level2Stage = "duibi";
  store.playScript(GAME_STORY.level2Opening);
}

// 点击群里图片：根据当前阶段与图片的 hotspot 标记作出响应
function handleLevel2Image(key) {
  if (store.state.level !== 2) return;
  if (key === "duibi" && level2Stage === "duibi") {
    store.playSound("click");
    store.activateHotspot("duibi");
    store.openOverlay("photo", ASSETS.IMAGES.duibi, "");
    return;
  }
  if (key === "zhuanjia" && level2Stage === "zhuanjia") {
    store.playSound("click");
    store.showMultiQuiz(GAME_STORY.level2Multi);
    return;
  }
  // 其余情况（血压图已触发、专家图作答完成 stage=done）：彻底锁定，什么都不做。
  // 专家图在作答阶段的放大查看由多选题面板内的 “multi-zoom” 提供。
}

// 血压图点中红框后立刻把群聊里那张图片锁死：去掉 data-action/data-hotspot
// 与可点击样式，避免玩家再次点击时又能放大、甚至再次触发剧情。
function lockDuibiMessageImage() {
  const img = document.querySelector(
    '#chat-container img[data-hotspot="duibi"]',
  );
  if (!img) return;
  img.removeAttribute("data-action");
  img.removeAttribute("data-hotspot");
  img.classList.remove("clickable");
}

// 专家介绍图作答完成、剧情触发后同样锁死：去掉 data-action/hotspot/clickable，
// 之后既不能通过 handleLevel2Image 再次进入多选题，也不能 openOverlay 放大。
function lockZhuanjiaMessageImage() {
  const img = document.querySelector(
    '#chat-container img[data-hotspot="zhuanjia"]',
  );
  if (!img) return;
  img.removeAttribute("data-action");
  img.removeAttribute("data-hotspot");
  img.classList.remove("clickable");
}

// 专利图点中红框触发剧情后同样锁死：去掉 data-action/data-hotspot/clickable，
// 之后既不能通过 open-patent 重新进入热区，也不能再放大。
function lockPatentMessageImage() {
  const img = document.querySelector(
    '#chat-container img[data-hotspot="zhuanli"]',
  );
  if (!img) return;
  img.removeAttribute("data-action");
  img.removeAttribute("data-hotspot");
  img.classList.remove("clickable");
}

// 热区点中后的统一回调：由当前所在关卡/阶段决定后续剧情
function onHotspotHit() {
  store.markHotspotHit();
  store.playSound("click");
  store.setGameTimeout(() => {
    const key = store.state.hotspot.key;
    store.deactivateHotspot();
    store.closeOverlay();
    if (key === "duibi") {
      // 第一次点中红框即锁定群聊里的血压图：之后不能再点击放大，也不会再触发剧情
      level2Stage = "zhuanjia";
      lockDuibiMessageImage();
      // 对比图点中：播“只是图、血压是文字打上去”的剧情，聚光灯会引导点专家图
      store.playScript(GAME_STORY.level2AfterDuibi);
    } else if (key === "zhuanli") {
      // 专利截图点中：先锁定群聊里的专利图（之后不能再点击放大/重复触发），再弹“专利类型”题
      patentTriggered = true;
      lockPatentMessageImage();
      store.showQuiz("L3_type");
    }
  }, 700);
}

// 多选题完成后的收尾
function finishLevel2() {
  store.hideMultiQuiz();
  store.playScript(GAME_STORY.level2MultiCorrect, () =>
    store.playScript(GAME_STORY.level2End, () => {
      store.awardBadge("广告红线观察员");
      // 第二章（虚假健康广告）收尾剧情播完 → 章节卡点：点任意位置才进入第三章
      store.gateBeforeChapter(() => startLevel3());
    }),
  );
}

// ----- 环节三：虚假的“国家专利” -----
function startLevel3() {
  store.state.level = 3;
  patentTriggered = false;
  store.playScript(GAME_STORY.level3Opening, () => {
    store.showQuiz("L3_platform");
  });
}

// 点击群里专利截图：进入热区模式，让玩家点出“外观设计简要说明”
function handlePatentImage() {
  if (store.state.level !== 3) return;
  if (patentTriggered) return; // 已触发剧情：图片锁定，不再进入热区
  store.playSound("click");
  store.activateHotspot("zhuanli");
  store.openOverlay("photo", ASSETS.IMAGES.patent, "");
}

// ----- 通关：弹出证书，礼花音效 + 礼花动画一起放 -----
function finishGame() {
  store.state.level = 4; // 通关
  completeLevel(2); // game3 在主页地图中的下标为 2
  store.openOverlay("certificate");
  store.playSound("confetti");
  store.fireConfetti();
  store.setGameTimeout(store.fireConfetti, 600);
}

// ============================================================
// 离开 / 返回
// ============================================================
function leaveGame() {
  store.clearAllTimers();
  store.stopAllAudio();
}

// 返回对应关卡详情页（游戏内左上角返回键）
function goDetail() {
  leaveGame();
  AppBack.navigate("level.html?game=game3");
}

function goHome() {
  leaveGame();
  AppBack.navigate("index.html");
}

function goCards() {
  leaveGame();
  AppBack.navigate("cards.html?game=game3");
}

// ============================================================
// 事件代理
// ============================================================
app.addEventListener("click", (e) => {
  const target = e.target.closest("[data-action]");
  if (!target) return;
  const action = target.dataset.action;

  // 所有按钮点击统一播放按键音（store 内 80ms 去重，避免与分支内调用重叠）
  store.playSound("click");

  // 所有场景的延迟引导：点中目标就取消等待；点错位置累计阈值次立即弹（每次点击重置计时）
  if (g3PendingHint && !store.state.scriptPlaying && !store.state.awaitingContinue) {
    if (g3PendingHint.target === target || (g3PendingHint.target.contains && g3PendingHint.target.contains(e.target))) {
      g3ClearPendingHint();
    } else {
      g3OnWrongClick();
    }
  }

  // 剧情仍在播放时禁止打开图片/推文（含热区图、专利图、专家图放大），
  // 必须等这一阶段剧情走完（scriptPlaying=false）才允许点击。
  const MEDIA_ACTIONS = [
    "open-article",
    "open-photo",
    "open-hotspot",
    "open-patent",
    "multi-zoom",
  ];
  // 推文属于第1章：选章节跳过后它是历史回看（词已全部圈红），
  // 即使目标章节开场剧情还在播也允许点开，和 game1 前置图一致。
  const isPriorArticle = action === "open-article" && store.state.level > 1;
  if (store.state.scriptPlaying && MEDIA_ACTIONS.includes(action) && !isPriorArticle) return;
  // 章节闸门等待期间，媒体操作同样先屏蔽，避免跳过当前章节
  if (store.state.awaitingContinue && MEDIA_ACTIONS.includes(action) && !isPriorArticle) return;

  switch (action) {
    case "scroll-bottom":
      scrollChatToBottom();
      break;
    case "back":
      goDetail();
      break;
    case "open-article":
      openArticle();
      break;
    case "article-word":
      clickArticleWord(target.dataset.word, target);
      break;
    case "open-oa":
      openOa();
      break;
    case "oa-subject":
      // 音效由事件代理开头统一播放，这里不再重复播（避免双响）
      store.state.oaSub = "subject";
      store.notify();
      break;
    case "oa-profile":
      store.state.oaSub = "profile";
      store.notify();
      break;
    case "oa-name-toggle":
      store.state.oaNameExpanded = !store.state.oaNameExpanded;
      store.notify();
      break;
    case "to-quiz": {
      // 音效由事件代理开头统一播放（避免双响）
      // 剧情已触发（level>1）的回看：点公众号破绽行只弹聚光灯说明，不再进答题
      if (store.state.level > 1 && typeof GuideTip !== "undefined") {
        const quizDef = (GAME_STORY.quizzes || {})[target.dataset.quiz];
        const text = quizDef && quizDef.explain ? quizDef.explain : "这里是公众号的关键破绽";
        GuideTip.showReview(target, `发现破绽：${text}`);
        break;
      }
      // 第一次点「主体类型」：先弹发现破绽确认框，点确定后才进题目
      if (g3SubjectConfirm(target)) break;
      store.closeOverlay();
      store.showQuiz(target.dataset.quiz);
      break;
    }
    case "close-page":
      if (g3ArticleGuide) g3ArticleGuide.clear();
      store.deactivateHotspot();
      store.closeOverlay();
      // 没找完破绽就返回聊天：清掉旧等待，聊天场景提示继续有效
      g3ClearPendingHint();
      if (typeof GuideTip !== "undefined") GuideTip.hide();
      g3SyncSceneHints();
      break;
    case "open-hotspot":
      handleLevel2Image(target.dataset.hotspot);
      break;
    case "open-photo":
      store.openOverlay("photo", target.src, target.dataset.hotspot || "查看图片");
      break;
    case "open-patent":
      handlePatentImage();
      break;
    case "hotspot-zone":
      // 点中可疑区域先弹「发现破绽」确认框，点确定后才判定并推进剧情
      if (typeof GuideTip !== "undefined" && target) {
        const hk = store.state.hotspot.key;
        const detail =
          hk === "zhuanli"
            ? "这里写的是“外观设计”，根本不是能治病的专利！"
            : "所谓疗效对比图，血压数字是直接打上去的文字！";
        GuideTip.show(target, {
          text: `发现破绽：${detail}`,
          mode: "confirm",
          pad: 12,
          onConfirm: () => onHotspotHit(),
        });
      } else {
        onHotspotHit();
      }
      break;
    case "multi-option":
      withPress(target, () => handleMultiOption(target.dataset.value));
      break;
    case "multi-zoom":
      // 专家介绍图放大页不再显示顶部「专家介绍图」标题（与其它图片查看页一致，只留返回键）
      store.openOverlay("photo", GAME_STORY.level2Multi.image, "");
      break;
    // 选项与结算按钮：先显示按下效果（约 180ms）再执行原动作
    case "quiz-option":
      withPress(target, () => handleQuizOption(target.dataset.value));
      break;
    case "choice-option":
      withPress(target, () => handleOpeningChoice(target.dataset.choice));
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

// ============================================================
// 启动
// ============================================================
renderApp();

// 章节闸门：点聊天区任意位置（滑动不算）推进到下一章
ChapterTapGate.install(app, () => store.state, () => {
  store.playSound("click");
  scrollChatToBottom();
  store.continueScript();
});

// 监听聊天区滚动：滚回底部则恢复自动跟随并隐藏「新消息」气泡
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

initG3ArticleGuide();
store.subscribe(syncUI);
syncUI();

// 浏览器返回 / 刷新 / 关闭页面时也停止 BGM
window.addEventListener("pagehide", () => store.stopAllAudio());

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

// 手机物理返回键：提示 → 答题/选项面板 → 公众号/图片等覆盖层 → 退出游戏主界面
AppBack.install(() => {
  if (typeof GuideTip !== "undefined" && GuideTip.isActive()) {
    GuideTip.hide();
    g3ResumeArticleGuide();
    return true;
  }
  const s = store.state;
  if (s.quiz.show) {
    store.hideQuiz();
    return true;
  }
  if (s.multiQuiz.show) {
    store.hideMultiQuiz();
    return true;
  }
  if (s.choice.show) {
    store.hideChoice();
    return true;
  }
  if (s.overlay !== "none") {
    // 公众号资料页有二级结构：主体页 → 资料页 → 推文页 → 聊天页
    if (s.overlay === "oa") {
      if (s.oaSub === "subject") {
        s.oaSub = "profile";
        store.notify();
      } else {
        openArticle();
      }
      return true;
    }
    if (g3ArticleGuide) g3ArticleGuide.clear();
    store.deactivateHotspot();
    store.closeOverlay();
    // 没找完破绽就返回聊天：聊天场景提示继续有效
    g3ClearPendingHint();
    if (typeof GuideTip !== "undefined") GuideTip.hide();
    g3SyncSceneHints();
    return true;
  }
  // 游戏主界面：直接回关卡详情，不把当前页留在历史栈里
  return "level.html?game=game3";
});