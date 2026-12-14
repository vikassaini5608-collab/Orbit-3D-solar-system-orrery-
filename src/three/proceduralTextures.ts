import * as THREE from 'three';
import type { PlanetSurfaceType, RingSpec } from '../data/systems';

/** Deterministic pseudo-random generator for reproducible planet surfaces */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2D(x: number, y: number, periodX: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);

  const ix0 = ((ix % periodX) + periodX) % periodX;
  const ix1 = (ix0 + 1) % periodX;

  const a = hash2D(ix0, iy, seed);
  const b = hash2D(ix1, iy, seed);
  const c = hash2D(ix0, iy + 1, seed);
  const d = hash2D(ix1, iy + 1, seed);

  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm2D(x: number, y: number, basePeriodX: number, seed: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise2D(x * freq, y * freq, basePeriodX * freq, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return value / norm;
}

function lerpColor(
  c1: [number, number, number],
  c2: [number, number, number],
  t: number,
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(c1[0] + (c2[0] - c1[0]) * k),
    Math.round(c1[1] + (c2[1] - c1[1]) * k),
    Math.round(c1[2] + (c2[2] - c1[2]) * k),
  ];
}

export interface PlanetTextureBundle {
  albedoMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  cloudMap?: THREE.CanvasTexture;
}

/**
 * Generate paired procedural albedo (SRGB), bump (linear), roughness (linear),
 * and optional cloud textures for any planet archetype. Zero external URLs.
 */
export function createPlanetTextures(
  surfaceType: PlanetSurfaceType,
  seedId: string,
  maxAnisotropy: number,
  hasClouds?: boolean,
): PlanetTextureBundle {
  let seed = 1337;
  for (let i = 0; i < seedId.length; i++) {
    seed = (seed * 31 + seedId.charCodeAt(i)) | 0;
  }

  const width = 512;
  const height = 256;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(width, height);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(width, height);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(width, height);

  const aData = aImg.data;
  const bData = bImg.data;
  const rData = rImg.data;

  // Pre-generate deterministic crater sites for rocky planets
  const rand = mulberry32(seed);
  const craters: Array<{ u: number; v: number; r: number; depth: number }> = [];
  if (surfaceType === 'mercury' || surfaceType === 'mars' || surfaceType === 'arid-rock' || surfaceType === 'ice-dwarf') {
    for (let i = 0; i < 48; i++) {
      craters.push({
        u: rand(),
        v: 0.12 + rand() * 0.76,
        r: 0.014 + rand() * 0.045,
        depth: 0.4 + rand() * 0.6,
      });
    }
  }

  for (let py = 0; py < height; py++) {
    const v = py / (height - 1);
    const lat = (v - 0.5) * Math.PI; // -PI/2 to +PI/2
    const absLat = Math.abs(v - 0.5) * 2; // 0 equator -> 1 poles

    for (let px = 0; px < width; px++) {
      const u = px / width;
      const idx = (py * width + px) * 4;

      const basePeriod = 8;
      const n1 = fbm2D(u * basePeriod, v * 4, basePeriod, seed, 4);
      const n2 = fbm2D(u * 16 + 3.1, v * 8 + 1.7, 16, seed + 101, 3);

      let rgb: [number, number, number] = [140, 140, 140];
      let bumpVal = 128;
      let roughVal = 200;

      if (surfaceType === 'earth' || surfaceType === 'temperate-ocean') {
        const continent = n1 * 0.75 + n2 * 0.25;
        const polarIce = absLat > 0.82 - (n2 - 0.5) * 0.14;
        if (polarIce) {
          rgb = lerpColor([225, 236, 245], [248, 251, 255], n2);
          bumpVal = 148;
          roughVal = 115;
        } else if (continent < (surfaceType === 'temperate-ocean' ? 0.53 : 0.49)) {
          // Ocean
          const depthT = Math.max(0, continent / 0.5);
          rgb = lerpColor([14, 48, 102], [32, 118, 178], depthT);
          bumpVal = 100;
          roughVal = 58; // Reflective water specular contrast!
        } else {
          // Land biomes
          const elev = Math.min(1, (continent - 0.49) / 0.35);
          const aridZone = Math.exp(-Math.pow((absLat - 0.28) / 0.16, 2));
          const lush = lerpColor([46, 112, 62], [116, 138, 72], elev);
          const desert = lerpColor([178, 152, 108], [148, 120, 88], n2);
          let land = lerpColor(lush, desert, aridZone * 0.75);
          if (elev > 0.65) {
            land = lerpColor(land, [158, 154, 150], (elev - 0.65) / 0.35);
          }
          rgb = land;
          bumpVal = Math.round(135 + elev * 105);
          roughVal = 218;
        }
      } else if (surfaceType === 'eyeball-ice') {
        // Tidally locked planet: sub-stellar open ocean at u=0.5, v=0.5 surrounded by glacial ice
        const du = Math.min(Math.abs(u - 0.5), 1 - Math.abs(u - 0.5)) * 2;
        const dv = (v - 0.5) * 2;
        const subStellarDist = Math.hypot(du * 1.15, dv);
        const edgeNoise = (n1 - 0.5) * 0.22;
        if (subStellarDist + edgeNoise < 0.42) {
          rgb = lerpColor([20, 74, 134], [52, 148, 186], n2);
          bumpVal = 105;
          roughVal = 64;
        } else if (subStellarDist + edgeNoise < 0.56) {
          rgb = lerpColor([138, 198, 218], [198, 224, 236], n2);
          bumpVal = 152;
          roughVal = 138;
        } else {
          rgb = lerpColor([176, 196, 214], [228, 238, 246], n1);
          bumpVal = Math.round(140 + n2 * 70);
          roughVal = 155;
        }
      } else if (surfaceType === 'jupiter') {
        const warp = (n1 - 0.5) * 0.08 + (n2 - 0.5) * 0.03;
        const bandCoord = (v + warp) * 14.0;
        const bandWave = Math.sin(bandCoord * Math.PI) * 0.5 + 0.5;
        const belt = Math.sin((v + warp * 0.6) * 26.0) * 0.5 + 0.5;

        const cream: [number, number, number] = [232, 214, 188];
        const ochre: [number, number, number] = [196, 142, 96];
        const rust: [number, number, number] = [156, 86, 56];
        const polar: [number, number, number] = [132, 124, 118];

        let col = lerpColor(ochre, cream, bandWave);
        col = lerpColor(col, rust, belt * 0.45);
        col = lerpColor(col, polar, Math.pow(absLat, 3.2) * 0.8);

        // Great Red Spot
        const grsDx = ((u - 0.34 + 1.5) % 1) - 0.5;
        const grsDy = v - 0.63;
        const grsD = Math.hypot(grsDx * 9.5, grsDy * 18.0);
        if (grsD < 1.0) {
          const swirl = Math.pow(1 - grsD, 1.4);
          col = lerpColor(col, [196, 78, 52], swirl * 0.88);
        }

        rgb = col;
        bumpVal = Math.round(120 + bandWave * 28);
        roughVal = 186;
      } else if (surfaceType === 'saturn') {
        const warp = (n1 - 0.5) * 0.04;
        const band = Math.sin((v + warp) * 18 * Math.PI) * 0.5 + 0.5;
        const subtle = Math.cos((v + warp) * 9 * Math.PI) * 0.5 + 0.5;
        let col = lerpColor([204, 182, 134], [238, 224, 186], band * 0.7 + subtle * 0.3);
        col = lerpColor(col, [152, 146, 126], Math.pow(absLat, 3.0) * 0.72);
        rgb = col;
        bumpVal = Math.round(124 + band * 16);
        roughVal = 182;
      } else if (surfaceType === 'uranus') {
        const band = Math.sin(v * 8 * Math.PI + (n1 - 0.5) * 0.4) * 0.5 + 0.5;
        rgb = lerpColor([118, 206, 222], [174, 232, 240], band * 0.55 + absLat * 0.35);
        bumpVal = 128;
        roughVal = 164;
      } else if (surfaceType === 'neptune') {
        const warp = (n1 - 0.5) * 0.06;
        const band = Math.sin((v + warp) * 12 * Math.PI) * 0.5 + 0.5;
        let col = lerpColor([36, 74, 178], [76, 134, 232], band * 0.65 + n2 * 0.35);
        // Dark storm spot + high methane streaks
        const spotD = Math.hypot((u - 0.62) * 11, (v - 0.58) * 16);
        if (spotD < 1.0) {
          col = lerpColor(col, [22, 42, 116], (1 - spotD) * 0.75);
        }
        if (n2 > 0.74 && Math.abs(v - 0.55) < 0.25) {
          col = lerpColor(col, [186, 216, 250], (n2 - 0.74) * 2.5);
        }
        rgb = col;
        bumpVal = Math.round(122 + band * 18);
        roughVal = 158;
      } else if (surfaceType === 'venus') {
        const swirl = fbm2D(u * 6 + Math.cos(lat) * 0.8, v * 5 + n1 * 0.9, 6, seed + 7, 4);
        rgb = lerpColor([188, 138, 72], [242, 214, 152], swirl);
        bumpVal = Math.round(120 + swirl * 26);
        roughVal = 174;
      } else if (surfaceType === 'lava') {
        const crust = n1 * 0.7 + n2 * 0.3;
        if (crust < 0.34) {
          // Glowing magma fissures
          const heat = 1 - crust / 0.34;
          rgb = lerpColor([194, 52, 18], [255, 178, 66], heat);
          bumpVal = 92;
          roughVal = 96;
        } else {
          rgb = lerpColor([42, 34, 34], [94, 72, 64], (crust - 0.34) / 0.66);
          bumpVal = Math.round(142 + crust * 90);
          roughVal = 228;
        }
      } else {
        // mercury, mars, arid-rock, ice-dwarf with craters
        let h = n1 * 0.65 + n2 * 0.35;
        for (let c = 0; c < craters.length; c++) {
          const cr = craters[c];
          const du = Math.min(Math.abs(u - cr.u), 1 - Math.abs(u - cr.u));
          const dv = v - cr.v;
          const dist = Math.hypot(du * 1.8, dv);
          if (dist < cr.r) {
            const norm = dist / cr.r;
            if (norm < 0.78) {
              h -= (1 - norm / 0.78) * 0.22 * cr.depth;
            } else {
              h += Math.sin(((norm - 0.78) / 0.22) * Math.PI) * 0.1 * cr.depth;
            }
          }
        }
        h = Math.max(0, Math.min(1, h));

        if (surfaceType === 'mars') {
          rgb = lerpColor([124, 56, 38], [216, 126, 82], h);
          if (absLat > 0.87 - n2 * 0.06) {
            rgb = lerpColor(rgb, [238, 232, 224], 0.85);
          }
          roughVal = 228;
        } else if (surfaceType === 'mercury') {
          rgb = lerpColor([92, 88, 86], [176, 170, 162], h);
          roughVal = 235;
        } else if (surfaceType === 'arid-rock') {
          rgb = lerpColor([118, 84, 62], [198, 152, 108], h);
          roughVal = 225;
        } else {
          // ice-dwarf
          rgb = lerpColor([138, 152, 172], [220, 230, 242], h);
          roughVal = 168;
        }
        bumpVal = Math.round(70 + h * 175);
      }

      aData[idx] = rgb[0];
      aData[idx + 1] = rgb[1];
      aData[idx + 2] = rgb[2];
      aData[idx + 3] = 255;

      bData[idx] = bumpVal;
      bData[idx + 1] = bumpVal;
      bData[idx + 2] = bumpVal;
      bData[idx + 3] = 255;

      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.ClampToEdgeWrapping;
  albedoMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  let cloudMap: THREE.CanvasTexture | undefined;
  if (hasClouds) {
    const cloudCanvas = document.createElement('canvas');
    cloudCanvas.width = 512;
    cloudCanvas.height = 256;
    const cCtx = cloudCanvas.getContext('2d')!;
    const cImg = cCtx.createImageData(512, 256);
    const cData = cImg.data;
    for (let py = 0; py < 256; py++) {
      const v = py / 255;
      for (let px = 0; px < 512; px++) {
        const u = px / 512;
        const idx = (py * 512 + px) * 4;
        const swirl = fbm2D(u * 10 + Math.sin(v * 6) * 0.4, v * 6, 10, seed + 555, 4);
        const alpha = Math.max(0, Math.min(1, (swirl - 0.48) * 2.6));
        cData[idx] = 248;
        cData[idx + 1] = 250;
        cData[idx + 2] = 255;
        cData[idx + 3] = Math.round(alpha * (surfaceType === 'venus' ? 185 : 210));
      }
    }
    cCtx.putImageData(cImg, 0, 0);
    cloudMap = new THREE.CanvasTexture(cloudCanvas);
    cloudMap.colorSpace = THREE.SRGBColorSpace;
    cloudMap.wrapS = THREE.RepeatWrapping;
    cloudMap.wrapT = THREE.ClampToEdgeWrapping;
    cloudMap.anisotropy = maxAnisotropy;
  }

  return { albedoMap, bumpMap, roughnessMap, cloudMap };
}

/**
 * Create a high-sharpness radial planetary ring texture (Saturn Cassini division, Uranus dust ringlets).
 */
export function createPlanetaryRingTexture(ring: RingSpec, maxAnisotropy: number): THREE.CanvasTexture {
  const width = 512;
  const height = 16;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  const data = img.data;

  const innerCol = new THREE.Color(ring.colorInner);
  const outerCol = new THREE.Color(ring.colorOuter);
  const tempCol = new THREE.Color();

  for (let x = 0; x < width; x++) {
    const t = x / (width - 1);
    tempCol.lerpColors(innerCol, outerCol, t);

    // Fine concentric ringlets
    const ringlet =
      0.72 +
      0.16 * Math.sin(t * 95) +
      0.08 * Math.sin(t * 230) +
      0.06 * Math.cos(t * 42);

    // Soft inner and outer fade
    let alpha = ring.opacity * ringlet;
    alpha *= THREE.MathUtils.smoothstep(t, 0.0, 0.06);
    alpha *= 1 - THREE.MathUtils.smoothstep(t, 0.92, 1.0);

    // Inner translucent C-ring attenuation
    if (ring.cassiniGap && t < 0.22) {
      alpha *= 0.42 + (t / 0.22) * 0.58;
    }

    // Cassini Division gap (~0.62 - 0.69) and Encke Gap (~0.87)
    if (ring.cassiniGap) {
      if (t > 0.61 && t < 0.685) {
        alpha *= 0.08;
      } else if (t > 0.865 && t < 0.882) {
        alpha *= 0.18;
      }
    }

    const r = Math.min(255, Math.round(tempCol.r * 255 * (0.85 + ringlet * 0.2)));
    const g = Math.min(255, Math.round(tempCol.g * 255 * (0.85 + ringlet * 0.2)));
    const b = Math.min(255, Math.round(tempCol.b * 255 * (0.85 + ringlet * 0.2)));
    const a = Math.max(0, Math.min(255, Math.round(alpha * 255)));

    for (let y = 0; y < height; y++) {
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Create a precision graduated brass/slate Orrery Ecliptic Azimuth Dial texture.
 */
export function createOrreryCompassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.485;
  const innerR = size * 0.435;

  ctx.clearRect(0, 0, size, size);

  // Subtle concentric hairline rings
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.stroke();

  // Graduated degree ticks (every 2 deg minor, 10 deg medium, 30 deg major)
  for (let deg = 0; deg < 360; deg += 2) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMed = deg % 10 === 0;
    const tickInner = isMajor ? innerR : isMed ? innerR + 12 : innerR + 24;

    ctx.strokeStyle = isMajor
      ? 'rgba(245, 158, 11, 0.55)'
      : isMed
        ? 'rgba(148, 163, 184, 0.36)'
        : 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = isMajor ? 2.4 : isMed ? 1.5 : 1;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * tickInner, cy + Math.sin(rad) * tickInner);
    ctx.lineTo(cx + Math.cos(rad) * outerR, cy + Math.sin(rad) * outerR);
    ctx.stroke();

    if (isMajor) {
      ctx.save();
      ctx.translate(cx + Math.cos(rad) * (innerR - 18), cy + Math.sin(rad) * (innerR - 18));
      ctx.rotate(rad + Math.PI / 2);
      ctx.fillStyle = deg % 90 === 0 ? 'rgba(245, 158, 11, 0.72)' : 'rgba(148, 163, 184, 0.55)';
      ctx.font = '600 18px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${deg}°`, 0, 0);
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Create a soft radial solar corona glow texture for billboarded coronal halo.
 */
export function createCoronaGlowTexture(coreHex: string, coronaHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, coreHex);
  grad.addColorStop(0.22, coronaHex);
  grad.addColorStop(0.55, `${coronaHex}44`);
  grad.addColorStop(1.0, 'rgba(0,0,0,0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
