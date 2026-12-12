/**
 * 可视化小游戏工作室 · 本地服务（零依赖）
 * 运行：node tools/studio/server.js  然后打开 http://localhost:8770
 *
 * API：
 *   GET  /api/templates               组件模板清单
 *   GET  /api/assets                  项目素材清单（图片/音频）
 *   GET  /api/projects                项目列表
 *   GET  /api/project/:id              读取项目
 *   POST /api/project/:id              保存项目
 *   POST /api/analyze                  解析现有 game 的 story.js → 拆解成组件项目
 *   POST /api/export                   导出独立可运行的 HTML 游戏
 *   GET  /preview/:id                  编辑器内预览页（注入 runtime + 项目数据）
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..", "..");
const PUBLIC = path.join(__dirname, "public");
const PROJECTS = path.join(__dirname, "projects");
const PORT = Number(process.env.PORT) || 8770;

fs.mkdirSync(PROJECTS, { recursive: true });

// ---------------- 组件模板 ----------------
const TEMPLATES = [
  { type: "chat", name: "微信聊天", icon: "💬", desc: "多条消息逐条弹出，支持文字/图片/卡片", defaults: { messages: [{ sender: "三姑", avatar: "aunt", text: "第一条消息", delay: 0 }] } },
  { type: "dialogue", name: "对话剧情", icon: "🎭", desc: "角色说话 + 点击继续 + 分支选项", defaults: { theme: "dialogue", lines: [{ name: "妈妈", text: "一句话剧情" }, { name: "系统", text: "做选择？", options: [{ text: "选项 A", next: "" }] }] } },
  { type: "quiz", name: "选择题", icon: "✅", desc: "单选答题，对错反馈与解析", defaults: { title: "题目？", options: [{ label: "A. 选项一", value: "A" }, { label: "B. 选项二", value: "B" }], correct: "A", explain: "解析文字", wrongHint: "再想想~" } },
  { type: "choice", name: "分支选项", icon: "🔀", desc: "无对错的剧情分支跳转", defaults: { title: "你要怎么做？", options: [{ label: "去查证", value: "a", next: "" }, { label: "先下单", value: "b", next: "" }] } },
  { type: "image", name: "图片查看", icon: "🖼️", desc: "全屏看图，可加热点线索", defaults: { src: "", caption: "查看图片", hotspots: [] } },
  { type: "button", name: "按钮跳转", icon: "🔘", desc: "点击按钮进入下一场景", defaults: { label: "继续" } },
  { type: "text", name: "文字卡片", icon: "📄", desc: "展示一段说明/科普文字", defaults: { title: "标题", body: "正文内容" } },
  { type: "badge", name: "勋章动画", icon: "🏅", desc: "通关奖励动画", defaults: { text: "识假小能手" } },
  { type: "toast", name: "提示气泡", icon: "💭", desc: "短暂显示一条提示", defaults: { text: "提示内容", duration: 2000 } },
  { type: "audio", name: "音效/BGM", icon: "🔊", desc: "播放一个音效", defaults: { src: "" } },
  { type: "ending", name: "结局证书", icon: "🎉", desc: "通关结局页，可配动作按钮", defaults: { title: "通关！", body: "恭喜完成", actions: [{ label: "再玩一次" }], confetti: true } },
];

// ---------------- 工具 ----------------
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".mp3": "audio/mpeg", ".gif": "image/gif",
};
function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
}
function projectPath(id) {
  if (!/^[\w\-]+$/.test(id)) throw new Error("项目 id 只能包含字母、数字、下划线、连字符");
  return path.join(PROJECTS, id + ".json");
}
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch (_) { return fallback; }
}
function newId(prefix) { return prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

// ---------------- 素材扫描 ----------------
function listAssets() {
  const out = { images: [], audio: [] };
  function walk(dir, rel) {
    if (!fs.existsSync(dir)) return;
    fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
      const full = path.join(dir, e.name);
      const r = rel + e.name;
      if (e.isDirectory()) walk(full, r + "/");
      else {
        if (/\.(png|jpe?g|svg|gif|webp)$/i.test(e.name)) out.images.push(r);
        else if (/\.(mp3|wav|ogg)$/i.test(e.name)) out.audio.push(r);
      }
    });
  }
  walk(path.join(ROOT, "assets"), "");
  return out;
}

// ---------------- 解析 story.js → 组件（自动拆解） ----------------
// 用 vm + ASSETS 桩执行 story.js，拿到纯数据对象，不修改源文件
function evalStory(game) {
  const file = path.join(ROOT, "js", game, "story.js");
  const src = fs.readFileSync(file, "utf8");
  // 任意深度的 ASSETS.X.Y 访问都返回空字符串
  const anyAsset = new Proxy(function () {}, { get: () => anyAsset });
  const ctx = { ASSETS: anyAsset, console };
  vm.createContext(ctx);
  vm.runInContext(src + "\n;globalThis.__RESULT__ = (typeof GAME_STORY!=='undefined'?GAME_STORY:null);", ctx);
  return ctx.__RESULT__;
}

function analyze(game) {
  if (!["game1", "game2", "game3"].includes(game)) throw new Error("不支持的游戏：" + game);
  const story = evalStory(game);
  if (!story) throw new Error("未找到 GAME_STORY");
  const scenes = [];
  const addChat = (name, arr) => {
    if (!Array.isArray(arr) || !arr.length) return;
    scenes.push({
      id: newId("s"), name, bgm: "",
      components: [{
        id: newId("c"), type: "chat",
        props: {
          messages: arr.map((m) => ({
            sender: m.sender || "", text: m.text || "", avatar: m.avatar || "",
            image: m.image || "", title: m.title || "", desc: m.desc || "",
            source: m.source || "", type: m.type || (m.image ? "image" : m.title ? "share" : "text"),
            isMe: !!m.isMe, delay: m.delay !== undefined ? m.delay : 800,
          })),
        },
        sfx: "", next: "",
      }],
    });
  };

  if (game === "game2") {
    // 视觉小说：scriptLines 按 nextId 串成分组
    const lines = story.scriptLines || [];
    const byId = Object.fromEntries(lines.map((l) => [l.id, l]));
    const visited = new Set();
    lines.forEach((line) => {
      if (visited.has(line.id)) return;
      const group = [];
      let cur = line;
      while (cur && !visited.has(cur.id)) {
        visited.add(cur.id);
        group.push({ name: cur.name || "系统", text: cur.text || "", emotion: cur.emotion || "", options: cur.options || [] });
        if (cur.options && cur.options.length) break;
        cur = byId[cur.nextId];
      }
      if (group.length) {
        scenes.push({ id: newId("s"), name: "对话 · " + (group[0].name || "开场"), bgm: "", components: [{
          id: newId("c"), type: "dialogue",
          props: { theme: "wechat", lines: group }, sfx: "", next: "",
        }] });
      }
    });
  } else {
    // game1 / game3：所有消息数组 → 聊天场景
    Object.entries(story).forEach(([key, val]) => {
      if (Array.isArray(val) && val.length && typeof val[0] === "object" && ("sender" in val[0] || "text" in val[0])) {
        addChat(key, val);
      }
    });
    // 错选剧情（对象里嵌 chat）
    Object.entries(story).forEach(([key, val]) => {
      if (val && typeof val === "object" && !Array.isArray(val)) {
        Object.entries(val).forEach(([k, sub]) => {
          if (sub && typeof sub === "object" && Array.isArray(sub.chat)) addChat(`${key}.${k}`, sub.chat);
          else if (Array.isArray(sub) && sub.length && typeof sub[0] === "object" && "sender" in sub[0]) addChat(`${key}.${k}`, sub);
        });
      }
    });
  }

  // 串起顺序：每个场景自动指向下一个
  scenes.forEach((s, i) => { s.components[s.components.length - 1].next = scenes[i + 1] ? scenes[i + 1].id : ""; });

  return {
    id: "imported-" + game,
    title: (game === "game1" ? "家庭保卫战" : game === "game2" ? "真假张阿姨" : "幸福一家人") + "（拆解导入）",
    groupName: story.title || "相亲相爱一家人",
    theme: game === "game2" ? "dialogue" : "wechat",
    bgm: "", scenes,
    meta: { source: game, analyzedAt: new Date().toISOString(), sceneCount: scenes.length },
  };
}

// ---------------- 导出独立 HTML ----------------
function exportHtml(project) {
  const runtimeJs = fs.readFileSync(path.join(PUBLIC, "runtime.js"), "utf8");
  const runtimeCss = fs.readFileSync(path.join(PUBLIC, "runtime.css"), "utf8");
  const data = JSON.stringify(project).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${(project.title || "小游戏").replace(/</g, "&lt;")}</title>
<style>
html,body{margin:0;height:100%;background:#ededed}
#game-root{width:100%;height:100%;max-width:420px;margin:0 auto;box-shadow:0 0 30px rgba(0,0,0,.12)}
${runtimeCss}
</style></head><body>
<div id="game-root"></div>
<script>
const GAME_PROJECT = ${data};
const PROJECT_ASSETS = ${JSON.stringify(listAssets())};
${runtimeJs}
window.addEventListener("DOMContentLoaded",function(){
  StudioRuntime.mount(document.getElementById("game-root"), GAME_PROJECT, {});
});
</script></body></html>`;
}

// ---------------- HTTP ----------------
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  const p = decodeURIComponent(u.pathname);
  let body = "";

  if (p === "/api/templates") return send(res, 200, JSON.stringify(TEMPLATES));
  if (p === "/api/assets") return send(res, 200, JSON.stringify(listAssets()));

  if (p === "/api/projects" && req.method === "GET") {
    const list = fs.readdirSync(PROJECTS).filter((f) => f.endsWith(".json")).map((f) => {
      const j = readJson(path.join(PROJECTS, f), {});
      return { id: j.id || f.replace(/\.json$/, ""), title: j.title || "未命名", scenes: (j.scenes || []).length, meta: j.meta || null };
    });
    return send(res, 200, JSON.stringify(list));
  }

  const pm = p.match(/^\/api\/project\/([\w\-]+)$/);
  if (pm && req.method === "GET") {
    try {
      const j = readJson(projectPath(pm[1]), null);
      return j ? send(res, 200, JSON.stringify(j)) : send(res, 404, JSON.stringify({ error: "项目不存在" }));
    } catch (e) { return send(res, 400, JSON.stringify({ error: e.message })); }
  }
  if (pm && req.method === "POST") {
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      try {
        const project = JSON.parse(body);
        project.id = pm[1];
        fs.writeFileSync(projectPath(pm[1]), JSON.stringify(project, null, 2), "utf8");
        return send(res, 200, JSON.stringify({ ok: true, id: pm[1] }));
      } catch (e) { return send(res, 400, JSON.stringify({ error: e.message })); }
    });
    return;
  }

  if (p === "/api/analyze" && req.method === "POST") {
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      try {
        const { game } = JSON.parse(body || "{}");
        const project = analyze(game);
        fs.writeFileSync(projectPath(project.id), JSON.stringify(project, null, 2), "utf8");
        return send(res, 200, JSON.stringify({ ok: true, project }));
      } catch (e) { return send(res, 400, JSON.stringify({ error: e.message })); }
    });
    return;
  }

  if (p === "/api/export" && req.method === "POST") {
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      try {
        const project = JSON.parse(body);
        const html = exportHtml(project);
        const name = (project.id || "my-game").replace(/[^\w\-]/g, "-");
        const out = path.join(ROOT, name + ".html");
        fs.writeFileSync(out, html, "utf8");
        return send(res, 200, JSON.stringify({ ok: true, file: path.basename(out), url: "/" + path.basename(out) }));
      } catch (e) { return send(res, 400, JSON.stringify({ error: e.message })); }
    });
    return;
  }

  // 预览页
  const prev = p.match(/^\/preview\/([\w\-]+)$/);
  if (prev) {
    const j = readJson(projectPath(prev[1]), null);
    if (!j) return send(res, 404, "项目不存在", "text/plain; charset=utf-8");
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%}</style></head><body>
      <script src="/runtime.js"><\/script><link rel="stylesheet" href="/runtime.css">
      <div id="root"></div><script>
        studioProject=${JSON.stringify(j).replace(/</g, "\\u003c")};
        window.addEventListener('DOMContentLoaded',function(){ StudioRuntime.mount(document.getElementById('root'),studioProject,{}); });
      <\/script></body></html>`;
    return send(res, 200, html, "text/html; charset=utf-8");
  }

  // 静态文件
  let file;
  if (p === "/") file = path.join(PUBLIC, "index.html");
  else if (p.startsWith("/tools/studio/")) file = path.join(PUBLIC, p.slice("/tools/studio/".length));
  else file = path.join(ROOT, p);
  const resolved = path.resolve(file);
  if (!resolved.startsWith(ROOT) && !resolved.startsWith(PUBLIC)) return send(res, 403, "Forbidden", "text/plain; charset=utf-8");
  fs.readFile(resolved, (err, buf) => {
    if (err) return send(res, 404, "Not Found", "text/plain; charset=utf-8");
    send(res, 200, buf, MIME[path.extname(resolved)] || "application/octet-stream");
  });
});

server.listen(PORT, () => {
  console.log(`\n  可视化小游戏工作室已启动`);
  console.log(`  打开浏览器访问： http://localhost:${PORT}\n`);
});
