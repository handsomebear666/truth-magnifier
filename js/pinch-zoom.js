// 图片核查页「双指捏合缩放 + 单指拖动」通用模块
// 作用容器：game1 .inspector-img-box / game3 .photo-box / game4 .g4-shot-image
// 红框是容器的绝对定位子元素，对容器做 transform 时红框会跟随图片一起缩放，坐标天然对齐。
// 同时禁止整页缩放由各 HTML 的 viewport(user-scalable=no) 负责。
(function () {
  "use strict";

  var SELECTOR = ".inspector-img-box, .photo-box, .g4-shot-image";
  var MIN = 1;
  var MAX = 4;
  var TAP_SLOP = 6; // 超过该位移视为拖动，不再触发红框点击

  var states = new WeakMap(); // el -> {s, tx, ty}
  var gesture = null;
  var lastMoved = false;

  function stateOf(el) {
    var st = states.get(el);
    if (!st) {
      st = { s: 1, tx: 0, ty: 0 };
      states.set(el, st);
    }
    return st;
  }

  function apply(el, st) {
    el.style.transformOrigin = "0 0";
    el.style.transform =
      "translate(" + st.tx + "px," + st.ty + "px) scale(" + st.s + ")";
  }

  function findContainer(target) {
    var el = target;
    while (el && el.nodeType === 1) {
      if (el.matches && el.matches(SELECTOR)) return el;
      el = el.parentNode;
    }
    return null;
  }

  function dist(a, b) {
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  }
  function mid(a, b) {
    return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
  }
  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  // 对外暴露：切换到新图片 / 重新打开核查页时重置缩放
  window.PinchZoom = {
    reset: function (root) {
      var scope = root || document;
      var nodes = [];
      if (scope.matches && scope.matches(SELECTOR)) nodes.push(scope);
      if (scope.querySelectorAll) {
        nodes = nodes.concat(Array.prototype.slice.call(scope.querySelectorAll(SELECTOR)));
      }
      nodes.forEach(function (el) {
        var st = stateOf(el);
        st.s = 1;
        st.tx = 0;
        st.ty = 0;
        apply(el, st);
      });
      gesture = null;
      lastMoved = false;
    },
  };

  function beginGesture(el, touches, keepMoved) {
    var st = stateOf(el);
    var rect = el.getBoundingClientRect();
    // 未变换前的左上角 client 坐标（origin 为 0 0，故 rect.left = C.x + tx）
    var C = { x: rect.left - st.tx, y: rect.top - st.ty };
    var multi = touches.length >= 2;
    var g = {
      el: el,
      C: C,
      s0: st.s,
      t0x: st.tx,
      t0y: st.ty,
      moved: keepMoved ? !!(gesture && gesture.moved) : false,
      mode: multi ? "pinch" : "pan",
      startX: touches[0].clientX,
      startY: touches[0].clientY,
    };
    if (multi) {
      g.d0 = dist(touches[0], touches[1]) || 1;
      g.m0 = mid(touches[0], touches[1]);
      g.p0 = {
        x: (g.m0.x - C.x - st.tx) / st.s,
        y: (g.m0.y - C.y - st.ty) / st.s,
      };
    } else {
      g.m0 = { x: touches[0].clientX, y: touches[0].clientY };
    }
    gesture = g;
  }

  document.addEventListener(
    "touchstart",
    function (e) {
      lastMoved = false; // 新的一次触摸序列开始
      var el = findContainer(e.target);
      if (!el || e.touches.length === 0) return;
      // 浏览器逐指派发 touchstart：第一指先 pan，第二指按下时升级为 pinch，
      // 因此每次 touchstart 都重新初始化手势（保留已发生的移动标记）。
      beginGesture(el, e.touches, true);
    },
    { passive: true },
  );

  document.addEventListener(
    "touchmove",
    function (e) {
      if (!gesture) return;
      var g = gesture;
      var st = stateOf(g.el);

      if (e.touches.length >= 2 && g.mode === "pinch") {
        var d = dist(e.touches[0], e.touches[1]);
        var m = mid(e.touches[0], e.touches[1]);
        var s = clamp((g.s0 * d) / g.d0, MIN, MAX);
        st.s = s;
        // 让初始捏合锚点 p0 始终跟随当前两指中点 m
        st.tx = m.x - g.C.x - s * g.p0.x;
        st.ty = m.y - g.C.y - s * g.p0.y;
        g.moved = true;
        apply(g.el, st);
        e.preventDefault();
      } else if (e.touches.length === 1 && g.mode === "pan" && st.s > 1.001) {
        // 放大后单指拖动图片
        var t = e.touches[0];
        st.tx = g.t0x + (t.clientX - g.m0.x);
        st.ty = g.t0y + (t.clientY - g.m0.y);
        if (
          Math.abs(t.clientX - g.startX) > TAP_SLOP ||
          Math.abs(t.clientY - g.startY) > TAP_SLOP
        ) {
          g.moved = true;
        }
        apply(g.el, st);
        e.preventDefault();
      } else if (e.touches.length === 1) {
        // 未放大时单指：不做平移，仅记录是否为拖动（拖动不触发点击）
        var t2 = e.touches[0];
        if (
          Math.abs(t2.clientX - g.startX) > TAP_SLOP ||
          Math.abs(t2.clientY - g.startY) > TAP_SLOP
        ) {
          g.moved = true;
        }
      }
    },
    { passive: false },
  );

  function endGesture() {
    if (gesture) {
      lastMoved = gesture.moved || lastMoved;
      gesture = null;
    }
  }
  document.addEventListener("touchend", endGesture, { passive: true });
  document.addEventListener("touchcancel", endGesture, { passive: true });

  // 拖动/捏合产生的 click 不应触发红框点击（捕获阶段拦截，先于各游戏的委托监听）
  document.addEventListener(
    "click",
    function (e) {
      if (lastMoved) {
        e.preventDefault();
        e.stopPropagation();
        lastMoved = false;
      }
    },
    true,
  );
})();
