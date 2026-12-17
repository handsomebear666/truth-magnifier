// game4 游戏状态仓库（音频 / 定时器 / 消息引擎 / 剧情播放 / 覆盖层与作答状态）
// 依赖 js/game4/assets.js、js/game4/story.js（先于本文件加载）

// ----- 音频引擎（单次音效 + 循环 BGM）-----
// 音频字节由 Web Audio 解码播放，<audio> 元素作为兜底；BGM 走 loop 的 BufferSource。
const AUDIO_URLS = {
  bgm: ASSETS.AUDIO.bgm,
  message: ASSETS.AUDIO.message,
  click: ASSETS.AUDIO.click,
  confetti: ASSETS.AUDIO.confetti,
};

const audioEngine = {
  ctx: null,
  buffers: {},
  elements: {},
  bgmSource: null,
  bgmWanted: false,
  resumeHandler: null,

  getContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    return this.ctx;
  },

  // fetch 优先，XHR 兜底（兼容 file:// 与旧内核）
  loadArrayBuffer(url) {
    const viaXhr = () =>
      new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("GET", url, true);
        xhr.responseType = "arraybuffer";
        xhr.onload = () => {
          if (xhr.status === 200 || xhr.status === 0) resolve(xhr.response);
          else reject(new Error(`音频加载失败: ${xhr.status}`));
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

  fallback(type, volume = 1, loop = false) {
    if (!this.elements[type]) this.elements[type] = new Audio(AUDIO_URLS[type]);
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
      if (ctx.state === "suspended") await ctx.resume().catch(() => {});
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

  // 自动播放被拦截时，首次用户交互后恢复 BGM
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
        // 无用户手势时 resume() 可能悬挂：不等待，改由首次交互恢复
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
      src.loop = true; // BGM 循环播放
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

// 名字与头像的自动映射表（邻里节筹备群）
const senderAvatarMap = {
  我: ASSETS.AVATARS.me,
  马姐: ASSETS.AVATARS.majie,
  老周: ASSETS.AVATARS.laozhou,
  刘阿姨: ASSETS.AVATARS.liuayi,
  阿宁: ASSETS.AVATARS.aning,
  街道办小陈: ASSETS.AVATARS.xiaochen,
  王叔叔: ASSETS.AVATARS.wang,
};

function defaultChoice() {
  return { show: false, title: "", options: [] };
}

function createStore() {
  const state = {
    messages: [],
    groupName: GAME_STORY.title,
    level: 0, // 0 开场 / 1 健康谣言 / 2 假通知 / 3 气象谣言 / 4 通关
    scriptPlaying: false, // 剧情自动播放中：提示按钮只提示先看看聊天，不剧透后续操作
    awaitingContinue: false, // 章节卡点：本章剧情播完，等点任意位置才进下一章
    overlay: "none", // none | inspect | certificate | fail
    inspectLevel: 0, // 当前正在核查的关卡号
    foundFlaws: [], // 当前截图已找到的破绽 id
    inspectFeedback: "", // 顶部横幅反馈：点击破绽后替换警示语显示该破绽说明
    choice: defaultChoice(),
    failTitle: "",
    failText: "",
    failContext: null, // 失败发生在第几关，供“重新选择”恢复
    badges: [],
    triggeredImages: [], // 已触发剧情的图片 imageKey（保留用于纯查看模式判断）
    inspectViewOnly: false, // 图片纯查看模式：已触发过剧情的图片再次点开时只显示大图，无红框/剧情
  };

  let timers = [];
  let pendingContinue = null;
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

  const vibrate = (ms = 30) => {
    if (navigator.vibrate) {
      try {
        navigator.vibrate(ms);
      } catch (e) {
        /* 忽略 */
      }
    }
  };

  const resetGame = () => {
    clearAllTimers();
    state.messages = [];
    state.groupName = GAME_STORY.title;
    state.level = 0;
    state.awaitingContinue = false;
    state.overlay = "none";
    state.inspectLevel = 0;
    state.foundFlaws = [];
    state.inspectFeedback = "";
    state.choice = defaultChoice();
    state.failTitle = "";
    state.failText = "";
    state.failContext = null;
    state.badges = [];
    state.triggeredImages = [];
    state.inspectViewOnly = false;
    notify();
  };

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
    state.messages.push({ id: Date.now() + Math.random(), hidden: false, ...msg });
    if (!silent && !msg.isMe && msg.type !== "sys" && msg.type !== "time")
      playSound("message");
    notify();
  };
  // 把前置章节剧情一次性铺成聊天记录（静音、无动画），用于「选择章节」从中间开始
  // 注意：剧情里的 avatar 是 key（如 "majie"），必须像 playScript 一样转成 ASSETS.AVATARS 路径，
  // 否则铺出来的历史消息头像 src 是 "majie" 这种无效值，图片全部裂开不显示。
  const seedHistory = (scriptArray) => {
    scriptArray.forEach((item) => {
      if (item.type === "toast") return; // 提示气泡不入聊天记录
      pushMessage(
        {
          ...item,
          // 和 playScript 一致：imageKey 转成真实图片路径，否则选章节铺前置剧情时图片只剩占位卡
          image: item.imageKey && ASSETS.IMAGES[item.imageKey]
            ? ASSETS.IMAGES[item.imageKey]
            : item.image,
          avatar: item.avatar && ASSETS.AVATARS[item.avatar] ? ASSETS.AVATARS[item.avatar] : item.avatar,
        },
        true,
      );
    });
  };

  // 未显式声明 delay 的剧本按 2000ms 一句弹出；最后一条后再等 2000ms 触发回调
  const SCRIPT_STEP = 2000;
  const SCRIPT_TAIL = 2000;
  const playScript = (scriptArray, onComplete) => {
    state.scriptPlaying = true;
    let maxDelay = 0;
    scriptArray.forEach((item, index) => {
      const delay = item.delay !== undefined ? item.delay : index * SCRIPT_STEP;
      setGameTimeout(() => {
        // toast 类提示已移除，不再进入聊天记录
        if (item.type === "toast") return;
        pushMessage({
          sender: item.sender,
          text: item.text,
          type: item.type || (item.imageKey ? "image" : "text"),
          image: item.imageKey ? ASSETS.IMAGES[item.imageKey] : undefined,
          imageKey: item.imageKey,
          action: item.action,
          caption: item.caption,
          avatar: item.avatar ? ASSETS.AVATARS[item.avatar] : undefined,
          isMe: !!item.isMe,
          extraClass: item.extraClass,
        });
      }, delay);
      if (delay > maxDelay) maxDelay = delay;
    });
    setGameTimeout(() => {
      state.scriptPlaying = false;
      if (onComplete) onComplete();
    }, maxDelay + SCRIPT_TAIL);
  };

  // 章节卡点：本章剧情播完，停住等点任意位置才进入下一章
  const gateBeforeChapter = (callback) => {
    pendingContinue = callback;
    state.awaitingContinue = true;
    notify();
  };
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
  const openOverlay = (name, level) => {
    state.overlay = name;
    if (name === "inspect") {
      state.inspectLevel = level || state.level;
      state.foundFlaws = [];
      state.inspectFeedback = "";
    }
    notify();
  };
  const closeOverlay = () => {
    state.overlay = "none";
    notify();
  };
  const openFail = (title, text, context) => {
    state.failTitle = title;
    state.failText = text;
    state.failContext = context;
    state.overlay = "fail";
    notify();
  };

  // ----- 图片找破绽 -----
  const markFlaw = (id) => {
    if (!state.foundFlaws.includes(id)) {
      state.foundFlaws.push(id);
      vibrate(30);
      notify();
    }
  };
  const allFlawsFound = () => {
    const def = GAME_STORY.levels[state.inspectLevel];
    return !!def && def.flaws.every((f) => state.foundFlaws.includes(f.id));
  };

  // ----- 底部作答抽屉 -----
  const showChoice = (title, options) => {
    state.choice = { show: true, title, options };
    notify();
  };
  const hideChoice = () => {
    state.choice = defaultChoice();
    notify();
  };

  // ----- 礼花特效 -----
  const fireConfetti = () => {
    const colors = ["#07c160", "#ffc107", "#ff5252", "#448aff", "#e040fb"];
    const container = document.getElementById("game4-app");
    if (!container) return;
    for (let i = 0; i < 70; i++) {
      const confetti = document.createElement("div");
      confetti.className = "game4-confetti";
      confetti.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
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
    gateBeforeChapter,
    continueScript,
    openOverlay,
    closeOverlay,
    openFail,
    markFlaw,
    allFlawsFound,
    showChoice,
    hideChoice,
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
