import { FFmpeg } from '@ffmpeg/ffmpeg';

const CORE_JS = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd/ffmpeg-core.js';
const CORE_WASM = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd/ffmpeg-core.wasm';

export async function createUgcMp4(imageDataUrls: string[], caption: string): Promise<string> {
  const width = 1280;
  const height = 720;
  const fps = 30;
  const secondsPerImage = 2; // 10–20s total depending on image count
  const framesPerImage = Math.max(1, Math.round(fps * secondsPerImage));

  const ffmpeg = new FFmpeg();
  await ffmpeg.load({ coreURL: CORE_JS, wasmURL: CORE_WASM });

  // Pre-render frames on a canvas with light pan/zoom and caption overlay
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  let frameIndex = 0;
  for (let i = 0; i < imageDataUrls.length; i++) {
    const img = await loadImage(imageDataUrls[i] as string);
    for (let f = 0; f < framesPerImage; f++) {
      const t = f / (framesPerImage - 1 || 1);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, width, height);

      // Compute cover fit with subtle zoom-in
      const zoom = 1 + 0.04 * t; // 4% zoom over segment
      const s = coverScale(img.width, img.height, width, height) * zoom;
      const drawW = img.width * s;
      const drawH = img.height * s;
      const dx = (width - drawW) / 2;
      const dy = (height - drawH) / 2;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, dx, dy, drawW, drawH);

      // Caption box
      const pad = 14;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, height - 52, width, 52);
      ctx.font = '600 22px ui-sans-serif, system-ui, Segoe UI, Roboto, Arial';
      ctx.fillStyle = 'white';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(caption, width / 2, height - 26);

      const blob: Blob = await new Promise(res => canvas.toBlob(b => res(b!), 'image/png'));
      const buf = new Uint8Array(await blob.arrayBuffer());
      const name = `frame${String(frameIndex).padStart(5, '0')}.png`;
      await ffmpeg.writeFile(name, buf);
      frameIndex++;
    }
  }

  await ffmpeg.exec([
    '-framerate', String(fps),
    '-i', 'frame%05d.png',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    '-preset', 'veryfast',
    'out.mp4'
  ]);

  const data = await ffmpeg.readFile('out.mp4');
  const buf = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
  const ab = new ArrayBuffer(buf.length);
  new Uint8Array(ab).set(buf);
  const url = URL.createObjectURL(new Blob([ab], { type: 'video/mp4' }));
  // Cleanup frames to free memory
  for (let i = 0; i < frameIndex; i++) {
    const name = `frame${String(i).padStart(5, '0')}.png`;
    try { await ffmpeg.deleteFile(name); } catch {}
  }
  return url;
}

function coverScale(sw: number, sh: number, dw: number, dh: number): number {
  const s = Math.max(dw / sw, dh / sh);
  return s;
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}
