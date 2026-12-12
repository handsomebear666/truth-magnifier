/**
 * 可视化游戏工作室 · 通用运行时
 * 一套引擎驱动所有用编辑器制作的小游戏；预览与导出共用本文件。
 * 数据模型：project.scenes[] -> scene.components[]，组件按顺序播放，next 指定下一场景。
 */
(function (global) {
  "use strict";

  const ASSET_PREFIX = ""; // 导出后资源按项目根目录相对路径引用

  function esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function nl2br(s) { return esc(s).replace(/\n/g, "<br>"); }

  class StudioPlayer {
    constructor(el, project, opts = {}) {
      this.el = el;
      this.project = project;
      this.opts = opts;
      this.sceneId = null;
      this.timers = [];
      this.audio = null;
      this.bgm = null;
      this.state = {};       // 运行时变量（供条件跳转使用）
      this.el.classList.add("studio-player");
      this.el.innerHTML = `
        <div class="sp-header">
          <span class="sp-back" data-sp="back">‹</span>
          <span class="sp-title"></span>
          <span class="sp-more">⋯</span>
        </div>
        <div class="sp-stage"></div>`;
      this.el.querySelector(".sp-title").textContent = project.title || "小游戏";
      this.el.querySelector('[data-sp="back"]').addEventListener("click", () => {
        if (this.opts.onExit) this.opts.onExit();
      });
    }

    get stage() { return this.el.querySelector(".sp-stage"); }

    start(sceneId) { this.goto(sceneId || this.project.scenes[0]?.id); }

    goto(sceneId) {
      this.clearTimers();
      this.stopBgm();
      const scene = this.project.scenes.find((s) => s.id === sceneId);
      if (!scene) { this.renderEmpty("场景不存在：" + sceneId); return; }
      this.sceneId = sceneId;
      if (scene.bgm) this.playBgm(scene.bgm);
      this.playComponents(scene.components || [], 0);
    }

    renderEmpty(msg) {
      this.stage.innerHTML = `<div class="sp-placeholder">${esc(msg)}</div>`;
    }

    clearTimers() { this.timers.forEach(clearTimeout); this.timers = []; }
    later(fn, ms) { const t = setTimeout(fn, ms); this.timers.push(t); return t; }

    playSfx(src) {
      if (!src) return;
      try {
        const a = new Audio(src); a.volume = 0.8; a.play().catch(() => {});
      } catch (_) {}
    }
    playBgm(src) {
      if (!src) return;
      try {
        const a = new Audio(src); a.loop = true; a.volume = 0.35;
        a.play().catch(() => {});
        this.bgm = a;
      } catch (_) {}
    }
    stopBgm() { if (this.bgm) { try { this.bgm.pause(); } catch (_) {} this.bgm = null; } }

    playComponents(list, index) {
      if (index >= list.length) {
        // 场景播完：由组件的 next 决定去向（取最后一个带 next 的组件）
        return;
      }
      const c = list[index];
      this.renderComponent(c, () => this.playComponents(list, index + 1));
    }

    advance(next) {
      if (next) this.goto(next);
    }

    renderComponent(c, done) {
      const p = c.props || {};
      const finish = () => {
        this.playSfx(c.sfx);
        done();
      };
      switch (c.type) {
        case "chat": return this.renderChat(c, finish);
        case "dialogue": return this.renderDialogue(c, finish);
        case "quiz": return this.renderQuiz(c, finish);
        case "choice": return this.renderChoice(c, finish);
        case "image": return this.renderImage(c, finish);
        case "button": return this.renderButton(c, finish);
        case "text": return this.renderText(c, finish);
        case "badge": return this.renderBadge(c, finish);
        case "ending": return this.renderEnding(c, finish);
        case "toast": return this.renderToast(c, finish);
        case "audio": this.playSfx(p.src); return done();
        default: return done();
      }
    }

    // ---- 微信聊天：逐条气泡弹出 ----
    renderChat(c, done) {
      const msgs = c.props.messages || [];
      this.stage.innerHTML = `<div class="sp-chat"></div>`;
      const box = this.stage.querySelector(".sp-chat");
      let i = 0;
      const step = () => {
        if (i >= msgs.length) {
          const btn = document.createElement("button");
          btn.className = "sp-tap"; btn.textContent = c.next ? "继续 ›" : "知道了";
          btn.onclick = () => { this.advance(c.next); done(); };
          box.appendChild(btn);
          box.scrollTop = box.scrollHeight;
          return;
        }
        const m = msgs[i++];
        box.insertAdjacentHTML("beforeend", this.bubbleHtml(m));
        box.scrollTop = box.scrollHeight;
        this.later(step, m.delay !== undefined ? Number(m.delay) : 700);
      };
      step();
    }

    bubbleHtml(m) {
      const isMe = !!m.isMe;
      const avatar = m.avatar || "me";
      const avSrc = (global.ASSETS && global.ASSETS.AVATARS && global.ASSETS.AVATARS[avatar]) || "";
      let content;
      if (m.type === "image") {
        content = `<img src="${esc(m.image || "")}" style="max-width:180px;border-radius:6px">`;
      } else if (m.type === "share") {
        content = `<div class="share-card" style="width:200px;background:#fff;border-radius:7px;overflow:hidden;border:1px solid #e8e8e8">
          <div style="padding:9px;font-size:13px">${esc(m.title || "")}</div>
          <div style="padding:0 9px 8px;font-size:11px;color:#888">${esc(m.desc || "")}</div>
          <div style="border-top:1px solid #eee;padding:6px 9px;color:#999;font-size:11px">${esc(m.source || "")}</div></div>`;
      } else {
        content = nl2br(m.text || "");
      }
      return `<div class="sp-msg ${isMe ? "me" : ""}" style="display:flex;align-items:flex-start;gap:9px;${isMe ? "flex-direction:row-reverse" : ""}">
        ${avSrc ? `<img src="${avSrc}" style="width:38px;height:38px;border-radius:5px;object-fit:cover;background:#ddd">` : ""}
        <div style="max-width:72%;display:flex;flex-direction:column;gap:3px;${isMe ? "align-items:flex-end" : ""}">
          ${isMe ? "" : `<div style="font-size:11px;color:#999">${esc(m.sender || "")}</div>`}
          <div style="padding:9px 12px;border-radius:7px;font-size:14px;line-height:1.5;background:${isMe ? "#95ec69" : "#fff"}">${content}</div>
        </div></div>`;
    }

    // ---- 视觉小说对话：点击继续 / 分支选项 ----
    renderDialogue(c, done) {
      const lines = c.props.lines || [];
      const theme = c.props.theme || "dialogue";
      this.stage.innerHTML = theme === "wechat"
        ? `<div class="sp-chat"></div>`
        : `<div class="sp-scene" style="background:${esc(c.props.background || "#eef1f5")}">
             <div style="flex:1;display:flex;align-items:center;justify-content:center;font-size:64px">${esc(c.props.character || "🧑")}</div>
             <div class="sp-qcard" style="margin:12px;border-radius:12px 12px 0 0">
               <div class="sp-qtitle" id="sp-dtext"></div>
               <div class="sp-options" id="sp-dopts"></div>
             </div></div>`;
      const box = this.stage.querySelector(theme === "wechat" ? ".sp-chat" : "#sp-dopts");
      const textEl = this.stage.querySelector("#sp-dtext") || box;
      let i = 0;
      const show = () => {
        if (i >= lines.length) { done(); return; }
        const line = lines[i++];
        if (theme === "wechat") {
          box.insertAdjacentHTML("beforeend", this.bubbleHtml({ sender: line.name, text: line.text, avatar: line.name === "我" ? "me" : "aunt", isMe: line.name === "我" }));
          box.scrollTop = box.scrollHeight;
        } else {
          textEl.innerHTML = `<b>${esc(line.name || "")}</b><br>${nl2br(line.text || "")}`;
        }
        if (line.options && line.options.length) {
          box.innerHTML = "";
          line.options.forEach((o) => {
            const b = document.createElement("button");
            b.className = "sp-option"; b.textContent = o.text;
            b.onclick = () => {
              this.state.lastChoice = o.text;
              if (o.next) this.advance(o.next);
              else { done(); }
            };
            box.appendChild(b);
          });
        } else {
          const tap = document.createElement("button");
          tap.className = "sp-tap"; tap.textContent = i >= lines.length ? "继续 ›" : "点击继续 ›";
          const handler = () => { tap.remove(); show(); };
          tap.onclick = handler;
          if (theme === "wechat") box.appendChild(tap); else box.appendChild(tap);
        }
      };
      show();
    }

    // ---- 选择题：答对/答错反馈 + 自定义解释 ----
    renderQuiz(c, done) {
      const q = c.props;
      this.stage.innerHTML = `<div class="sp-panel" style="flex:1;overflow-y:auto;background:#f7f8fa;padding:18px;display:flex;flex-direction:column;justify-content:center;gap:12px">
        <div class="sp-qcard">
          <div class="sp-qlabel">请选择</div>
          <div class="sp-qtitle">${nl2br(q.title || "")}</div>
          <div class="sp-options" id="sp-qopts"></div>
          <div id="sp-qfb"></div>
        </div></div>`;
      const opts = this.stage.querySelector("#sp-qopts");
      const fb = this.stage.querySelector("#sp-qfb");
      (q.options || []).forEach((o) => {
        const b = document.createElement("button");
        b.className = "sp-option"; b.textContent = o.label;
        b.onclick = () => {
          const correct = o.value === q.correct;
          this.state.lastAnswer = o.value;
          b.classList.add(correct ? "correct" : "wrong");
          fb.innerHTML = `<div class="sp-feedback ${correct ? "ok" : ""}">${nl2br(correct ? (q.explain || q.correctHint || "回答正确！") : (q.wrongHint || "再想想~"))}</div>`;
          this.playSfx(correct ? (q.sfxCorrect || "") : (q.sfxWrong || ""));
          const next = document.createElement("button");
          next.className = "sp-btn primary"; next.style.cssText = "margin-top:12px;width:100%";
          next.textContent = correct ? (c.next ? "继续 ›" : "完成") : "重新选择";
          next.onclick = () => {
            if (correct) { this.advance(c.next); done(); }
            else { this.renderQuiz(c, done); }
          };
          fb.appendChild(next);
        };
        opts.appendChild(b);
      });
    }

    // ---- 分支选项（无对错） ----
    renderChoice(c, done) {
      const q = c.props;
      this.stage.innerHTML = `<div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:12px;padding:18px;background:#f7f8fa">
        <div class="sp-qcard"><div class="sp-qtitle">${nl2br(q.title || "")}</div>
        <div class="sp-options" id="sp-chopts"></div></div></div>`;
      const box = this.stage.querySelector("#sp-chopts");
      (q.options || []).forEach((o) => {
        const b = document.createElement("button");
        b.className = "sp-option"; b.textContent = o.label;
        b.onclick = () => { this.state.lastChoice = o.value; if (o.next) this.advance(o.next); else done(); };
        box.appendChild(b);
      });
    }

    // ---- 图片查看（可热点标注） ----
    renderImage(c, done) {
      const p = c.props;
      this.stage.innerHTML = `<div class="sp-viewer">
        <div class="sp-viewer-bar"><span class="sp-back" data-sp="close">‹ 返回</span><span>${esc(p.caption || "查看图片")}</span></div>
        <div class="sp-viewer-stage"><img src="${esc(p.src || "")}" alt=""/>
          ${(p.hotspots || []).map((h, i) => `<div class="sp-hotspot" data-i="${i}" style="${esc(h.style || "")}"></div>`).join("")}
        </div></div>`;
      this.stage.querySelectorAll(".sp-hotspot").forEach((el) => {
        el.onclick = () => {
          const h = p.hotspots[+el.dataset.i];
          const t = document.createElement("div");
          t.className = "sp-toast"; t.textContent = h.hint || "发现线索！";
          this.stage.appendChild(t);
          this.later(() => t.remove(), 2200);
          this.playSfx("success");
        };
      });
      this.stage.querySelector('[data-sp="close"]').onclick = () => { this.advance(c.next); done(); };
    }

    // ---- 按钮：点击触发跳转 ----
    renderButton(c, done) {
      this.stage.innerHTML = `<div style="flex:1;display:flex;align-items:center;justify-content:center;padding:18px;background:#f7f8fa">
        <button class="sp-btn primary" id="sp-mainbtn" style="max-width:280px">${esc(c.props.label || "继续")}</button></div>`;
      this.stage.querySelector("#sp-mainbtn").onclick = () => { this.advance(c.next); done(); };
    }

    // ---- 文字卡片 ----
    renderText(c, done) {
      this.stage.innerHTML = `<div class="sp-textcard"><div class="sp-tc-title">${esc(c.props.title || "")}</div>
        <div class="sp-tc-body">${nl2br(c.props.body || "")}</div></div>`;
    }

    // ---- 勋章动画 ----
    renderBadge(c, done) {
      this.stage.innerHTML = `<div class="sp-badge-wrap"><div class="sp-badge">
        <div class="sp-badge-icon">🏅</div><div class="sp-badge-text">${esc(c.props.text || "获得勋章")}</div></div></div>`;
      this.later(() => { this.advance(c.next); done(); }, 1400);
    }

    // ---- 提示气泡 ----
    renderToast(c, done) {
      this.stage.innerHTML = `<div class="sp-placeholder">…</div>`;
      const t = document.createElement("div");
      t.className = "sp-toast"; t.textContent = c.props.text || "提示";
      this.stage.appendChild(t);
      this.later(() => { t.remove(); this.advance(c.next); done(); }, Number(c.props.duration || 2000));
    }

    // ---- 结局/证书 ----
    renderEnding(c, done) {
      const p = c.props;
      this.stage.innerHTML = `<div class="sp-ending"><div class="sp-ending-card">
        <h2>${esc(p.title || "通关！")}</h2>
        <p>${nl2br(p.body || "")}</p>
        <div class="sp-ending-actions">
          ${(p.actions || []).map((a, i) => `<button class="sp-btn ${i === 0 ? "primary" : "ghost"}" data-i="${i}">${esc(a.label)}</button>`).join("")}
          ${!p.actions || !p.actions.length ? `<button class="sp-btn primary" data-i="restart">再玩一次</button>` : ""}
        </div></div></div>`;
      this.stage.querySelectorAll("[data-i]").forEach((b) => {
        b.onclick = () => {
          const key = b.dataset.i;
          if (key === "restart") this.start();
          else {
            const a = p.actions[+key];
            if (a.href) location.href = a.href;
            else if (a.scene) this.advance(a.scene);
            else this.start();
          }
          done();
        };
      });
      if (p.confetti !== false) this.confetti();
    }

    confetti() {
      const colors = ["#07c160", "#ffc107", "#ff5252", "#448aff", "#e040fb"];
      for (let i = 0; i < 50; i++) {
        const d = document.createElement("div");
        d.className = "sp-confetti";
        d.style.background = colors[i % colors.length];
        d.style.left = Math.random() * 100 + "%";
        d.style.setProperty("--tx", (Math.random() * 120 - 60) + "px");
        d.style.animationDelay = Math.random() * 0.5 + "s";
        this.stage.appendChild(d);
        this.later(() => d.remove(), 2200);
      }
    }

    destroy() {
      this.clearTimers(); this.stopBgm();
      this.el.innerHTML = "";
    }
  }

  global.StudioRuntime = {
    Player: StudioPlayer,
    mount(el, project, opts) { const p = new StudioPlayer(el, project, opts); p.start(); return p; },
    version: "1.0"
  };
})(window);
