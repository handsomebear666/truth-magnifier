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
let g2TapHintTimer = null; // 剧情打完字后等 8 秒才显示「点击屏幕继续」的计时器

// ---- 场景提示延迟机制：统一 8 秒未点到目标才提示（特殊场景另行指定） ----
const G2_HINT_DIALOGUE_MS = 8000; // 聊天界面也统一 8 秒，不再 5 秒
const G2_HINT_OTHER_MS = 8000;
const G2_HINT_WRONG_THRESHOLD = Infinity; // 取消「点错 5 次立即弹」
let g2PendingHint = null; // { key, target, text, opts, delayMs, wrongThreshold }
let g2HintTimer = null;
let g2WrongCount = 0;
// 第二章失败后点「重新选择」：短信「查看全文」提示这一次立即出现（不走 8 秒/5 次）；
// 玩家关掉它后恢复从 g2ShownHints 移除，后续仍按 8 秒/5 次规则。
let g2SmsExpandInstant = false;
let g2FakeSearchEggShown = false; // 搜索页第一个假冒张大姐彩蛋只播一次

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
  document.getElementById("phone-btn").innerHTML = phoneIconHtml(true);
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
      g2ScheduleTapHint(); // 打完字后 8 秒空闲才显示「点击屏幕继续」
    }
  }, 30);
}

// 取消「点击屏幕继续」提示和计时（玩家点了 / 切到选项 / 进入手机界面）
function g2CancelTapHint() {
  if (g2TapHintTimer) clearTimeout(g2TapHintTimer);
  g2TapHintTimer = null;
  const tapHint = document.getElementById("g2-tap-hint");
  if (tapHint) tapHint.classList.remove("show");
}
// 判断「点击屏幕继续」是否被场景提示挡住。
// 剧情仍在推进（当前行有 nextId）时，右上角群聊按钮是锁定的，本不该有普通场景提示；
// 若上一页残留了普通引导提示（如群成员搜索提示），关掉它让「点击屏幕继续」正常出现。
// 确认框（带确定按钮）必须保留，不能自动关。
function g2TapHintBlockedByScene() {
  if (typeof GuideTip === "undefined" || !GuideTip.isActive()) return false;
  const line = currentLine();
  if (line && line.nextId !== undefined) {
    const confirm = document.querySelector("#gtip-confirm");
    if (!confirm || confirm.style.display === "none") {
      GuideTip.hide();
      g2ResumeFlawGuides();
      return false;
    }
  }
  return true;
}

// 打完字后等 8 秒，玩家仍未推进剧情则显示提示
function g2ScheduleTapHint() {
  g2CancelTapHint();
  const s = store.state;
  // 有聚光场景提示（如「去群聊中帮妈妈把把关吧！」）时不显示「点击屏幕继续」，避免两个提示打架
  // 等待中的右上角图标场景提示（phone-*）也和「点击屏幕继续」互斥，避免两个提示同时出现
  const hasPendingPhoneHint =
    !!g2PendingHint && g2PendingHint.key.indexOf("phone-") === 0;
  const hasSceneHint = g2TapHintBlockedByScene() || hasPendingPhoneHint;
  if (s.isGameOver || s.showPhoneSystem || showOptions() || isTyping || hasSceneHint) return;
  g2TapHintTimer = setTimeout(() => {
    g2TapHintTimer = null;
    const tapHint = document.getElementById("g2-tap-hint");
    if (!tapHint) return;
    const s2 = store.state;
    const hasSceneHint2 =
      g2TapHintBlockedByScene() ||
      (!!g2PendingHint && g2PendingHint.key.indexOf("phone-") === 0);
    if (s2.isGameOver || s2.showPhoneSystem || showOptions() || isTyping || hasSceneHint2) return;
    tapHint.classList.add("show");
  }, 8000);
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
    // 右下角下三角小标保留：当前页打完字、等待点击推进时显示
    const showIndicator =
      !isTyping &&
      !showOptions() &&
      currentPageIdx === textPages.length - 1 &&
      !!line;
    nextIndicator.style.display = showIndicator ? "block" : "none";
    nextIndicator.style.color = isThought() ? "#718096" : "#ff9f43";
  }
  // 「点击屏幕继续」提示由打完字后的 8 秒计时器控制显示；
  // 这里只在打字中 / 有选项 / 手机系统界面等不该显示的场景收起它。
  const tapHint = document.getElementById("g2-tap-hint");
  const sceneHintActive = g2TapHintBlockedByScene();
  if (tapHint && (isTyping || showOptions() || store.state.showPhoneSystem || !line || sceneHintActive)) {
    tapHint.classList.remove("show");
    g2CancelTapHint();
  } else if (
    tapHint && !isTyping && line && !showOptions() &&
    !store.state.showPhoneSystem && !sceneHintActive && !g2TapHintTimer
  ) {
    // 对话等待推进但计时器意外丢失（如确认框关闭/页面切换打断）时补启动，
    // 保证每句话打完字后 8 秒都会出现「点击屏幕继续」。
    g2ScheduleTapHint();
  }
  // 实时同步右上角图标按钮的可点状态（打字结束/分页切换时也要更新）
  const phoneBtn = document.getElementById("phone-btn");
  if (phoneBtn)   phoneBtn.classList.toggle("story-locked", isStoryInProgress());
  syncOptions();
  // 打字完成/翻页后剧情提示可出现；此时 syncUI 未必重跑
  if (typeof g2SyncSceneHints === "function") g2SyncSceneHints();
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
  g2CancelTapHint(); // 玩家点了屏幕：取消 8 秒提示计时并收起「点击屏幕继续」
  store.tryPlayBGM();

  if (isTyping) {
    clearInterval(dialogueTypingTimer);
    displayedText = `<span>${textPages[currentPageIdx] || ""}</span>`;
    isTyping = false;
    syncDialogue();
    g2ScheduleTapHint(); // 玩家提前点完打字：同样从这一刻起等 8 秒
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
  // 短信横幅的两步提示：先看全文，再点「重置支付密码」
  if (!store.state.showSmsPopup || store.state.level2Solved) return;
  if (!smsExpanded) {
    const target = el.querySelector(".sms-expand-btn");
    g2SceneHintDeferred("sms-expand", target, "看看短信的全部内容吧。", {
      delayMs: G2_HINT_OTHER_MS, // 手机系统界面：8 秒空闲 / 5 次错点
      onTargetClick: expandSms,
    });
  } else {
    const target = el.querySelector(".sms-clickable");
    g2SceneHintDeferred("sms-keyword", target, "短信里说的是要重置支付密码，看看这是怎么回事？", {
      delayMs: G2_HINT_OTHER_MS,
      onTargetClick: () => {
        dispatchAction("sms-catch", target);
        g2ResumeFlawGuides();
      },
    });
  }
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
    // 第一章也用和第二章一样的闪烁光晕样式（pulse-highlight），不再上下跳动
    phoneBtn.innerHTML = phoneIconHtml(true);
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

  // 按当前剧情/页面推进聚光灯引导（放在所有 DOM 更新之后）
  g2SyncSceneHints();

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
  g2ResumeFlawGuides();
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
  store.playSound("click"); // 成功/失败界面按钮点击音效（withPress 延迟后这里播一次）
  showResultPopup = false;
  if (action === "replay") {
    if (store.state.gameResult === "win") {
      store.resetGame();
      window.location.reload();
    } else {
      // 第二章防骗失败后重选：短信「查看全文」提示这次立即出现（只这一次）；
      // 关掉它后仍走正常 8 秒/5 次规则。
      g2ShownHints.delete("sms-expand");
      g2SmsExpandInstant = true;
      store.goBackToOptions();
    }
  } else if (action === "home") {
    store.clearAllTimers();
    store.stopAllAudio();
    AppBack.navigate("index.html");
  } else if (action === "cards") {
    store.clearAllTimers();
    store.stopAllAudio();
    AppBack.navigate("cards.html?game=game2");
  }
}

// 游戏主界面的返回：回到对应关卡详情页
function goDetail() {
  store.clearAllTimers();
  store.stopAllAudio();
  AppBack.navigate("level.html?game=game2");
}

// ---- 剧情触发后的回看模式：点已找到的破绽只弹聚光灯说明，不重复推剧情 ----
const REVIEW_L3_TEXT = {
  auntZhangProfile: "这才是真正的张大姐的头像和资料！",
  add: "真正的张大姐明明就是妈妈的好友，伪装成张大姐的骗子才不是妈妈的好友！",
  moments: "朋友圈只有广告，没有生活痕迹，很可疑！",
  real: "这才是真正的张大姐！对比一下就露馅了。",
};

// ---- 聚光灯找茬控制器：把水怪关卡的「8 秒提示 + 确认框 + 回看」体验到所有关卡 ----
const G2_L1_FLAWS = {
  keys: ["typo", "subject", "history"],
  info: {
    typo: ["公众号名字是不是有错别字？", "公众号名字中是管字，且无官方认证！"],
    subject: ["点开资料区，查查它的“主体类型”到底是啥？", "市图书馆公众号的认证主体绝对不可能是个人！"],
    history: ["看看这个机构发过多少篇文章？", "公众号竟然只有一条发福利的推文，这不正常！"],
  },
  selector: (k) => `[data-action="l1"][data-type="${k}"]`,
  reviewText: (k) => DEBUNK_MESSAGES[k] || "这里有一个问题",
};
const G2_L3_FLAWS = {
  keys: ["auntZhangProfile", "add", "moments"],
  info: {
    auntZhangProfile: ["这个头像和资料是真的张大姐吗？", REVIEW_L3_TEXT.auntZhangProfile],
    add: ["真正的张大姐已经是妈妈的好友了！", REVIEW_L3_TEXT.add],
    moments: ["看看张大姐发的这条朋友圈内容。", REVIEW_L3_TEXT.moments],
    real: ["这才是真正的张大姐！", REVIEW_L3_TEXT.real],
  },
  selector: (k) => `[data-action="l3"][data-type="${k}"]`,
  reviewText: (k) => REVIEW_L3_TEXT[k] || "这里有一个问题",
};

function makeG2Guide(level, def, keyList) {
  let guide = null;
  guide = GuideTip.createFlawGuide({
    isActive: () =>
      (level === 1
        ? store.state.gameLevel >= 1 // 公众号破绽在后续关卡可回看（红框已框出）
        : store.state.gameLevel >= level) &&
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
      if (level === 1) {
        store.triggerL1Debunk(k);
        if (k === "subject") g2ScheduleOaAboutBackHint();
      } else {
        store.triggerL3Debunk(k);
        if (k === "moments") g2ScheduleMomentsBackHint();
        if (k === "add" || k === "moments") g2ScheduleProfileBackHint();
      }
      guide.resetIdle();
    },
  });
  function getFound() {
    return level === 1 ? store.state.foundFlawsL1 : store.state.foundFlawsL3;
  }
  return guide;
}
const G2_L1_KEYS = G2_L1_FLAWS.keys;
const G2_L3_KEYS = ["moments", "add"];
const g2L1Guide = makeG2Guide(1, G2_L1_FLAWS, G2_L1_KEYS);
const g2L3Guide = makeG2Guide(3, G2_L3_FLAWS, G2_L3_KEYS);

// ==================================================================
// 分场景「聚光灯提示」：按需求文档在每个需要点击的位置高亮并给出文案。
// 每个场景只提示一次；点高亮区会执行原本的点击动作（剧情对话除外，
// 对话提示点屏幕任意位置都能推进）。
// ==================================================================
const g2ShownHints = new Set();

function g2PauseFlawGuides() {
  if (g2L1Guide) g2L1Guide.clear();
  if (g2L3Guide) g2L3Guide.clear();
}
function g2ResumeFlawGuides() {
  if (g2L1Guide) g2L1Guide.resetIdle();
  if (g2L3Guide) g2L3Guide.resetIdle();
}

// 清除等待中的引导（点中目标 / 场景切换时）
function g2ClearPendingHint() {
  g2PendingHint = null;
  g2WrongCount = 0;
  if (g2HintTimer) clearTimeout(g2HintTimer);
  g2HintTimer = null;
}

// 按 key 重新查询目标（等待期间 DOM 可能重建，旧引用失效）
function g2FindHintTarget(key) {
  if (key.indexOf("phone-") === 0) {
    return document.querySelector("#phone-btn .phone-btn:not(.story-locked)") ||
      document.querySelector("#phone-btn .phone-btn");
  }
  if (key === "sms-expand") return document.querySelector(".sms-expand-btn");
  if (key === "sms-keyword") return document.querySelector(".sms-clickable");
  const selectors = {
    "chat-oa-card": ".fake-oa-card",
    "chat-avatar": '.message-item img.avatar[data-action="handle-avatar"]',
    "oa-share": ".oa-share-row",
    "oa-about-back": ".oa-grey-head",
    "fake-moments": '.profile-row-card[data-page="fake-moments"]',
    "moments-back": ".page-fake-moments .wechat-header-left",
    "profile-back": ".page-profile-fake .wechat-header-left",
    "chat-group-dots": '.wechat-header-right[data-page="group-detail"]',
    "group-search": ".header-right[data-page='search']",
    "real-zhang": '.search-result-item[data-type="real"]',
  };
  const sel = selectors[key];
  return sel ? document.querySelector(sel) : null;
}

// 真正显示等待中的引导
function g2FlushPendingHint() {
  const h = g2PendingHint;
  if (!h) return;
  g2PendingHint = null;
  let target = h.target;
  if (!target || !document.contains(target)) target = g2FindHintTarget(h.key);
  if (!target) return;
  if (g2SceneHint(h.key, target, h.text, h.opts)) g2ShownHints.add(h.key);
}

// 重置空闲计时：打字中/剧情未到暂停点时每 delayMs 复查，等真正空闲后才弹
function g2ResetHintTimer() {
  if (g2HintTimer) clearTimeout(g2HintTimer);
  g2HintTimer = null;
  if (!g2PendingHint) return;
  const delay = g2PendingHint.delayMs || G2_HINT_DIALOGUE_MS;
  function check() {
    if (!g2PendingHint) { g2HintTimer = null; return; }
    const s = store.state;
    // 对话界面：打字中/分页未完/有选项/还有下一句 → 剧情未到暂停点，重新数
    if (!s.showPhoneSystem && (isTyping || currentPageIdx < textPages.length - 1 || showOptions() || isStoryInProgress())) {
      g2HintTimer = setTimeout(check, delay);
      return;
    }
    // 手机系统内：短信弹窗还没展开到对应步骤时不算空闲（目标由 g2FindHintTarget 重查）
    if (s.showPhoneSystem && !document.contains(g2PendingHint.target) && !g2FindHintTarget(g2PendingHint.key)) {
      g2HintTimer = setTimeout(check, delay);
      return;
    }
    g2HintTimer = null;
    g2FlushPendingHint();
  }
  g2HintTimer = setTimeout(check, delay);
}

// 登记等待中的引导；不秒出，等 delayMs 空闲或 5 次错点
function g2SceneHintDeferred(key, target, text, opts = {}) {
  if (!target || g2ShownHints.has(key)) return;
  if (g2PendingHint && g2PendingHint.key === key) return;
  // 场景切换了：清掉旧的等待，换新的
  if (g2PendingHint && g2PendingHint.key !== key) g2ClearPendingHint();
  // 注意：不要在这里包装 onTargetClick。g2FlushPendingHint 显示时已经把
  // g2PendingHint 清空，点中目标不需要再清；而且 g2SceneHint 的默认行为是
  // target.click()，包装成一个只清 pending 的空回调会让「点高亮区执行原点击」
  // 失效（表现为点提示里的公众号名片只关提示、不进公众号，要再点一次卡片才行）。
  g2PendingHint = {
    key,
    target,
    text,
    opts,
    delayMs: opts.delayMs ?? G2_HINT_OTHER_MS,
    wrongThreshold: opts.wrongThreshold ?? G2_HINT_WRONG_THRESHOLD,
  };
  g2WrongCount = 0;
  // 第二章失败重选后的那一次短信提示：立即显示，不等 8 秒/5 次错点
  if (key === "sms-expand" && g2SmsExpandInstant) {
    g2SmsExpandInstant = false;
    g2FlushPendingHint();
    return;
  }
  g2ResetHintTimer();
}

// 新规则：点错不立即弹、也不重置 8 秒计时；只有 8 秒内没点到目标才提示
function g2OnWrongClick() {
  // 保留空函数以兼容调用点（特殊场景的立即提示走各自的 flush 逻辑）
}

// 替换当前手机页面（不压栈）：用于从公众号简介页回主页，避免返回键在两页之间来回循环
function g2ReplacePhonePage(page) {
  const s = store.state;
  if (s.phonePageStack.length && s.phonePageStack[s.phonePageStack.length - 1] === page) {
    s.phonePageStack.pop();
  }
  s.previousPhonePage = s.phonePageStack.length
    ? s.phonePageStack[s.phonePageStack.length - 1]
    : null;
  s.activePhonePage = page;
  store.notify();
}

// 玩家在公众号资料页找到「主体类型=个人」破绽后，才登记「回到公众号页面」提示。
// 不能再进页面就登记，否则会和「主体类型」找茬提示抢同一个 pending，把后者吞掉。
function g2ScheduleOaAboutBackHint() {
  const target = document.querySelector(".oa-grey-head");
  if (!target) return;
  g2SceneHintDeferred("oa-about-back", target, "点击回到公众号页面。", {
    delayMs: G2_HINT_OTHER_MS,
    onTargetClick: () => g2ReplacePhonePage("oa-profile"),
  });
}

// 玩家找到朋友圈那条钓鱼动态破绽后，才登记「返回键」提示（进页面时先提示朋友圈内容本身）
function g2ScheduleMomentsBackHint() {
  const target = document.querySelector(".page-fake-moments .wechat-header-left");
  if (!target) return;
  // 玩家可能找到破绽后先返回个人页、又再次进入朋友圈：
  // 此时返回键提示仍应出现，所以允许它重复登记显示。
  g2ShownHints.delete("moments-back");
  const text = store.state.foundFlawsL3.includes("add")
    ? "返回群聊界面，看看群聊成员吧。"
    : "返回张大姐个人详情页看看。";
  g2SceneHintDeferred("moments-back", target, text, {
    delayMs: G2_HINT_OTHER_MS,
  });
}

// 找完张大姐个人页的证据（添加到通讯录 add + 朋友圈 moments）后，
// 提示左上角返回键回群聊、去群成员页查有几个张大姐。
function g2ScheduleProfileBackHint() {
  const found = store.state.foundFlawsL3;
  if (!found.includes("add") || !found.includes("moments")) return;
  const target = document.querySelector(".page-profile-fake .wechat-header-left");
  if (!target) return;
  g2ShownHints.delete("profile-back"); // 允许返回个人页后再次进入时重复提示
  g2SceneHintDeferred("profile-back", target, "返回群聊页面，去群成员页面找找到底有几个张大姐吧！", {
    delayMs: G2_HINT_OTHER_MS,
  });
}

function g2SceneHint(key, target, text, opts = {}) {
  if (!target || g2ShownHints.has(key)) return false;
  g2ShownHints.add(key);
  g2PauseFlawGuides();
  GuideTip.show(target, {
    text,
    mode: opts.mode || "clickTarget",
    pad: opts.pad ?? 6,
    shape: opts.shape,
    noScroll: opts.noScroll,
    panelCenter: opts.panelCenter,
    freezeTarget: opts.freezeTarget, // 目标带循环动画（群聊按钮浮动）时固定提示层
    onTargetClick:
      opts.onTargetClick ||
      (() => {
        target.click();
        g2ResumeFlawGuides();
      }),
    // 短信「查看全文」关掉后允许再次出现，但恢复走 8 秒/5 次规则；
    // 其余场景提示仍是一次性的。
    onClose: () => {
      g2ResumeFlawGuides();
      if (key === "sms-expand") g2ShownHints.delete(key);
    },
    confirmText: opts.confirmText,
  });
  return true;
}

// 剧情对话用的圆形高亮：跟随对话框中心定位，点屏幕任意处都会推进
function g2DialogueCircleTarget() {
  let el = document.getElementById("g2-dialogue-circle-target");
  if (!el) {
    el = document.createElement("div");
    el.id = "g2-dialogue-circle-target";
    el.style.cssText =
      "position:fixed;width:126px;height:126px;border-radius:50%;pointer-events:none;z-index:1;";
    document.body.appendChild(el);
  }
  const bubble = document.getElementById("dialogue-bubble");
  const r = bubble && bubble.getBoundingClientRect();
  el.style.left = `${r ? r.left + r.width / 2 - 63 : window.innerWidth / 2 - 63}px`;
  el.style.top = `${r ? r.top + r.height / 2 - 63 : window.innerHeight / 2 - 63}px`;
  return el;
}

function g2SyncSceneHints() {
  if (typeof GuideTip === "undefined" || GuideTip.isActive()) return;
  if (store.state.isGameOver || showResultPopup) return;
  const s = store.state;

  if (!s.showPhoneSystem) {
    // 剧情等待点击推进的提示已改由 syncDialogue() 里的「点击屏幕继续」手指层负责，
    // 不再用 GuideTip 圆形聚光 + 大框，这里直接跳到下一步。
    // 右上角群聊图标：三处剧情暂停点
    const phoneTarget = document.querySelector("#phone-btn .phone-btn:not(.story-locked)");
    const phoneText =
      s.currentLineId === 6
        ? "去群聊中帮妈妈把把关吧！"
        : s.currentLineId === 11
          ? "去看看妈妈输入验证码的网页吧。"
          : s.currentLineId === 15
            ? "进入群聊，找到骗子假冒张大姐的证据。"
            : "";
    if (phoneTarget && phoneText) {
      g2SceneHintDeferred(`phone-${s.currentLineId}`, phoneTarget, phoneText, {
        delayMs: G2_HINT_DIALOGUE_MS, // 对话界面：8 秒未点到目标
        pad: 4,
        panelCenter: true, // 提示框水平居中，避免跟着右上角按钮右对齐后跑到左侧显得不对应
        freezeTarget: true, // 群聊按钮有上下浮动动画：提示层固定在基准位置，不随按钮跳动
        onTargetClick: () => {
          g2ClearPendingHint();
          store.togglePhone();
          g2ResumeFlawGuides();
        },
      });
    }
    return;
  }

  // 手机界面：按当前页面高亮下一步要点的元素
  const page = s.activePhonePage;
  let key = "";
  let selector = "";
  let text = "";
  let onTargetClick = null;
  if (page === "chat" && s.gameLevel === 1) {
    key = "chat-oa-card";
    selector = ".fake-oa-card";
    text = "去张大姐分享的公众号里看看。";
  } else if (page === "chat" && s.gameLevel >= 3) {
    // 已点完张大姐个人页的破绽（添加到通讯录）后返回群聊，不再提示去个人页；
    // 改为提示右上角「...」进群成员页（这个分支命中后就不会走后面的 page==="chat" 分支）
    if (!s.foundFlawsL3.includes("add")) {
      key = "chat-avatar";
      selector = '.message-item img.avatar[data-action="handle-avatar"]';
      text = "去看看张大姐的个人详情页。";
    } else {
      key = "chat-group-dots";
      selector = '.wechat-header-right[data-page="group-detail"]';
      text = "去群成员界面进行群成员搜索吧。";
    }
  } else if (page === "oa-profile") {
    key = "oa-share";
    selector = ".oa-share-row";
    text = "点击看看这个公众号的主体类型到底是什么。";
  } else if (page === "fake-profile") {
    // 找完个人页两处证据后提示返回群聊去群成员页（含再次进入）
    g2ScheduleProfileBackHint();
    // 已找到朋友圈破绽后，不再提示「去看看朋友圈」（入口此时已标红框）
    if (!s.foundFlawsL3.includes("moments")) {
      key = "fake-moments";
      selector = '.profile-row-card[data-page="fake-moments"]';
      text = "去看看张大姐的朋友圈。";
    }
  } else if (page === "fake-moments") {
    // 进朋友圈先让找茬引导提示「这条朋友圈内容」本身；
    // 已找到 moments 破绽后（含再次进入），仍要提示返回键，不能什么都不提示。
    if (s.foundFlawsL3.includes("moments")) g2ScheduleMomentsBackHint();
  } else if (page === "chat") {
    key = "chat-group-dots";
    selector = '.wechat-header-right[data-page="group-detail"]';
    text = "去群成员界面进行群成员搜索吧。";
  } else if (page === "group-detail") {
    key = "group-search";
    selector = ".header-right[data-page='search']";
    text = "搜索一下群里有几个张大姐。";
  } else if (page === "search") {
    key = "real-zhang";
    selector = '.search-result-item[data-type="real"]';
    text = "这才是真正的张大姐！";
    onTargetClick = () => handleRealFlaw(document.querySelector(selector));
  }
  const target = selector ? document.querySelector(selector) : null;
  if (key && target) {
    g2SceneHintDeferred(key, target, text, {
      delayMs: G2_HINT_OTHER_MS, // 手机系统界面：8 秒空闲 / 5 次错点
      onTargetClick: onTargetClick
        ? () => { g2ClearPendingHint(); onTargetClick(); }
        : undefined,
    });
  }
}

// 真正的张大姐：先在搜索结果提示，点开资料页后再在该界面弹确认框
function handleRealFlaw(target) {
  if (!target) return;
  g2PauseFlawGuides();
  store.navigatePhone("real-profile");
  requestAnimationFrame(() => {
    const area = document.querySelector(".real-profile-flaw-area") || target;
    const reason = "这才是真正的张大姐！";
    // 对话框放到「音视频通话」下方的空白区，不盖住头像/朋友圈文字
    const videoBtn = document.querySelector(".page-profile-real .action-card .action-btn:last-child");
    const panelTopOverride = videoBtn
      ? videoBtn.getBoundingClientRect().bottom + 12
      : undefined;
    if (store.state.foundFlawsL3.includes("real")) {
      GuideTip.showReview(area, `发现破绽：${reason}`, g2ResumeFlawGuides, { panelTopOverride });
      return;
    }
    GuideTip.show(area, {
      text: `发现破绽：${reason}`,
      mode: "confirm",
      pad: 6,
      panelTopOverride,
      onConfirm: () => {
        store.triggerL3Debunk("real");
        g2ResumeFlawGuides();
      },
    });
  });
}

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
  // 延迟引导：点中目标取消等待；点错累计 5 次立即弹（每次点击都重置空闲计时）
  if (g2PendingHint && !store.state.isGameOver) {
    const pt = g2PendingHint.target;
    if (pt && (pt === target || (pt.contains && pt.contains(target)))) {
      g2ClearPendingHint();
    } else if (!pt || !document.contains(pt)) {
      // 场景已变化，旧 pending 作废，由后续 sync 重新登记
      g2ClearPendingHint();
    } else {
      g2OnWrongClick();
    }
  }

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
      withPress(target, () => selectOption(Number(target.dataset.next)));
      break;
    case "toggle-phone":
      store.togglePhone();
      break;
    case "return-to-dialogue":
      store.returnToDialogue();
      break;
    case "nav": {
      const page = target.dataset.page;
      // 从公众号简介页点头部回主页：替换当前页，不压栈，避免返回键又回到简介页
      if (store.state.activePhonePage === "oa-about" && page === "oa-profile") {
        g2ReplacePhonePage(page);
      } else {
        store.navigatePhone(page);
      }
      break;
    }
    case "handle-avatar":
      handleAvatarClick();
      break;
    case "l1": {
      const type = target.dataset.type;
      // 聚光灯接管：未找到→确认框；回看→说明框；返回 false 时走原找茬逻辑
      if (g2L1Guide.handleReveal(type, target)) break;
      store.triggerL1Debunk(type);
      if (type === "subject") g2ScheduleOaAboutBackHint();
      break;
    }
    case "l3": {
      const type = target.dataset.type;
      // 「真正的张大姐」走专属流程：点搜索结果 → 进资料页 → 在资料页弹确认框
      if (type === "real") {
        handleRealFlaw(target);
        break;
      }
      if (g2L3Guide.handleReveal(type, target)) break;
      store.triggerL3Debunk(type);
      if (type === "moments") g2ScheduleMomentsBackHint();
      if (type === "add" || type === "moments") g2ScheduleProfileBackHint();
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
    case "back-page":
      g2ClearPendingHint(); // 页面返回：旧页面的等待提示作废
      store.returnToPrevious();
      g2ResumeFlawGuides();
      break;
    case "result-action":
      withPress(target, () => handleResultAction(target.dataset.value));
      break;
    case "report":
      break;
    case "noop": {
      // 彩蛋：搜索结果里第一个「昵称：张大姐」是假冒的，点它弹「发现破绽」确认框
      // （带首次发现的礼花特效，但不算必经破绽，不影响关卡进度）
      if (
        target.classList &&
        target.classList.contains("search-result-item") &&
        !g2FakeSearchEggShown &&
        !(typeof GuideTip !== "undefined" && GuideTip.isActive())
      ) {
        g2FakeSearchEggShown = true;
        GuideTip.show(target, {
          text: "发现破绽：这是假冒的张大姐！",
          mode: "confirm",
          pad: 6,
          onConfirm: () => {},
        });
      }
      break;
    }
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
  // 选章节跳过的第一章公众号破绽视为全部已找到：红框已框出、点击可回看聚光确认框
  if (chapter >= 2) {
    store.state.foundFlawsL1 = G2_L1_FLAWS.keys.slice();
  }
  const startId = chapter === 2 ? 11 : chapter === 3 ? 15 : 0;
  store.nextLine(startId);
  // 选章节跳过的目标行本身就是「点右上角图标」的剧情暂停点（如 id=11/15），
  // 直接把这句显示完并解锁按钮，避免按钮先灰一秒才变绿。
  if (chapter >= 2 && dialogueTypingTimer) {
    clearInterval(dialogueTypingTimer);
    dialogueTypingTimer = null;
    displayedText = `<span>${textPages[currentPageIdx] || ""}</span>`;
    isTyping = false;
    currentPageIdx = textPages.length - 1;
    renderDialogueText();
    syncDialogue();
  }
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
  AppBack.navigate("index.html");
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

// 手机物理返回键：提示 → 结算 → 操作面板 → 短信 → 微信子页面 → 退出游戏主界面
AppBack.install(() => {
  if (typeof GuideTip !== "undefined" && GuideTip.isActive()) {
    GuideTip.hide();
    g2ResumeFlawGuides();
    return true;
  }
  if (showResultPopup) {
    showResultPopup = false;
    resultData = null;
    updateResultPopup();
    return true;
  }
  if (store.state.showActionSheet) {
    closeActionSheet();
    return true;
  }
  if (store.state.showSmsPopup) {
    store.state.showSmsPopup = false;
    store.notify();
    return true;
  }
  if (store.state.showPhoneSystem) {
    g2ClearPendingHint(); // 手机物理返回：旧页面的等待提示作废
    store.returnToPrevious();
    g2ResumeFlawGuides();
    return true;
  }
  // 游戏主界面：由 AppBack 用 replace 离开，历史栈不会残留旧游戏页
  return "level.html?game=game2";
});
