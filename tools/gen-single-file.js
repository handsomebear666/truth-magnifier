// 生成给朋友美化的单文件版本：内联 CSS + JS + 图片，用 hash 路由串联主界面/详情页/知识卡片
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");

let css = [
  "css/base.css",
  "css/home.css",
  "css/level.css",
  "css/cards.css",
].map((f) => `/* ===== ${f} ===== */\n${read(f)}`).join("\n\n");

let js = [
  "js/progress.js",
  "js/home.js",
  "js/level.js",
  "js/cards.js",
].map((f) => `/* ===== ${f} ===== */\n${read(f)}`).join("\n\n");

// 把原来跨页面跳转改成 hash 路由，让单文件内部可来回切换
js = js.split("window.location.href = `level.html?game=game${level}`;").join(
  'location.hash = `#level=game${level}`;',
);
js = js.split('window.location.href = "index.html";').join(
  'location.hash = "#home";',
);
js = js.split("window.location.href = `cards.html?game=${game.id}`;").join(
  'location.hash = `#cards=${game.id}`;',
);

js = js.split(`    if (typeof enterGame === "function") {
      enterGame(game);
    } else {
      sessionStorage.setItem("fromHome", "true");
      window.location.href = \`game\${levelNum}.html\`;
    }`).join(
  `    alert("样式演示：「开始挑战」在原项目中会进入 game" + levelNum + ".html");`,
);

// 知识卡片页从 hash 读取 game 参数（单文件没有 ?game= 查询串）
js = js.split(
  `  const params = new URLSearchParams(window.location.search);
  const gameId = params.get("game");`,
).join(
  `  const params = new URLSearchParams(window.location.search);
  let gameId = params.get("game");
  if (!gameId && location.hash.indexOf("#cards=") === 0) {
    gameId = location.hash.slice(7);
  }`,
);

// 把引用的图片内嵌为 base64 data URI，使单文件完全自包含、可离线打开
const assetFiles = [
  "assets/common/back.svg",
  "assets/common/game_title.png",
  "assets/common/game1_title.png",
  "assets/common/game2_title.png",
  "assets/common/game3_title.png",
  "assets/common/game4_title.png",
];
const mimeOf = (f) =>
  f.endsWith(".svg") ? "image/svg+xml" : f.endsWith(".png") ? "image/png" : "application/octet-stream";

function inlineAssets(text) {
  assetFiles.forEach((f) => {
    const data = fs.readFileSync(path.join(root, f));
    const uri = `data:${mimeOf(f)};base64,${data.toString("base64")}`;
    text = text.split(f).join(uri);
  });
  return text;
}

css = inlineAssets(css);
js = inlineAssets(js);

const router = `
/* ===== 单文件演示路由 ===== */
function renderRoute() {
  var hash = location.hash || "#home";
  var app = document.getElementById("app");
  app.innerHTML = "";
  if (hash.indexOf("#level=") === 0) {
    app.innerHTML = '<div id="level-app"></div>';
    renderLevel();
  } else if (hash.indexOf("#cards=") === 0) {
    renderCards();
  } else {
    renderHome();
  }
}
window.addEventListener("hashchange", renderRoute);
renderRoute();
`;

const html = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no" />
    <title>真相放大镜 · 界面美化演示（单文件）</title>
    <style>
${css}
    </style>
  </head>
  <body>
    <div id="app"></div>
    <script>
${js}
${router}
    <\/script>
  </body>
</html>
`;

fs.writeFileSync(path.join(root, "beautify-single-file.html"), html, "utf8");
console.log("generated beautify-single-file.html", html.length, "chars");
