/* 可视化小游戏工作室 · 编辑器逻辑 */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = (p) => p + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  let project = null;
  let currentSceneId = null;
  let selected = null;          // { kind:'component', sceneId, compId } | { kind:'scene', sceneId }
  let templates = [];
  let assets = { images: [], audio: [] };
  let dirty = false;
  let player = null;

  function toast(msg, err) {
    const t = $("#toast"); t.textContent = msg; t.className = "toast show" + (err ? " error" : "");
    clearTimeout(toast._t); toast._t = setTimeout(() => (t.className = "toast"), 2800);
  }
  function markDirty() { dirty = true; $("#saveState").textContent = "● 未保存"; $("#saveState").classList.add("dirty"); }
  function markSaved() { dirty = false; $("#saveState").textContent = "已保存"; $("#saveState").classList.remove("dirty"); }
  const scene = (id) => project.scenes.find((s) => s.id === id);
  const curScene = () => scene(currentSceneId);
  const comp = () => {
    if (!selected || selected.kind !== "component") return null;
    const s = scene(selected.sceneId);
    return s && s.components.find((c) => c.id === selected.compId);
  };

  // ---------- 项目 ----------
  function newProject() {
    const s = { id: uid("s"), name: "开场场景", bgm: "", components: [] };
    project = { id: uid("game"), title: "我的小游戏", groupName: "相亲相爱一家人", theme: "wechat", bgm: "", scenes: [s] };
    currentSceneId = s.id; selected = null;
    $("#projectTitle").value = project.title;
    renderAll(); markDirty();
  }

  async function loadProject(id) {
    const r = await fetch("/api/project/" + encodeURIComponent(id));
    if (!r.ok) throw new Error("读取失败");
    project = await r.json();
    currentSceneId = project.scenes[0]?.id || null;
    selected = null;
    $("#projectTitle").value = project.title;
    renderAll(); markSaved();
  }

  async function refreshProjectList() {
    const r = await fetch("/api/projects");
    const list = await r.json();
    const sel = $("#projectSelect");
    sel.innerHTML = '<option value="">— 选择项目 —</option>' + list.map((p) => `<option value="${esc(p.id)}">${esc(p.title)}</option>`).join("");
  }

  async function save() {
    if (!project) return toast("还没有项目", true);
    project.title = $("#projectTitle").value || "未命名游戏";
    try {
      const r = await fetch("/api/project/" + encodeURIComponent(project.id), {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(project),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "保存失败");
      markSaved(); toast("✅ 已保存项目：" + project.title);
      refreshProjectList();
    } catch (e) { toast("保存失败：" + e.message, true); }
  }

  async function doExport() {
    if (!project) return toast("还没有项目", true);
    project.title = $("#projectTitle").value || "未命名游戏";
    try {
      const r = await fetch("/api/export", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(project) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "导出失败");
      toast("✅ 已导出 " + j.file);
      window.open(j.url, "_blank");
    } catch (e) { toast("导出失败：" + e.message, true); }
  }

  // ---------- 场景流程 ----------
  function renderFlow() {
    const list = $("#flowList");
    if (!project.scenes.length) { list.innerHTML = '<div class="muted">还没有场景，点下面添加</div>'; return; }
    list.innerHTML = project.scenes.map((s, i) => {
      const nextIdx = project.scenes.findIndex((x) => x.id === s.components[s.components.length - 1]?.next);
      return `<div class="flow-item ${s.id === currentSceneId ? "active" : ""}" data-sid="${s.id}" draggable="true">
        <div class="fi-top"><span class="fi-num">${i + 1}</span><span class="fi-name">${esc(s.name)}</span>
          <button class="fi-del" data-del="${s.id}" title="删除场景">✕</button></div>
        <div class="fi-meta">${s.components.length} 个组件${s.bgm ? " · 🔊BGM" : ""}</div>
        <div class="fi-next">${nextIdx >= 0 ? `↳ 跳转到 #${nextIdx + 1} ${esc(project.scenes[nextIdx].name)}` : "↳ 流程终点"}</div>
      </div>`;
    }).join('<div class="flow-arrow">↓</div>');

    list.querySelectorAll(".flow-item").forEach((el) => {
      el.addEventListener("click", () => selectScene(el.dataset.sid));
      el.querySelector("[data-del]").addEventListener("click", (e) => {
        e.stopPropagation();
        if (!confirm("删除这个场景？")) return;
        project.scenes = project.scenes.filter((s) => s.id !== el.dataset.sid);
        if (currentSceneId === el.dataset.sid) currentSceneId = project.scenes[0]?.id || null;
        selected = null; markDirty(); renderAll();
      });
      // 拖拽排序
      el.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/scene", el.dataset.sid); });
      el.addEventListener("dragover", (e) => { e.preventDefault(); el.classList.add("dragover"); });
      el.addEventListener("dragleave", () => el.classList.remove("dragover"));
      el.addEventListener("drop", (e) => {
        e.preventDefault(); el.classList.remove("dragover");
        const sid = e.dataTransfer.getData("text/scene");
        if (!sid || sid === el.dataset.sid) return;
        const from = project.scenes.findIndex((s) => s.id === sid);
        const to = project.scenes.findIndex((s) => s.id === el.dataset.sid);
        const [m] = project.scenes.splice(from, 1);
        project.scenes.splice(to, 0, m);
        markDirty(); renderAll();
      });
    });
  }

  function addScene() {
    const s = { id: uid("s"), name: "新场景 " + (project.scenes.length + 1), bgm: "", components: [] };
    project.scenes.push(s);
    currentSceneId = s.id; selected = { kind: "scene", sceneId: s.id };
    markDirty(); renderAll();
  }

  function selectScene(id) {
    stopPlay();
    currentSceneId = id;
    selected = { kind: "scene", sceneId: id };
    renderAll();
  }

  // ---------- 组件库 ----------
  function renderLib() {
    $("#libList").innerHTML = templates.map((t) => `
      <div class="lib-item" draggable="true" data-type="${t.type}">
        <div class="li-head"><span class="li-icon">${t.icon}</span><span class="li-name">${esc(t.name)}</span>
          <button class="li-add" data-add="${t.type}" title="添加到当前场景">＋</button></div>
        <div class="li-desc">${esc(t.desc)}</div>
      </div>`).join("");
    $("#libList").querySelectorAll(".lib-item").forEach((el) => {
      el.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/component", el.dataset.type));
      el.querySelector("[data-add]").addEventListener("click", () => {
        if (!currentSceneId) return alert("请先选择或添加场景");
        addComponent(el.dataset.type);
      });
    });
  }

  function addComponent(type, atIndex) {
    const tpl = templates.find((t) => t.type === type);
    if (!tpl) return;
    const c = { id: uid("c"), type, props: JSON.parse(JSON.stringify(tpl.defaults)), sfx: "", next: "" };
    const scene = project.scenes.find((s) => s.id === currentSceneId);
    if (!scene) return;
    if (atIndex === undefined) scene.components.push(c); else scene.components.splice(atIndex, 0, c);
    selected = { kind: "component", sceneId: currentSceneId, compId: c.id };
    markDirty(); renderAll();
  }

  // ---------- 中间预览 ----------
  function renderCenter() {
    const s = curScene();
    $("#sceneTitle").textContent = s ? `${s.name}（${s.components.length} 组件）` : "未选择场景";
    const strip = $("#componentStrip");
    strip.innerHTML = s ? s.components.map((c, i) => {
      const t = templates.find((x) => x.type === c.type);
      return `<div class="strip-chip ${selected && selected.compId === c.id ? "active" : ""}" data-ci="${i}">${t ? t.icon : "·"} ${i + 1}. ${t ? t.name : c.type}</div>`;
    }).join("") : "";
    strip.querySelectorAll("[data-ci]").forEach((el) => el.addEventListener("click", () => {
      selected = { kind: "component", sceneId: currentSceneId, compId: s.components[+el.dataset.ci].id };
      renderAll();
    }));

    // 编辑覆盖层：显示组件占位框，点选编辑
    const ov = $("#editOverlay");
    if (!s) { ov.innerHTML = '<div class="sel-comp" style="top:45%;left:10%;right:10%"><span class="sc-tag">请先添加场景</span></div>'; return; }
    ov.innerHTML = s.components.map((c, i) => {
      const t = templates.find((x) => x.type === c.type);
      const top = 44 + i * 76;
      const h = Math.max(52, Math.min(96, (c.props?.messages?.length || c.props?.lines?.length || c.props?.options?.length || 1) * 26 + 30));
      const isSel = selected && selected.compId === c.id;
      return `<div class="sel-comp ${isSel ? "selected" : ""}" data-ci="${i}" style="top:${top}px;left:12px;right:12px;height:${h}px">
        <span class="sc-tag">${i + 1}. ${t ? t.icon + " " + t.name : c.type}</span>
        <span class="sc-tools">
          <button data-up="${i}" title="上移">↑</button><button data-down="${i}" title="下移">↓</button>
        </span></div>`;
    }).join("");
    ov.querySelectorAll("[data-ci]").forEach((el) => el.addEventListener("click", (e) => {
      if (e.target.dataset.up !== undefined) { moveComp(+e.target.dataset.up, -1); return; }
      if (e.target.dataset.down !== undefined) { moveComp(+e.target.dataset.down, 1); return; }
      selected = { kind: "component", sceneId: currentSceneId, compId: s.components[+el.dataset.ci].id };
      renderAll();
    }));

    // 拖组件到手机插入
    ov.addEventListener("dragover", (e) => e.preventDefault());
    ov.addEventListener("drop", (e) => {
      e.preventDefault();
      const type = e.dataTransfer.getData("text/component");
      if (type) addComponent(type);
    });
  }

  function moveComp(i, dir) {
    const s = curScene(); const j = i + dir;
    if (j < 0 || j >= s.components.length) return;
    [s.components[i], s.components[j]] = [s.components[j], s.components[i]];
    markDirty(); renderAll();
  }

  function renderPreview() {
    const root = $("#previewRoot");
    if (window.StudioRuntime) { try { player && player.destroy(); } catch (_) {} player = null; }
    if (!project || !currentSceneId) { root.innerHTML = '<div style="padding:20px;color:#aaa">选择场景后显示预览</div>'; return; }
    if (!window.StudioRuntime) { root.innerHTML = '<div style="padding:20px;color:#aaa">运行时加载中…</div>'; return; }
    // 静态预览第一个组件，避免动画干扰编辑
    const s = curScene();
    const c0 = s.components[0];
    if (!c0) { root.innerHTML = '<div style="padding:20px;color:#aaa;text-align:center">场景为空<br>从左侧组件库添加组件</div>'; return; }
    root.innerHTML = "";
    const holder = document.createElement("div");
    holder.style.cssText = "width:100%;height:100%;pointer-events:none";
    root.appendChild(holder);
    try {
      player = StudioRuntime.mount(holder, { ...project, scenes: [s] }, { onExit() {} });
      // 静态快照：停在第一帧，保留所有消息，方便对照编辑
      player.clearTimers();
      if (c0.type === "chat") {
        const box = holder.querySelector(".sp-chat");
        if (box) {
          box.innerHTML = (c0.props.messages || []).map((m) => player.bubbleHtml(m)).join("");
          box.scrollTop = box.scrollHeight;
        }
      }
    } catch (e) { root.innerHTML = '<div style="padding:20px;color:#e5484d">预览出错：' + esc(e.message) + "</div>"; }
  }

  function playPreview() {
    stopPlay();
    if (!project || !currentSceneId) return;
    const root = $("#previewRoot");
    root.innerHTML = "";
    $("#editOverlay").style.display = "none";
    $("#btnPlay").style.display = "none"; $("#btnStop").style.display = "";
    player = StudioRuntime.mount(root, project, { onExit: stopPlay });
    player.goto(currentSceneId);
    // 监听场景变化以同步编辑焦点（可选）
  }
  function stopPlay() {
    try { player && player.destroy(); } catch (_) {}
    player = null;
    const root = $("#previewRoot"); if (root) root.innerHTML = "";
    const ov = $("#editOverlay"); if (ov) ov.style.display = "";
    const b1 = $("#btnPlay"), b2 = $("#btnStop");
    if (b1) b1.style.display = ""; if (b2) b2.style.display = "none";
  }

  // ---------- 属性面板 ----------
  function renderProps() {
    const body = $("#propsBody");
    $("#selInfo").textContent = "";
    if (!selected) {
      body.innerHTML = '<div class="empty-state"><div class="empty-icon">👉</div><div>选中一个组件或场景</div><div class="empty-sub">在这里编辑它的内容和行为</div></div>';
      return;
    }
    if (selected.kind === "scene") return renderSceneProps(body);
    const c = comp();
    if (!c) { body.innerHTML = ""; return; }
    $("#selInfo").textContent = c.type;
    const t = templates.find((x) => x.type === c.type);
    let html = `<div class="prop-section"><h4>基本信息</h4>
      <div class="pfield"><label>组件类型</label><input value="${esc(t ? t.name : c.type)}" disabled></div></div>`;
    html += propsFor(c);
    // 通用：跳转与音效
    const opts = [{ v: "", t: "— 无（顺序播放）—" }].concat(project.scenes.map((s, i) => ({ v: s.id, t: `#${i + 1} ${s.name}` })));
    html += `<div class="prop-section"><h4>行为</h4>
      <div class="pfield"><label>播放后跳转到</label><select data-p="next">${opts.map((o) => `<option value="${esc(o.v)}" ${c.next === o.v ? "selected" : ""}>${esc(o.t)}</option>`).join("")}</select>
        <small>留空则按顺序播放本场景后续组件</small></div>
      <div class="pfield"><label>本组件音效</label><select data-p="sfx"><option value="">— 无 —</option>${assets.audio.map((a) => `<option value="${esc(a)}" ${c.sfx === a ? "selected" : ""}>${esc(a.split("/").pop())}</option>`).join("")}</select></div>
    </div>
    <div class="prop-section"><button class="btn btn-danger btn-block" id="btnDelComp">🗑 删除此组件</button></div>`;
    body.innerHTML = html;
    bindProps(c);
  }

  function renderSceneProps(body) {
    const s = scene(selected.sceneId);
    $("#selInfo").textContent = "场景";
    body.innerHTML = `<div class="prop-section"><h4>场景设置</h4>
      <div class="pfield"><label>场景名称</label><input data-s="name" value="${esc(s.name)}"></div>
      <div class="pfield"><label>背景音乐 BGM</label><select data-s="bgm"><option value="">— 无 —</option>${assets.audio.map((a) => `<option value="${esc(a)}" ${s.bgm === a ? "selected" : ""}>${esc(a.split("/").pop())}</option>`).join("")}</select></div>
      <div class="pfield"><label>群聊/游戏标题</label><input data-s="groupName" value="${esc(project.groupName || "")}"></div>
    </div>
    <div class="prop-section"><h4>流程</h4><div class="muted">场景顺序即播放顺序；每个组件可单独设置跳转目标，形成分支。</div></div>`;
    body.querySelectorAll("[data-s]").forEach((el) => el.addEventListener("input", () => {
      const k = el.dataset.s;
      if (k === "groupName") project.groupName = el.value;
      else s[k] = el.value;
      markDirty(); renderFlow();
    }));
  }

  function propsFor(c) {
    const p = c.props;
    const sel = (key, list, cur) => `<select data-p="${key}">${list.map(([v, t]) => `<option value="${esc(v)}" ${cur === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
    const input = (key, label, val, extra) => `<div class="pfield"><label>${label}</label><input data-p="${key}" value="${esc(val ?? "")}" ${extra || ""}></div>`;
    const textarea = (key, label, val) => `<div class="pfield"><label>${label}</label><textarea data-p="${key}">${esc(val ?? "")}</textarea></div>`;
    const check = (key, label, val) => `<div class="pfield checkbox"><input type="checkbox" data-p="${key}" ${val ? "checked" : ""}><label>${label}</label></div>`;
    const imgSel = (key, label, val) => `<div class="pfield"><label>${label}</label><select data-p="${key}"><option value="">— 选择图片 —</option>${assets.images.map((a) => `<option value="${esc(a)}" ${val === a ? "selected" : ""}>${esc(a.split("/").pop())}</option>`).join("")}</select>${val ? `<small>当前：${esc(val)}</small>` : ""}</div>`;
    const sub = (title, items, fields, addLabel) => `<div class="prop-section"><h4>${title}</h4><div class="sub-list" data-sub="${items}">${(p[items] || []).map((it, i) => `
      <div class="sub-item" data-si="${i}"><div class="si-head"><b>#${i + 1}</b><button data-sdel="${items}:${i}">删除</button></div>
        ${fields.map((f) => f.type === "textarea"
          ? `<div class="pfield"><label>${f.label}</label><textarea data-sf="${items}:${i}:${f.key}">${esc(it[f.key] ?? "")}</textarea></div>`
          : f.type === "select"
            ? `<div class="pfield"><label>${f.label}</label><select data-sf="${items}:${i}:${f.key}">${f.options.map(([v, t]) => `<option value="${esc(v)}" ${it[f.key] === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></div>`
            : f.type === "check"
              ? `<div class="pfield checkbox"><input type="checkbox" data-sf="${items}:${i}:${f.key}" ${it[f.key] ? "checked" : ""}><label>${f.label}</label></div>`
              : `<div class="pfield"><label>${f.label}</label><input data-sf="${items}:${i}:${f.key}" value="${esc(it[f.key] ?? "")}"></div>`).join("")}
      </div>`).join("")}</div><button class="sub-add" data-sadd="${items}">＋ ${addLabel}</button></div>`;

    switch (c.type) {
      case "chat":
        return sub("消息列表", "messages", [
          { key: "sender", label: "发送人" },
          { key: "text", label: "文字", type: "textarea" },
          { key: "avatar", label: "头像(aunt/uncle/one_uncle/me)" },
          { key: "type", label: "类型", type: "select", options: [["text", "文字"], ["image", "图片"], ["share", "卡片"]] },
          { key: "delay", label: "延时(ms)" },
          { key: "isMe", label: "我发出(右侧)", type: "check" },
        ], "加一条消息");
      case "dialogue":
        return `<div class="prop-section"><h4>对话设置</h4>
          ${input("theme", "风格(wechat/dialogue)", p.theme)}
          ${imgSel("background", "背景图(可选)", p.background)}
          ${input("character", "角色头像emoji", p.character)}</div>` +
          sub("对话台词", "lines", [
            { key: "name", label: "说话人" },
            { key: "text", label: "台词", type: "textarea" },
          ], "加一句台词") +
          `<div class="hint-box">分支选项：用「分支选项」组件，或在台词里留空 next 由流程控制。</div>`;
      case "quiz":
        return `<div class="prop-section"><h4>题目</h4>
          ${textarea("title", "题干", p.title)}
          ${sub("选项", "options", [{ key: "label", label: "选项文字" }, { key: "value", label: "值(A/B/C)" }], "加一个选项")}
          ${input("correct", "正确答案的值", p.correct)}
          ${textarea("explain", "答对解析", p.explain)}
          ${textarea("wrongHint", "答错提示", p.wrongHint)}</div>`;
      case "choice":
        return `<div class="prop-section"><h4>分支</h4>${textarea("title", "提问", p.title)}</div>` +
          sub("选项与跳转", "options", [
            { key: "label", label: "选项文字" }, { key: "value", label: "值" },
            { key: "next", label: "跳转场景ID(可留空)" },
          ], "加一个选项");
      case "image":
        return `<div class="prop-section"><h4>图片</h4>
          ${imgSel("src", "图片", p.src)}
          ${input("caption", "标题", p.caption)}</div>` +
          sub("热点线索", "hotspots", [
            { key: "style", label: "定位(CSS,如 top:20%;left:10%;width:30%;height:20%)" },
            { key: "hint", label: "点击提示" },
          ], "加热点");
      case "button": return `<div class="prop-section"><h4>按钮</h4>${input("label", "按钮文字", p.label)}</div>`;
      case "text": return `<div class="prop-section"><h4>文字卡片</h4>${input("title", "标题", p.title)}${textarea("body", "正文", p.body)}</div>`;
      case "badge": return `<div class="prop-section"><h4>勋章</h4>${input("text", "勋章文字", p.text)}</div>`;
      case "toast": return `<div class="prop-section"><h4>提示气泡</h4>${textarea("text", "提示文字", p.text)}${input("duration", "显示时长(ms)", p.duration)}</div>`;
      case "audio": return `<div class="prop-section"><h4>音效</h4>${imgSel("src", "音频文件", p.src)}</div>`;
      case "ending":
        return `<div class="prop-section"><h4>结局</h4>${input("title", "标题", p.title)}${textarea("body", "正文", p.body)}${check("confetti", "礼花动画", p.confetti)}</div>` +
          sub("按钮", "actions", [{ key: "label", label: "按钮文字" }, { key: "href", label: "跳转网址(可选)" }, { key: "scene", label: "跳转场景ID(可选)" }], "加按钮");
      default: return "";
    }
  }

  function bindProps(c) {
    const body = $("#propsBody");
    body.querySelectorAll("[data-p]").forEach((el) => {
      const ev = el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input";
      el.addEventListener(ev, () => {
        const k = el.dataset.p;
        const v = el.type === "checkbox" ? el.checked : el.value;
        if (k === "next" || k === "sfx") c[k] = v; else c.props[k] = v;
        markDirty(); renderPreview(); if (k === "next") renderFlow();
      });
    });
    body.querySelectorAll("[data-sf]").forEach((el) => {
      const ev = el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input";
      el.addEventListener(ev, () => {
        const [key, i, field] = el.dataset.sf.split(":");
        c.props[key][+i][field] = el.type === "checkbox" ? el.checked : el.value;
        markDirty(); renderPreview();
      });
    });
    body.querySelectorAll("[data-sadd]").forEach((b) => b.addEventListener("click", () => {
      const key = b.dataset.sadd;
      if (!c.props[key]) c.props[key] = [];
      const tpl = templates.find((x) => x.type === c.type);
      const defaults = (tpl.defaults[key] && tpl.defaults[key][0]) || defaultSubItem(c.type, key);
      c.props[key].push(JSON.parse(JSON.stringify(defaults)));
      markDirty(); renderProps(); renderPreview();
    }));
    body.querySelectorAll("[data-sdel]").forEach((b) => b.addEventListener("click", () => {
      const [key, i] = b.dataset.sdel.split(":");
      c.props[key].splice(+i, 1);
      markDirty(); renderProps(); renderPreview();
    }));
    const del = $("#btnDelComp");
    if (del) del.addEventListener("click", () => {
      if (!confirm("删除这个组件？")) return;
      const s = scene(selected.sceneId);
      s.components = s.components.filter((x) => x.id !== c.id);
      selected = null; markDirty(); renderAll();
    });
  }
  function defaultSubItem(type, key) {
    const map = {
      messages: { sender: "家人", text: "新消息", avatar: "aunt", type: "text", delay: 800, isMe: false },
      lines: { name: "角色", text: "新台词" },
      options: { label: "新选项", value: "A", next: "" },
      hotspots: { style: "top:20%;left:20%;width:30%;height:20%", hint: "发现线索！" },
      actions: { label: "按钮", href: "", scene: "" },
    };
    return map[key] || {};
  }

  // ---------- 汇总渲染 ----------
  function renderAll() {
    renderFlow(); renderLib(); renderCenter(); renderProps(); renderPreview();
  }

  // ---------- 启动 ----------
  async function init() {
    try {
      const [t, a] = await Promise.all([fetch("/api/templates"), fetch("/api/assets")]);
      templates = await t.json(); assets = await a.json();
      await refreshProjectList();
      newProject();
      // 若有已保存项目，默认载入第一个
      const r = await fetch("/api/projects");
      const list = await r.json();
      if (list.length) await loadProject(list[0].id);
    } catch (e) { toast("初始化失败：" + e.message, true); }
  }

  // 事件绑定
  $("#btnNew").onclick = () => { if (dirty && !confirm("未保存的修改会丢失，继续？")) return; newProject(); };
  $("#btnSave").onclick = save;
  $("#btnExport").onclick = doExport;
  $("#btnAddScene").onclick = addScene;
  $("#projectSelect").onchange = async (e) => {
    if (e.target.value) { if (dirty && !confirm("未保存的修改会丢失，继续？")) return; await loadProject(e.target.value); }
  };
  $("#projectTitle").oninput = markDirty;
  document.querySelectorAll(".ltab").forEach((tab) => tab.onclick = () => {
    document.querySelectorAll(".ltab").forEach((x) => x.classList.remove("active"));
    tab.classList.add("active");
    $("#tabScenes").style.display = tab.dataset.tab === "scenes" ? "" : "none";
    $("#tabLib").style.display = tab.dataset.tab === "lib" ? "" : "none";
  });
  $("#btnPlay").onclick = playPreview;
  $("#btnStop").onclick = stopPlay;
  $("#btnAnalyze").onclick = () => $("#analyzeModal").style.display = "flex";
  document.querySelectorAll("[data-close]").forEach((b) => b.onclick = () => $("#analyzeModal").style.display = "none");
  document.querySelectorAll(".game-card").forEach((b) => b.onclick = async () => {
    $("#analyzeModal").style.display = "none";
    toast("正在拆解 " + b.dataset.game + " …");
    try {
      const r = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ game: b.dataset.game }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "拆解失败");
      await refreshProjectList();
      await loadProject(j.project.id);
      toast(`✅ 拆解完成：${j.project.scenes.length} 个场景`);
    } catch (e) { toast("拆解失败：" + e.message, true); }
  });

  init();
})();
