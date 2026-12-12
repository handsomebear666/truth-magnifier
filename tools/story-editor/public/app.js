/* game3 对话编辑器前端逻辑 */
(function () {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const sceneList = $("#sceneList");
  const editList = $("#editList");
  const chat = $("#chat");

  // assets.js 用 const 声明 ASSETS（全局词法绑定，不会挂到 window 上）
  const ASSETS_ROOT = typeof ASSETS !== "undefined" ? ASSETS : {};
  const AVATARS = ASSETS_ROOT.AVATARS || {};
  const IMAGES = ASSETS_ROOT.IMAGES || {};
  const COVERS = ASSETS_ROOT.COVERS || {};

  // 把 ASSETS.AVATARS.xxx / ASSETS.IMAGES.xxx 这类引用求值成真实路径
  function resolveAsset(expr) {
    if (typeof expr !== "string" || !expr.startsWith("ASSETS.")) return expr || "";
    const parts = expr.split(".");
    let obj = ASSETS_ROOT;
    for (let i = 1; i < parts.length && obj; i++) obj = obj[parts[i]];
    return typeof obj === "string" ? obj : "";
  }

  let data = null;             // 服务端返回的剧本
  let currentKey = null;       // 当前场景
  let working = [];            // 当前场景的工作副本（含 preview 字段）
  let original = [];           // 上次保存时的快照，用于计算 dirty
  let pendingOps = {};         // sceneKey -> { [index]: {field: value} } 字段改动
  let pendingDeletes = {};     // sceneKey -> Set(index)
  let pendingAdds = {};        // sceneKey -> [message]
  let deletedOriginal = {};    // sceneKey -> Set(原始下标)，预览用

  let playing = false;
  let playTimers = [];

  function toast(msg, isError) {
    const el = $("#toast");
    el.textContent = msg;
    el.className = "toast show" + (isError ? " error" : "");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => (el.className = "toast"), 2600);
  }

  function totalDirty() {
    return Object.keys(pendingOps).length + Object.keys(pendingDeletes).length + Object.keys(pendingAdds).length;
  }
  function sceneDirty(key) {
    return !!(pendingOps[key] || pendingDeletes[key] || pendingAdds[key]);
  }
  function updateDirtyUI() {
    const n = totalDirty();
    $("#dirtyState").textContent = n ? `${n} 个场景有未保存修改` : "无未保存修改";
    $("#dirtyState").classList.toggle("on", n > 0);
    $("#saveState").textContent = n ? "● 有未保存修改" : "已保存";
    $("#saveState").classList.toggle("dirty", n > 0);
    $("#btnReset").disabled = !sceneDirty(currentKey);
    document.querySelectorAll(".scene-item").forEach((el) => {
      el.classList.toggle("changed", sceneDirty(el.dataset.key));
    });
  }

  // ---------- 场景列表 ----------
  function renderSceneList(filter) {
    const q = (filter || "").trim().toLowerCase();
    sceneList.innerHTML = "";
    let shown = 0;
    data.groups.forEach((group) => {
      const scenes = data.scenes.filter(
        (s) => s.group === group && (!q || s.label.toLowerCase().includes(q) || s.key.toLowerCase().includes(q))
      );
      if (!scenes.length) return;
      const label = document.createElement("div");
      label.className = "group-label";
      label.textContent = group;
      sceneList.appendChild(label);
      scenes.forEach((s) => {
        shown++;
        const el = document.createElement("div");
        el.className = "scene-item" + (s.key === currentKey ? " active" : "");
        el.dataset.key = s.key;
        el.innerHTML = `<span class="dot"></span><span>${escapeHtml(s.label)}</span><span class="cnt">${s.count}</span>`;
        el.addEventListener("click", () => selectScene(s.key));
        sceneList.appendChild(el);
      });
    });
    if (!shown) sceneList.innerHTML = '<div class="loading">没有匹配的场景</div>';
    $("#sceneCount").textContent = `共 ${data.scenes.length} 个场景`;
    updateDirtyUI();
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function selectScene(key) {
    if (totalDirty() && currentKey && !confirm("当前有未保存的修改，切换场景后仍可通过顶栏统一保存。继续吗？")) return;
    stopPlay();
    currentKey = key;
    const scene = data.scenes.find((s) => s.key === key);
    working = scene.messages.map((m) => ({ ...m, fields: { ...m.fields }, preview: { ...m.preview } }));
    original = JSON.parse(JSON.stringify(working));
    // 应用本场景之前积累的改动
    (pendingOps[key] && Object.keys(pendingOps[key]).forEach((idx) => {
      Object.assign(working[+idx].fields, pendingOps[key][idx]);
    }));
    if (pendingDeletes[key]) pendingDeletes[key].forEach((idx) => (working[+idx]._deleted = true));
    if (pendingAdds[key]) pendingAdds[key].forEach((m, i) => working.push({ index: -1, uid: "new" + (++addedSeq), fields: m, _added: true }));

    $("#previewLabel").textContent = scene.label;
    $("#btnAdd").disabled = false;
    renderSceneList($("#searchScene").value);
    renderEditors();
    renderChat();
  }

  // ---------- 右侧编辑器 ----------
  function msgType(m) {
    const f = m.fields || {};
    if (f.type === "sys" || f.type === "time") return "系统消息";
    if (f.type === "image" || m.preview && m.preview.image) return "图片消息";
    if (f.type === "share" || f.title) return "转发卡片";
    return "文字消息";
  }

  function renderEditors() {
    editList.innerHTML = "";
    const visible = working.filter((m) => !m._deleted);
    if (!visible.length) {
      editList.innerHTML = '<div class="empty-state"><div class="empty-icon">🗑️</div><div>这个场景的消息都删掉了</div><div class="empty-sub">点右上角「＋ 加一条」重新添加</div></div>';
      return;
    }
    visible.forEach((m) => {
      const idx = m.index;
      const f = m.fields;
      const isNew = !!m._added;
      const pos = visible.indexOf(m) + 1;
      const card = document.createElement("div");
      card.className = "msg-editor" + (isNew || (original[idx] && JSON.stringify(original[idx].fields) !== JSON.stringify(f)) ? " changed" : "");
      card.dataset.uid = m.uid || ("orig" + idx);
      const typeText = isNew ? "新消息" : `第 ${pos} 条 · ${msgType(m)}`;
      card.innerHTML = `
        <div class="me-head">
          <span class="me-index">${isNew ? "+" : pos}</span>
          <span class="me-type">${escapeHtml(typeText)}</span>
          <span class="me-actions">
            <button class="icon-btn" data-act="up" title="上移">↑</button>
            <button class="icon-btn" data-act="down" title="下移">↓</button>
            <button class="icon-btn" data-act="del" title="删除">✕</button>
          </span>
        </div>
        <div class="me-body">
          <div class="field-row">
            <div class="field">
              <label>发送人</label>
              <select data-field="sender">
                ${["我", "三姑", "二大爷", "大舅", "系统"].map((n) => `<option${(f.sender || "") === n ? " selected" : ""}>${n}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>消息类型</label>
              <select data-field="type">
                ${[["text", "文字"], ["image", "图片"], ["share", "转发卡片"], ["sys", "系统提示"]].map(([v, n]) => `<option value="${v}"${(f.type || "text") === v ? " selected" : ""}>${n}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="field">
            <label>文字内容</label>
            <textarea data-field="text" placeholder="输入聊天内容…">${escapeHtml(f.text || "")}</textarea>
          </div>
          <div class="field-row" data-share-only=${f.type === "share" || f.title ? "1" : "0"} style="${f.type === "share" || f.title ? "" : "display:none"}">
            <div class="field"><label>卡片标题</label><input data-field="title" value="${escapeHtml(f.title || "")}" /></div>
            <div class="field"><label>来源</label><input data-field="source" value="${escapeHtml(f.source || "")}" /></div>
          </div>
          <div class="field-row">
            <div class="field"><label>头像（可留空自动匹配）</label>
              <input data-field="avatar" value="${escapeHtml(f.avatar || "")}" placeholder="aunt / uncle / one_uncle / me" />
              <small>三姑=aunt 二大爷=uncle 大舅=one_uncle 我=me</small>
            </div>
            <div class="field"><label>弹出延时 ms</label>
              <input data-field="delay" type="number" value="${f.delay !== undefined ? f.delay : ""}" placeholder="默认按 600ms/句" />
            </div>
          </div>
          <label class="toggle-row"><input type="checkbox" data-field="isMe" ${f.isMe ? "checked" : ""}/> 「我」发出的消息（显示在右侧）</label>
        </div>`;

      card.querySelectorAll("[data-field]").forEach((input) => {
        const event = input.tagName === "SELECT" || input.type === "checkbox" ? "change" : "input";
        input.addEventListener(event, () => {
          let value = input.value;
          if (input.type === "checkbox") value = input.checked;
          if (input.dataset.field === "isMe") {
            f.isMe = !!value;
          } else {
            f[input.dataset.field] = value;
          }
          if (input.dataset.field === "type") {
            renderEditors(); // 重排显示字段
            return;
          }
          if (input.dataset.field === "sender" && value === "我") {
            f.isMe = true;
            const cb = card.querySelector('[data-field="isMe"]');
            if (cb) cb.checked = true;
            recordEdit(idx, "isMe", true);
          }
          recordEdit(idx, input.dataset.field, f[input.dataset.field]);
          card.classList.add("changed");
          renderChat();
        });
      });
      card.querySelector('[data-act="del"]').addEventListener("click", () => deleteMsg(m));
      card.querySelector('[data-act="up"]').addEventListener("click", () => moveMsg(m, -1));
      card.querySelector('[data-act="down"]').addEventListener("click", () => moveMsg(m, 1));
      editList.appendChild(card);
    });
  }

  function recordEdit(idx, field, value) {
    if (idx < 0) return; // 新消息的改动直接存在 working 里
    if (!pendingOps[currentKey]) pendingOps[currentKey] = {};
    if (!pendingOps[currentKey][idx]) pendingOps[currentKey][idx] = {};
    pendingOps[currentKey][idx][field] = value;
    updateDirtyUI();
  }

  function deleteMsg(m) {
    if (!confirm("确定删除这条消息吗？保存后生效。")) return;
    if (m._added) {
      // 新增消息：从待新增列表里移除
      const arr = pendingAdds[currentKey] || [];
      const i = arr.indexOf(m.fields);
      if (i >= 0) arr.splice(i, 1);
      const wi = working.indexOf(m);
      if (wi >= 0) working.splice(wi, 1);
    } else {
      m._deleted = true;
      if (!pendingDeletes[currentKey]) pendingDeletes[currentKey] = new Set();
      pendingDeletes[currentKey].add(m.index);
      if (pendingOps[currentKey]) delete pendingOps[currentKey][m.index];
    }
    renderEditors();
    renderChat();
    updateDirtyUI();
  }

  // 上移/下移通过交换相邻两条消息的「内容」实现，语义直观且写回安全
  function moveMsg(m, dir) {
    const list = working.filter((x) => !x._deleted);
    const pos = list.indexOf(m);
    const target = pos + dir;
    if (target < 0 || target >= list.length) return;
    const other = list[target];
    const a = m.fields, b = other.fields;
    const tmp = JSON.parse(JSON.stringify(a));
    Object.keys(a).forEach((k) => delete a[k]);
    Object.assign(a, b);
    Object.keys(b).forEach((k) => delete b[k]);
    Object.assign(b, tmp);
    [m.preview, other.preview] = [other.preview, m.preview];
    [m._added, other._added] = [other._added, m._added];
    [m.uid, other.uid] = [other.uid, m.uid];
    if (!m._added) Object.keys(a).forEach((k) => recordEdit(m.index, k, a[k]));
    if (!other._added) Object.keys(b).forEach((k) => recordEdit(other.index, k, b[k]));
    renderEditors();
    renderChat();
  }

  let addedSeq = 0;
  function addMsg() {
    const fields = { sender: "三姑", text: "新消息内容", delay: 0 };
    const uid = "new" + (++addedSeq);
    working.push({ index: -1, uid, fields, preview: {}, _added: true });
    if (!pendingAdds[currentKey]) pendingAdds[currentKey] = [];
    pendingAdds[currentKey].push(fields);
    renderEditors();
    renderChat();
    updateDirtyUI();
    editList.scrollTop = editList.scrollHeight;
  }

  // ---------- 中间预览 ----------
  function avatarFor(f) {
    if (f.avatar && AVATARS[f.avatar]) return AVATARS[f.avatar];
    const map = { 我: AVATARS.me, 三姑: AVATARS.aunt, 二大爷: AVATARS.uncle, 大舅: AVATARS.one_uncle };
    return map[f.sender] || AVATARS.aunt;
  }

  function bubbleHtml(m) {
    const f = m.fields;
    if (f.type === "sys" || f.type === "time") {
      return `<div class="sys-msg"><span>${escapeHtml(f.text || "")}</span></div>`;
    }
    const isMe = !!f.isMe || f.sender === "我";
    const cls = "msg-row" + (isMe ? " me" : "") + ((f.extraClass || "").includes("fail-msg") ? " fail-msg" : "");
    let inner = "";
    if (f.type === "image" || (m.preview && m.preview.image)) {
      const src = resolveAsset((m.preview && m.preview.image) || "") || IMAGES.oa_icon;
      inner = `<img class="msg-image" src="${src}" alt="图片" />`;
    } else if (f.type === "share" || f.title) {
      const cover = resolveAsset((m.preview && m.preview.cover) || "") || COVERS.article_cover;
      inner = `<div class="share-card">
        <div class="share-title">${escapeHtml(f.title || "")}</div>
        <div class="share-body"><div class="share-desc">${escapeHtml(f.desc || "")}</div><img class="share-thumb" src="${cover}" /></div>
        <div class="share-source">${escapeHtml(f.source || "")}</div>
      </div>`;
    } else {
      inner = escapeHtml(f.text || "");
    }
    const bubbleCls = "bubble" + (f.type === "image" ? " image" : f.type === "share" || f.title ? " share" : "");
    return `<div class="${cls}">
      <img class="avatar" src="${avatarFor(f)}" alt="" />
      <div class="msg-main">
        ${isMe ? "" : `<div class="msg-name">${escapeHtml(f.sender || "")}</div>`}
        <div class="${bubbleCls}">${inner}</div>
      </div>
    </div>`;
  }

  function renderChat(limit) {
    const visible = working.filter((m) => !m._deleted);
    const items = limit === undefined ? visible : visible.slice(0, limit);
    chat.innerHTML = items.map(bubbleHtml).join("") || '<div class="sys-msg"><span>（空场景）</span></div>';
    chat.scrollTop = chat.scrollHeight;
  }

  function stopPlay() {
    playTimers.forEach(clearTimeout);
    playTimers = [];
    playing = false;
    $("#btnPlay").textContent = "▶ 从头演示一遍";
    renderChat();
  }

  function playChat() {
    stopPlay();
    playing = true;
    $("#btnPlay").textContent = "⏹ 停止演示";
    const visible = working.filter((m) => !m._deleted);
    let t = 0;
    visible.forEach((m, i) => {
      const delay = m.fields.delay !== undefined && m.fields.delay !== "" ? Number(m.fields.delay) : i * 600;
      t += delay;
      playTimers.push(setTimeout(() => {
        if (!playing) return;
        renderChat(i + 1);
        if (i === visible.length - 1) {
          playing = false;
          $("#btnPlay").textContent = "▶ 从头演示一遍";
        }
      }, t));
    });
  }

  // ---------- 保存 / 还原 ----------
  async function save() {
    const ops = [];
    Object.entries(pendingOps).forEach(([scene, idxs]) => {
      Object.entries(idxs).forEach(([idx, fields]) => {
        Object.entries(fields).forEach(([field, value]) => {
          ops.push({ type: "set", scene, index: Number(idx), field, value });
        });
      });
    });
    Object.entries(pendingDeletes).forEach(([scene, set]) => {
      [...set].forEach((idx) => ops.push({ type: "delete", scene, index: idx }));
    });
    Object.entries(pendingAdds).forEach(([scene, msgs]) => {
      msgs.forEach((message) => ops.push({ type: "add", scene, message }));
    });
    if (!ops.length) { toast("没有需要保存的修改"); return; }
    if (!confirm(`将 ${ops.length} 处修改写入 story.js，并自动保留备份。确认保存？`)) return;
    try {
      const resp = await fetch("/api/scenes", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ops }),
      });
      const result = await resp.json();
      if (!resp.ok) throw new Error(result.error || "保存失败");
      toast(`✅ 已保存 ${result.changed} 处修改（备份：${result.backup}）`);
      pendingOps = {}; pendingDeletes = {}; pendingAdds = {};
      await loadData(currentKey);
    } catch (err) {
      toast("保存失败：" + err.message, true);
    }
  }

  async function restore() {
    if (!confirm("确定用 story.js.bak 还原剧本吗？当前所有未保存修改将丢失。")) return;
    try {
      const resp = await fetch("/api/restore", { method: "POST" });
      const result = await resp.json();
      if (!resp.ok) throw new Error(result.error || "还原失败");
      toast("✅ 已从备份还原");
      pendingOps = {}; pendingDeletes = {}; pendingAdds = {};
      await loadData(currentKey);
    } catch (err) {
      toast("还原失败：" + err.message, true);
    }
  }

  async function loadData(keepKey) {
    const resp = await fetch("/api/scenes");
    const result = await resp.json();
    if (!resp.ok) throw new Error(result.error || "读取失败");
    data = result;
    if (!keepKey || !data.scenes.find((s) => s.key === keepKey)) keepKey = data.scenes[0].key;
    renderSceneList($("#searchScene").value);
    selectSceneForce(keepKey);
  }

  function selectSceneForce(key) {
    currentKey = key;
    const scene = data.scenes.find((s) => s.key === key);
    working = scene.messages.map((m) => ({ ...m, fields: { ...m.fields }, preview: { ...m.preview } }));
    original = JSON.parse(JSON.stringify(working));
    $("#previewLabel").textContent = scene.label;
    $("#btnAdd").disabled = false;
    renderSceneList($("#searchScene").value);
    renderEditors();
    renderChat();
    updateDirtyUI();
  }

  // ---------- 启动 ----------
  $("#btnSave").addEventListener("click", save);
  $("#btnRestore").addEventListener("click", restore);
  $("#btnAdd").addEventListener("click", addMsg);
  $("#btnPlay").addEventListener("click", () => (playing ? stopPlay() : playChat()));
  $("#btnReset").addEventListener("click", () => {
    if (!confirm("撤销本场景所有未保存的改动？")) return;
    delete pendingOps[currentKey];
    delete pendingDeletes[currentKey];
    delete pendingAdds[currentKey];
    selectSceneForce(currentKey);
    updateDirtyUI();
  });
  $("#searchScene").addEventListener("input", (e) => renderSceneList(e.target.value));

  loadData().catch((err) => {
    sceneList.innerHTML = `<div class="loading" style="color:#e5484d">读取失败：${escapeHtml(err.message)}</div>`;
  });
})();
