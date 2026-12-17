// game2《真假张阿姨》游戏控制器
// 对应原 src/views/games/game2/game2.vue + DialogueUI.vue + HintButton.vue
// 负责：渲染游戏骨架、订阅 store 状态同步 UI、对话打字/分页、事件委托、结果弹窗
// 依赖 js/game2/store.js、js/game2/story.js、js/game2/assets.js、
// js/game2/components.js、js/game2/phone-pages.js、js/progress.js（均先于本文件加载）

const app = document.getElementById("game2-app");
if (!app) throw new Error("game2-app 容器不存在");

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// ---- 本地 UI 状态（对应各组件内部的 ref/reactive） ----
const settings = createGroupSettings();
let smsExpanded = false;
let showResultPopup = false;
let resultData = null;

// 对话打字/分页状态（原 DialogueUI.vue 的本地状态）
let dialogueTypingTimer = null;
let displayedText = "";
let isTyping = false;
let textPages = [];
let currentPageIdx = 0;

// 追踪状态，用于在状态变化时做一次性动作
let lastLineId = null;
let lastGameResult = null;
let lastPhoneRenderKey = null;

const currentLine = () =>
  GAME_STORY.scriptLines.find((l) => l.id === store.state.currentLineId);
const isThought = () =>
  !currentLine()?.name || currentLine().name === "系统";
const showOptions = () =>
  !isTyping &&
  currentPageIdx === textPages.length - 1 &&
  !!currentLine()?.options;

// 剧情是否仍在进行中：打字中、分页未翻完、有选项待选、或当前行还有下一句要推进。
// 只有走到“剧情暂停点”（打字结束 + 无选项 + 当前行无 nextId，即提示去点右上角图标的节点），
// 才允许点右上角图标进入微信，避免玩家提前跳过剧透。
const isStoryInProgress = () => {
  if (store.state.isGameOver) return false;
  if (isTyping) return true;
  if (currentPageIdx < textPages.length - 1) return true;
  if (showOptions()) return true;
  const line = currentLine();
  return !!line && line.nextId !== undefined;
};

// ==================================================================
// 1. 渲染骨架
// ==================================================================
function renderSkeleton() {
  app.innerHTML = `
    <div class="game2-fullscreen-wrapper">
      <div class="game-container" id="game-container">
        <div class="character-col" id="character-col">
          <div class="character-layer" id="character-layer"></div>
          <div id="phone-btn"></div>
        </div>
        <div class="dialogue-col" id="dialogue-col">
          <div class="dialogue-system-wrapper" id="dialogue-wrap"></div>
        </div>
        <div id="hint-btn-wrap"></div>
        <div id="sms-popup"></div>
        <div class="wechat-system-wrapper" id="wechat-system" style="display:none"></div>
        <div id="action-sheet"></div>
        <div id="result-popup"></div>
      </div>
    </div>
  `;

  document.getElementById("character-layer").innerHTML = characterHtml("", "");
  document.getElementById("phone-btn").innerHTML = phoneIconHtml(false);
  document.getElementById("dialogue-wrap").innerHTML = dialogueHtml();
  document.getElementById("hint-btn-wrap").innerHTML = hintButtonHtml();
}

// ==================================================================
// 2. 对话逻辑（DialogueUI.vue）
// ==================================================================
function renderDialogueText() {
  const el = document.getElementById("dialogue-text");
  if (el) el.innerHTML = displayedText;
}

function splitTextDynamically(text) {
  const el = document.getElementById("dialogue-text");
  if (!el) return [text];

  const originalHeight = el.style.height;
  el.style.height = "auto";
  el.innerHTML = "测<br>试";
  const maxHeight = el.offsetHeight + 2;
  el.innerHTML = "";

  // 按“字母数字词 + 标点后缀”分词，避免英文单词被拆散
  const tokens = [];
  const isAlNum = (c) => /^[a-zA-Z0-9]+$/.test(c);
  const isPunct = (c) => /^[.,!?;:'"()\[\]{}<>+\-—…、，。！？；：“”‘’（）《》【】]+$/.test(c);
  let i = 0;
  while (i < text.length) {
    let word = text[i];
    if (isAlNum(text[i])) {
      i += 1;
      while (i < text.length && isAlNum(text[i])) {
        word += text[i];
        i += 1;
      }
    } else {
      i += 1;
    }
    while (i < text.length && isPunct(text[i])) {
      word += text[i];
      i += 1;
    }
    tokens.push(word);
  }

  const pages = [];
  let currentPage = "";
  for (const token of tokens) {
    el.innerHTML = currentPage + token;
    if (el.offsetHeight > maxHeight) {
      if (currentPage === "") {
        pages.push(token);
        currentPage = "";
      } else {
        pages.push(currentPage);
        currentPage = token;
      }
    } else {
      currentPage += token;
    }
  }
  if (currentPage !== "") pages.push(currentPage);

  el.style.height = originalHeight;
  el.innerHTML = "";
  return pages.length > 0 ? pages : [text];
}

function playPage() {
  clearInterval(dialogueTypingTimer);
  isTyping = true;
  syncDialogue();

  let i = 0;
  const currentText = textPages[currentPageIdx] || "";
  dialogueTypingTimer = setInterval(() => {
    if (i < currentText.length) {
      i += 1;
      const visiblePart = currentText.substring(0, i);
      const hiddenPart = currentText.substring(i);
      displayedText = `<span>${visiblePart}<span style="opacity: 0;">${hiddenPart}</span></span>`;
      renderDialogueText();
    } else {
      clearInterval(dialogueTypingTimer);
      isTyping = false;
      syncDialogue();
    }
  }, 30);
}

function syncOptions() {
  const container = document.getElementById("options-container");
  if (!container) return;
  const opts = currentLine()?.options;
  const active = showOptions();
  container.classList.toggle("active", active);
  container.innerHTML = opts
    ? opts
        .map(
          (opt) =>
            `<button class="option-button" data-action="select-option" data-next="${opt.nextId}">${esc(opt.text)}</button>`,
        )
        .join("")
    : "";
}

function syncDialogue() {
  const line = currentLine();
  const bubble = document.getElementById("dialogue-bubble");
  const nameTag = document.getElementById("name-tag");
  if (bubble) bubble.classList.toggle("thought-style", isThought());
  if (nameTag) nameTag.textContent = line?.name || "";
  renderDialogueText();

  const nextIndicator = document.getElementById("next-indicator");
  if (nextIndicator) {
    const show =
      !isTyping &&
      !showOptions() &&
      currentPageIdx === textPages.length - 1 &&
      !!line;
    nextIndicator.style.display = show ? "block" : "none";
    nextIndicator.style.color = isThought() ? "#718096" : "#ff9f43";
  }
  // 实时同步右上角图标按钮的可点状态（打字结束/分页切换时也要更新）
  const phoneBtn = document.getElementById("phone-btn");
  if (phoneBtn) phoneBtn.classList.toggle("story-locked", isStoryInProgress());
  syncOptions();
}

function startLine() {
  const line = currentLine();
  if (!line) return;
  clearInterval(dialogueTypingTimer);
  displayedText = "";
  const cleanText = (line.text || "").trim();
  textPages = splitTextDynamically(cleanText);
  currentPageIdx = 0;
  syncDialogue();
  playPage();
}

function handleDialogueClick() {
  if (store.state.isGameOver) return;
  store.tryPlayBGM();

  if (isTyping) {
    clearInterval(dialogueTypingTimer);
    displayedText = `<span>${textPages[currentPageIdx] || ""}</span>`;
    isTyping = false;
    syncDialogue();
    return;
  }

  if (currentPageIdx < textPages.length - 1) {
    currentPageIdx += 1;
    playPage();
    return;
  }

  const line = currentLine();
  if (line?.customAction === "badEnd") {
    store.setGameResult(
      "lose",
      "你没有成功劝阻妈妈，她点击了钓鱼链接，她的钱被转走了！",
    );
    return;
  }

  if (!showOptions() && line?.nextId !== undefined) {
    store.playClickAudio();
    store.nextLine(line.nextId);
  }
}

function selectOption(nextId) {
  store.playClickAudio();
  store.setGameTimeout(() => store.nextLine(nextId), 150);
}

// ==================================================================
// 3. 各区域更新函数
// ==================================================================
function updatePhonePage() {
  const wrapper = document.getElementById("wechat-system");
  if (!wrapper) return;
  const key = phoneRenderKey();
  if (key !== lastPhoneRenderKey) {
    lastPhoneRenderKey = key;
    wrapper.innerHTML =
      key === "hidden"
        ? ""
        : phonePageHtml(store.state.activePhonePage, store.state, settings);
    // 进入/切换含破绽的页面时重数 8 秒无操作引导；关闭手机时清掉引导
    if (key === "hidden") {
      g2L1Guide.clear();
      g2L3Guide.clear();
    } else {
      g2L1Guide.resetIdle();
      g2L3Guide.resetIdle();
    }
  }
}

function phoneRenderKey() {
  const s = store.state;
  if (!s.showPhoneSystem) return "hidden";
  const page = s.activePhonePage;
  if (page === "group-detail") return page + JSON.stringify(settings);
  if (page === "oa-profile" || page === "oa-about")
    return page + s.foundFlawsL1.join(",");
  if (["fake-profile", "fake-moments", "search", "real-profile"].includes(page))
    return page + s.foundFlawsL3.join(",");
  return page;
}

function updateSmsPopup() {
  const el = document.getElementById("sms-popup");
  if (!el) return;
  el.innerHTML = store.state.showSmsPopup
    ? smsPopupHtml(store.state.level2Solved, smsExpanded)
    : "";
}

function updateActionSheet() {
  const el = document.getElementById("action-sheet");
  if (!el) return;
  el.innerHTML = store.state.showActionSheet ? actionMenuHtml() : "";
}

function updateResultPopup() {
  const el = document.getElementById("result-popup");
  if (!el) return;
  el.innerHTML = showResultPopup && resultData ? resultPopupHtml(resultData) : "";
}

// ==================================================================
// 4. 全局同步
// ==================================================================
function syncUI() {
  const s = store.state;
  const showDialogue = !s.showPhoneSystem;

  const gc = document.getElementById("game-container");
  if (gc) gc.classList.toggle("shake-screen", s.isShaking);

  const characterCol = document.getElementById("character-col");
  if (characterCol) characterCol.style.display = showDialogue ? "" : "none";
  const dialogueCol = document.getElementById("dialogue-col");
  if (dialogueCol) dialogueCol.style.display = showDialogue ? "" : "none";
  const hintBtn = document.getElementById("hint-btn");
  if (hintBtn) hintBtn.style.display = s.showHintBtn ? "" : "none";
  const ws = document.getElementById("wechat-system");
  if (ws) ws.style.display = s.showPhoneSystem ? "" : "none";

  // 角色与背景
  const line = currentLine();
  const character = line?.emotion ? ASSETS.AVATARS[`mom_${line.emotion}`] : "";
  const background = line?.background
    ? ASSETS.BACKGROUNDS[line.background]
    : (ASSETS.BACKGROUNDS.default || "");
  const characterLayer = document.getElementById("character-layer");
  if (characterLayer) {
    characterLayer.innerHTML = characterHtml(background, character);
  }
  const phoneBtn = document.getElementById("phone-btn");
  if (phoneBtn) {
    phoneBtn.innerHTML = phoneIconHtml([2, 3, 4].includes(s.gameLevel));
    // 剧情进行中时图标置灰、不可点，走到暂停点（提示去点图标）时恢复正常
    phoneBtn.classList.toggle("story-locked", isStoryInProgress());
  }

  // 钓鱼表单重置（对应 PhishingForm 的 watch）
  if (s.resetPhishingForm) {
    const codeInput = document.getElementById("verification-code");
    if (codeInput) codeInput.value = "";
    s.resetPhishingForm = false;
  }

  updatePhonePage();
  updateSmsPopup();
  updateActionSheet();
  updateResultPopup();

  // 剧本行切换 → 重新开始打字
  if (s.currentLineId !== lastLineId) {
    lastLineId = s.currentLineId;
    startLine();
  }

  // 游戏结果变化 → 弹窗 + 解锁知识卡片
  if (s.gameResult !== lastGameResult) {
    lastGameResult = s.gameResult;
    if (s.gameResult === "win") {
      completeLevel(1);
      store.playSound("confetti"); // 通关礼炮声
      resultData = { type: "success" };
      showResultPopup = true;
    } else if (s.gameResult === "lose") {
      resultData = {
        type: "fail",
        title: "防骗失败",
        text:
          s.gameResultMessage || "很遗憾，没有劝阻成功，妈妈还是被骗了！",
      };
      showResultPopup = true;
    } else {
      showResultPopup = false;
      resultData = null;
    }
    updateResultPopup();
  }
}

// ==================================================================
// 5. 事件处理
// ==================================================================
function handleAvatarClick() {
  if (store.state.gameLevel >= 3) {
    store.navigatePhone("fake-profile");
  }
}

function handleWelfareSubmit() {
  if (store.state.level2Solved) return;
  const code = (document.getElementById("verification-code")?.value || "").trim();
  if (code === "882931") {
    store.setGameResult(
      "lose",
      "刚刚的验证码是修改妈妈的支付密码，她的钱被转走了！",
    );
  }
}

function expandSms() {
  smsExpanded = true;
  updateSmsPopup();
}

function openActionSheet() {
  if (store.state.gameLevel === 4) {
    store.state.showActionSheet = true;
    store.notify();
  }
}

function closeActionSheet() {
  if (store.state.showActionSheet) {
    store.state.showActionSheet = false;
    store.notify();
  }
}

function handleGroupToggle(key) {
  if (key in settings) {
    settings[key] = !settings[key];
    updatePhonePage();
  }
}

function handleResultAction(action) {
  showResultPopup = false;
  if (action === "replay") {
    if (store.state.gameResult === "win") {
      store.resetGame();
      window.location.reload();
    } else {
      store.goBackToOptions();
    }
  } else if (action === "home") {
    store.clearAllTimers();
    store.stopAllAudio();
    window.location.replace("index.html");
  } else if (action === "cards") {
    store.clearAllTimers();
    store.stopAllAudio();
    window.location.replace("cards.html?game=game2");
  }
}

// ---- 剧情触发后的回看模式：点已找到的破绽只弹聚光灯说明，不重复推剧情 ----
const REVIEW_L3_TEXT = {
  auntZhangProfile: "这才是真正的张大姐的头像和资料！",
  add: "真正的张大姐明明就是妈妈的好友，骗子竟然还要你添加到通讯录！",
  moments: "朋友圈只有广告，没有生活痕迹，一看就是假冒账号！",
  real: "这才是真正的张大姐！对比一下就露馅了。",
};

// ---- 聚光灯找茬控制器：把水怪关卡的「8 秒提示 + 确认框 + 回看」体验到所有关卡 ----
const G2_L1_FLAWS = {
  keys: ["typo", "subject", "history"],
  info: {
    typo: ["公众号名字是不是有问题？", "公众号名字中是管字，且无官方认证！"],
    subject: ["点开资料区，查查它的“主体类型”到底是啥？", "市图书馆公众号的认证主体绝对不可能是个人！"],
    history: ["往下拉，看看这个机构发过多少篇文章？", "公众号竟然只有一条发福利的推文，这不正常！"],
  },
  selector: (k) => `[data-action="l1"][data-type="${k}"]`,
  reviewText: (k) => DEBUNK_MESSAGES[k] || "这里有一个问题",
};
const G2_L3_FLAWS = {
  keys: ["auntZhangProfile", "add", "moments", "real"],
  info: {
    auntZhangProfile: ["这个头像和资料是真的张大姐吗？", REVIEW_L3_TEXT.auntZhangProfile],
    add: ["资料页最下方那颗大按钮写着什么？", REVIEW_L3_TEXT.add],
    moments: ["点开头像看看她的朋友圈？", REVIEW_L3_TEXT.moments],
    real: ["群聊右上角搜索一下张大姐？", REVIEW_L3_TEXT.real],
  },
  selector: (k) => `[data-action="l3"][data-type="${k}"]`,
  reviewText: (k) => REVIEW_L3_TEXT[k] || "这里有一个问题",
};

function makeG2Guide(level, def, keyList) {
  let guide = null;
  guide = GuideTip.createFlawGuide({
    isActive: () =>
      store.state.gameLevel === level &&
      store.state.showPhoneSystem &&
      !isTyping,
    isViewOnly: () => keyList.every((k) => getFound().includes(k)),
    getUnfound: () => {
      const found = getFound();
      return def.keys
        .filter((k) => !found.includes(k))
        .map((k) => ({
          key: k,
          hint: def.info[k][0],
          detail: def.info[k][1],
          el: document.querySelector(def.selector(k)),
        }))
        .filter((x) => x.el); // 只高亮当前页面里真实存在的破绽
    },
    isFound: (k) => getFound().includes(k),
    reviewText: def.reviewText,
    doReveal: (k) => {
      store.playSound("click");
      if (level === 1) store.triggerL1Debunk(k);
      else store.triggerL3Debunk(k);
      guide.resetIdle();
    },
  });
  function getFound() {
    return level === 1 ? store.state.foundFlawsL1 : store.state.foundFlawsL3;
  }
  return guide;
}
const G2_L1_KEYS = G2_L1_FLAWS.keys;
const G2_L3_KEYS = ["moments", "add", "real"];
const g2L1Guide = makeG2Guide(1, G2_L1_FLAWS, G2_L1_KEYS);
const g2L3Guide = makeG2Guide(3, G2_L3_FLAWS, G2_L3_KEYS);

// 第 2 关短信关键词：单个破绽，点前先弹「发现破绽」确认框
function handleSmsCatch(target) {
  const done = store.state.level2Solved;
  if (done) return;
  if (target && GuideTip.isActive && GuideTip.isActive()) return; // 确认框显示时不再重复
  const showConfirm = () => {
    GuideTip.show(target, {
      text: "发现破绽：这是在修改妈妈的支付密码！",
      mode: "confirm",
      pad: 12,
      onConfirm: () => store.catchSMSFlaw(),
    });
  };
  if (target) showConfirm();
  else store.catchSMSFlaw();
}

// 判断某个破绽是否处于「剧情已触发后的回看」状态，并弹出说明。
// 返回 true 表示已拦截（调用方应停止后续处理）。
function tryReviewFlaw(type, target, foundList, allFound, text) {
  if (!foundList.includes(type)) return false; // 还没找到 → 走正常找茬
  if (!allFound) return false; // 剧情未触发完 → 正常流程（一般不会点已找到的）
  if (typeof GuideTip !== "undefined" && target) {
    GuideTip.showReview(target, `发现破绽：${text || "这里有一个问题"}`);
  }
  return true;
}

function dispatchAction(action, target) {
  // 剧情还在推进时禁止点右上角图标进入微信（防止提前跳进微信剧透/跳过剧情）。
  // 只有走到“剧情暂停点”（提示去点右上角图标的节点）才放开。
  if (action === "toggle-phone" && isStoryInProgress()) return;

  // 对话打字中时禁止点开图片/推文/头像等手机内容，
  // 必须等这一句剧情走完（isTyping=false）才允许点击。
  const MEDIA_ACTIONS = ["nav", "l1", "l3", "handle-avatar"];
  if (isTyping && MEDIA_ACTIONS.includes(action)) return;

  switch (action) {
    case "dialogue-click":
      handleDialogueClick();
      break;
    case "select-option":
      selectOption(Number(target.dataset.next));
      break;
    case "toggle-phone":
      store.togglePhone();
      break;
    case "return-to-dialogue":
      store.returnToDialogue();
      break;
    case "nav":
      store.navigatePhone(target.dataset.page);
      break;
    case "handle-avatar":
      handleAvatarClick();
      break;
    case "l1": {
      const type = target.dataset.type;
      // 聚光灯接管：未找到→确认框；回看→说明框；返回 false 时走原找茬逻辑
      if (g2L1Guide.handleReveal(type, target)) break;
      store.triggerL1Debunk(type);
      break;
    }
    case "l3": {
      const type = target.dataset.type;
      if (g2L3Guide.handleReveal(type, target)) break;
      store.triggerL3Debunk(type);
      break;
    }
    case "welfare-submit":
      handleWelfareSubmit();
      break;
    case "sms-expand":
      expandSms();
      break;
    case "sms-catch":
      store.playSound("click");
      handleSmsCatch(target);
      break;
    case "open-action-sheet":
      openActionSheet();
      break;
    case "close-action-sheet":
      closeActionSheet();
      break;
    case "group-toggle":
      handleGroupToggle(target.dataset.key);
      break;
    case "result-action":
      handleResultAction(target.dataset.value);
      break;
    // report / noop：投诉流程已在原版移除，保留为空操作
    case "report":
    case "noop":
      break;
    // hint-click 由 HintButton 的拖拽 + 点击逻辑单独绑定，不在此处理
    case "hint-click":
      break;
    default:
      break;
  }
}

function bindDelegation() {
  app.addEventListener("click", (e) => {
    const start = e.target && e.target.closest ? e.target : null;
    if (!start) return;
    const target = start.closest("[data-action]");
    if (!target) return;
    dispatchAction(target.getAttribute("data-action"), target);
  });
}

// HintButton 已移除，保留函数签名以免调用点报错
function bindHintDrag() {}

// ==================================================================
// 从指定章节开始：game2 是对白大厅（逐句推进、无聊天记录列表），
// 因此前置环节直接视为已发生，跳到目标环节的起始台词。
// 第1章 id=0，第2章 id=11（startLevel2），第3章 id=15（startLevel3）
// ==================================================================
function startFromChapter(chapter) {
  store.resetGame();
  const startId = chapter === 2 ? 11 : chapter === 3 ? 15 : 0;
  store.nextLine(startId);
}

// ==================================================================
// 6. 启动
// ==================================================================
renderSkeleton();
store.subscribe(syncUI);
bindDelegation();
syncUI();

const fromHome = sessionStorage.getItem("fromHome");
if (!fromHome) {
  window.location.replace("index.html");
} else {
  sessionStorage.removeItem("fromHome");
  const startChapter = Number(sessionStorage.getItem("startChapter"));
  sessionStorage.removeItem("startChapter");
  if (startChapter >= 1 && startChapter <= 3) {
    startFromChapter(startChapter);
  } else {
    store.resetGame();
    store.tryPlayBGM();
  }
}
