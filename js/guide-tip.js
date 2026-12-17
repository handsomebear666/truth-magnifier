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
const CONFIRM_IMG = "assets/common/checkmark-white.svg";
const CLOSE_IMG = "assets/common/close-icon.svg";

const GuideTip = (() => {
  let root = null;
  let state = null; // { targetEl, opts, holeEl }
  let onScrollOrResize = null;
  let hiddenTargetEl = null; // 回看已找到破绽时临时去掉红框样式的目标（聚光期间只显示聚光，确定后恢复红框）
  let hiddenTargetClasses = null; // 被临时移除的红框 class 列表，关闭时恢复
  let followRaf = null; // 聚光期间持续跟随目标位置的 rAF（应对 overlay 入场动画等导致的位移）
  let lastFollowRect = null;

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

  // ===== 首次点击破绽的庆祝动效：礼花 + 星星 + 「发现破绽」大字（在破绽附近，智能避开确认框） =====
  function playCelebrate(targetEl, panelEl) {
    if (!targetEl || !targetEl.getBoundingClientRect) return;
    const r = targetEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // 大字宽约 136px（半宽 68 + 16 边距），中心限制在安全范围，避免左右被裁
    const safeX = 84;
    const cx = Math.max(safeX, Math.min(vw - safeX, r.left + r.width / 2));
    // 大字放在「破绽目标」与「确认框」两者中更靠上的那个的上方，
    // 既不挡破绽内容，也不挡确认框，同时贴近破绽附近。
    let topMost = r.top;
    if (panelEl && panelEl.getBoundingClientRect) {
      topMost = Math.min(topMost, panelEl.getBoundingClientRect().top);
    }
    let cy = Math.max(34, Math.min(vh - 34, topMost - 34));
    const layer = document.createElement("div");
    layer.className = "gtip-celebrate";
    // 大字：破绽位置上方
    const label = document.createElement("div");
    label.className = "gtip-celebrate-label";
    label.textContent = "发现破绽";
    label.style.left = cx + "px";
    label.style.top = cy + "px";
    layer.appendChild(label);
    // 粒子：星星 + 彩色礼花点，从中心向外爆开
    const stars = ["✦", "✦", "✦", "★", "✦", "★", "✦", "★"];
    const colors = ["#ffd54f", "#ff7043", "#4fc3f7", "#81c784", "#ba68c8", "#fff"];
    for (let i = 0; i < 28; i++) {
      const p = document.createElement("span");
      const isStar = i % 2 === 0;
      p.className = "gtip-celebrate-particle " + (isStar ? "star" : "dot");
      p.textContent = isStar ? stars[i % stars.length] : "";
      const ang = (Math.PI * 2 * i) / 28 + (Math.random() * 0.3);
      const dist = 70 + Math.random() * 90;
      const dx = Math.cos(ang) * dist;
      const dy = Math.sin(ang) * dist;
      p.style.left = cx + "px";
      p.style.top = cy + "px";
      p.style.setProperty("--dx", dx + "px");
      p.style.setProperty("--dy", dy + "px");
      p.style.setProperty("--rot", Math.round(Math.random() * 360 - 180) + "deg");
      if (!isStar) p.style.background = colors[i % colors.length];
      layer.appendChild(p);
    }
    document.body.appendChild(layer);
    // 与 CSS 动画时长（大字 2.2s）匹配，动画播完再移除
    setTimeout(() => layer.remove(), 2400);
  }

  // 「发现破绽」确认框点「确定」时，组件已播一声音效，而各游戏业务回调
  // （doReveal / doFindFlaw / triggerL*Debunk 等）里通常还会再播一声，导致连续两声。
  // 这里在执行业务回调期间临时吞掉重复的 click 音效，回调结束即还原，不改任何游戏代码。
  // 注意1：确认框有 180ms 按下动画，回调是延时执行的，已超出 store 里 80ms 的 click 去重窗口，
  //       所以必须在回调执行期间主动吞音，不能只依赖 store 的去重。
  // 注意2：业务回调里可能走闭包内的 playClickAudio()（如 game2 凑齐破绽后的 returnToDialogue），
  //       它绕过 store.playSound 直接调 audioEngine.playOneShot("click")，替换 store.playClickAudio
  //       拦不住闭包内调用，因此在最底层临时拦截 audioEngine.playOneShot 的 click（其它音效照常）。
  // 注意3：业务回调可能含 setTimeout 延时动作，click 只在同步阶段吞；延时里的音效属后续反馈，保留。
  function runConfirmCallback(cb) {
    if (typeof cb !== "function") return;
    if (typeof store === "undefined" || !store || typeof store.playSound !== "function") {
      cb();
      return;
    }
    const originalSound = store.playSound;
    store.playSound = function (type) {
      if (type === "click") return; // 组件已经播过，吞掉业务回调里的这一声
      return originalSound.apply(this, arguments);
    };
    // 业务回调里的 returnToDialogue/togglePhone 会走闭包内的 playClickAudio()，
    // 它绕过 store.playSound 直接调 audioEngine.playOneShot("click")，
    // 替换 store.playClickAudio 拦不住闭包内调用，只能在最底层拦截 click 音效。
    const engine = typeof audioEngine !== "undefined" ? audioEngine : null;
    const originalOneShot = engine && engine.playOneShot;
    if (originalOneShot) {
      engine.playOneShot = function (type) {
        if (type === "click") return; // 组件已经播过，吞掉业务回调里的这一声
        return originalOneShot.apply(this, arguments);
      };
    }
    try {
      cb();
    } finally {
      store.playSound = originalSound;
      if (originalOneShot) engine.playOneShot = originalOneShot;
    }
  }

  function ensureRoot() {
    if (root) return root;
    root = document.createElement("div");
    root.className = "gtip-root";
    root.id = "gtip-root";
    root.innerHTML = `
      <div class="gtip-blocker" id="gtip-blocker"></div>
      <!-- 暗化层用 SVG mask 挖洞（比 clip-path 可靠，多洞不会出三角形） -->
      <svg class="gtip-dim" id="gtip-dim" width="100%" height="100%" preserveAspectRatio="none">
        <defs>
          <mask id="gtip-holes-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="#fff" />
          </mask>
        </defs>
        <rect x="0" y="0" width="100%" height="100%" fill="rgba(0,0,0,0.62)" mask="url(#gtip-holes-mask)" />
      </svg>
      <div class="gtip-holes" id="gtip-holes"></div>
      <img class="gtip-hand" id="gtip-hand" src="${HAND_IMG}" alt="" />
      <div class="gtip-panel" id="gtip-panel">
        <span class="gtip-text" id="gtip-text"></span>
        <!-- 确定按钮绝对定位到对话框右下角、半挂在外面（不影响文字排布） -->
        <button class="gtip-confirm" id="gtip-confirm" aria-label="确定"><img src="${CONFIRM_IMG}" alt="确定" /></button>
      </div>
      <button class="gtip-close" id="gtip-close" aria-label="关闭提示">
        <span>关闭提示</span><img src="${CLOSE_IMG}" alt="" />
      </button>
    `;
    document.body.appendChild(root);

    // 暗区：普通提示只拦截；「任意位置可点」模式（剧情对话）则等同点击目标
    root.querySelector("#gtip-blocker").addEventListener("click", (e) => {
      e.stopPropagation();
      const s = state;
      if (s && s.opts.mode === "anyClick" && typeof s.opts.onTargetClick === "function") {
        playClickSound();
        hide();
        s.opts.onTargetClick();
      }
    });

    // 关闭按钮：只关闭本次提示；onClose 回调由调用方决定是否重新计时
    // （8 秒无操作 / 连点 5 次的再次触发机制由各场景控制器负责，不受影响）
    root.querySelector("#gtip-close").addEventListener("click", (e) => {
      e.stopPropagation();
      const s = state;
      const btn = e.currentTarget;
      if (btn.classList.contains("pressing")) return;
      btn.classList.add("pressing");
      setTimeout(() => {
        btn.classList.remove("pressing");
        hide();
        if (s && s.opts && typeof s.opts.onClose === "function") s.opts.onClose();
      }, 150);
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
        if (s && s.opts && typeof s.opts.onConfirm === "function") {
          runConfirmCallback(s.opts.onConfirm);
        }
      }, 180);
    });

    onScrollOrResize = () => {
      if (state) position(state);
    };
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    // 页面跳转 / 手机返回键：自动关闭聚光层，避免确认框残留在别的界面上
    window.addEventListener("popstate", () => hide());
    window.addEventListener("pagehide", () => hide());
    return root;
  }

  // 目标带持续动画（如右上角群聊按钮上下浮动）时，getBoundingClientRect 取到的是
  // 动画瞬时位置。冻结跟随模式下用「无动画基准位置」：把 transform 的平移量扣掉，
  // 这样高亮框/提示框固定在按钮的原始布局位置，不随按钮一起跳动。
  function targetTransformOffset(target) {
    const cs = window.getComputedStyle(target).transform;
    if (!cs || cs === "none") return { x: 0, y: 0 };
    const m = cs.match(/matrix\(([^)]+)\)/);
    if (!m) return { x: 0, y: 0 };
    const v = m[1].split(",").map((x) => parseFloat(x));
    return v.length >= 6 && isFinite(v[4]) && isFinite(v[5])
      ? { x: v[4], y: v[5] }
      : { x: 0, y: 0 };
  }
  function targetBaseRect(target) {
    const r = target.getBoundingClientRect();
    const out = { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
    const tr = targetTransformOffset(target);
    out.left -= tr.x;
    out.right -= tr.x;
    out.top -= tr.y;
    out.bottom -= tr.y;
    return out;
  }

  // 计算高亮框及手指、提示框位置
  function position(s) {
    const target = s.targetEl;
    if (!target || !target.getBoundingClientRect) return;
    const r = s.opts.freezeTarget ? targetBaseRect(target) : target.getBoundingClientRect();
    // 高亮白框完全贴合目标元素（和找茬红框一样大小），不再外扩边距。
    const pad = 0;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // 和红框一样贴合目标，但保留一点边距（pad=4）不显局促；
    // 不再强制距屏幕 6px / 限宽 vw-12，避免贴边元素被推偏。
    const holePad = Math.max(pad, 4);
    const left = r.left - holePad;
    const top = r.top - holePad;
    const width = r.width + holePad * 2;
    const height = r.height + holePad * 2;

    // 目标可能跨行（inline 文字被折行）：用 getClientRects 拿到每一行的矩形，每行单独一个高亮框，
    // 而不是用 getBoundingClientRect 的大矩形把整段都框进去。
    let rects = [];
    if (target.getClientRects) {
      rects = Array.from(target.getClientRects()).filter((x) => x.width > 0 && x.height > 0);
    }
    if (!rects.length) rects = [{ left, top, width, height }];
    // 冻结跟随的目标（如上下浮动的群聊按钮）：把 transform 平移量扣掉，
    // 用无动画基准位置定位，避免高亮框/提示框跟着按钮一起跳。
    if (s.opts.freezeTarget) {
      const off = targetTransformOffset(target);
      rects = rects.map((rr) => ({
        left: rr.left - off.x,
        top: rr.top - off.y,
        width: rr.width,
        height: rr.height,
        right: rr.right - off.x,
        bottom: rr.bottom - off.y,
      }));
    }
    // 同一破绽可能有多个独立热区（如 game4 的「内部消息/看完删除」拆成两块）：
    // relatedTargets 里的每个元素也各出一个框，合起来框住整个破绽。
    const related = s.opts.relatedTargets || [];
    related.forEach((el) => {
      if (!el || el === target || !el.getClientRects) return;
      const rs = Array.from(el.getClientRects()).filter((x) => x.width > 0 && x.height > 0);
      rs.forEach((rr) => rects.push(rr));
    });
    // 高亮框圆角跟随目标元素（标题栏是矩形就不要 14px 圆角）
    const tcs = window.getComputedStyle(target);
    const br = tcs.borderRadius || "0px";
    const holesWrap = root.querySelector("#gtip-holes");
    const tappable = s.opts.mode === "clickTarget" || s.opts.mode === "anyClick";
    // 复用/创建 hole 元素
    while (holesWrap.children.length < rects.length) {
      const h = document.createElement("div");
      h.className = "gtip-hole";
      h.innerHTML = '<div class="gtip-ring"></div>';
      holesWrap.appendChild(h);
    }
    while (holesWrap.children.length > rects.length) {
      holesWrap.removeChild(holesWrap.lastChild);
    }
    const holeRects = [];
    rects.forEach((rr, i) => {
      const h = holesWrap.children[i];
      const l = rr.left - holePad;
      const t = rr.top - holePad;
      const w = rr.width + holePad * 2;
      const hh = rr.height + holePad * 2;
      h.style.left = `${l}px`;
      h.style.top = `${t}px`;
      h.style.width = `${w}px`;
      h.style.height = `${hh}px`;
      // 圆角：目标本身是尖角（0px）时给 14px 圆角（和之前默认聚光框一致），目标有大圆角则跟随
      const brPx = parseInt(br, 10) || 0;
      const holeBr = brPx < 14 ? "14px" : br;
      h.style.borderRadius = holeBr;
      const ring = h.querySelector(".gtip-ring");
      if (ring) ring.style.borderRadius = holeBr;
      h.classList.toggle("tappable", tappable);
      h.classList.toggle("circle", s.opts.shape === "circle");
      holeRects.push({ l, t, w, h: hh, br: parseInt(holeBr, 10) || 0 });
    });
    // 暗化层用 SVG mask 挖多个洞（白色=保留暗化，黑色=挖洞透明），避免 clip-path 多洞自交三角形
    const mask = root.querySelector("#gtip-holes-mask");
    if (mask) {
      let maskHtml = '<rect x="0" y="0" width="100%" height="100%" fill="#fff" />';
      holeRects.forEach((hr) => {
        // mask 洞的圆角与呼吸白框完全一致，避免暗化挖洞是尖角、呼吸框是圆角的不匹配
        maskHtml += `<rect x="${hr.l}" y="${hr.t}" width="${hr.w}" height="${hr.h}" rx="${hr.br}" ry="${hr.br}" fill="#000" />`;
      });
      mask.innerHTML = maskHtml;
    }
    // 手指放在最后一个洞（最后一行）右下角
    const lastHole = holeRects[holeRects.length - 1];

    // 手指放在最后一个洞（最后一行）右下角（略靠下）
    const hand = root.querySelector("#gtip-hand");
    const handSize = 58;
    let handLeft = lastHole.l + lastHole.w - handSize * 0.6;
    let handTop = lastHole.t + lastHole.h - handSize * 0.12;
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
    if (isConfirmPanel || s.opts.panelCenter) {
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
      // 确认框没有手指图标，不必预留手部空间：紧贴所有高亮洞的下方，只留 8px 呼吸缝。
      // 注意：同一破绽可能有多个热区（如 game4 jietu 的「内部消息/看完删除」拆成两块），
      // 不能只按 target 单个矩形算，否则对话框会压在另一个热区上挡住破绽。
      const holesBottom = holeRects.length
        ? Math.max.apply(null, holeRects.map((hr) => hr.t + hr.h))
        : top + height;
      const holesTop = holeRects.length
        ? Math.min.apply(null, holeRects.map((hr) => hr.t))
        : top;
      if (s.opts.panelTopOverride != null) {
        // 调用方指定对话框位置（如音视频通话下方的空白区）
        panelTop = s.opts.panelTopOverride;
      } else if (s.opts.panelInHole) {
        // 对话框直接放进高亮区内部（如资料页底部空白块），不跑到页面顶部挡住头像资料
        panelTop = holesTop + Math.max(8, (holesBottom - holesTop - panelH) / 2);
      } else {
        panelTop = holesBottom + 8;
        // 下方空间不够则翻到最上面那个洞的上方，仍保持近距离
        if (panelTop + panelH > vh - BOTTOM_GAP) panelTop = holesTop - panelH - 8;
      }
      panelTop = clamp(panelTop);
    } else {
      // 普通引导提示有手指，放在手指下方；空间不够则放到高亮区上方
      panelTop = handTop + handSize + 10;
      if (panelTop + panelH > vh - BOTTOM_GAP) panelTop = top - panelH - 12;
      panelTop = clamp(panelTop);
    }
    panel.style.left = `${panelLeft}px`;
    panel.style.top = `${panelTop}px`;

    // 「关闭提示」按钮：默认放在对话框右下角的下方（右边缘与对话框右边缘对齐）。
    // 若该位置压住了高亮区（洞）→ 改放对话框内部右上角；若下方空间不够 → 退到屏幕右上角。
    const closeBtn = root.querySelector("#gtip-close");
    if (closeBtn && closeBtn.style.display !== "none") {
      const closeW = closeBtn.offsetWidth || 120;
      const closeH = closeBtn.offsetHeight || 38;
      // 默认：对话框右下角下面，右边缘对齐对话框右边缘
      let cLeft = panelLeft + panelW - closeW;
      let cTop = panelTop + panelH + 6;
      // 判断默认位置是否与任一高亮洞重叠（按钮压住高亮内容）
      const overlapsHole = holeRects.some((hr) =>
        !(cLeft + closeW <= hr.l || cLeft >= hr.l + hr.w ||
          cTop + closeH <= hr.t || cTop >= hr.t + hr.h)
      );
      if (overlapsHole) {
        // 下方压住高亮区（如朋友圈动态紧贴提示框下方）→ 放到对话框上方右侧，
        // 不能塞进对话框内部，否则会盖住提示文字。
        cLeft = panelLeft + panelW - closeW;
        cTop = panelTop - closeH - 6;
        if (cTop < TOP_GAP) {
          // 上方也没空间 → 退到屏幕右上角
          cLeft = vw - closeW - 8;
          cTop = TOP_GAP + 2;
        }
      } else if (cTop + closeH > vh - 6) {
        // 下方空间不够 → 退到屏幕右上角
        cLeft = vw - closeW - 8;
        cTop = TOP_GAP + 2;
      }
      closeBtn.style.left = `${Math.max(6, Math.min(vw - closeW - 6, cLeft))}px`;
      closeBtn.style.top = `${Math.max(6, cTop)}px`;
      closeBtn.style.right = "auto";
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
    // 首次点击破绽（非回看、文本为「发现破绽」）：稍后在确认框定位后播放礼花大字动效
    const shouldCelebrate = isConfirm && !opts.__isReview && text.indexOf("发现破绽") >= 0;
    if (isConfirm) {
      // 确认框统一去掉开头的 ✅ 图标和「发现破绽：」前缀，只保留破绽的具体说明
      text = text.replace(/^✅\s*/, "").replace(/^发现破绽[:：]\s*/, "");
    }
    root.querySelector("#gtip-text").textContent = text;
    // 确定框显示确定按钮、隐藏手指；普通引导提示（无确定按钮）才显示手指。

    // 确认框给 panel 加标记类，CSS 里改成「文字在左、矩形确定按钮固定在右下角且底部对齐」
    root.querySelector("#gtip-panel").classList.toggle("is-confirm", isConfirm);
    root.querySelector("#gtip-confirm").style.display = isConfirm ? "" : "none";
    root.querySelector("#gtip-hand").style.display = isConfirm ? "none" : "";
    // 关闭提示按钮只在普通引导提示上出现；「发现破绽」确认框靠绿色确定按钮关闭，不显示关闭提示
    root.querySelector("#gtip-close").style.display = isConfirm ? "none" : "";

    // 先把目标滚到可视区中央，确保图片等目标完整可见后再提示
    // （剧情对话的圆形高亮是固定定位的合成目标，不需要滚动页面）
    if (!opts.noScroll) scrollTargetToCenter(targetEl);

    // 高亮框点击处理：clickTarget 模式点到目标（多个洞事件委托到容器）
    const holesWrap = root.querySelector("#gtip-holes");
    holesWrap.onclick = (e) => {
      e.stopPropagation();
      const s = state;
      if (!s) return;
      if (s.opts.mode === "clickTarget" || s.opts.mode === "anyClick") {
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
    // 首次发现的庆祝动效：此时确认框已定位，大字可智能避开确认框，放在破绽附近
    if (shouldCelebrate) {
      playCelebrate(targetEl, root.querySelector("#gtip-panel"));
    }
    // 图片可能尚未加载完、高度会在下一帧变化；滚动+定位都再走一次，保证最终完整居中
    requestAnimationFrame(() => {
      if (state && !state.opts.noScroll) scrollTargetToCenter(targetEl);
      if (state) position(state);
    });
    // 目标所在容器可能有入场动画（如 overlay 上滑），getBoundingClientRect 在动画期间会持续变化。
    // 聚光显示期间持续跟随目标，动画结束后自然稳定，避免高亮框留在旧位置显得歪斜。
    // freezeTarget：目标自身带循环动画（如右上角群聊按钮上下浮动）时停止跟随，
    // 高亮框/提示框固定在无动画基准位置，不随目标一起跳动。
    if (!state.opts.freezeTarget) startFollowTarget(targetEl);
  }

  function startFollowTarget(targetEl) {
    stopFollowTarget();
    function tick() {
      if (!state || state.targetEl !== targetEl || !root.classList.contains("show")) {
        stopFollowTarget();
        return;
      }
      const r = targetEl.getBoundingClientRect && targetEl.getBoundingClientRect();
      if (r) {
        const sig = `${r.left.toFixed(1)}|${r.top.toFixed(1)}|${r.width.toFixed(1)}|${r.height.toFixed(1)}`;
        if (sig !== lastFollowRect) {
          lastFollowRect = sig;
          position(state);
        }
      }
      followRaf = requestAnimationFrame(tick);
    }
    followRaf = requestAnimationFrame(tick);
  }

  function stopFollowTarget() {
    if (followRaf !== null) {
      cancelAnimationFrame(followRaf);
      followRaf = null;
    }
    lastFollowRect = null;
  }

  function hide() {
    if (root) root.classList.remove("show");
    stopFollowTarget();
    // 恢复回看期间临时去掉的红框样式（点确定/关闭聚光后，红框重新出现）
    if (hiddenTargetEl) {
      if (hiddenTargetClasses && hiddenTargetClasses.length) {
        hiddenTargetEl.classList.add(...hiddenTargetClasses);
      }
      hiddenTargetEl = null;
      hiddenTargetClasses = null;
    }
    state = null;
  }

  function isActive() {
    return !!(state && root && root.classList.contains("show"));
  }

  // 带「确定」的破绽说明对话框：显示「发现破绽：xxxx」，点确定后执行 onConfirm。
  // 回看场景不传 onConfirm（只关闭）；引导点击后的确认场景传回调执行后续动作。
  function showReview(targetEl, text, onConfirm, extraOpts) {
    show(targetEl, Object.assign({
      text: text || "发现破绽：这里有一个问题",
      mode: "confirm",
      pad: 10,
      __isReview: true, // 回看已找到破绽：不播放首次发现的礼花动效
      onConfirm: typeof onConfirm === "function" ? onConfirm : () => {},
    }, extraOpts || {}));
    // 回看期间临时去掉目标上的「红框样式 class」（只去掉边框，不隐藏内容），
    // 让界面只剩聚光高亮 + 确认框；点「确定」后 hide() 恢复红框 class。
    // 用去掉 class 而不是 opacity:0，避免把整个破绽区域内容一起隐藏成空白。
    if (targetEl && targetEl.classList) {
      const redFrameClasses = Array.from(targetEl.classList).filter((c) =>
        /revealed|flaw-revealed|found|hit/i.test(c),
      );
      if (redFrameClasses.length) {
        hiddenTargetEl = targetEl;
        hiddenTargetClasses = redFrameClasses;
        redFrameClasses.forEach((c) => targetEl.classList.remove(c));
      }
    }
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
    // 新规则：只按「8 秒内没点到目标」提示，取消点错 N 次立即弹
    const wrongThreshold = cfg.wrongThreshold ?? Infinity;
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

// ============================================================
// 通用「按下效果后再执行」小工具：给选项按钮、结算页按钮复用。
// 参考「选择章节」里的返回按钮：先加 .pressed 让下沉动画可见，180ms 后再执行原动作。
// ============================================================
function withPress(btn, action, delay = 180) {
  if (!btn || btn.classList.contains("pressed")) return;
  btn.classList.add("pressed");
  setTimeout(() => {
    btn.classList.remove("pressed");
    if (typeof action === "function") action();
  }, delay);
}
