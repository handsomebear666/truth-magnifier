// ============================================================
// 通用「聚光灯手指引导提示」组件（game1~game4 共用，全局 GuideTip）
// 依赖：页面引入 css/guide-tip.css；手指图 assets/common/guide-hand.svg
// 用法：
//   GuideTip.show(targetEl, {
//     text: "提示文案",
//     mode: "clickTarget" | "confirm",  // clickTarget: 点高亮目标后消失; confirm: 点确定按钮后消失
//     onTargetClick: fn,   // clickTarget 模式：玩家点到高亮目标时执行（如：打开图片/点亮亮区）
//     onConfirm: fn,       // confirm 模式：点确定后执行（如：真正画红框）
//     pad: 10,             // 高亮框相对目标元素的四周外扩像素
//   });
//   GuideTip.hide();  GuideTip.isActive();
// 经典脚本，挂在全局作用域，需在各自 main.js 之前加载。
// ============================================================

const HAND_IMG = "assets/common/guide-hand.svg";
const CONFIRM_IMG = "assets/common/confirm-icon.svg";
const CLOSE_IMG = "assets/common/close-icon.svg";

const GuideTip = (() => {
  let root = null;
  let state = null; // { targetEl, opts, holeEl }
  let onScrollOrResize = null;

  // 播放按钮点击音效（复用各游戏的 store.playSound("click")；各游戏 store 为全局 const）
  function playClickSound() {
    try {
      if (
        typeof store !== "undefined" &&
        store &&
        typeof store.playSound === "function"
      ) {
        store.playSound("click");
      }
    } catch (e) {}
  }

  function ensureRoot() {
    if (root) return root;
    root = document.createElement("div");
    root.className = "gtip-root";
    root.id = "gtip-root";
    root.innerHTML = `
      <div class="gtip-blocker" id="gtip-blocker"></div>
      <div class="gtip-hole" id="gtip-hole"><div class="gtip-ring"></div></div>
      <img class="gtip-hand" id="gtip-hand" src="${HAND_IMG}" alt="" />
      <div class="gtip-panel" id="gtip-panel">
        <span class="gtip-text" id="gtip-text"></span>
        <button class="gtip-confirm" id="gtip-confirm" aria-label="确定"><img src="${CONFIRM_IMG}" alt="确定" /></button>
      </div>
      <button class="gtip-close" id="gtip-close" aria-label="关闭提示">
        <span>关闭</span><img src="${CLOSE_IMG}" alt="" />
      </button>
    `;
    document.body.appendChild(root);

    // 点暗区不做任何事（只拦截，不关闭）
    root.querySelector("#gtip-blocker").addEventListener("click", (e) => {
      e.stopPropagation();
    });

    // 关闭按钮：只关闭本次提示；onClose 回调由调用方决定是否重新计时
    // （8 秒无操作 / 连点 5 次的再次触发机制由各场景控制器负责，不受影响）
    root.querySelector("#gtip-close").addEventListener("click", (e) => {
      e.stopPropagation();
      const s = state;
      hide();
      if (s && s.opts && typeof s.opts.onClose === "function") s.opts.onClose();
    });

    // 确定按钮：先播放按下动画（约 180ms），动画播完再关闭对话框并执行回调
    root.querySelector("#gtip-confirm").addEventListener("click", (e) => {
      e.stopPropagation();
      const s = state;
      const btn = e.currentTarget;
      if (!s || btn.classList.contains("pressing")) return;
      playClickSound();
      btn.classList.add("pressing");
      setTimeout(() => {
        btn.classList.remove("pressing");
        hide();
        if (s && s.opts && typeof s.opts.onConfirm === "function") s.opts.onConfirm();
      }, 180);
    });

    onScrollOrResize = () => {
      if (state) position(state);
    };
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return root;
  }

  // 计算高亮框及手指、提示框位置
  function position(s) {
    const target = s.targetEl;
    if (!target || !target.getBoundingClientRect) return;
    const r = target.getBoundingClientRect();
    // 高亮白框只比目标外扩一点点，紧贴组件边缘（原来各方传 12~14px，视觉边距过大）。
    // 取 opts.pad 与 4px 的较小值：个别想完全贴合可传 0，其余统一收到 4px。
    const pad = Math.min(s.opts.pad ?? 10, 4);
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const left = Math.max(6, r.left - pad);
    const top = Math.max(6, r.top - pad);
    const width = Math.min(vw - 12, r.width + pad * 2);
    const height = Math.min(vh - 12, r.height + pad * 2);

    const hole = root.querySelector("#gtip-hole");
    hole.style.left = `${left}px`;
    hole.style.top = `${top}px`;
    hole.style.width = `${width}px`;
    hole.style.height = `${height}px`;
    hole.classList.toggle("tappable", s.opts.mode === "clickTarget");

    // 手指放在高亮区右下角（略靠下）
    const hand = root.querySelector("#gtip-hand");
    const handSize = 58;
    let handLeft = left + width - handSize * 0.6;
    let handTop = top + height - handSize * 0.12;
    handLeft = Math.max(4, Math.min(vw - handSize - 4, handLeft));
    handTop = Math.max(4, Math.min(vh - handSize - 4, handTop));
    hand.style.left = `${handLeft}px`;
    hand.style.top = `${handTop}px`;

    // 提示框放在手指下方；空间不够则放到高亮区上方
    const panel = root.querySelector("#gtip-panel");
    const panelW = panel.offsetWidth || Math.min(vw * 0.86, 320);
    const panelH = panel.offsetHeight || 70;
    // 带确定的破绽确认框内容较少、比普通提示窄：右对齐会把它顶到屏幕边缘，
    // 因此改为水平居中（普通引导提示仍保持右对齐高亮区的习惯位置）。
    const isConfirmPanel =
      s.opts.mode === "confirm" ||
      String(s.opts.text || "").indexOf("发现破绽") >= 0;
    let panelLeft;
    if (isConfirmPanel) {
      panelLeft = (vw - panelW) / 2;
    } else {
      panelLeft = left + width - panelW;
    }
    panelLeft = Math.max(8, Math.min(vw - panelW - 8, panelLeft));
    // 顶部/底部都留呼吸边距：目标贴顶时提示框不会顶到屏幕边缘被裁切（修复图3错位）
    const TOP_GAP = 14;
    const BOTTOM_GAP = 14;
    const clamp = (v) => Math.max(TOP_GAP, Math.min(v, vh - panelH - BOTTOM_GAP));
    let panelTop;
    if (isConfirmPanel) {
      // 确认框没有手指图标，不必预留手部空间：紧贴高亮框下方，只留 8px 呼吸缝。
      // 下方空间不够则翻到高亮框上方，仍保持近距离。
      panelTop = top + height + 8;
      if (panelTop + panelH > vh - BOTTOM_GAP) panelTop = top - panelH - 8;
      panelTop = clamp(panelTop);
    } else {
      // 普通引导提示有手指，放在手指下方；空间不够则放到高亮区上方
      panelTop = handTop + handSize + 10;
      if (panelTop + panelH > vh - BOTTOM_GAP) panelTop = top - panelH - 12;
      panelTop = clamp(panelTop);
    }
    panel.style.left = `${panelLeft}px`;
    panel.style.top = `${panelTop}px`;

    // 「关闭」按钮动态定位：默认在提示框右下角的下方；提示框贴近屏幕顶部时改放屏幕右上角。
    const closeBtn = root.querySelector("#gtip-close");
    if (closeBtn && closeBtn.style.display !== "none") {
      const closeW = closeBtn.offsetWidth || 96;
      const closeH = closeBtn.offsetHeight || 40;
      // 提示框被翻到高亮目标上方（如图3屏幕共享，下部空间不足）或本身贴顶 → 关闭按钮放右上角；
      // 提示框在高亮目标下方（如图2会议页，正是红框位置）→ 关闭按钮放对话框右下角下方。
      const panelAboveHole = panelTop < top;
      if (panelAboveHole || panelTop <= TOP_GAP + 4) {
        closeBtn.style.left = "auto";
        closeBtn.style.right = "16px";
        closeBtn.style.top = `calc(${TOP_GAP}px + env(safe-area-inset-top, 0px))`;
      } else {
        // 默认：提示框右下角的下面（右边缘对齐），下方空间不足则收回提示框右下角内侧
        let cTop = panelTop + panelH + 10;
        if (cTop + closeH > vh - 8) cTop = panelTop + panelH - closeH - 8;
        closeBtn.style.top = `${cTop}px`;
        closeBtn.style.left = `${Math.max(8, Math.min(vw - closeW - 8, panelLeft + panelW - closeW))}px`;
        closeBtn.style.right = "auto";
      }
    }
  }

  // 把目标滚到「可滚动祖先 / 页面」的可视区中央，确保图片完整可见。
  // 不使用 scrollIntoView 的 options：手机老内核会把 {block:'center',behavior:'instant'}
  // 这类对象参数误判成布尔 true（顶对齐），导致图片贴顶而非居中。
  // 直接算 scrollTop / scrollBy(数字, 数字) 在所有内核都一致。
  function scrollTargetToCenter(targetEl) {
    if (!targetEl || !targetEl.getBoundingClientRect) return;

    // 1) 从内到外，滚每一个真正可滚动的祖先容器（如聊天消息区）
    let node = targetEl.parentElement;
    while (node && node !== document.documentElement && node !== document.body) {
      let oy = "";
      try {
        oy = window.getComputedStyle(node).overflowY || "";
      } catch (e) {}
      const canScroll =
        (oy === "auto" || oy === "scroll" || oy === "overlay") &&
        node.scrollHeight > node.clientHeight + 1;
      if (canScroll) {
        const scRect = node.getBoundingClientRect();
        const tRect = targetEl.getBoundingClientRect();
        const viewH = node.clientHeight;
        const tH = tRect.height;
        // 目标比可视区还高时改为顶部留边，否则垂直居中
        let delta;
        if (tH > viewH - 24) {
          delta = tRect.top - (scRect.top + 12);
        } else {
          delta = tRect.top + tH / 2 - (scRect.top + viewH / 2);
        }
        node.scrollTop += delta;
      }
      node = node.parentElement;
    }

    // 2) 兜底：页面自身可滚动时（整页滚动布局），把目标滚到窗口中央
    const de = document.scrollingElement || document.documentElement;
    if (de && de.scrollHeight > window.innerHeight + 1) {
      const tRect = targetEl.getBoundingClientRect();
      const tH = tRect.height;
      const vh = window.innerHeight;
      const delta =
        tH > vh - 24
          ? tRect.top - 12
          : tRect.top + tH / 2 - vh / 2;
      if (Math.abs(delta) > 1) window.scrollBy(0, delta);
    }
  }

  function show(targetEl, opts = {}) {
    ensureRoot();
    // 防止「挤占」：正在展示带确定的破绽确认框时，普通提示（来自游离的
    // 8 秒 idle 计时器等）不得覆盖它。只有新请求本身也是确认框、或当前
    // 并未展示确认框时才允许替换；这样每个红框第一次点出的确认框不会被冲掉。
    const incomingIsConfirm =
      opts.mode === "confirm" || String(opts.text || "").indexOf("发现破绽") >= 0;
    if (
      state &&
      state.opts &&
      (state.opts.mode === "confirm" ||
        String(state.opts.text || "").indexOf("发现破绽") >= 0) &&
      !incomingIsConfirm
    ) {
      return;
    }
    hide();
    state = { targetEl, opts };
    let text = opts.text || "";
    // 是否为带「确定」按钮的破绽对话框：显式 confirm 模式，或文案含「发现破绽」。
    // 只有确定框才去掉开头的 ✅ 图标，只保留「发现破绽：xxxx」文字；
    // 普通引导提示（可能带 ✅ 的横幅等文案）不受影响。
    const isConfirm = opts.mode === "confirm" || text.indexOf("发现破绽") >= 0;
    if (isConfirm) text = text.replace(/^✅\s*/, "");
    root.querySelector("#gtip-text").textContent = text;
    // 确定框显示确定按钮、隐藏手指；普通引导提示（无确定按钮）才显示手指。

    root.querySelector("#gtip-confirm").style.display = isConfirm ? "" : "none";
    root.querySelector("#gtip-hand").style.display = isConfirm ? "none" : "";
    // 关闭按钮只在普通引导提示上出现；带确定按钮的破绽确认框不显示关闭
    root.querySelector("#gtip-close").style.display = isConfirm ? "none" : "";

    // 先把目标滚到可视区中央，确保图片等目标完整可见后再提示
    scrollTargetToCenter(targetEl);

    // 高亮框点击处理：clickTarget 模式点到目标
    const hole = root.querySelector("#gtip-hole");
    hole.onclick = (e) => {
      e.stopPropagation();
      const s = state;
      if (!s) return;
      if (s.opts.mode === "clickTarget") {
        // 点击聚光灯规定的高亮位置：播放与按钮一致的点击音效
        playClickSound();
        const cb = s.opts.onTargetClick;
        const confirmText = s.opts.confirmText;
        // 若配置了 confirmText：点击高亮目标后弹出带「确定」的破绽说明对话框，
        // 点确定后才执行原回调（如画红框）；否则直接执行。
        if (confirmText && typeof cb === "function") {
          show(targetEl, {
            text: confirmText,
            mode: "confirm",
            pad: s.opts.pad,
            onConfirm: cb,
          });
          return;
        }
        hide();
        if (typeof cb === "function") cb();
      }
    };

    root.classList.add("show");
    // 先渲染一次以拿到提示框尺寸，再精确定位
    position(state);
    // 图片可能尚未加载完、高度会在下一帧变化；滚动+定位都再走一次，保证最终完整居中
    requestAnimationFrame(() => {
      scrollTargetToCenter(targetEl);
      position(state);
    });
  }

  function hide() {
    if (root) root.classList.remove("show");
    state = null;
  }

  function isActive() {
    return !!(state && root && root.classList.contains("show"));
  }

  // 带「确定」的破绽说明对话框：显示「发现破绽：xxxx」，点确定后执行 onConfirm。
  // 回看场景不传 onConfirm（只关闭）；引导点击后的确认场景传回调执行后续动作。
  function showReview(targetEl, text, onConfirm) {
    show(targetEl, {
      text: text || "发现破绽：这里有一个问题",
      mode: "confirm",
      pad: 10,
      onConfirm: typeof onConfirm === "function" ? onConfirm : () => {},
    });
  }

  // ============================================================
  // 通用「找茬聚光灯」控制器：把水怪关卡那套完整聚光灯体验复用到所有关卡。
  // 包含：8 秒无操作高亮未找到破绽的普通提示；点破绽弹「发现破绽」确认框，
  // 点确定才真正判定；剧情已触发的回看模式点已找到破绽弹说明；点错累计触发引导。
  // cfg:
  //   isActive(): bool              当前是否处于可找茬场景
  //   isViewOnly(): bool            是否回看模式（剧情已触发，只看图）
  //   getUnfound(): [{key,el,hint,detail}]  尚未找到的破绽（DOM 元素+提示+确认说明）
  //   isFound(key): bool            某破绽是否已找到
  //   reviewText(key): string       回看时该破绽的说明
  //   doReveal(key): void           确认后真正判定该破绽（跳过确认的那一步）
  //   pad?, idleMs?, wrongThreshold?
  // 返回 { resetIdle, clear, bumpWrong, handleReveal }：
  //   handleReveal(key, el) 返回 true 表示已被聚光灯接管；false 表示调用方按普通流程处理。
  // ============================================================
  function createFlawGuide(cfg) {
    let idleTimer = null;
    let wrongCount = 0;
    const pad = cfg.pad ?? 14;
    const idleMs = cfg.idleMs ?? 8000;
    const wrongThreshold = cfg.wrongThreshold ?? 5;
    const call = (fn, ...args) => (typeof fn === "function" ? fn(...args) : undefined);
    // 统一清掉破绽说明里的重复前缀：先去「✅ 发现/找到破绽：」，再去残留的「✅」
    const cleanDetail = (s) =>
      String(s || "")
        .replace(/^✅\s*(发现|找到)破绽[：:]\s*/, "")
        .replace(/^✅\s*/, "");

    function clearIdle() {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = null;
    }
    function active() {
      return call(cfg.isActive) !== false;
    }
    function viewOnly() {
      return call(cfg.isViewOnly) === true;
    }

    function showGuide() {
      if (!active() || viewOnly()) return;
      const list = call(cfg.getUnfound) || [];
      if (!list.length) return;
      const f = list[0];
      if (!f || !f.el) return;
      show(f.el, {
        text: f.hint || "这里有一个破绽，点我看看？",
        mode: "clickTarget",
        pad,
        confirmText: `发现破绽：${cleanDetail(f.detail || f.hint || "这里有问题")}`,
        onTargetClick: () => call(cfg.doReveal, f.key),
        // 点「关闭」只关本次提示，并重数 8 秒；连点 5 次的计数独立保留
        onClose: resetIdle,
      });
    }

    function resetIdle() {
      clearIdle();
      if (!active() || viewOnly()) return;
      idleTimer = setTimeout(() => {
        idleTimer = null;
        showGuide();
      }, idleMs);
    }

    function bumpWrong() {
      wrongCount += 1;
      if (wrongCount >= wrongThreshold) {
        wrongCount = 0;
        showGuide();
      }
    }

    // 点破绽的统一入口：已找到→说明框（无论是否回看/剧情是否触发）；未找到→确认框（确定后判定）。
    // 已找到的破绽在找茬进行中再次点击也弹说明框，方便随时回看，不局限于回看模式。
    function handleReveal(key, el) {
      const isFound = call(cfg.isFound, key) === true;
      if (isFound) {
        if (el) {
          // 关闭说明框后：找茬进行中重新数 8 秒引导（resetIdle 内部会自动跳过回看/非激活态）
          showReview(
            el,
            `发现破绽：${call(cfg.reviewText, key) || "这里有一个问题"}`,
            resetIdle,
          );
          return true;
        }
        return false;
      }
      if (el) {
        clearIdle();
        const list = call(cfg.getUnfound) || [];
        const f = list.find((x) => x && x.key === key);
        const detail = f ? f.detail : "";
        show(el, {
          text: `发现破绽：${cleanDetail(detail || "这里有问题")}`,
          mode: "confirm",
          pad,
          onConfirm: () => call(cfg.doReveal, key),
        });
        return true;
      }
      return false;
    }

    function clear() {
      clearIdle();
      wrongCount = 0;
      if (root) root.classList.remove("show");
      state = null;
    }

    return { resetIdle, clear, bumpWrong, handleReveal, showGuide };
  }

  return { show, hide, isActive, showReview, createFlawGuide };
})();
