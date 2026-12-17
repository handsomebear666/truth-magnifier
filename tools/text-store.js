// 文本编辑器后端：扫描项目里的 JS 文本文件，提取含中文的字符串字面量，
// 支持按精确位置写回（保持 JS 语法合法）。供 tools/live-server.js 的 API 使用。
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

// 需要扫描的文本文件（游戏剧情/提示/关卡章节名等）
const TEXT_FILES = [
  "js/game1/story.js",
  "js/game1/story-handler.js",
  "js/game1/questions.js",
  "js/game1/main.js",
  "js/game2/story.js",
  "js/game2/main.js",
  "js/game3/story.js",
  "js/game3/main.js",
  "js/game4/story.js",
  "js/game4/main.js",
  "js/level.js",
  "js/cards.js",
  "js/home.js",
  "js/guide-tip.js",
];

const CN_RE = /[\u4e00-\u9fa5]/;
const STR_RE = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)/g;

// 把字符串字面量还原成真实文本（处理常见转义）
function decodeLiteral(raw) {
  const q = raw[0];
  let body = raw.slice(1, -1);
  if (q === "`") {
    // 模板串：本项目基本不含插值，按普通文本处理
    return body.replace(/\\`/g, "`").replace(/\\n/g, "\n").replace(/\\\\/g, "\\");
  }
  return body
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, "\\");
}

// 把真实文本编码回 JS 字符串字面量（保留原来的引号风格）
function encodeLiteral(text, quote) {
  const q = quote || '"';
  let body = text
    .replace(/\\/g, "\\\\")
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/\t/g, "\\t");
  if (q === '"') body = body.replace(/"/g, '\\"');
  else if (q === "'") body = body.replace(/'/g, "\\'");
  else body = body.replace(/`/g, "\\`");
  return q + body + q;
}

// 判断某字符串是否值得作为可编辑文本：含中文、不是注释、不是 HTML 模板/带插值的代码片段
function isEditable(raw, src, startIdx) {
  if (!CN_RE.test(raw)) return false;
  // 排除注释中的字符串：看该行在字符串之前是否出现 // 且不在字符串内（简单判断）
  const lineStart = src.lastIndexOf("\n", startIdx - 1) + 1;
  const before = src.slice(lineStart, startIdx);
  if (before.indexOf("//") >= 0) return false;
  const body = raw.slice(1, -1);
  // 排除 HTML 标签、模板插值、JS 代码片段（这些改了会破坏结构，不是纯文案）
  if (/<[a-zA-Z!/]/.test(body)) return false;
  if (body.indexOf("${") >= 0) return false;
  if (body.length > 400) return false; // 过长的大段模板/HTML
  return true;
}

function categoryFor(file) {
  const m = file.match(/js\/(game\d)\//);
  if (m) return m[1];
  if (file.includes("level.js")) return "level";
  if (file.includes("cards.js")) return "cards";
  if (file.includes("home.js")) return "home";
  return "other";
}

// 扫描所有文本文件，返回可编辑项
function scanAll() {
  const items = [];
  TEXT_FILES.forEach((rel) => {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) return;
    const src = fs.readFileSync(abs, "utf8");
    STR_RE.lastIndex = 0;
    let m;
    while ((m = STR_RE.exec(src))) {
      const raw = m[1];
      if (!isEditable(raw, src, m.index)) continue;
      const line = src.slice(0, m.index).split("\n").length;
      const col = m.index - src.lastIndexOf("\n", m.index - 1) - 1;
      // 取所在行的上下文作为注释/分组提示
      const lineEnd = src.indexOf("\n", m.index);
      const lineText = src.slice(src.lastIndexOf("\n", m.index - 1) + 1, lineEnd < 0 ? src.length : lineEnd).trim();
      items.push({
        id: `${rel}:${m.index}`,
        file: rel,
        category: categoryFor(rel),
        line,
        col,
        index: m.index,
        rawLen: raw.length,
        quote: raw[0],
        value: decodeLiteral(raw),
        context: lineText.slice(0, 100),
      });
    }
  });
  return items;
}

// 写回一个文本项：按 index + rawLen 精确替换
function writeItem(id, newValue) {
  const item = scanAll().find((x) => x.id === id);
  if (!item) throw new Error("未找到文本项: " + id);
  const abs = path.join(ROOT, item.file);
  const src = fs.readFileSync(abs, "utf8");
  // 校验位置仍然匹配（防止文件被改动后位置偏移）
  const current = src.slice(item.index, item.index + item.rawLen);
  if (!STR_RE.test(current) || decodeLiteral(current) !== item.value) {
    // 位置可能对不上，尝试按原值在整个文件里找唯一匹配
    const oldLiteral = encodeLiteral(item.value, item.quote);
    const at = src.indexOf(oldLiteral);
    if (at < 0 || src.indexOf(oldLiteral, at + 1) >= 0) {
      throw new Error("源文件已变化，无法精确定位文本项: " + id);
    }
    const newSrc = src.slice(0, at) + encodeLiteral(newValue, item.quote) + src.slice(at + oldLiteral.length);
    fs.writeFileSync(abs, newSrc, "utf8");
    return { file: item.file, index: at };
  }
  const literal = encodeLiteral(newValue, item.quote);
  const newSrc = src.slice(0, item.index) + literal + src.slice(item.index + item.rawLen);
  fs.writeFileSync(abs, newSrc, "utf8");
  return { file: item.file, index: item.index };
}

module.exports = { scanAll, writeItem, TEXT_FILES, categoryFor };
