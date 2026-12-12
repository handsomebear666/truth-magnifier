/**
 * game3 微信对话可视化编辑器 · 本地服务
 * 零依赖，Node.js 直接运行：node tools/story-editor/server.js
 *
 * 提供：
 *   GET  /                    编辑器页面
 *   GET  /api/scenes          解析 story.js，返回所有对话场景
 *   POST /api/scenes          把编辑写回 story.js（自动备份 story.js.bak）
 *   GET  /assets/...          静态托管项目素材（供预览头像使用）
 *
 * 设计要点：不重写 story.js，只对被修改的字段做「偏移替换」，
 * 注释、代码格式、ASSETS 引用、非对话逻辑全部原样保留。
 */
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const STORY_PATH = path.join(ROOT, "js", "game3", "story.js");
const BACKUP_PATH = STORY_PATH + ".bak";
const PUBLIC_DIR = path.join(__dirname, "public");
const PORT = Number(process.env.PORT) || 8765;

// ---------------------------------------------------------------
// 轻量 JS 字面量解析器：只解析 GAME_STORY 对象，记录每个节点的源码偏移
// ---------------------------------------------------------------
function tokenize(src) {
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "/" && src[i + 1] === "/") {
      const nl = src.indexOf("\n", i);
      i = nl < 0 ? src.length : nl + 1;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      const e = src.indexOf("*/", i + 2);
      i = e < 0 ? src.length : e + 2;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      const start = i;
      const quote = c;
      i++;
      while (i < src.length) {
        if (src[i] === "\\") { i += 2; continue; }
        if (src[i] === quote) { i++; break; }
        i++;
      }
      const raw = src.slice(start, i);
      let value = raw.slice(1, -1);
      try { value = JSON.parse(raw); } catch (_) { /* 单引号/模板串兜底 */ }
      tokens.push({ t: "string", start, end: i, value });
      continue;
    }
    if ("{}[],:".includes(c)) {
      tokens.push({ t: "punct", v: c, start: i, end: i + 1 });
      i++;
      continue;
    }
    const num = /^-?\d+(?:\.\d+)?/.exec(src.slice(i));
    if (num) {
      tokens.push({ t: "number", start: i, end: i + num[0].length, value: Number(num[0]) });
      i += num[0].length;
      continue;
    }
    const ident = /^[A-Za-z_$][\w$]*/.exec(src.slice(i));
    if (ident) {
      tokens.push({ t: "ident", value: ident[0], start: i, end: i + ident[0].length });
      i += ident[0].length;
      continue;
    }
    tokens.push({ t: "other", v: c, start: i, end: i + 1 });
    i++;
  }
  return tokens;
}

function parseObject(tokens, pos, src) {
  const start = tokens[pos].start;
  pos++; // 跳过 {
  const members = [];
  while (pos < tokens.length) {
    const t = tokens[pos];
    if (t.t === "punct" && t.v === "}") break;
    let key;
    if (t.t === "string" || t.t === "ident") key = t.value;
    pos++;
    if (tokens[pos] && tokens[pos].t === "punct" && tokens[pos].v === ":") pos++;
    else continue;
    const parsed = parseValue(tokens, pos, src);
    members.push({ key, value: parsed.node });
    pos = parsed.pos;
    if (tokens[pos] && tokens[pos].t === "punct" && tokens[pos].v === ",") pos++;
  }
  const close = tokens[pos];
  const end = close ? close.end : start + 1;
  if (close) pos++;
  const node = {
    kind: "object", start, end, members,
    contentStart: members.length ? members[0].value.start : start + 1,
    contentEnd: close ? close.start : end,
    get(k) {
      const m = members.find((x) => x.key === k);
      return m ? m.value : null;
    },
  };
  return { node, pos };
}

function parseArray(tokens, pos, src) {
  const start = tokens[pos].start;
  pos++; // 跳过 [
  const elements = [];
  while (pos < tokens.length) {
    const t = tokens[pos];
    if (t.t === "punct" && t.v === "]") break;
    const parsed = parseValue(tokens, pos, src);
    elements.push(parsed.node);
    pos = parsed.pos;
    if (tokens[pos] && tokens[pos].t === "punct" && tokens[pos].v === ",") pos++;
  }
  const close = tokens[pos];
  const end = close ? close.end : start + 1;
  if (close) pos++;
  const node = {
    kind: "array", start, end, elements,
    contentStart: start + 1,
    contentEnd: close ? close.start : end,
  };
  return { node, pos };
}

function parseValue(tokens, pos, src) {
  const t = tokens[pos];
  if (!t) return { node: { kind: "empty", start: 0, end: 0 }, pos };
  if (t.t === "punct" && t.v === "{") return parseObject(tokens, pos, src);
  if (t.t === "punct" && t.v === "[") return parseArray(tokens, pos, src);
  if (t.t === "string" || t.t === "number") {
    return { node: { kind: t.t, start: t.start, end: t.end, value: t.value }, pos: pos + 1 };
  }
  // ASSETS.XXX / 布尔 / 其它表达式：整体当作原始片段
  let end = t.end;
  let j = pos + 1;
  while (j < tokens.length) {
    const nt = tokens[j];
    if (nt.t === "punct" && (nt.v === "," || nt.v === "}" || nt.v === "]")) break;
    end = nt.end;
    j++;
  }
  return { node: { kind: "raw", start: t.start, end, value: src.slice(t.start, end) }, pos: j };
}

function parseStory(src) {
  const tokens = tokenize(src);
  const firstBrace = tokens.findIndex((t) => t.t === "punct" && t.v === "{");
  if (firstBrace < 0) throw new Error("story.js 中未找到 GAME_STORY 对象");
  const { node } = parseObject(tokens, firstBrace, src);
  return node;
}

function getPath(root, parts) {
  let node = root;
  for (const p of parts) {
    if (!node || node.kind !== "object") return null;
    node = node.get(p);
  }
  return node;
}

// ---------------------------------------------------------------
// 场景清单（路径对应 story.js 里的字段）
// ---------------------------------------------------------------
const SCENES = [
  { key: "opening", label: "开场 · 三姑转发推文", group: "开场", path: ["opening"] },
  { key: "level1BadgeChat", label: "环节一过关 · 查到主体", group: "环节一", path: ["level1BadgeChat"] },
  { key: "level1Wrong.A", label: "错选 A · 误认医院", group: "环节一", path: ["level1Wrong", "A", "chat"] },
  { key: "level1Wrong.B", label: "错选 B · 误认科研机构", group: "环节一", path: ["level1Wrong", "B", "chat"] },
  { key: "level1Wrong.D", label: "错选 D · 误认认证企业", group: "环节一", path: ["level1Wrong", "D", "chat"] },
  { key: "level2Opening", label: "环节二开场 · 外国专家照片", group: "环节二", path: ["level2Opening"] },
  { key: "level2Clues.observe", label: "线索 · 观察图片", group: "环节二", path: ["level2Clues", "observe"] },
  { key: "level2Clues.search", label: "线索 · 百度搜索", group: "环节二", path: ["level2Clues", "search"] },
  { key: "level2Clues.reverse", label: "线索 · 识图溯源", group: "环节二", path: ["level2Clues", "reverse"] },
  { key: "level2Wrong.sales", label: "干扰 · 看销量好评", group: "环节二", path: ["level2Wrong", "sales"] },
  { key: "level2Wrong.avatar", label: "干扰 · 看头像简介", group: "环节二", path: ["level2Wrong", "avatar"] },
  { key: "level2Wrong.coupon", label: "干扰 · 问客服领券", group: "环节二", path: ["level2Wrong", "coupon"] },
  { key: "level2End", label: "环节二收尾 · 学会验图", group: "环节二", path: ["level2End"] },
  { key: "level3Opening", label: "环节三开场 · 国家专利号", group: "环节三", path: ["level3Opening"] },
  { key: "level3Wrong.A", label: "错选平台 · 专利快速查询网", group: "环节三", path: ["level3Wrong", "A"] },
  { key: "level3Wrong.C", label: "错选平台 · 国际专利认证中心", group: "环节三", path: ["level3Wrong", "C"] },
  { key: "level3Correct", label: "答对平台 · 进入检索系统", group: "环节三", path: ["level3Correct"] },
  { key: "level3AfterWhat", label: "查完专利类型 · 包装盒揭秘", group: "环节三", path: ["level3AfterWhat"] },
  { key: "level3DeviceWrong.A", label: "错选平台 · 全国医疗器械查询网", group: "环节三", path: ["level3DeviceWrong", "A"] },
  { key: "level3DeviceWrong.C", label: "错选平台 · 健康养生认证中心", group: "环节三", path: ["level3DeviceWrong", "C"] },
  { key: "level3DeviceCorrect", label: "答对平台 · 药监局查询", group: "环节三", path: ["level3DeviceCorrect"] },
  { key: "level3End", label: "大结局 · 三步辟谣口诀", group: "环节三", path: ["level3End"] },
];

const EDITABLE_FIELDS = ["sender", "text", "title", "desc", "source", "delay", "avatar", "action", "extraClass", "type", "isMe"];

// 数组/对象最后一个元素常带尾随逗号，插入新项时避免产生 ", ,"
function insertAt(src, pos, text) {
  const before = src.slice(0, pos).replace(/\s+$/, "");
  const body = before.endsWith(",") ? text.replace(/^,/, "") : text;
  return { start: pos, end: pos, text: body };
}

function fieldValue(node, src) {
  if (!node) return undefined;
  if (node.kind === "string" || node.kind === "number") return node.value;
  return src.slice(node.start, node.end); // ASSETS 引用等
}

function readScenes() {
  const src = fs.readFileSync(STORY_PATH, "utf8");
  const root = parseStory(src);
  const groups = [];
  const scenes = SCENES.map((def) => {
    const arr = getPath(root, def.path);
    if (!arr || arr.kind !== "array") return null;
    if (!groups.includes(def.group)) groups.push(def.group);
    const messages = arr.elements.map((el, index) => {
      const fields = {};
      const preview = {};
      if (el.kind === "object") {
        el.members.forEach((m) => {
          const v = fieldValue(m.value, src);
          if (EDITABLE_FIELDS.includes(m.key)) fields[m.key] = v;
          // 图片/封面是 ASSETS 引用，只读，仅供预览
          if (["image", "cover"].includes(m.key)) preview[m.key] = v;
        });
      }
      return { id: `${def.key}#${index}`, index, fields, preview };
    });
    return { key: def.key, label: def.label, group: def.group, count: messages.length, messages };
  }).filter(Boolean);
  return { groups, scenes, fileName: path.basename(STORY_PATH) };
}

// ---------------------------------------------------------------
// 写回：收集偏移编辑，从后往前应用
// ---------------------------------------------------------------
function applyEdits(ops) {
  const src = fs.readFileSync(STORY_PATH, "utf8");
  const root = parseStory(src);
  const edits = [];

  // 把「同一场景连续下标的删除」合并成一段，避免区间重叠
  const deleteSets = {};
  ops.forEach((op) => {
    if (op.type !== "delete") return;
    (deleteSets[op.scene] ||= new Set()).add(Number(op.index));
  });
  const mergedDeletes = {}; // scene -> Map<startIndex, count>
  Object.entries(deleteSets).forEach(([scene, idxs]) => {
    const sorted = [...idxs].sort((a, b) => a - b);
    const runs = [];
    sorted.forEach((i) => {
      const last = runs[runs.length - 1];
      if (last && i === last.start + last.count) last.count++;
      else runs.push({ start: i, count: 1 });
    });
    mergedDeletes[scene] = new Map(runs.map((r) => [r.start, r.count]));
  });
  const consumedDeletes = {};

  const sceneByKey = Object.fromEntries(SCENES.map((s) => [s.key, s]));
  for (const op of ops) {
    const def = sceneByKey[op.scene];
    if (!def) throw new Error(`未知场景: ${op.scene}`);
    const arr = getPath(root, def.path);
    if (!arr || arr.kind !== "array") throw new Error(`场景数组不存在: ${op.scene}`);

    if (op.type === "set") {
      const el = arr.elements[op.index];
      if (!el || el.kind !== "object") throw new Error(`消息不存在: ${op.scene}#${op.index}`);
      const member = el.members.find((m) => m.key === op.field);
      const newValue = op.field === "delay"
        ? String(Number(op.value) || 0)
        : op.field === "isMe"
          ? (op.value ? "true" : "false")
          : JSON.stringify(String(op.value ?? ""));
      if (member) {
        edits.push({ start: member.value.start, end: member.value.end, text: newValue });
      } else {
        // 字段原本不存在：插到对象末尾（自动处理尾随逗号）
        const indent = "      ";
        edits.push(insertAt(src, el.contentEnd, `${el.members.length ? ",\n" : "\n"}${indent}${op.field}: ${newValue}`));
      }
    } else if (op.type === "delete") {
      const key = op.scene;
      const runs = mergedDeletes[key];
      const startIdx = [...runs.keys()].find((k) => Number(op.index) >= k && Number(op.index) < k + runs.get(k));
      if (startIdx === undefined) continue; // 同一段已由首个 delete 处理
      const count = runs.get(startIdx);
      const first = arr.elements[startIdx];
      const last = arr.elements[startIdx + count - 1];
      const prev = arr.elements[startIdx - 1];
      const next = arr.elements[startIdx + count];
      if (!first || !last) throw new Error(`消息不存在: ${op.scene}#${op.index}`);
      let s, e;
      if (next) { s = first.start; e = next.start; }
      else if (prev) { s = prev.end; e = last.end; }
      else { s = arr.contentStart; e = last.end; }
      if (!consumedDeletes[key]) consumedDeletes[key] = new Set();
      if (!consumedDeletes[key].has(startIdx)) {
        consumedDeletes[key].add(startIdx);
        edits.push({ start: s, end: e, text: "" });
      }
    } else if (op.type === "add") {
      const obj = {};
      for (const k of EDITABLE_FIELDS) {
        if (op.message[k] !== undefined && op.message[k] !== "") obj[k] = op.message[k];
      }
      if (!obj.text && !obj.title) throw new Error("新消息至少要有文字内容");
      if (obj.avatar) obj.avatar = String(obj.avatar);
      if (obj.isMe !== undefined) obj.isMe = !!obj.isMe;
      if (obj.delay !== undefined) obj.delay = Number(obj.delay) || 0;
      const literal = JSON.stringify(obj, null, 2)
        .split("\n")
        .map((line) => "    " + line)
        .join("\n");
      edits.push(insertAt(src, arr.contentEnd, `,\n${literal}\n  `));
    } else {
      throw new Error(`未知操作: ${op.type}`);
    }
  }

  edits.sort((a, b) => b.start - a.start || b.end - a.end);
  let lastStart = src.length + 1;
  let out = src;
  for (const e of edits) {
    if (e.end > lastStart) throw new Error("编辑区域重叠，已取消写入");
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
    lastStart = e.start;
  }

  if (!fs.existsSync(BACKUP_PATH)) {
    fs.copyFileSync(STORY_PATH, BACKUP_PATH);
  }
  fs.writeFileSync(STORY_PATH, out, "utf8");
  return { changed: edits.length, backup: path.basename(BACKUP_PATH) };
}

// ---------------------------------------------------------------
// HTTP 服务
// ---------------------------------------------------------------
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".mp3": "audio/mpeg",
  ".json": "application/json; charset=utf-8",
};

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = decodeURIComponent(url.pathname);

  if (pathname === "/api/scenes" && req.method === "GET") {
    try { return send(res, 200, JSON.stringify(readScenes())); }
    catch (err) { return send(res, 500, JSON.stringify({ error: err.message })); }
  }

  if (pathname === "/api/scenes" && req.method === "POST") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      try {
        const data = JSON.parse(body || "{}");
        if (!Array.isArray(data.ops) || !data.ops.length) {
          return send(res, 400, JSON.stringify({ error: "没有待保存的修改" }));
        }
        const result = applyEdits(data.ops);
        return send(res, 200, JSON.stringify({ ok: true, ...result }));
      } catch (err) {
        return send(res, 500, JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  if (pathname === "/api/restore" && req.method === "POST") {
    try {
      if (!fs.existsSync(BACKUP_PATH)) throw new Error("备份文件不存在，无法还原");
      fs.copyFileSync(BACKUP_PATH, STORY_PATH);
      return send(res, 200, JSON.stringify({ ok: true }));
    } catch (err) {
      return send(res, 500, JSON.stringify({ error: err.message }));
    }
  }

  // 静态资源：编辑器页面 + 项目素材
  let file;
  if (pathname === "/") file = path.join(PUBLIC_DIR, "index.html");
  else if (pathname.startsWith("/tools/story-editor/")) {
    file = path.join(PUBLIC_DIR, pathname.slice("/tools/story-editor/".length));
  } else file = path.join(ROOT, pathname);

  const resolved = path.resolve(file);
  if (!resolved.startsWith(ROOT) && !resolved.startsWith(PUBLIC_DIR)) {
    return send(res, 403, "Forbidden", "text/plain; charset=utf-8");
  }
  fs.readFile(resolved, (err, buf) => {
    if (err) return send(res, 404, "Not Found", "text/plain; charset=utf-8");
    send(res, 200, buf, MIME[path.extname(resolved)] || "application/octet-stream");
  });
});

server.listen(PORT, () => {
  console.log(`\n  game3 对话编辑器已启动`);
  console.log(`  打开浏览器访问： http://localhost:${PORT}\n`);
  console.log(`  剧本文件：${STORY_PATH}`);
  console.log(`  按 Ctrl+C 停止服务\n`);
});
