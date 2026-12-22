// Barcode scanning (EAN/UPC on food packaging). Bundled separately as scanner.js and loaded only when the scanner opens.
// We run the camera ourselves and decode the middle strip of each frame, which is faster and more reliable on iPhone.
import { MultiFormatReader, BarcodeFormat, DecodeHintType, BinaryBitmap, HybridBinarizer, RGBLuminanceSource, NotFoundException } from "@zxing/library";

const hints = new Map();
hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]);
hints.set(DecodeHintType.TRY_HARDER, true);
const reader = new MultiFormatReader(); reader.setHints(hints);

function decodeCanvas(cv) {
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  const { data } = ctx.getImageData(0, 0, cv.width, cv.height);
  const lum = new Uint8ClampedArray(cv.width * cv.height);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) lum[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
  try { return reader.decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(lum, cv.width, cv.height)))).getText(); }
  catch (e) { if (e instanceof NotFoundException || e?.name === "NotFoundException") return null; return null; }
  finally { reader.reset(); }
}

window.FodderScanner = {
  // starts the back camera into <video>; calls onCode once. Returns stop().
  async start(video, onCode) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } });
    video.srcObject = stream; video.setAttribute("playsinline", ""); video.muted = true;
    await video.play().catch(() => {});
    const cv = document.createElement("canvas");
    let stopped = false, timer = 0;
    const stop = () => { stopped = true; clearTimeout(timer); stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
    const tick = () => {
      if (stopped) return;
      const w = video.videoWidth, h = video.videoHeight;
      if (w && h) {
        // middle band of the frame, where the guide box is; scaled to ~1000 px wide
        const bw = w * 0.9, bh = Math.min(h * 0.5, bw * 0.55), k = Math.min(1, 1000 / bw);
        cv.width = Math.round(bw * k); cv.height = Math.round(bh * k);
        cv.getContext("2d", { willReadFrequently: true }).drawImage(video, (w - bw) / 2, (h - bh) / 2, bw, bh, 0, 0, cv.width, cv.height);
        const code = decodeCanvas(cv);
        if (code) { stop(); onCode(code); return; }
      }
      timer = setTimeout(tick, 140);
    };
    tick();
    return stop;
  },
  // reads a barcode from a photo (fallback when the live camera isn't available)
  async fromImage(url) {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const cv = document.createElement("canvas"), k = Math.min(1, 1600 / Math.max(img.width, img.height));
    cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    cv.getContext("2d", { willReadFrequently: true }).drawImage(img, 0, 0, cv.width, cv.height);
    const code = decodeCanvas(cv);
    if (!code) throw new Error("No barcode found");
    return code;
  },
};
