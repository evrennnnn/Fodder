import { createHash } from "node:crypto";
// Builds index.html: bundles src/ with esbuild and inlines React, so the app works offline.
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";

// Friends talks to Firebase through its own file, loaded only when the Friends tab is used.
const sdk = await build({ entryPoints: ["src/friends-sdk.js"], bundle: true, format: "iife", minify: true, write: false, target: "es2020", logLevel: "warning", legalComments: "none" });
const sdkText = sdk.outputFiles[0].text;
writeFileSync("friends-sdk.js", sdkText);
const sdkV = createHash("sha1").update(sdkText).digest("hex").slice(0, 10);
// Barcode scanner, also loaded only when used.
const scan = await build({ entryPoints: ["src/scanner-sdk.js"], bundle: true, format: "iife", minify: true, write: false, target: "es2020", logLevel: "warning", legalComments: "none" });
writeFileSync("scanner.js", scan.outputFiles[0].text);
const scanV = createHash("sha1").update(scan.outputFiles[0].text).digest("hex").slice(0, 10);
const out = await build({
  entryPoints: ["src/app.jsx"], bundle: true, format: "iife", minify: true, write: false, target: "es2020",
  jsxFactory: "React.createElement", jsxFragment: "React.Fragment", logLevel: "warning",
  define: { __SDK_V__: JSON.stringify(sdkV), __SCAN_V__: JSON.stringify(scanV) },
});
const js = out.outputFiles[0].text.replaceAll("</script", "<\\/script");
const css = readFileSync("src/styles.css", "utf8");
const react = readFileSync("node_modules/react/umd/react.production.min.js", "utf8");
const reactDom = readFileSync("node_modules/react-dom/umd/react-dom.production.min.js", "utf8");
// Launch screen: the logo on black, shown while the app starts, then faded out.
const MARK = JSON.parse(readFileSync("src/logo.jsx", "utf8").match(/const MARK = (".*?");\n/)[1]);
const SPLASHES = [[440, 956], [430, 932], [402, 874], [393, 852], [390, 844], [375, 812], [428, 926], [414, 896], [375, 667]]
  .map(([w, h]) => `<link rel="apple-touch-startup-image" media="(device-width: ${w}px) and (device-height: ${h}px) and (orientation: portrait)" href="splash/${w}x${h}.png">`).join("\n");
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#09090D">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<meta name="apple-mobile-web-app-title" content="Fodder">
<meta name="description" content="Fodder: fitness tracker with a collectible player card. Earn your rating.">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" type="image/png" href="icon-192.png">
<link rel="manifest" href="manifest.webmanifest">
${SPLASHES}
<title>Fodder</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@300..800&family=Geist+Mono:wght@400..600&display=swap" rel="stylesheet">
<style>${css}
#splash{position:fixed;inset:0;z-index:9999;background:#09090D;display:flex;align-items:center;justify-content:center;transition:opacity .35s ease}
#splash .lg{width:104px;height:104px;filter:drop-shadow(0 0 28px rgba(155,114,255,.35));animation:splin .6s cubic-bezier(.2,.9,.3,1) both}
#splash .lg svg{width:100%;height:100%;display:block}
#splash.out{opacity:0;pointer-events:none}
@keyframes splin{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){#splash .lg{animation:none}}
</style>
</head>
<body>
<div id="splash" aria-hidden="true"><div class="lg">${MARK}</div></div>
<div id="root"></div>
<noscript>Fodder needs JavaScript.</noscript>
<script>${react}</script>
<script>${reactDom}</script>
<script>${js}</script>
<script>(function(){var el=document.getElementById("splash");var wait=Math.max(0,1000-performance.now());setTimeout(function(){el.classList.add("out");setTimeout(function(){el.remove()},400)},wait)})();</script>
<script>if("serviceWorker" in navigator){var hadSW=!!navigator.serviceWorker.controller,reloaded=false;navigator.serviceWorker.addEventListener("controllerchange",function(){if(hadSW&&!reloaded){reloaded=true;location.reload()}});window.addEventListener("load",()=>{navigator.serviceWorker.register("sw.js",{updateViaCache:"none"}).then(function(r){r.update().catch(function(){})}).catch(()=>{})})}</script>
</body>
</html>`;
writeFileSync("index.html", html);
console.log("index.html", (html.length / 1024).toFixed(0) + " KB");
