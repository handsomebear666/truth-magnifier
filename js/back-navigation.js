// ============================================================
// 手机物理返回键 / 页面跳转统一处理（所有页面通用，经典脚本）
//
// 背景：应用内跳转一直用 location.replace，历史栈里只留当前页。
// 方案：在当前 URL 上压入一条「返回哨兵」。按返回键时哨兵先被弹出，
// popstate 在当前文档触发，由各页面决定关闭哪一层：
//   - 返回 true：已在本页处理（关闭提示 / 弹窗 / 子页面），重新压回哨兵；
//   - 返回字符串 URL：离开当前页，用 AppBack.navigate 的干净跳转；
//   - 返回 false：不接管，交给浏览器默认行为。
//
// AppBack.navigate(url) 供页面内按钮复用：先消费哨兵，再 replace 到目标页，
// 这样历史栈不会残留旧的游戏页；回到主页后再按返回键可直接退出。
// ============================================================
(function () {
  const STATE_KEY = "__truthMagnifierBackGuard";
  let handler = () => false;
  let installed = false;
  let pendingNav = null;

  function hasGuard() {
    try {
      return !!(window.history.state && window.history.state[STATE_KEY]);
    } catch (e) {
      return false;
    }
  }

  function ensureGuard() {
    if (hasGuard()) return;
    try {
      window.history.pushState({ [STATE_KEY]: true }, "", window.location.href);
    } catch (e) {
      // 某些 file:// 环境可能禁止 pushState；popstate 监听仍然可以工作。
    }
  }

  function replace(url) {
    window.location.replace(url);
  }

  // 干净的页面跳转：先弹出哨兵（同一 URL 的历史项），再用 replace 覆盖它。
  function navigate(url) {
    if (!url) return;
    if (hasGuard()) {
      pendingNav = url;
      try {
        // 哨兵被弹出时触发 popstate，那里再执行 replace，历史栈保持干净。
        window.history.back();
      } catch (e) {
        pendingNav = null;
        replace(url);
      }
    } else {
      replace(url);
    }
  }

  function install(fn) {
    if (typeof fn === "function") handler = fn;
    ensureGuard();
    if (installed) return;
    installed = true;

    window.addEventListener("popstate", () => {
      // 由 AppBack.navigate 触发的「先退一步再跳转」
      if (pendingNav) {
        const url = pendingNav;
        pendingNav = null;
        replace(url);
        return;
      }

      let result;
      try {
        result = handler();
      } catch (err) {
        console.error("[AppBack] 返回处理失败：", err);
        result = true;
      }

      if (typeof result === "string" && result) {
        navigate(result);
        return;
      }
      if (result === true) {
        // 本页已处理，重新压回哨兵，供下一次返回使用。
        ensureGuard();
      }
      // false：不接管，保持浏览器当前状态。
    });
  }

  window.AppBack = { install, navigate };
})();
