// 通用悬浮“提示”按钮（game2 的 HintButton 抽象，供 game1/game3/game4 复用）
// 依赖：页面骨架中存在 #hint-btn 元素；调用方提供 onHint 回调决定提示文案。
// 经典脚本，函数挂在全局作用域，需在各自 main.js 之前加载。

function hintButtonHtml() {
  return `
    <div class="wx-floating-btn" id="hint-btn">
      <span style="font-size: 16px; margin-right: 4px">💡</span><span>提示</span>
    </div>`;
}

function bindHintDrag(onHint) {
  const btn = document.getElementById("hint-btn");
  if (!btn) return;

  let dragging = false;
  let hasMoved = false;
  let startX = 0;
  let startY = 0;
  let initialX = 0;
  let initialY = 0;

  const getPoint = (e) =>
    e.touches && e.touches.length
      ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
      : { x: e.clientX, y: e.clientY };

  const onStart = (e) => {
    const p = getPoint(e);
    startX = p.x;
    startY = p.y;
    initialX = btn.offsetLeft;
    initialY = btn.offsetTop;
    dragging = true;
    hasMoved = false;
    if (e.type === "mousedown") {
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onEnd);
    }
  };

  const onMove = (e) => {
    if (!dragging) return;
    const p = getPoint(e);
    if (Math.abs(p.x - startX) > 5 || Math.abs(p.y - startY) > 5) {
      hasMoved = true;
      if (e.cancelable) e.preventDefault();
    }
    if (hasMoved) {
      const container = btn.parentElement;
      const maxX = Math.max(0, (container?.clientWidth || 0) - btn.offsetWidth);
      const maxY = Math.max(0, (container?.clientHeight || 0) - btn.offsetHeight);
      btn.style.left = `${Math.max(0, Math.min(initialX + p.x - startX, maxX))}px`;
      btn.style.top = `${Math.max(0, Math.min(initialY + p.y - startY, maxY))}px`;
      btn.style.right = "auto";
    }
  };

  const onEnd = () => {
    dragging = false;
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onEnd);
  };

  const onClick = (e) => {
    if (hasMoved) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (typeof onHint === "function") onHint();
  };

  btn.addEventListener("mousedown", onStart);
  btn.addEventListener("touchstart", onStart, { passive: true });
  btn.addEventListener("touchmove", onMove, { passive: false });
  btn.addEventListener("touchend", onEnd);
  btn.addEventListener("click", onClick);
}
