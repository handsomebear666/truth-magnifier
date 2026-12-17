// game1 游戏状态仓库（音频 / 定时器 / 消息引擎 / 剧本播放）
// 对应原 src/views/games/game1/store/gameStore.js
// 依赖 js/game1/assets.js（先于本文件加载）

// ----- 音频引擎 -----
// 项目里的 BGM MP3 文件帧头与实际帧长不一致，HTMLAudioElement 无法解码
// （报 MEDIA_ELEMENT_ERROR: Format error），但 Web Audio 的 decodeAudioData
// 可以正常解码，因此优先使用 Web Audio 播放，并保留 <audio> 元素兜底。
const AUDIO_URLS = {
  sysMsg: ASSETS.AUDIO.message,
  bgm: ASSETS.AUDIO.bgm,
  click: ASSETS.AUDIO.click,
  confetti: ASSETS.AUDIO.confetti,
};

const audioEngine = {
  ctx: null, // AudioContext（首次播放时创建）
  buffers: {}, // 已解码的 AudioBuffer 缓存
  elements: {}, // 兜底 <audio> 元素缓存
  bgmSource: null, // 正在循环播放的 BGM BufferSource
  bgmWanted: false, // BGM 是否应该播放（用于手势恢复）
  resumeHandler: null,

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
    // file:// 下浏览器禁止 fetch/XHR 读取本地文件，会不停刷 net::ERR_FAILED，
    // 这里直接抛错走 <audio> 兜底（<audio> 不受该限制，可直接播放本地文件）
    if (window.location.protocol === "file:") {
      return Promise.reject(new Error("file:// 下无法读取音频字节"));
    }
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
  fallback(type, { loop = false, volume = 1 } = {}) {
    if (!this.elements[type]) {
      const el = new Audio(AUDIO_URLS[type]);
      el.loop = loop;
      el.volume = volume;
      this.elements[type] = el;
    }
    const el = this.elements[type];
    el.currentTime = 0;
    el.play().catch(() => {});
    return el;
  },

  async playOneShot(type, volume = 1) {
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
      this.fallback(type);
    }
  },

  // 被自动播放策略拦截后，在首次用户交互时恢复 BGM
  ensureResumeOnGesture() {
    if (this.resumeHandler) return;
    const tryResume = () => {
      const fb = this.elements.bgm;
      const bgmSounding =
        !!this.bgmSource || (fb && !fb.paused && !fb.ended);
      if (this.bgmWanted && !bgmSounding) {
        this.startBgm();
        return;
      }
      window.removeEventListener("pointerdown", tryResume);
      window.removeEventListener("keydown", tryResume);
      this.resumeHandler = null;
    };
    this.resumeHandler = tryResume;
    window.addEventListener("pointerdown", tryResume);
    window.addEventListener("keydown", tryResume);
  },

  async startBgm(volume = 0.3) {
    this.bgmWanted = true;
    try {
      const ctx = this.getContext();
      if (!ctx) throw new Error("Web Audio 不可用");
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }
      if (ctx.state !== "running") {
        // 没有用户手势，等首次交互后再恢复播放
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
      this.fallback("bgm", { loop: true, volume });
    }
  },

  stopBgm() {
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
      } catch (e) {
        // 已停止则忽略
      }
      try {
        this.bgmSource.disconnect();
      } catch (e) {
        // 已断开则忽略
      }
      this.bgmSource = null;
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

// 名字与头像的自动映射表
const senderAvatarMap = {
  我: ASSETS.AVATARS.me,
  二大爷: ASSETS.AVATARS.uncle,
  三姑: ASSETS.AVATARS.aunt,
  老爸: ASSETS.AVATARS.father,
  老妈: ASSETS.AVATARS.mother,
  大舅: ASSETS.AVATARS.one_uncle,
  大堂哥: ASSETS.AVATARS.one_cousin,
  三表姐: ASSETS.AVATARS.three_cousin,
  四表哥: ASSETS.AVATARS.four_cousin,
};

function defaultFlaws() {
  return {
    inspector: { mountain: false, billboard: false, ai: false, isOpen: false },
    taobao: { url: false, countdown: false, password: false, isOpen: false },
    facetime: {
      channel: false,
      transfer: false,
      screenshare: false,
      isOpen: false,
    },
  };
}

function createStore() {
  const state = {
    activeOverlay: "loading",
    scriptPlaying: false, // 剧情自动播放中：提示按钮只提示先看看聊天，不剧透后续操作
    awaitingContinue: false, // 一段剧情播完，等玩家点「继续」才推进下一关
    currentLevel: 0,
    messages: [],
    inspectorBanner: "", // 水怪图顶部横幅文案：警示语 / 点击破绽后的反馈（不走绿色气泡）
    inspectorFeedbackActive: false, // 横幅当前是否为破绽反馈（true 显示绿色，false 显示警示黄）
    showDrawer: false,
    drawerOptions: [],
    resultData: { type: "", title: "", text: "" },
    groupName: "相亲相爱一家人 (27)",
    flaws: defaultFlaws(),
    triggeredImages: [], // 已触发剧情的图片 src：触发后聊天缩略图锁定，不能再点开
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

  // ----- 游戏重置 -----
  const resetGame = () => {
    clearAllTimers();
    state.activeOverlay = "loading";
    state.currentLevel = 0;
    state.messages = [];
    state.inspectorBanner = "";
    state.inspectorFeedbackActive = false;
    state.showDrawer = false;
    state.drawerOptions = [];
    state.resultData = { type: "", title: "", text: "" };
    state.groupName = "相亲相爱一家人 (27)";
    state.flaws = defaultFlaws();
    state.triggeredImages = [];
    notify();
  };

  // ----- 音频控制 -----
  const playSound = (type) => {
    if (type === "bgm") {
      audioEngine.startBgm();
    } else {
      audioEngine.playOneShot(type);
    }
  };

  const stopAllAudio = () => {
    audioEngine.stopAll();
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
      playSound("sysMsg");
    }
    notify();
  };
  // 把前置章节剧情一次性铺成聊天记录（静音、无动画），用于「选择章节」从中间开始
  // 与 playScript 一致地规范化 avatar（key → 图片）和 type
  const seedHistory = (scriptArray) => {
    scriptArray.forEach((item) => {
      pushMessage(
        {
          sender: item.sender,
          text: item.text,
          image: item.image,
          type: item.image ? "image" : item.type || "text",
          avatar: item.avatar && ASSETS.AVATARS[item.avatar] ? ASSETS.AVATARS[item.avatar] : item.avatar,
          isMe: !!item.isMe,
          extraClass: item.extraClass || "",
        },
        true,
      );
    });
  };

  // ----- 剧本播放引擎 -----
  // 一段消息播完后按原节奏自动推进（章节之间的卡点由 story-handler 的 gateBeforeChapter 控制）
  const playScript = (scriptArray, onComplete) => {
    state.scriptPlaying = true;
    state.awaitingContinue = false;
    pendingContinue = null;
    let maxDelay = 0;
    scriptArray.forEach((item) => {
      setGameTimeout(() => {
        pushMessage({
          sender: item.sender,
          text: item.text,
          image: item.image,
          type: item.image ? "image" : "text",
          avatar: ASSETS.AVATARS[item.avatar],
          isMe: false,
          extraClass: "",
        });
      }, item.delay);
      if (item.delay > maxDelay) maxDelay = item.delay;
    });
    setGameTimeout(() => {
      state.scriptPlaying = false;
      if (onComplete) onComplete();
      notify();
    }, maxDelay + 1500);
  };

  // 章节卡点：玩家看完本章剧情后，停在这里等点击任意位置才进入下一章。
  // 与「选择章节」的节点一一对应，一个章节只在结束时卡一次。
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

  // ----- 撤回消息 -----
  const hideMessageByKeyword = (sender, keyword, isImage = false) => {
    const target = state.messages.find(
      (m) =>
        !m.hidden &&
        m.sender === sender &&
        (isImage ? m.type === "image" : m.text && m.text.includes(keyword)),
    );
    if (target) {
      target.hidden = true;
      pushMessage({ type: "sys", text: `${sender}撤回了一条消息` });
    }
  };

  // ----- 结算弹窗 -----
  const showResult = (type, title, text) => {
    state.resultData = { type, title, text };
    state.activeOverlay = "result";
    if (type === "success") {
      playSound("confetti");
      fireConfetti();
      setGameTimeout(fireConfetti, 500);
    }
    notify();
  };

  // ----- 礼花特效（game1 无 #app-container，保持原样为空操作）-----
  const fireConfetti = () => {
    const colors = ["#07c160", "#ffc107", "#ff5252", "#448aff", "#e040fb"];
    const container = document.getElementById("app-container");
    if (!container) return;
    for (let i = 0; i < 60; i++) {
      const confetti = document.createElement("div");
      confetti.className = "confetti";
      confetti.style.backgroundColor =
        colors[Math.floor(Math.random() * colors.length)];
      confetti.style.left = "50%";
      confetti.style.top = "40%";
      const angle = Math.random() * Math.PI * 2;
      const velocity = 80 + Math.random() * 120;
      confetti.style.setProperty("--tx", `${Math.cos(angle) * velocity}px`);
      confetti.style.setProperty("--ty", `${Math.sin(angle) * velocity}px`);
      container.appendChild(confetti);
      setTimeout(() => confetti.remove(), 1500);
    }
  };

  return {
    state,
    subscribe,
    notify,
    playSound,
    pushMessage,
    seedHistory,
    playScript,
    continueScript,
    gateBeforeChapter,
    hideMessageByKeyword,
    showResult,
    stopAllAudio,
    resetGame,
    setGameTimeout,
    clearAllTimers,
    fireConfetti,
  };
}

const gameStore = createStore();
// 全局别名 store：供 story-handler.js / main.js 使用（经典脚本共享全局作用域）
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
