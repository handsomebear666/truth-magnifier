// game1 入口：渲染界面、绑定事件、驱动游戏流程
// 对应原 src/views/games/game1/game1.vue + 各组件
// 依赖 js/game1/store.js、js/game1/story.js、js/game1/questions.js、
// js/game1/assets.js、js/game1/story-handler.js、js/progress.js（均先于本文件加载）

const monsterImg = ASSETS.IMAGES.monster;
const meImg = ASSETS.AVATARS.me;

let currentInspectImage = "";
// 图片纯查看模式：图片已触发过剧情后再次点开时为 true，只显示大图，不渲染红框、不触发剧情
let viewOnlyImage = false;
let drawerConfig = { title: "", options: [] };

// ----- 聚光灯引导计时/计数（三场景）-----
let g1ChatGuideTimer = null;   // 聊天界面（关卡1图片 / 关卡2、3链接）5 秒未点击的引导
let g1ChatClickCount = 0;      // 聊天界面点非目标区域次数（满 5 次触发引导，且每次点击重置 5 秒）
let g1InspectIdleTimer = null; // 核查页：8 秒无操作的引导
let g1WrongClickCount = 0;     // 核查页找茬：点错次数（点非破绽区域）

const HOTSPOTS = {
  mountain: {
    style: "top: 1%; left: 10%; width: 40%; height: 25%",
    hint: "✅ 发现破绽：桂林根本没有这么大的雪山！",
  },
  billboard: {
    style: "top: 35%; left: 1%; width: 40%; height: 40%",
    hint: "✅ 发现破绽：广告牌文字扭曲，AI生图常见问题！",
  },
  ai: {
    style: "top: 90%; left: 87%; width: 13%; height: 10%",
    hint: "✅ 发现破绽：这里还留着AI创作水印！",
  },
};

// 每个破绽对应的专属提示；按数组顺序，只提示还没被点出来的破绽
const FLAW_HINT_TIPS = {
  inspector: [
    ["mountain", "图片上怎么会有雪山？"],
    ["billboard", "广告牌上是文字吗？"],
    ["ai", "图片右下角写的是什么？"],
  ],
  taobao: [
    ["url", "网址怎么怪怪的？"],
    ["countdown", "这个倒计时怎么一直没有动过？"],
    ["password", "怎么还要银行卡账号和密码？"],
  ],
  facetime: [
    ["channel", "官方客服为什么要用外部会议软件？"],
    ["transfer", "为什么还要转到指定账户进行验资？"],
    ["screenshare", "客服还发起了屏幕共享？"],
  ],
};

// 把「✅ 发现破绽：xxx」这类反馈文案转成纯说明，用于回看模式对话框
function reviewText(hint) {
  return String(hint || "").replace(/^✅\s*(发现|找到)破绽[：:]\s*/, "");
}

// 返回该组里第一个还没被点出的破绽提示；已点出的跳过，全部找到则返回 null
function nextUnfoundFlawHint(groupKey, flawGroup) {
  const tips = FLAW_HINT_TIPS[groupKey] || [];
  for (const [key, tip] of tips) {
    if (!flawGroup[key]) return tip;
  }
  return null;
}

// 返回该组里第一个还没被点出的破绽 [key, tip]；全部找到则返回 null
function nextUnfoundFlaw(groupKey, flawGroup) {
  const tips = FLAW_HINT_TIPS[groupKey] || [];
  for (const pair of tips) {
    if (!flawGroup[pair[0]]) return pair;
  }
  return null;
}

// ---- 淘宝 / 视频会议场景：破绽清单 + 聚光灯控制器（与找茬关卡同一套体验）----
const G1_SCENE_FLAWS = {
  taobao: {
    keys: ["url", "countdown", "password"],
    info: {
      url: ["网址怎么怪怪的？", "正规官方网站绝不会包含 free、xyz 等奇怪后缀！"],
      countdown: ["这个倒计时怎么一直没有动过？", "利用虚假倒计时制造焦虑，逼迫受害者失去理智。"],
      password: ["怎么还要银行卡账号和密码？", "正规平台绝不会在网页直接索要银行卡账号和密码！"],
    },
    // 银行卡号 + 银行卡密码是同一个破绽，聚光灯要把两行一起框住 → 定位到它们的共同容器
    selector: (k) =>
      k === "password"
        ? ".password-pair"
        : `[data-action="reveal-taobao"][data-key="${k}"]`,
    level: 2,
  },
  facetime: {
    keys: ["channel", "transfer", "screenshare"],
    info: {
      channel: ["官方客服为什么要用外部会议软件？", "官方客服绝不会使用外部会议软件或视频电话联系你！"],
      transfer: ["为什么还要转到指定账户进行验资？", "官方没有所谓的安全账户，要求转账验资100%是诈骗！"],
      screenshare: ["客服还发起了屏幕共享？", "一旦开启屏幕共享，你的密码和验证码将对骗子完全透明！"],
    },
    selector: (k) => `[data-action="reveal-facetime"][data-key="${k}"]`,
    level: 3,
  },
};

function g1SceneAllFound(scene) {
  const def = G1_SCENE_FLAWS[scene];
  const f = store.state.flaws[scene];
  return def.keys.every((k) => f[k]);
}

function makeG1SceneGuide(scene) {
  const def = G1_SCENE_FLAWS[scene];
  return GuideTip.createFlawGuide({
    isActive: () => store.state.activeOverlay === scene && !store.state.scriptPlaying,
    isViewOnly: () => g1SceneAllFound(scene),
    getUnfound: () => {
      const f = store.state.flaws[scene];
      return def.keys
        .filter((k) => !f[k])
        .map((k) => ({
          key: k,
          hint: def.info[k][0],
          detail: def.info[k][1],
          el: document.querySelector(def.selector(k)),
        }))
        .filter((x) => x.el);
    },
    isFound: (k) => !!store.state.flaws[scene][k],
    reviewText: (k) => def.info[k][1],
    doReveal: (k) => doRevealG1Scene(scene, k),
  });
}

const g1TaobaoGuide = makeG1SceneGuide("taobao");
const g1FacetimeGuide = makeG1SceneGuide("facetime");
function g1SceneGuide(scene) {
  return scene === "taobao" ? g1TaobaoGuide : g1FacetimeGuide;
}

// 清掉全部聚光灯引导相关计时器与高亮（切关/重玩/返回时调用）
function clearGuideTimers() {
  if (g1ChatGuideTimer) {
    clearTimeout(g1ChatGuideTimer);
    g1ChatGuideTimer = null;
  }
  if (g1InspectIdleTimer) {
    clearTimeout(g1InspectIdleTimer);
    g1InspectIdleTimer = null;
  }
  g1ChatClickCount = 0;
  g1WrongClickCount = 0;
  g1TaobaoGuide.clear();
  g1FacetimeGuide.clear();
  if (typeof GuideTip !== "undefined") GuideTip.hide();
}

// ============ 聊天界面统一聚光灯引导（关卡1图片 / 关卡2、3链接）============
// 触发规则（仅限聊天界面 activeOverlay === "none"）：
//   5 秒未点击 或 点击 5 次非目标区域 → 出现高亮引导；
//   聊天界面每次点击都会重置 5 秒计时（玩家正在操作时不被打断）。
// 核查页（inspector/taobao/facetime）仍走各自 8 秒 / 5 次点错机制。
const CHAT_GUIDE_IDLE_MS = 8000;
const CHAT_GUIDE_WRONG_THRESHOLD = 5;

// 按当前关卡算出聊天界面应高亮的目标（关卡1=水怪图，关卡2=三姑链接，关卡3=老爸链接）
function chatGuideTarget() {
  const s = store.state;
  if (s.scriptPlaying || s.awaitingContinue || s.activeOverlay !== "none") return null;
  const lv = s.currentLevel;
  if (lv === 1) {
    if (s.triggeredImages.includes(monsterImg)) return null;
    const el = document.querySelector(
      `.msg-image[data-image-src="${monsterImg}"]`,
    );
    if (!el) return null;
    return {
      el,
      text: "点击二大爷发的图片，放大看看吧~",
      pad: 12,
      onTargetClick: () => handleImageClick(monsterImg),
    };
  }
  if (lv === 2 || lv === 3) {
    const type = lv === 2 ? "taobao" : "facetime";
    const f = s.flaws[type];
    if (!f || !f.isOpen) return null;
    if (g1SceneAllFound(type)) return null;
    const selector =
      type === "taobao" ? ".chat-link-taobao" : ".chat-link-facetime";
    const el = document.querySelector(selector);
    if (!el) return null;
    return {
      el,
      text:
        type === "taobao"
          ? "点击三姑发的链接，进去看看吧~"
          : "点击老爸发的会议链接，进去看看吧~",
      pad: 8,
      onTargetClick: () => handleLinkClick(type),
    };
  }
  return null;
}

// 显示聊天界面高亮引导
function showChatGuide() {
  const g = chatGuideTarget();
  if (!g) return;
  GuideTip.show(g.el, {
    text: g.text,
    mode: "clickTarget",
    pad: g.pad,
    onTargetClick: g.onTargetClick,
    // 点「关闭」只关本次提示，重新数 5 秒
    onClose: resetChatGuideIdle,
  });
}

// 启动/重置 5 秒未点击计时
function resetChatGuideIdle() {
  if (g1ChatGuideTimer) clearTimeout(g1ChatGuideTimer);
  g1ChatGuideTimer = null;
  const s = store.state;
  if (s.scriptPlaying || s.awaitingContinue || s.activeOverlay !== "none") return;
  g1ChatGuideTimer = setTimeout(() => {
    g1ChatGuideTimer = null;
    showChatGuide();
  }, CHAT_GUIDE_IDLE_MS);
}

// 聊天界面点击了非目标区域：累计 5 次触发引导；每次点击重置 5 秒计时
function onChatWrongClick() {
  // 新规则：不再「点错 5 次立即弹」，也不因点错重置计时；
  // 只在 8 秒内始终没点到目标时才由 resetChatGuideIdle 的计时触发提示。
}

// 兼容原调用点（剧情播完后启动聊天引导计时，不再秒出）
function scheduleChatImageGuide() {
  resetChatGuideIdle();
}
function scheduleChatLinkGuide(type) {
  resetChatGuideIdle();
}

// 场景3：找茬页重启动作——清掉旧的无操作计时，重新数 8 秒
function resetInspectIdle() {
  if (g1InspectIdleTimer) clearTimeout(g1InspectIdleTimer);
  g1InspectIdleTimer = null;
  if (store.state.scriptPlaying || store.state.activeOverlay !== "inspector") return;
  g1InspectIdleTimer = setTimeout(() => {
    g1InspectIdleTimer = null;
    showInspectTargetGuide();
  }, 8000);
}

// 场景3：新规则——不再「点错 5 次立即弹」，只按 8 秒无操作计时触发
function onInspectWrongClick() {
  // 8 秒计时由 resetInspectIdle 管理，点错不触发即时提示
}

// 找出一个尚未点到的破绽，聚光灯高亮它；点亮点亮的区域后判定该破绽
function showInspectTargetGuide() {
  const s = store.state;
  if (s.scriptPlaying || s.activeOverlay !== "inspector" || viewOnlyImage) return;
  if (currentInspectImage !== monsterImg) return;
  const pair = nextUnfoundFlaw("inspector", s.flaws.inspector);
  if (!pair) return; // 破绽已全部找到
  const [key, tip] = pair;
  const target = document.querySelector(
    `.flaw-hotspot[data-key="${key}"]`,
  );
  if (!target) return;
  GuideTip.show(target, {
    text: tip,
    mode: "clickTarget",
    pad: 14,
    // 点击高亮目标后弹「发现破绽：xxx」带确定对话框，点确定后才画红框
    confirmText: `发现破绽：${reviewText(HOTSPOTS[key].hint)}`,
    onTargetClick: () => {
      // 由引导点亮区域并点确定后：判定该破绽，不再重复弹确认框
      revealInspector._skipConfirm = true;
      revealInspector(key);
    },
    // 点「关闭」只关本次提示，8 秒后重新引导；连点 5 次的计数独立保留
    onClose: resetInspectIdle,
  });
}

// ----- 供剧情 v-html 内联 onclick 调用 -----
window.openTaobao = () => handleLinkClick("taobao");
window.openFaceTime = () => handleLinkClick("facetime");

const app = document.getElementById("game1-app");

// ============================================================
// 骨架渲染
// ============================================================
function renderApp() {
  app.innerHTML = `
    <div class="game1-fullscreen-wrapper">
      <div class="game1-app-container">
        <div id="loading-overlay" class="loading-overlay">
      <div class="spinner"></div>
      <div class="loading-text">正在拼命加载资源...</div>
    </div>

    <div id="result-overlay" style="display:none"></div>

    <div id="wechat-header" class="wechat-header">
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

    <div id="drawer-overlay" class="drawer-overlay"></div>
    <div id="game-action-area" class="game-action-area" style="display:none">
      <div class="options-panel">
        <div class="question-title" id="question-title"></div>
        <div id="options-list"></div>
      </div>
    </div>

    <div id="wechat-bottom" class="wechat-bottom">
      <img src="${ASSETS.ICONS.voice_icon}" class="bottom-icon" alt="" />
      <div class="input-wrapper">
        <input type="text" class="input-box" disabled placeholder=" " />
      </div>
      <img src="${ASSETS.ICONS.emoji_icon}" class="bottom-icon" alt="" />
      <img src="${ASSETS.ICONS.plus_icon}" class="bottom-icon" alt="" />
    </div>

    ${hintButtonHtml()}

    <div id="inspector-overlay" class="inspector-overlay" style="display:none">
      <div class="inspector-close" data-action="inspector-close">返回聊天</div>
      <div id="inspector-banner" class="inspector-banner"></div>
      <div class="inspector-img-box">
        <img id="inspector-img" src="" alt="" />
        <div id="hotspot-wrap"></div>
      </div>
      <div id="inspector-footer" class="inspector-footer">
        <div id="inspector-progress" class="inspector-progress"></div>
        <div id="inspector-dots" class="inspector-dots"></div>
      </div>
    </div>

    <div id="taobao-overlay" class="taobao-overlay" style="display:none">
      <div class="taobao-header">
        <div class="taobao-close" data-action="taobao-close">✕ 关闭</div>
        <div class="fake-url" data-action="reveal-taobao" data-key="url">
          🔒 www.taoobaoo-vip-free.xyz
        </div>
        <div style="width: 40px"></div>
      </div>
      <div class="taobao-content">
        <img src="${ASSETS.OTHERS.yurongfu}" style="width: 100%; display: block" alt="" />
        <div class="countdown-box" data-action="reveal-taobao" data-key="countdown">
          🔥 距离活动结束仅剩：<span style="color: #ffeb3b; font-weight: bold; font-size: 20px">02:14</span><br />
          <span style="font-size: 14px; opacity: 0.9">已有 98,241 人成功领取</span>
        </div>
        <div class="fake-form">
          <div style="font-weight: bold; margin-bottom: 10px; color: #333; font-size: 16px">
            邮寄信息 (仅需支付 19.9 元邮费)
          </div>
          <input type="text" class="form-input" placeholder="邮寄地址" disabled />
          <input type="text" class="form-input" placeholder="收件人姓名" disabled />
          <div class="password-pair">
            <div class="danger-input-wrapper" data-action="reveal-taobao" data-key="password">
              <input
                type="text"
                class="form-input danger-input"
                placeholder="请输入银行卡号"
                disabled
              />
            </div>
            <div class="danger-input-wrapper" data-action="reveal-taobao" data-key="password">
              <input
                type="password"
                class="form-input danger-input"
                placeholder="请输入银行卡密码"
                disabled
              />
            </div>
          </div>
          <button class="fake-submit-btn">立即支付邮费并领取</button>
        </div>
      </div>
    </div>

    <div id="facetime-overlay" class="facetime-overlay" style="display:none">
      <div class="facetime-header" data-action="reveal-facetime" data-key="channel">
        <span style="color: #28c445">📞 腾腾会议 视频通话</span>
        <div class="facetime-close" data-action="facetime-close">结束</div>
      </div>
      <div class="facetime-content">
        <div class="video-placeholder">
          <img
            src="${ASSETS.OTHERS.kefu}"
            style="width: 100%; height: 100%; object-fit: cover; opacity: 0.7"
            alt=""
          />
          <div class="agent-badge">工号：9527 (微信支付安全中心)</div>
        </div>
        <div class="meeting-chat">
          <div class="chat-msg system">系统提示：通话已加密</div>
          <div class="chat-msg agent" data-action="reveal-facetime" data-key="transfer">
            <span style="color: #007aff; font-weight: bold">客服代表：</span><br />
            为验证本人操作并拦截扣款，请将名下所有资金暂时转入指定的【银联安全保护账户】进行验资，完成后原路退回。
          </div>
          <div class="screen-share-alert" data-action="reveal-facetime" data-key="screenshare">
            <div style="font-weight: bold; font-size: 18px; margin-bottom: 8px; color: #333">
              屏幕共享请求
            </div>
            <div style="font-size: 15px; color: #666; margin-bottom: 15px">
              “微信支付客服”请求与您共享屏幕，以便指导您取消“百万保障”服务。
            </div>
            <button class="accept-btn">同意共享</button>
          </div>
        </div>
      </div>
    </div>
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
  // 图片始终可点击查看；「触发剧情后」的区分改在点击时判断，进入纯查看模式（只看图，不出红框/剧情）
  const content =
    msg.type === "image"
      ? `<img src="${msg.image}" class="msg-image" data-image-src="${msg.image}" alt="" />`
      : `<span>${msg.text}</span>`;

  if (!msg.isMe) {
    return `
      <div class="msg-row msg-left ${msg.extraClass || ""}">
        <div class="avatar"><img src="${avatar}" alt="" /></div>
        <div class="msg-wrapper">
          <div class="msg-name">${msg.sender}</div>
          <div class="msg-content ${msg.type === "image" ? "no-tail" : ""}">${content}</div>
        </div>
      </div>`;
  }

  return `
    <div class="msg-row msg-right ${msg.extraClass || ""}">
      <div class="msg-content ${msg.type === "image" ? "no-tail" : ""}">${content}</div>
      <div class="avatar"><img src="${avatar}" alt="" /></div>
    </div>`;
}

let lastMsgSig = null;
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
  const visible = store.state.messages.filter((m) => !m.hidden);
  // triggeredImages 数量进入签名：图片剧情触发锁定后能重渲染，去掉缩略图的可点击属性
  const sig = `${store.state.triggeredImages.length}|` + visible.map((m) => `${m.id}:${m.hidden}:${m.extraClass || ""}`).join("|");
  if (sig === lastMsgSig) return;

  const wasAtBottom = chatPinnedToBottom && chatAtBottom(chat);
  const prevScrollTop = chat.scrollTop;
  lastMsgSig = sig;
  chat.innerHTML = visible.map(messageHtml).join("");

  if (wasAtBottom) {
    scrollChatToBottom();
    // 图片消息加载完前高度是 0，撑开后会顶掉底部内容，加载完再滚一次到底
    requestAnimationFrame(scrollChatToBottom);
    chat.querySelectorAll("img").forEach((img) => {
      if (!img.complete) img.addEventListener("load", scrollChatToBottom, { once: true });
    });
  } else {
    // 玩家正在上滑回看：保留原滚动位置，只提示有新消息
    chat.scrollTop = prevScrollTop;
    setNewMsgPill(true);
  }
}

// ============================================================
// 界面同步
// ============================================================
function updateLoading() {
  const el = document.getElementById("loading-overlay");
  if (el) el.style.display = store.state.activeOverlay === "loading" ? "" : "none";
}

function updateHeaderChatBottom() {
  const show = store.state.activeOverlay !== "loading";
  ["wechat-header", "chat-container", "wechat-bottom"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = show ? "" : "none";
  });
  const gn = document.getElementById("groupName");
  if (gn) gn.textContent = store.state.groupName;
}

function updateDrawer() {
  const overlay = document.getElementById("drawer-overlay");
  const area = document.getElementById("game-action-area");
  if (overlay) overlay.classList.toggle("show", store.state.showDrawer);
  if (!area) return;
  area.style.display = store.state.showDrawer ? "" : "none";
  if (store.state.showDrawer) {
    document.getElementById("question-title").textContent = drawerConfig.title;
    document.getElementById("options-list").innerHTML = drawerConfig.options
      .map(
        (opt, index) => `
        <button
          class="action-btn ${index === 0 ? "outline" : "solid"}"
          data-action="choice"
          data-value="${opt.value}"
        >${opt.label}</button>`,
      )
      .join("");
  }

  // 选项面板是悬浮在聊天区上方的，给消息区补等高的底部内边距，
  // 否则面板会挡住最新消息，且消息已经滚到底、没法再往上翻出来
  const chat = document.getElementById("chat-container");
  if (chat) {
    if (store.state.showDrawer) {
      chat.style.paddingBottom = `${area.offsetHeight + 15}px`;
      chat.scrollTop = chat.scrollHeight;
    } else {
      chat.style.paddingBottom = "";
    }
  }
}

// 结算弹窗已渲染内容的标记：内容不变时不重建 DOM，避免入场动画重复播放
let lastResultKey = null;

function updateResult() {
  const el = document.getElementById("result-overlay");
  if (!el) return;
  const visible = store.state.activeOverlay === "result";
  el.style.display = visible ? "" : "none";
  if (!visible) {
    lastResultKey = null;
    return;
  }

  const r = store.state.resultData;
  const resultKey = `${r.type}|${r.title}|${r.text}`;
  if (resultKey === lastResultKey) return;
  lastResultKey = resultKey;

  if (r.type === "fail") {
    el.innerHTML = `
      <div class="result-popup-overlay">
        <div class="result-popup-card">
          <div class="popup-inner">
            <div class="fail-header">
              <div class="fail-icon">⚠️</div>
              <h2>${r.title}</h2>
            </div>
            <div class="popup-divider-fail"></div>
            <div class="fail-text">${r.text}</div>
            <div class="controls-group">
              <button class="ctrl-btn retry-fail-btn" data-action="replay">🔄 重新选择</button>
              <button class="ctrl-btn home-fail-btn" data-action="home">⬅ 返回主页</button>
            </div>
          </div>
        </div>
      </div>`;
  } else {
    el.innerHTML = `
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
            <div class="controls-group">
              <button class="ctrl-btn card-btn" data-action="cards">🎴 查看知识卡片</button>
              <button class="ctrl-btn retry-btn" data-action="home">⬅ 返回主页</button>
            </div>
          </div>
        </div>
      </div>`;
  }
}

let renderedHotspotKey = null; // 水怪图红框渲染缓存：避免点提示(notify)时重建 DOM 导致红框动画重播闪烁

function updateInspector() {
  const el = document.getElementById("inspector-overlay");
  if (!el) return;
  const visible = store.state.activeOverlay === "inspector";
  el.style.display = visible ? "" : "none";
  if (!visible) return;

  document.getElementById("inspector-img").src = currentInspectImage;

  // 回看模式（图片已触发过剧情）：仍渲染已找到的红框，供点击回看破绽说明；
  // 未触发时同样渲染红框热区供找茬。非水怪图不渲染。
  const showHotspots = currentInspectImage === monsterImg;
  const wrap = document.getElementById("hotspot-wrap");
  const banner = document.getElementById("inspector-banner");
  const footer = document.getElementById("inspector-footer");
  const progress = document.getElementById("inspector-progress");
  const dots = document.getElementById("inspector-dots");

  // 顶部横幅 + 破绽数只在水怪图显示；点击破绽的反馈替换横幅文字（不走绿色气泡）
  if (banner) {
    banner.textContent = store.state.inspectorBanner || "";
    banner.classList.toggle("show", !!store.state.inspectorBanner);
    banner.classList.toggle("is-feedback", !!store.state.inspectorFeedbackActive);
  }
  if (footer) footer.style.display = showHotspots ? "" : "none";

  if (showHotspots) {
    const f = store.state.flaws.inspector;
    const foundCount = ["mountain", "billboard", "ai"].filter((k) => f[k]).length;
    if (progress) {
      progress.innerHTML = `已找到 <strong>${foundCount} / 3</strong> 处破绽`;
    }
    if (dots) {
      dots.innerHTML = ["mountain", "billboard", "ai"]
        .map((k) => `<span class="inspector-dot ${f[k] ? "done" : ""}"></span>`)
        .join("");
    }
    // 仅在图片或破绽状态真正变化时重建红框 DOM；点提示只改横幅，不动红框，避免动画重播闪烁
    const hotspotKey = `${currentInspectImage}|${["mountain", "billboard", "ai"]
      .map((k) => (f[k] ? 1 : 0))
      .join("")}`;
    if (hotspotKey !== renderedHotspotKey) {
      renderedHotspotKey = hotspotKey;
      wrap.innerHTML = Object.entries(HOTSPOTS)
        .map(
          ([key, hotspot]) => `
        <div
          class="flaw-hotspot ${f[key] ? "revealed" : ""}"
          data-action="reveal-inspector"
          data-key="${key}"
          style="${hotspot.style}"
        ></div>`,
        )
        .join("");
    }
  } else {
    wrap.innerHTML = "";
    renderedHotspotKey = null;
  }
}

function updateTaobao() {
  const el = document.getElementById("taobao-overlay");
  if (!el) return;
  const visible = store.state.activeOverlay === "taobao";
  el.style.display = visible ? "" : "none";
  if (!visible) return;
  const f = store.state.flaws.taobao;
  ["url", "countdown", "password"].forEach((key) => {
    el.querySelectorAll(`[data-key="${key}"]`).forEach((node) => {
      node.classList.toggle("taobao-flaw-revealed", f[key]);
    });
  });
}

function updateFacetime() {
  const el = document.getElementById("facetime-overlay");
  if (!el) return;
  const visible = store.state.activeOverlay === "facetime";
  el.style.display = visible ? "" : "none";
  if (!visible) return;
  const f = store.state.flaws.facetime;
  ["channel", "transfer", "screenshare"].forEach((key) => {
    el.querySelectorAll(`[data-key="${key}"]`).forEach((node) => {
      node.classList.toggle("ft-flaw-revealed", f[key]);
    });
  });
}

// 对应 Vue 中三个小游戏组件对 messages 的 watch：消息被撤回时自动关闭
function checkAutoClose() {
  if (store.state.activeOverlay === "inspector") {
    const hidden = store.state.messages.some(
      (msg) =>
        msg.type === "image" && msg.image === currentInspectImage && msg.hidden,
    );
    if (hidden) store.state.activeOverlay = "none";
  } else if (store.state.activeOverlay === "taobao") {
    const hidden = store.state.messages.some(
      (msg) =>
        msg.text &&
        msg.text.includes("www.taoobaoo-vip-free.xyz") &&
        msg.hidden,
    );
    if (hidden) store.state.activeOverlay = "none";
  } else if (store.state.activeOverlay === "facetime") {
    const hidden = store.state.messages.some(
      (msg) => msg.text && msg.text.includes("视频会议") && msg.hidden,
    );
    if (hidden) store.state.activeOverlay = "none";
  }
}

function updateContinueGate() {
  const gate = document.getElementById("chapter-gate-hint");
  if (!gate) return;
  // 只在章节卡点等待、且没有核查页/抽屉/结算弹窗遮挡时显示
  const blocked =
    store.state.activeOverlay !== "none" ||
    store.state.showDrawer ||
    (typeof GuideTip !== "undefined" && GuideTip.isActive());
  gate.classList.toggle("show", !!store.state.awaitingContinue && !blocked);
}

function syncUI() {
  checkAutoClose();
  updateLoading();
  updateHeaderChatBottom();
  renderMessages();
  updateContinueGate();
  updateDrawer();
  updateResult();
  updateInspector();
  updateTaobao();
  updateFacetime();
}

// ============================================================
// 交互逻辑
// ============================================================
function startGame() {
  store.resetGame();
  chatPinnedToBottom = true;
  setNewMsgPill(false);
  store.playSound("click");
  store.playSound("bgm");
  clearGuideTimers();
  store.state.activeOverlay = "none";
  store.state.currentLevel = 1;
  store.pushMessage({ type: "time", text: "刚刚" });

  const script = [...GAME_STORY.openingimage, ...GAME_STORY.openingtext];
  store.playScript(script, () => {
    store.state.flaws.inspector.isOpen = true;
    scheduleChatImageGuide(); // 剧情发完 8 秒仍未点图 → 聚光灯引导
  });
}

// 各章节「正确操作之后」的剧情消息（从 story-handler 的正确分支提取，静态铺 history 用）
const G1_CH1_RESULT = [
  { sender: "我", image: ASSETS.IMAGES.signal_monster, type: "image", isMe: true, avatar: ASSETS.AVATARS.me },
  { sender: "我", text: "二大爷，你看这张照片，桂林哪里有这么大座的雪山，广告牌的字缺胳膊少腿，不知所云，右下角还有AI生成字样，这是营销号用AI生成的图片，骗点击量的，别信。", isMe: true, avatar: ASSETS.AVATARS.me },
  { sender: "二大爷", text: "😅 哎哟，现在这些公众号真缺德，我马上把它撤回来。", avatar: ASSETS.AVATARS.uncle },
  { sender: "老爸", text: "AI生成的图片和真的一样，不细看都看不出来", avatar: ASSETS.AVATARS.father },
  { sender: "大堂哥", text: "学到了学到了，以后遇到反常理的图片要仔细看看，免得被蒙住了！", avatar: ASSETS.AVATARS.one_cousin },
];
const G1_CH2_RESULT = [
  { sender: "我", text: "三姑千万别填！你看这个网址后缀是.xyz，根本不是官方的。而且免费送东西还要索要银行卡密码，这是典型的诈骗，填了钱就没了！", isMe: true, avatar: ASSETS.AVATARS.me },
  { sender: "三姑", text: "哎哟我的妈呀！😱我正找老花镜准备输密码呢，多亏了你啊，我马上删！", avatar: ASSETS.AVATARS.aunt },
  { sender: "三表姐", text: "幸好我还没填！😰", avatar: ASSETS.AVATARS.three_cousin },
  { sender: "四表哥", text: "这个倒计时也是假的？", avatar: ASSETS.AVATARS.four_cousin },
  { sender: "我", text: "没错！骗子常利用“限时限量”制造紧张感，越催越要冷静，冷静下来很容易看出破绽！", isMe: true, avatar: ASSETS.AVATARS.me },
];

// 从指定章节开始：前面章节的剧情铺成聊天记录，目标章节正常游玩
function startFromChapter(chapter) {
  store.resetGame();
  chatPinnedToBottom = true;
  setNewMsgPill(false);
  store.playSound("click");
  store.playSound("bgm");
  clearGuideTimers();
  store.state.activeOverlay = "none";
  store.pushMessage({ type: "time", text: "刚刚" });

  if (chapter >= 2) {
    // 第1章：引出剧情 + 正确结局
    store.seedHistory(GAME_STORY.openingimage);
    store.seedHistory(GAME_STORY.openingtext);
    store.seedHistory(G1_CH1_RESULT);
  }
  if (chapter >= 3) {
    // 第2章：引出剧情 + 正确结局
    store.seedHistory(GAME_STORY.level2_opening);
    store.seedHistory(G1_CH2_RESULT);
  }

  // 选章节跳过的前置关卡：破绽视为全部已找到并标红框，
  // 点开图片/链接可回看「发现破绽」确认框（和 game4 逻辑一致）。
  if (chapter >= 2) {
    const ins = store.state.flaws.inspector;
    ins.mountain = ins.billboard = ins.ai = true;
    ins.isOpen = true;
    if (!store.state.triggeredImages.includes(monsterImg)) {
      store.state.triggeredImages.push(monsterImg);
    }
  }
  if (chapter >= 3) {
    const tb = store.state.flaws.taobao;
    tb.url = tb.countdown = tb.password = true;
    tb.isOpen = true;
  }

  // 从目标章节开始正常交互
  store.state.currentLevel = chapter;
  if (chapter === 1) {
    store.playScript([...GAME_STORY.openingimage, ...GAME_STORY.openingtext], () => {
      store.state.flaws.inspector.isOpen = true;
      scheduleChatImageGuide();
    });
  } else if (chapter === 2) {
    store.playScript(GAME_STORY.level2_opening, () => {
      store.state.flaws.taobao.isOpen = true;
      scheduleChatLinkGuide("taobao");
    });
  } else if (chapter === 3) {
    store.playScript(GAME_STORY.level3_opening, () => {
      store.state.flaws.facetime.isOpen = true;
      scheduleChatLinkGuide("facetime");
    });
  }
}

function handleImageClick(src) {
  currentInspectImage = src;
  // 每次打开图片核查页，重置上一张图的捏合缩放状态
  if (window.PinchZoom) window.PinchZoom.reset();
  // 图片若已触发过剧情（破绽找齐），再次点击只当普通大图查看：无红框、无剧情
  viewOnlyImage = store.state.triggeredImages.includes(src);
  store.state.activeOverlay = "inspector";
  // 玩家已点图：取消群聊引导计时，进入找茬页后重启 8 秒无操作计时
  if (g1ChatGuideTimer) {
    clearTimeout(g1ChatGuideTimer);
    g1ChatGuideTimer = null;
  }
  if (typeof GuideTip !== "undefined") GuideTip.hide();

  const f = store.state.flaws.inspector;
  // 水怪图：警示语写在顶部横幅，不再弹绿色气泡
  store.state.inspectorFeedbackActive = false;
  if (currentInspectImage === monsterImg) {
    store.state.inspectorBanner =
      !viewOnlyImage && f.isOpen && !(f.mountain && f.billboard && f.ai)
        ? "⚠️ 这张图片怎么怪怪的？请找出3个不合理的地方！"
        : "";
  } else {
    store.state.inspectorBanner = "";
  }
  store.notify();
  if (!viewOnlyImage && currentInspectImage === monsterImg) resetInspectIdle();
}

function handleLinkClick(type) {
  // 剧情还在播放时不允许点开聊天里的媒体内容（链接/图片），等这段剧情走完
  if (store.state.scriptPlaying) return;
  store.playSound("click");
  if (type === "taobao") {
    store.state.activeOverlay = "taobao";
  } else if (type === "facetime") {
    store.state.activeOverlay = "facetime";
  }
  store.notify();
  // 进入网页/视频会议核查页后，未找齐时启动 8 秒无操作聚光灯引导
  g1TaobaoGuide.clear();
  g1FacetimeGuide.clear();
  if (type === "taobao" && store.state.flaws.taobao.isOpen && !g1SceneAllFound("taobao")) {
    g1TaobaoGuide.resetIdle();
  } else if (type === "facetime" && store.state.flaws.facetime.isOpen && !g1SceneAllFound("facetime")) {
    g1FacetimeGuide.resetIdle();
  }
}

function handleLevelCompleted(level) {
  const levelData = LEVEL_QUESTIONS[level];
  if (!levelData) return;

  store.setGameTimeout(() => {
    drawerConfig = { title: levelData.drawerTitle, options: levelData.options };
    store.state.showDrawer = true;
    store.notify();
  }, 1500);
}

function handleResultAction(action) {
  store.playSound("click");

  if (store.state.resultData.type !== "fail") {
    completeLevel(0);
  }

  if (action === "replay") {
    if (store.state.resultData.type === "fail") {
      store.clearAllTimers();
      store.state.messages = store.state.messages.filter(
        (m) => !m.extraClass || !m.extraClass.includes("bad-msg"),
      );
      store.state.activeOverlay = "none";
      store.state.showDrawer = true;
      store.state.groupName = "相亲相爱一家人 (27)";
      store.notify();
    } else {
      sessionStorage.setItem("fromHome", "true");
      location.reload();
    }
  } else if (action === "home") {
    goHome();
  } else if (action === "cards") {
    leaveGame();
    store.state.activeOverlay = "none";
    AppBack.navigate("cards.html?game=game1");
  }
}

// 离开本局游戏：停掉正在播放的剧情定时器与背景音乐
function leaveGame() {
  clearGuideTimers();
  store.clearAllTimers();
  store.stopAllAudio();
}

// 返回对应关卡详情页（游戏内左上角返回键）
function goDetail() {
  leaveGame();
  AppBack.navigate("level.html?game=game1");
}

// 返回主页（结算弹窗的返回按钮）
function goHome() {
  leaveGame();
  AppBack.navigate("index.html");
}

// 场景2：点中破绽红框范围时，先弹聚光灯引导（带「确定」按钮），点确定后才真正画红框
let pendingRevealKey = null;
function revealInspector(key) {
  const f = store.state.flaws.inspector;
  if (!f.isOpen) return;

  // 已找到的破绽（红框）：无论是否回看、剧情是否触发，再次点击都弹聚光灯说明框，
  // 方便随时回看破绽；不再局限于回看模式。
  if (f[key]) {
    store.playSound("click");
    if (g1InspectIdleTimer) {
      clearTimeout(g1InspectIdleTimer);
      g1InspectIdleTimer = null;
    }
    const target = document.querySelector(`.flaw-hotspot[data-key="${key}"]`);
    if (target && typeof GuideTip !== "undefined") {
      GuideTip.showReview(target, `发现破绽：${reviewText(HOTSPOTS[key].hint)}`, () => {
        if (!viewOnlyImage) resetInspectIdle();
      });
      return;
    }
    store.state.inspectorFeedbackActive = true;
    store.state.inspectorBanner = HOTSPOTS[key].hint;
    store.notify();
    return;
  }

  // 本次点击算作有效点击，重启 8 秒无操作计时
  resetInspectIdle();

  // 优化：由场景3引导点亮区域触发时，guideShown 为 true，直接判定不再重复弹确认
  const fromGuide = revealInspector._skipConfirm === true;
  revealInspector._skipConfirm = false;

  const target = document.querySelector(`.flaw-hotspot[data-key="${key}"]`);
  if (!fromGuide && target && typeof GuideTip !== "undefined") {
    // 带「确定」的对话框出现时，清掉无操作计时，避免 8 秒后再弹无确定的聚光灯提示
    if (g1InspectIdleTimer) clearTimeout(g1InspectIdleTimer);
    g1InspectIdleTimer = null;
    pendingRevealKey = key;
    store.playSound("click");
    GuideTip.show(target, {
      text: `发现破绽：${reviewText(HOTSPOTS[key].hint) || "这里有问题"}`,
      mode: "confirm",
      pad: 14,
      onConfirm: () => {
        const k = pendingRevealKey;
        pendingRevealKey = null;
        if (k) doRevealInspector(k);
      },
    });
    return;
  }
  doRevealInspector(key);
}

// 真正执行「找到破绽」：画红框、更新横幅、判定通关
function doRevealInspector(key) {
  const f = store.state.flaws.inspector;
  if (!f.isOpen || f[key]) return;
  store.playSound("click");
  f[key] = true;
  // 点击破绽的反馈替换顶部横幅文字，不再弹绿色气泡
  store.state.inspectorFeedbackActive = true;
  store.state.inspectorBanner = HOTSPOTS[key].hint;

  const foundCount = ["mountain", "billboard", "ai"].filter((k) => f[k]).length;
  if (foundCount === 3) {
    // 找齐破绽即触发剧情：锁定聊天里的水怪图，剧情播放期间及之后都不能再点开
    if (!store.state.triggeredImages.includes(monsterImg)) {
      store.state.triggeredImages.push(monsterImg);
    }
    if (g1InspectIdleTimer) {
      clearTimeout(g1InspectIdleTimer);
      g1InspectIdleTimer = null;
    }
    if (typeof GuideTip !== "undefined") GuideTip.hide();
    store.setGameTimeout(() => {
      store.state.activeOverlay = "none";
      handleLevelCompleted(1);
    }, 2500);
  }
  store.notify();
  // 点确定后若还没找齐，重新数 8 秒无操作计时
  if (foundCount < 3) resetInspectIdle();
}

// 真正判定某场景的破绽：标记、提示、找齐后推进剧情（跳过确认框的那一步）
function doRevealG1Scene(scene, key) {
  const def = G1_SCENE_FLAWS[scene];
  const f = store.state.flaws[scene];
  if (!f.isOpen || f[key]) return;
  store.playSound("click");
  f[key] = true;

  const foundCount = def.keys.filter((k) => f[k]).length;
  if (foundCount === def.keys.length) {
    store.setGameTimeout(() => {
      store.state.activeOverlay = "none";
      handleLevelCompleted(def.level);
    }, 2500);
  }
  store.notify();
  // 未找齐：点确定后重新数 8 秒无操作计时
  if (foundCount < def.keys.length) g1SceneGuide(scene).resetIdle();
}

function revealTaobao(key, targetEl) {
  const f = store.state.flaws.taobao;
  if (!f.isOpen) return;
  // 银行卡号/密码是同一个破绽：无论点哪一行，都用共同容器框选（两行一起高亮）
  const target =
    key === "password"
      ? document.querySelector(".password-pair") || targetEl
      : targetEl || document.querySelector(G1_SCENE_FLAWS.taobao.selector(key));
  if (g1TaobaoGuide.handleReveal(key, target)) return;
}

function revealFacetime(key, targetEl) {
  const f = store.state.flaws.facetime;
  if (!f.isOpen) return;
  const target =
    targetEl || document.querySelector(G1_SCENE_FLAWS.facetime.selector(key));
  if (g1FacetimeGuide.handleReveal(key, target)) return;
}

function closeFacetime() {
  store.playSound("click");
  store.state.activeOverlay = "none";
  store.notify();
  // 没找完破绽就返回聊天：聊天引导继续有效
  resetChatGuideIdle();
  // 原 Vue 中“结束”按钮位于带 reveal 事件的 header 内部，
  // 点击后会冒泡触发 header 的 reveal('channel')，这里保持一致
  revealFacetime("channel");
}

// ============================================================
// 事件代理
// ============================================================
app.addEventListener("click", (e) => {
  // 图片点击 → 放大查看（剧情播放期间不允许点击，等这一段剧情走完）
  const img = e.target.closest(".msg-image");
  if (img) {
    if (store.state.scriptPlaying || store.state.awaitingContinue) return;
    handleImageClick(img.dataset.imageSrc || img.src);
    return;
  }

  const actionable = e.target.closest("[data-action]");
  if (!actionable) {
    const ov = store.state.activeOverlay;
    // 聊天界面（关卡1图片 / 关卡2、3链接）：点到非目标区域累计点击，
    // 满 5 次或 5 秒未点击才触发聚光灯引导；每次点击都重置 5 秒计时。
    // 图片点击已在上面 return（属正确操作），这里只处理点空白/气泡等。
    // 链接是内联 onclick 打开的，点击后会跳到核查页（ov 已切换），不会走到这里。
    if (ov === "none" && !store.state.scriptPlaying) {
      onChatWrongClick();
    }
    // 找茬页：点到图片/图框但没点中破绽热区 → 累计一次错误点击
    else if (
      ov === "inspector" &&
      !viewOnlyImage &&
      currentInspectImage === monsterImg &&
      store.state.flaws.inspector.isOpen &&
      e.target.closest(".inspector-img-box")
    ) {
      onInspectWrongClick();
      resetInspectIdle();
    }
    // 淘宝/视频会议页：点到页面非破绽区域累计错误点击，满 5 次高亮一个未找到的破绽
    else if (
      (ov === "taobao" || ov === "facetime") &&
      !store.state.scriptPlaying &&
      e.target.closest(ov === "taobao" ? "#taobao-overlay" : "#facetime-overlay")
    ) {
      const guide = ov === "taobao" ? g1TaobaoGuide : g1FacetimeGuide;
      guide.bumpWrong();
      guide.resetIdle();
    }
    return;
  }

  const action = actionable.dataset.action;

  if (action === "scroll-bottom") {
    scrollChatToBottom();
  } else if (action === "back") {
    goDetail();
  } else if (action === "inspector-close") {
    if (g1InspectIdleTimer) {
      clearTimeout(g1InspectIdleTimer);
      g1InspectIdleTimer = null;
    }
    if (typeof GuideTip !== "undefined") GuideTip.hide();
    store.state.activeOverlay = "none";
    store.notify();
    // 没找完破绽就返回聊天：聊天界面的「点图/点链接」提示继续有效
    resetChatGuideIdle();
  } else if (action === "taobao-close") {
    store.playSound("click");
    g1TaobaoGuide.clear();
    store.state.activeOverlay = "none";
    store.notify();
    resetChatGuideIdle();
  } else if (action === "facetime-close") {
    g1FacetimeGuide.clear();
    closeFacetime();
  } else if (action === "reveal-inspector") {
    revealInspector(actionable.dataset.key);
  } else if (action === "reveal-taobao") {
    revealTaobao(actionable.dataset.key, actionable);
  } else if (action === "reveal-facetime") {
    revealFacetime(actionable.dataset.key, actionable);
  } else if (action === "choice") {
    withPress(actionable, () => {
      store.playSound("click");
      store.state.showDrawer = false;
      store.notify();
      handleChoice(actionable.dataset.value);
    });
  } else if (action === "replay" || action === "home" || action === "cards") {
    withPress(actionable, () => handleResultAction(action));
  }
});

// ============================================================
// 启动
// ============================================================
renderApp();

// 章节闸门：点聊天区任意位置（滑动不算）推进到下一章
ChapterTapGate.install(document.getElementById("game1-app"), () => store.state, () => {
  store.playSound("click");
  scrollChatToBottom();
  store.continueScript();
});

// 监听聊天区滚动：滚回底部则恢复自动跟随并隐藏「新消息」气泡
(function bindChatScroll() {
  const chat = document.getElementById("chat-container");
  if (!chat) return;
  chat.addEventListener("scroll", () => {
    if (chatAtBottom(chat)) {
      chatPinnedToBottom = true;
      if (newMsgPillShown) setNewMsgPill(false);
    } else {
      chatPinnedToBottom = false;
    }
  }, { passive: true });
})();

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

// 手机物理返回键：提示 → 结算 → 各核查页 → 选项抽屉 → 退出游戏主界面
AppBack.install(() => {
  if (typeof GuideTip !== "undefined" && GuideTip.isActive()) {
    GuideTip.hide();
    return true;
  }
  const s = store.state;
  if (s.activeOverlay === "result") {
    s.activeOverlay = "none";
    store.notify();
    return true;
  }
  if (s.activeOverlay === "inspector") {
    if (g1InspectIdleTimer) {
      clearTimeout(g1InspectIdleTimer);
      g1InspectIdleTimer = null;
    }
    s.activeOverlay = "none";
    store.notify();
    resetChatGuideIdle(); // 未找完就返回：聊天引导继续有效
    return true;
  }
  if (s.activeOverlay === "taobao") {
    if (g1TaobaoGuide) g1TaobaoGuide.clear();
    s.activeOverlay = "none";
    store.notify();
    resetChatGuideIdle();
    return true;
  }
  if (s.activeOverlay === "facetime") {
    if (g1FacetimeGuide) g1FacetimeGuide.clear();
    closeFacetime();
    return true;
  }
  if (s.showDrawer) {
    s.showDrawer = false;
    store.notify();
    return true;
  }
  // 游戏主界面：直接回关卡详情，不把当前页留在历史栈里
  return "level.html?game=game1";
});
