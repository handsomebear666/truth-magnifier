// 本地开发服务器：静态托管 + 文件变更自动刷新（供手机同 WiFi 实时预览）
// 用法：node tools/live-server.js [port]
// 浏览器打开后，改动项目里的 html/css/js 文件，页面会自动刷新，无需手动下拉。

const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFileSync } = require("child_process");
const textStore = require("./text-store");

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

// ---------- 局域网 IP ----------
function getLanIPs() {
  const ips = [];
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const addr of ifaces[name] || []) {
      if (addr.family === "IPv4" && !addr.internal) ips.push({ name, address: addr.address });
    }
  }
  return ips;
}

// ---------- 二维码（调用 Python qrcode，保证可扫描） ----------
const qrCache = new Map();
function makeQrPng(target) {
  if (qrCache.has(target)) return qrCache.get(target);
  const py = `
import qrcode, io, sys
qr = qrcode.QRCode(version=None, error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=8, border=2)
qr.add_data(sys.argv[1]); qr.make(fit=True)
img = qr.make_image(fill_color="black", back_color="white")
b = io.BytesIO(); img.save(b, format="PNG")
sys.stdout.buffer.write(b.getvalue())
`;
  const buf = execFileSync("python", ["-c", py, target], { maxBuffer: 1024 * 1024 });
  qrCache.set(target, buf);
  return buf;
}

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

  // ===== 文本编辑器 API =====
  if (urlPath === "/api/texts" && req.method === "GET") {
    try {
      const items = textStore.scanAll();
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(JSON.stringify({ ok: true, count: items.length, items }));
    } catch (e) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify({ ok: false, error: e.message }));
    }
  }
  if (urlPath === "/api/texts" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => { body += c; });
    req.on("end", () => {
      try {
        const payload = JSON.parse(body);
        const edits = payload.edits || [];
        const results = [];
        for (const e of edits) {
          if (!e.id || typeof e.value !== "string") {
            results.push({ id: e.id, ok: false, error: "缺少 id 或 value" });
            continue;
          }
          try {
            const r = textStore.writeItem(e.id, e.value);
            results.push({ id: e.id, ok: true, file: r.file });
          } catch (err) {
            results.push({ id: e.id, ok: false, error: err.message });
          }
        }
        // 有成功修改则递增版本号，触发各处页面自动刷新
        if (results.some((r) => r.ok)) version = String(Date.now());
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        return res.end(JSON.stringify({ ok: true, results }));
      } catch (e) {
        res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
        return res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    });
    return;
  }

  const ips = getLanIPs();
  const lanIp = ips.length ? ips[0].address : "localhost";
  const target = `http://${lanIp}:${PORT}/`;

  // 二维码 PNG
  if (urlPath === "/qr") {
    const t = new URL(req.url, "http://x").searchParams.get("url") || target;
    try {
      const png = makeQrPng(t);
      res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "no-store" });
      return res.end(png);
    } catch (e) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("QR error: " + e.message);
    }
  }

  // 手机扫码引导页
  if (urlPath === "/mobile") {
    const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>手机扫码预览</title><style>
      *{box-sizing:border-box}body{margin:0;font-family:"PingFang SC","Microsoft YaHei",sans-serif;background:#f5f6f8;color:#222;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px}
      .card{background:#fff;border-radius:20px;padding:36px 44px;box-shadow:0 12px 40px rgba(0,0,0,.08);text-align:center;max-width:460px;width:100%}
      h1{font-size:24px;margin:0 0 8px}.sub{color:#666;font-size:14px;margin-bottom:24px}
      .qr{display:inline-block;background:#fff;border:2px solid #eee;border-radius:12px;padding:14px;line-height:0}
      .qr img{width:240px;height:240px;display:block}
      .url{margin-top:22px;font-size:18px;font-weight:600;color:#1a73e8;word-break:break-all}
      .steps{margin-top:26px;text-align:left;background:#f8f9fb;border-radius:12px;padding:18px 22px;font-size:14px;line-height:1.9;color:#444}
      .steps b{color:#222}.tip{margin-top:18px;font-size:13px;color:#888}
    </style></head><body><div class="card">
      <h1>📱 手机扫码实时预览</h1>
      <div class="sub">真相放大镜 · 手机与电脑需连接同一个 WiFi</div>
      <div class="qr"><img src="/qr" alt="扫码预览二维码"></div>
      <div class="url">${target}</div>
      <div class="steps">
        <b>扫码步骤</b><br>
        1. 确认手机与电脑连接<b>同一个 WiFi</b><br>
        2. 用手机相机 / 浏览器扫描上方二维码<br>
        3. 打开后即可看到网页，电脑改动会自动刷新
      </div>
      <div class="tip">若扫码失败，可在手机浏览器手动输入上方地址</div>
    </div></body></html>`;
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    return res.end(html);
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
  const ips = getLanIPs();
  console.log("");
  console.log("  ═══════════════════════════════════════════════");
  console.log("  🔍 真相放大镜 · 手机实时预览已启动");
  console.log("  ═══════════════════════════════════════════════");
  console.log("  本机访问:   http://localhost:" + PORT);
  if (ips.length) {
    ips.forEach((ip) => {
      console.log("  手机访问:   http://" + ip.address + ":" + PORT + "   (" + ip.name + ")");
    });
    console.log("  扫码引导页: http://" + ips[0].address + ":" + PORT + "/mobile");
  } else {
    console.log("  ⚠ 未检测到局域网 IP，请确认电脑已连接 WiFi");
  }
  console.log("  ───────────────────────────────────────────────");
  console.log("  ① 手机与电脑连接同一个 WiFi");
  console.log("  ② 手机浏览器打开「手机访问」地址，或扫码引导页二维码");
  console.log("  ③ 电脑改动 html/css/js，手机页面自动刷新");
  console.log("  按 Ctrl+C 停止服务");
  console.log("  ═══════════════════════════════════════════════");
  console.log("");
});
