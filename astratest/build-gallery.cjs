// Run from this directory. The landing page needs one versioned request,
// including its software renderer, even if visitors have WebGL disabled.
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const { transformSync } = require("esbuild");
const source = ["glass", "software-glass", "sound", "forma", "afterglow", "abyss"]
  .map((name) => fs.readFileSync(name + ".js", "utf8"))
  .join("\n;\n")
  .replace(
    "assets/studio.webp",
    "data:image/webp;base64," + fs.readFileSync("assets/studio.webp").toString("base64"),
  );
const { code } = transformSync(source, { minify: true, format: "iife", target: "es2020" });
const digest = createHash("sha256").update(code).digest();
const version = digest.toString("hex").slice(0, 16);
fs.writeFileSync("gallery.js", code);
// A CDN can briefly serve yesterday's bundle under today's URL. A failed
// integrity check should trigger the same cache-busting retry as a network error.
const html = fs.readFileSync("index.html", "utf8")
  .replace(/gallery\.js\?v=[a-z0-9]+/, "gallery.js?v=" + version)
  .replace(/script\.integrity = "[^"]*"/, 'script.integrity = "sha256-' + digest.toString("base64") + '"');
fs.writeFileSync("index.html", html);
