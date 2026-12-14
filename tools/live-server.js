// 本地开发服务器：静态托管 + 文件变更自动刷新（供手机同 WiFi 实时预览）
// 用法：node tools/live-server.js [port]
// 浏览器打开后，改动项目里的 html/css/js 文件，页面会自动刷新，无需手动下拉。

const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.argv[2] || 8848);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".mp4": "video/mp4",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};

// 注入到 HTML 的自动刷新客户端：轮询一个带版本号的地址，版本变化就 reload
const LIVE_CLIENT = `
<script>
(function () {
  var v = "__LIVE_VERSION__";
  setInterval(function () {
    fetch("/__version?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.text() })
      .then(function (nv) { if (nv !== v) { v = nv; location.reload() } })
      .catch(function () {});
  }, 1000);
})();
</script>
`;

let version = String(Date.now());

// 监听项目文件变化（排除工具/依赖目录），变化时递增版本号触发刷新
function watchTree(dir) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach((ent) => {
    const full = path.join(dir, ent.name);
    const rel = path.relative(ROOT, full).replace(/\\/g, "/");
    if (ent.isDirectory()) {
      if (
        ["node_modules", ".git", ".workbuddy", "tools", "dist"].includes(ent.name)
      )
        return;
      watchTree(full);
    } else if (/\.(html|css|js|json)$/i.test(ent.name)) {
      fs.watchFile(full, { interval: 500 }, (cur, prev) => {
        if (cur.mtimeMs !== prev.mtimeMs) {
          version = String(Date.now());
          console.log("[live] change ->", rel, "v=" + version);
        }
      });
    }
  });
}
watchTree(ROOT);

const server = http.createServer((req, res) => {
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname);
  } catch (e) {
    res.writeHead(400);
    return res.end("bad request");
  }

  if (urlPath === "/__version") {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
    return res.end(version);
  }

  let filePath = path.join(ROOT, urlPath === "/" ? "/index.html" : urlPath);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end("forbidden");
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("404 not found");
    }
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || "application/octet-stream";
    const isHtml = ext === ".html";
    res.writeHead(200, {
      "Content-Type": type,
      "Cache-Control": "no-cache, no-store, must-revalidate",
    });
    if (isHtml) {
      fs.readFile(filePath, "utf8", (e, data) => {
        if (e) return res.end("");
        // 游戏页有"必须从首页进入"的守卫，且加载后会清掉 fromHome，
        // 导致自动刷新时跳回首页。本地预览时在 head 补种该标记，保证刷新停留在当前页。
        if (/^\/game[1-4]\.html$/.test(urlPath)) {
          const guard = '<script>sessionStorage.setItem("fromHome","true");</script>';
          if (/<\/head>/i.test(data)) data = data.replace(/<\/head>/i, guard + "</head>");
          else data = guard + data;
        }
        // 给本地 css/js 引用加版本号（cache-busting）：微信 X5 等内核对 no-cache 头支持差，
        // 会强缓存旧 CSS 导致样式更新（如提示按钮位置）在微信里不生效。URL 带版本号后必重新下载。
        data = data.replace(/(<link[^>]*href=")([^"]+\.css)(")/gi, (m, a, href, c) =>
          /^https?:/i.test(href) ? m : `${a}${href}${href.includes("?") ? "&" : "?"}v=${version}${c}`,
        );
        data = data.replace(/(<script[^>]*src=")([^"]+\.js)(")/gi, (m, a, src, c) =>
          /^https?:/i.test(src) ? m : `${a}${src}${src.includes("?") ? "&" : "?"}v=${version}${c}`,
        );
        const client = LIVE_CLIENT.replace("__LIVE_VERSION__", version);
        if (/<\/body>/i.test(data)) data = data.replace(/<\/body>/i, client + "</body>");
        else data += client;
        res.end(data);
      });
    } else {
      fs.createReadStream(filePath).pipe(res);
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("[live] server running at http://0.0.0.0:" + PORT);
  console.log("[live] root:", ROOT);
});
