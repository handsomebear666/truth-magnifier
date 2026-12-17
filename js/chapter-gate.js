// 章节闸门点击推进：点聊天区任意位置推进剧情，滑动（查看聊天）不算。
// 通过 pointerdown → pointerup 的位移与时长区分「点」和「滑」。
window.ChapterTapGate = (function () {
  function install(root, getState, onAdvance) {
    if (!root) return;
    let startX = 0, startY = 0, startTime = 0, tracking = false;

    // 顶部返回键、底部输入栏、提示按钮等保留自身行为，不触发推进
    const isControl = (el) =>
      el &&
      el.closest &&
      el.closest(
        "[data-action], .msg-image, a, .wechat-header, .wechat-bottom, .hint-btn, button",
      );

    root.addEventListener("pointerdown", (e) => {
      if (!getState().awaitingContinue) return;
      if (isControl(e.target)) return;
      tracking = true;
      startX = e.clientX;
      startY = e.clientY;
      startTime = Date.now();
    }, { passive: true });

    root.addEventListener("pointerup", (e) => {
      if (!tracking) return;
      tracking = false;
      if (!getState().awaitingContinue) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const dur = Date.now() - startTime;
      // 位移超过 12px 视为滑动（玩家在看聊天），长按也不算点击
      if (dist <= 12 && dur < 500) onAdvance();
    }, { passive: true });

    root.addEventListener("pointercancel", () => { tracking = false; }, { passive: true });
  }

  return { install };
})();
