export type EnhanceOptions = {
  upscale: 1|2|4;
  denoise: boolean;
  autoLight: boolean;
  colorBoost: boolean;
};

export async function enhancePipeline(image: ImageBitmap, options: EnhanceOptions): Promise<HTMLCanvasElement> {
  const base = await drawToCanvas(image);
  let work = base;
  if (options.upscale > 1) {
    work = upscaleCanvas(work, options.upscale);
  }
  if (options.denoise) {
    work = await bilateralDenoise(work, 3, 25);
  }
  if (options.autoLight) {
    work = autoBrightnessContrast(work);
  }
  if (options.colorBoost) {
    work = adjustSaturation(work, 1.08);
  }
  return work;
}

async function drawToCanvas(image: ImageBitmap): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0);
  return c;
}

export function upscaleCanvas(src: HTMLCanvasElement, factor: 1|2|4): HTMLCanvasElement {
  if (factor === 1) return src;
  const maxDim = 3840; // guard
  const w = Math.min(src.width * factor, maxDim);
  const h = Math.min(src.height * factor, maxDim);
  const c = document.createElement('canvas');
  c.width = Math.round(w);
  c.height = Math.round(h);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

export async function bilateralDenoise(src: HTMLCanvasElement, spatialSigma = 3, rangeSigma = 25): Promise<HTMLCanvasElement> {
  const ctx = src.getContext('2d')!;
  const { width, height } = src;
  const img = ctx.getImageData(0, 0, width, height);
  const out = ctx.createImageData(width, height);

  const radius = 2; // 5x5
  const spatial: number[] = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const w = Math.exp(-(dx*dx + dy*dy) / (2*spatialSigma*spatialSigma));
      spatial.push(w);
    }
  }

  const idx = (x:number,y:number) => (y*width + x) * 4;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r=0,g=0,b=0,a=0, ws=0; let k=0;
      const i0 = idx(x,y);
      const r0 = img.data[i0] ?? 0, g0 = img.data[i0+1] ?? 0, b0 = img.data[i0+2] ?? 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const yy = Math.min(height-1, Math.max(0, y+dy));
        for (let dx = -radius; dx <= radius; dx++, k++) {
          const xx = Math.min(width-1, Math.max(0, x+dx));
          const j = idx(xx,yy);
          if (j == null) continue;
          const dr = (img.data[j] ?? 0)-r0, dg = (img.data[j+1] ?? 0)-g0, db = (img.data[j+2] ?? 0)-b0;
          const colorDist2 = (dr*dr + dg*dg + db*db)/3;
          const range = Math.exp(-(colorDist2) / (2*rangeSigma*rangeSigma));
          const w = (spatial[k] ?? 0)*range;
          r += (img.data[j] ?? 0) * w; g += (img.data[j+1] ?? 0) * w; b += (img.data[j+2] ?? 0) * w; a += (img.data[j+3] ?? 255) * w; ws += w;
        }
      }
      const o = idx(x,y);
      const inv = ws > 0 ? 1/ws : 1;
      out.data[o] = r*inv; out.data[o+1] = g*inv; out.data[o+2] = b*inv; out.data[o+3] = 255;
    }
  }

  const c = document.createElement('canvas'); c.width = width; c.height = height;
  c.getContext('2d')!.putImageData(out, 0, 0);
  return c;
}

export function autoBrightnessContrast(src: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = src.getContext('2d')!;
  const { width, height } = src;
  const img = ctx.getImageData(0, 0, width, height);
  const hist = new Array(256).fill(0);
  for (let i = 0; i < img.data.length; i += 4) {
    const r = img.data[i] ?? 0, g = img.data[i+1] ?? 0, b = img.data[i+2] ?? 0;
    const l = Math.round(0.2126*r + 0.7152*g + 0.0722*b);
    hist[l]++;
  }
  const total = width*height;
  const clip = Math.floor(total*0.005);
  let lo = 0, hi = 255, acc = 0;
  for (let i=0;i<256;i++){acc+=hist[i]; if(acc>clip){lo=i; break;}}
  acc = 0; for (let i=255;i>=0;i--){acc+=hist[i]; if(acc>clip){hi=i; break;}}
  const scale = 255/Math.max(1, hi-lo);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = clamp(((img.data[i] ?? 0)-lo)*scale);
    img.data[i+1] = clamp(((img.data[i+1] ?? 0)-lo)*scale);
    img.data[i+2] = clamp(((img.data[i+2] ?? 0)-lo)*scale);
  }
  const c = document.createElement('canvas'); c.width = width; c.height = height;
  c.getContext('2d')!.putImageData(img, 0, 0);
  return c;
}

export function adjustSaturation(src: HTMLCanvasElement, factor: number): HTMLCanvasElement {
  const ctx = src.getContext('2d')!;
  const { width, height } = src;
  const img = ctx.getImageData(0, 0, width, height);
  for (let i = 0; i < img.data.length; i += 4) {
    const r = img.data[i] ?? 0, g = img.data[i+1] ?? 0, b = img.data[i+2] ?? 0;
    const l = 0.2126*r + 0.7152*g + 0.0722*b;
    img.data[i] = clamp(l + (r - l) * factor);
    img.data[i+1] = clamp(l + (g - l) * factor);
    img.data[i+2] = clamp(l + (b - l) * factor);
  }
  const c = document.createElement('canvas'); c.width = width; c.height = height;
  c.getContext('2d')!.putImageData(img, 0, 0);
  return c;
}

function clamp(x: number): number { return x < 0 ? 0 : x > 255 ? 255 : x; }
