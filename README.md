# Fodder

**Earn your rating.** A mobile fitness tracker with a FIFA-style player card: program builder, live set tracking with rest timer, nutrition, progress charts, a gym-years calendar and an offline Insights coach.

**Use it:** open https://evrennnnn.github.io/Fodder/ in Safari on iPhone → Share → Add to Home Screen. It runs full-screen and offline.

Your data is stored only on your device (browser storage). Save a backup from Settings regularly.

## Develop

```
npm install
npm run build   # bundles src/ into index.html
```

- `src/engine.js`: rating maths, exercise library, program generator, nutrition targets (no UI)
- `src/*.jsx`: screens (React 18, loaded inline)
- `src/platform.js`: local storage and backups
- `index.html`, `sw.js`, `manifest.webmanifest`, `icon-*.png`: what GitHub Pages serves
