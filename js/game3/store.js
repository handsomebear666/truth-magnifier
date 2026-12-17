// game3 游戏状态仓库（音频 / 定时器 / 消息引擎 / 剧本播放 / 覆盖层与答题状态）
// 依赖 js/game3/assets.js、js/game3/story.js（先于本文件加载）

// ----- 音频引擎（单次音效）-----
// 项目里的 MP3 帧头与实际帧长不一致，HTMLAudioElement 无法解码
// （报 MEDIA_ELEMENT_ERROR: Format error），但 Web Audio 的 decodeAudioData
// 可以正常解码，因此优先使用 Web Audio 播放，并保留 <audio> 元素兜底。
const AUDIO_URLS = {
  bgm: ASSETS.AUDIO.bgm,
  message: ASSETS.AUDIO.message,
  click: ASSETS.AUDIO.click,
  confetti: ASSETS.AUDIO.confetti,
};

const audioEngine = {
  ctx: null, // AudioContext（首次播放时创建）
  buffers: {}, // 已解码的 AudioBuffer 缓存
  elements: {}, // 兜底 <audio> 元素缓存
  bgmSource: null, // 正在循环播放的 BGM BufferSource
  bgmWanted: false, // BGM 是否应该播放（用于手势恢复）
  resumeHandler: null, // 首次用户交互时恢复 BGM 的监听

  getContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    return this.ctx;
  },

  // 加载音频字节（fetch 优先，失败或不可用时用 XHR 兜底，兼容旧内核与 file:// 场景）
  loadArrayBuffer(url) {
    const viaXhr = () =>
      new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("GET", url, true);
        xhr.responseType = "arraybuffer";
        xhr.onload = () => {
          if (xhr.status === 200 || xhr.status === 0) {
            resolve(xhr.response);
          } else {
            reject(new Error(`音频加载失败: ${xhr.status}`));
          }
        };
        xhr.onerror = () => reject(new Error("音频加载失败"));
        xhr.send();
      });

    if (window.fetch) {
      return fetch(url)
        .then((resp) => {
          if (!resp.ok) throw new Error(`音频加载失败: ${resp.status}`);
          return resp.arrayBuffer();
        })
        .catch(() => viaXhr());
    }
    return viaXhr();
  },

  async decode(type) {
    if (this.buffers[type]) return this.buffers[type];
    const ctx = this.getContext();
    if (!ctx) throw new Error("Web Audio 不可用");
    const bytes = await this.loadArrayBuffer(AUDIO_URLS[type]);
    const decoded = await ctx.decodeAudioData(bytes);
    this.buffers[type] = decoded;
    return decoded;
  },

  // 兜底播放：<audio> 元素（兼容不支持 Web Audio 的环境）
  fallback(type, volume = 1, loop = false) {
    if (!this.elements[type]) {
      this.elements[type] = new Audio(AUDIO_URLS[type]);
    }
    const el = this.elements[type];
    el.loop = loop;
    el.volume = volume;
    el.currentTime = 0;
    el.play().catch(() => {});
  },

  async play(type, volume = 1) {
    try {
      const ctx = this.getContext();
      if (!ctx) throw new Error("Web Audio 不可用");
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }
      const buffer = await this.decode(type);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(0);
    } catch (err) {
      this.fallback(type, volume);
    }
  },

  isBgmPlaying() {
    if (this.bgmSource) return true;
    const fb = this.elements.bgm;
    return !!(fb && !fb.paused && !fb.ended);
  },

  // 自动播放被拦截时，首次点击/按键后恢复 BGM
  ensureResumeOnGesture() {
    if (this.resumeHandler) return;
    const cleanup = () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
      this.resumeHandler = null;
    };
    const onGesture = () => {
      if (!this.bgmWanted || this.isBgmPlaying()) {
        cleanup();
        return;
      }
      const ctx = this.getContext();
      if (ctx && ctx.state === "suspended") {
        // 必须在用户手势里恢复；resume() 的 Promise 此时才会兑现
        ctx
          .resume()
          .then(() => {
            if (this.bgmWanted && !this.isBgmPlaying()) this.startBgm();
            cleanup();
          })
          .catch(() => {});
      } else {
        this.startBgm();
        cleanup();
      }
    };
    this.resumeHandler = onGesture;
    window.addEventListener("pointerdown", onGesture);
    window.addEventListener("keydown", onGesture);
  },

  async startBgm(volume = 0.28) {
    this.bgmWanted = true;
    if (this.isBgmPlaying()) return;
    try {
      const ctx = this.getContext();
      if (!ctx) throw new Error("Web Audio 不可用");
      if (ctx.state === "suspended") {
        // 不 await：无用户手势时 resume() 可能一直挂起，改由首次交互回调里恢复
        ctx.resume().catch(() => {});
      }
      if (ctx.state !== "running") {
        this.ensureResumeOnGesture();
        return;
      }
      const buffer = await this.decode("bgm");
      if (!this.bgmWanted) return;
      this.stopBgm();
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(0);
      this.bgmSource = src;
    } catch (err) {
      if (this.bgmWanted) this.fallback("bgm", volume, true);
    }
  },

  stopBgm() {
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
      } catch (e) {
        /* 已停止则忽略 */
      }
      try {
        this.bgmSource.disconnect();
      } catch (e) {
        /* 已断开则忽略 */
      }
      this.bgmSource = null;
    }
    const fb = this.elements.bgm;
    if (fb) {
      fb.pause();
      fb.currentTime = 0;
    }
  },

  stopAll() {
    this.stopBgm();
    this.bgmWanted = false;
    if (this.resumeHandler) {
      window.removeEventListener("pointerdown", this.resumeHandler);
      window.removeEventListener("keydown", this.resumeHandler);
      this.resumeHandler = null;
    }
    Object.values(this.elements).forEach((el) => {
      el.pause();
      el.currentTime = 0;
    });
  },
};

// 名字与头像的自动映射表（幸福银发大学群角色）
const senderAvatarMap = {
  我: ASSETS.AVATARS.me,
  刘姨: ASSETS.AVATARS.aunt,
  老周: ASSETS.AVATARS.uncle,
  梅姨: ASSETS.AVATARS.aunt_zhang,
};

function defaultTaskBar() {
  return { show: false, title: "", items: [] };
}

// 开场分支选项抽屉：{ show, title, options:[{label,value}] }
function defaultChoice() {
  return { show: false, title: "", options: [] };
}

function defaultQuiz() {
  return {
    show: false,
    id: "",
    title: "",
    options: [],
    correct: "",
    hint: "", // 提示按钮专用引导文案（区别于答错反馈 wrongHint）
    wrongHint: "",
    explain: "",
    feedback: "", // 答错时的即时反馈文字
    wrong: false,
    done: false, // 答对后停留在面板上展示科普，等玩家点“继续”
    fail: null, // 答错弹失败窗时用的 { title, text }，按选项值索引
  };
}

// 多选核查题：逐项点击即时反馈，选对打✅、选错标红✗
function defaultMultiQuiz() {
  return {
    show: false,
    title: "",
    image: "",
    options: [], // [{ label, value, correct, selected, right }]
    done: false, // 4 个正确项全部选中
  };
}

// 图片热区点击：点中红框后高亮并触发后续剧情
function defaultHotspot() {
  return { active: false, key: "", hit: false };
}

function createStore() {
  const state = {
    messages: [],
    groupName: GAME_STORY.title,
    level: 0, // 0 开场 / 1 环节一 / 2 环节二 / 3 环节三 / 4 通关
    scriptPlaying: false, // 剧情自动播放中：提示按钮只提示先看看聊天，不剧透后续操作
    awaitingContinue: false, // 一段剧情播完，等玩家点「继续」才推进下一关
    overlay: "none", // none | article | oa | photo | patent-result | device-result | certificate | fail
    overlayImage: "",
    overlayImageCaption: "",
    failTitle: "", // 失败弹窗标题
    failText: "", // 失败弹窗正文
    oaSub: "profile", // 公众号覆盖层当前子页：profile 资料页 / subject 主体资料
    oaNameExpanded: false,
    articleWords: [],
    patentExpanded: false,
    taskBar: defaultTaskBar(),
    quiz: defaultQuiz(),
    choice: defaultChoice(),
    multiQuiz: defaultMultiQuiz(),
    hotspot: defaultHotspot(),
    failContext: null, // 失败弹窗的返回上下文：{ quizId } 或 null（开场分支）
    badges: [],
  };

  // ----- 定时器管理 -----
  let timers = [];
  // 待玩家确认后才执行的剧情续接回调（点「继续」触发）
  let pendingContinue = null;

  // 订阅者（由 main.js 注册，用于状态变化后刷新界面）
  const listeners = new Set();
  const subscribe = (fn) => listeners.add(fn);
  const notify = () => listeners.forEach((fn) => fn());

  const setGameTimeout = (callback, delay) => {
    const id = setTimeout(() => {
      callback();
      const index = timers.indexOf(id);
      if (index !== -1) timers.splice(index, 1);
      notify();
    }, delay);
    timers.push(id);
    return id;
  };

  const clearAllTimers = () => {
    timers.forEach((timer) => clearTimeout(timer));
    timers = [];
    state.scriptPlaying = false;
    state.awaitingContinue = false;
    pendingContinue = null;
  };

  // ----- 音频控制 -----
  // 同一次点击可能在中央代理与具体处理函数里各调用一次，这里对 click 做短时去重，
  // 避免按键音重叠变响，同时保证每个按钮点击都能听到 click.mp3。
  let lastClickSoundAt = 0;
  const playSound = (type) => {
    if (type === "click") {
      const now = Date.now();
      if (now - lastClickSoundAt < 80) return;
      lastClickSoundAt = now;
    }
    return audioEngine.play(type);
  };
  const tryPlayBGM = () => audioEngine.startBgm();
  const stopBgm = () => audioEngine.stopBgm();
  const stopAllAudio = () => audioEngine.stopAll();

  // ----- 轻震动（移动端反馈；不支持时静默忽略）-----
  const vibrate = (ms = 30) => {
    if (navigator.vibrate) {
      try {
        navigator.vibrate(ms);
      } catch (e) {
        /* 忽略 */
      }
    }
  };

  // ----- 游戏重置 -----
  const resetGame = () => {
    clearAllTimers();
    state.messages = [];
    state.groupName = GAME_STORY.title;
    state.level = 0;
    state.overlay = "none";
    state.overlayImage = "";
    state.overlayImageCaption = "";
    state.failTitle = "";
    state.failText = "";
    state.oaSub = "profile";
    state.oaNameExpanded = false;
    state.articleWords = [];
    state.patentExpanded = false;
    state.taskBar = defaultTaskBar();
    state.quiz = defaultQuiz();
    state.choice = defaultChoice();
    state.multiQuiz = defaultMultiQuiz();
    state.hotspot = defaultHotspot();
    state.failContext = null;
    state.badges = [];
    notify();
  };

  // ----- 勋章 -----
  // 勋章只做记录，留到通关证书统一结算，不在聊天界面弹出；
  // 礼花音效只在最终通关时播放，环节通过不播
  const awardBadge = (text) => {
    if (!state.badges.includes(text)) state.badges.push(text);
    vibrate(40);
    notify();
  };

  // ----- 消息系统 -----
  const pushMessage = (msg, silent = false) => {
    if (!msg.avatar && msg.sender && senderAvatarMap[msg.sender]) {
      msg.avatar = senderAvatarMap[msg.sender];
    }
    state.messages.push({
      id: Date.now() + Math.random(),
      hidden: false,
      ...msg,
    });
    if (!silent && !msg.isMe && msg.type !== "sys" && msg.type !== "time") {
      playSound("message");
    }
    notify();
  };
  // 把前置章节剧情一次性铺成聊天记录（静音、无动画），用于「选择章节」从中间开始
  // 注意：剧情里的 avatar 是 key（如 "aunt"），必须像 playScript 一样转成 ASSETS.AVATARS 路径，
  // 否则铺出来的历史消息头像 src 是 "aunt" 这种无效值，图片全部裂开不显示。
  const seedHistory = (scriptArray) => {
    scriptArray.forEach((item) => {
      if (item.type === "toast") return;
      pushMessage(
        {
          ...item,
          avatar: item.avatar && ASSETS.AVATARS[item.avatar] ? ASSETS.AVATARS[item.avatar] : item.avatar,
        },
        true,
      );
    });
  };

  // ----- 剧本播放引擎 -----
  // 未显式声明 delay 的剧本按 2000ms 一句的节奏逐条弹出（气泡从底部滑入）
  const SCRIPT_STEP = 2000;
  // 最后一条消息发出后，再等这个间隔才触发后续（如失败/通关弹窗）
  const SCRIPT_TAIL = 2000;
  // 一段消息播完后按原节奏自动推进（章节之间的卡点由 main.js 的 gateBeforeChapter 控制）
  const playScript = (scriptArray, onComplete) => {
    state.scriptPlaying = true;
    state.awaitingContinue = false;
    pendingContinue = null;
    let maxDelay = 0;
    scriptArray.forEach((item, index) => {
      const delay = item.delay !== undefined ? item.delay : index * SCRIPT_STEP;
      setGameTimeout(() => {
        pushMessage({
          sender: item.sender,
          text: item.text,
          title: item.title,
          desc: item.desc,
          cover: item.cover,
          source: item.source,
          image: item.image,
          action: item.action,
          hotspot: item.hotspot,
          caption: item.caption,
          extraClass: item.extraClass,
          type: item.type || (item.image ? "image" : "text"),
          avatar: item.avatar ? ASSETS.AVATARS[item.avatar] : undefined,
          isMe: !!item.isMe,
        });
      }, delay);
      if (delay > maxDelay) maxDelay = delay;
    });
    setGameTimeout(() => {
      state.scriptPlaying = false;
      if (onComplete) onComplete();
      notify();
    }, maxDelay + SCRIPT_TAIL);
  };

  // 章节卡点：本章剧情播完，停在等待点击的状态，点任意位置才进入下一章
  const gateBeforeChapter = (callback) => {
    pendingContinue = callback;
    state.awaitingContinue = true;
    notify();
  };

  // 玩家点「继续」：执行挂起的后续剧情（进入下一关/弹选项等）
  const continueScript = () => {
    if (!state.awaitingContinue || typeof pendingContinue !== "function") return false;
    const cb = pendingContinue;
    pendingContinue = null;
    state.awaitingContinue = false;
    notify();
    cb();
    return true;
  };

  // ----- 覆盖层 -----
  const openOverlay = (name, image, caption) => {
    state.overlay = name;
    if (image !== undefined) state.overlayImage = image;
    if (caption !== undefined) state.overlayImageCaption = caption;
    notify();
  };
  const closeOverlay = () => {
    state.overlay = "none";
    notify();
  };
  // 失败弹窗：错选后提供“重新选择 / 返回主页”
  // context 记录出错位置，供“重新选择”时回到对应题目
  const openFail = (title, text, context = null) => {
    state.failTitle = title;
    state.failText = text;
    state.failContext = context;
    state.overlay = "fail";
    notify();
  };

  // ----- 答题抽屉 -----
  const showQuiz = (id) => {
    const q = GAME_STORY.quizzes[id];
    if (!q) return;
    state.quiz = {
      show: true,
      id,
      title: q.title,
      options: q.options,
      correct: q.correct,
      hint: q.hint || "",
      wrongHint: q.wrongHint || "",
      explain: q.explain || "",
      feedback: "",
      wrong: false,
      done: false,
      fail: q.fail || null,
    };
    notify();
  };
  const hideQuiz = () => {
    state.quiz = Object.assign(defaultQuiz(), { show: false });
    notify();
  };
  // 提交答案：返回是否答对
  // 答对后不再停留“回答正确”面板，直接由调用方关闭题目并推进剧情
  const answerQuiz = (value) => {
    const q = state.quiz;
    if (q.correct === value) {
      vibrate(40);
      return true;
    }
    q.wrong = true;
    // 答错反馈改用气泡提示（在调用方触发），不再在选项下方内联显示
    return false;
  };

  // ----- 底部任务栏 -----
  const showTaskBar = (title, items) => {
    state.taskBar = {
      show: true,
      title,
      // correct 标记该选项是否为“正确动作”，干扰项不计入完成条件
      items: items.map((it) => ({ correct: true, ...it, done: false })),
    };
    notify();
  };
  const completeTask = (id) => {
    const item = state.taskBar.items.find((it) => it.id === id);
    if (item) item.done = true;
    notify();
  };
  // 暂时收起 / 恢复整条任务栏：剧情播放时先让出画面，播完再滑出来
  const setTaskBarVisible = (visible) => {
    state.taskBar.show = visible;
    notify();
  };
  // 只统计“正确动作”，干扰项不计入完成条件
  const allTasksDone = () => {
    const required = state.taskBar.items.filter((it) => it.correct);
    return required.length > 0 && required.every((it) => it.done);
  };
  const hideTaskBar = () => {
    state.taskBar = defaultTaskBar();
    notify();
  };

  // ----- 开场分支选项抽屉 -----
  const showChoice = (title, options) => {
    state.choice = { show: true, title, options };
    notify();
  };
  const hideChoice = () => {
    state.choice = defaultChoice();
    notify();
  };
  // 剧情播放时先收起选项抽屉，播完再按需要恢复
  const setChoiceVisible = (visible) => {
    state.choice.show = visible;
    notify();
  };

  // ----- 多选核查题（逐项点击即时反馈）-----
  const showMultiQuiz = (def) => {
    state.multiQuiz = {
      show: true,
      title: def.title,
      image: def.image || "",
      options: def.options.map((o) => ({
        label: o.label,
        value: o.value,
        correct: !!o.correct,
        selected: false,
        right: null, // null 未答 / true 答对 / false 答错
      })),
      done: false,
    };
    notify();
  };
  // 逐项作答：选中即锁定该项的对错；所有正确项被选中即完成
  // 注意：完成判定只看“正确项是否都被点过”，不依赖 right 字段，也不要求错误项被点
  const answerMulti = (value) => {
    const mq = state.multiQuiz;
    const opt = mq.options.find((o) => o.value === value);
    if (!opt || opt.selected || mq.done) return false;
    opt.selected = true;
    opt.right = opt.correct; // 对✅ 错✗
    vibrate(30);
    mq.done = mq.options.filter((o) => o.correct).every((o) => o.selected);
    notify();
    return mq.done;
  };
  const hideMultiQuiz = () => {
    state.multiQuiz = defaultMultiQuiz();
    notify();
  };

  // ----- 图片热区点击 -----
  const activateHotspot = (key) => {
    state.hotspot = { active: true, key, hit: false };
    notify();
  };
  const markHotspotHit = () => {
    state.hotspot.hit = true;
    vibrate(30);
    notify();
  };
  const deactivateHotspot = () => {
    state.hotspot = defaultHotspot();
    notify();
  };

  // ----- 礼花特效 -----
  const fireConfetti = () => {
    const colors = ["#07c160", "#ffc107", "#ff5252", "#448aff", "#e040fb"];
    const container = document.getElementById("game3-app");
    if (!container) return;
    for (let i = 0; i < 70; i++) {
      const confetti = document.createElement("div");
      confetti.className = "game3-confetti";
      confetti.style.backgroundColor =
        colors[Math.floor(Math.random() * colors.length)];
      confetti.style.left = "50%";
      confetti.style.top = "35%";
      const angle = Math.random() * Math.PI * 2;
      const velocity = 90 + Math.random() * 150;
      confetti.style.setProperty("--tx", `${Math.cos(angle) * velocity}px`);
      confetti.style.setProperty("--ty", `${Math.sin(angle) * velocity}px`);
      container.appendChild(confetti);
      setTimeout(() => confetti.remove(), 1600);
    }
  };

  return {
    state,
    subscribe,
    notify,
    playSound,
    tryPlayBGM,
    stopBgm,
    stopAllAudio,
    vibrate,
    awardBadge,
    pushMessage,
    seedHistory,
    playScript,
    continueScript,
    gateBeforeChapter,
    openOverlay,
    closeOverlay,
    openFail,
    showQuiz,
    hideQuiz,
    answerQuiz,
    showTaskBar,
    completeTask,
    setTaskBarVisible,
    allTasksDone,
    hideTaskBar,
    showChoice,
    hideChoice,
    setChoiceVisible,
    showMultiQuiz,
    answerMulti,
    hideMultiQuiz,
    activateHotspot,
    markHotspotHit,
    deactivateHotspot,
    fireConfetti,
    resetGame,
    setGameTimeout,
    clearAllTimers,
  };
}

const gameStore = createStore();
// 全局别名 store：供 main.js 使用（经典脚本共享全局作用域）
const store = gameStore;

// 息屏/切后台时暂停声音，回到前台后若 BGM 仍应播放则恢复，
// 避免手机锁屏后背景音乐继续播放。
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (audioEngine.ctx && audioEngine.ctx.state === "running") {
      audioEngine.ctx.suspend().catch(() => {});
    }
    const fb = audioEngine.elements && audioEngine.elements.bgm;
    audioEngine._fallbackBgmWasPlaying = !!(
      fb && !fb.paused && !fb.ended
    );
    if (fb) fb.pause();
  } else if (audioEngine.bgmWanted) {
    if (audioEngine.ctx && audioEngine.ctx.state === "suspended") {
      audioEngine.ctx.resume().catch(() => {});
    }
    const fb = audioEngine.elements && audioEngine.elements.bgm;
    if (fb && audioEngine._fallbackBgmWasPlaying && fb.paused) {
      fb.play().catch(() => {});
    }
  }
});