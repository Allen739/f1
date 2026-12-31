import * as THREE from 'three/webgpu';
import { clamp, rng } from '../core/maths.ts';
import type { Lamp } from './trackside.ts';

// Every texture in the game is made here from numbers, or baked by tools/make/sky.mjs. None is downloaded from anywhere.

const finish = (t: THREE.Texture, repeat = true, anisotropy = 4) => {
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = anisotropy;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
};
/** Smooth noise that repeats exactly after `period` cells, so the texture tiles without a seam. */
function tiled(size: number, period: number, seed: number) {
  const r = rng(seed),
    g = Float32Array.from({ length: period * period }, () => r()),
    out = new Float32Array(size * size),
    k = period / size;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x * k,
        v = y * k,
        i = Math.floor(u),
        j = Math.floor(v),
        a = u - i,
        b = v - j,
        s = a * a * (3 - 2 * a),
        t = b * b * (3 - 2 * b),
        i1 = (i + 1) % period,
        j1 = (j + 1) % period;
      out[y * size + x] =
        (g[j * period + i] * (1 - s) + g[j * period + i1] * s) * (1 - t) +
        (g[j1 * period + i] * (1 - s) + g[j1 * period + i1] * s) * t;
    }
  return out;
}

/**
 * Grit: the one surface texture under everything. Red and green are the slope of a bed of small stones, blue is how
 * light each stone is, and alpha is slow cloudy variation. Asphalt, plaster, stone, grass, bark, hillsides and clouds
 * all read it at different scales.
 */
export function makeGrit(size = 512) {
  const cells = 118,
    r = rng(41),
    n = size * size,
    height = new Float32Array(n),
    tone = new Float32Array(n),
    px = Float32Array.from({ length: cells * cells }, () => r()),
    py = Float32Array.from({ length: cells * cells }, () => r()),
    lift = Float32Array.from({ length: cells * cells }, () => r());
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x / size) * cells,
        v = (y / size) * cells,
        i = Math.floor(u),
        j = Math.floor(v);
      let d1 = 9,
        d2 = 9,
        who = 0;
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) {
          const q = ((j + b + cells) % cells) * cells + ((i + a + cells) % cells),
            dx = i + a + px[q] - u,
            dy = j + b + py[q] - v,
            d = dx * dx + dy * dy;
          if (d < d1) {
            d2 = d1;
            d1 = d;
            who = q;
          } else if (d < d2) d2 = d;
        }
      const edge = clamp((Math.sqrt(d2) - Math.sqrt(d1)) * 2.6);
      height[y * size + x] = edge * (0.45 + 0.55 * lift[who]);
      tone[y * size + x] = clamp(0.5 + (lift[who] - 0.5) * 0.9) * (0.45 + 0.55 * edge);
    }
  const slow = tiled(size, 5, 3),
    mid = tiled(size, 11, 5),
    fast = tiled(size, 23, 7),
    fine = tiled(size, 61, 9),
    data = new Uint8Array(n * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x,
        at = (a: number, b: number) => height[((y + b + size) % size) * size + ((x + a + size) % size)],
        cloud = slow[i] * 0.42 + mid[i] * 0.29 + fast[i] * 0.18 + fine[i] * 0.11;
      data[i * 4] = clamp(0.5 + (at(1, 0) - at(-1, 0)) * 0.55) * 255;
      data[i * 4 + 1] = clamp(0.5 + (at(0, 1) - at(0, -1)) * 0.55) * 255;
      data[i * 4 + 2] = clamp(tone[i] * 0.85 + r() * 0.16) * 255;
      data[i * 4 + 3] = clamp((cloud - 0.5) * 1.75 + 0.5) * 255;
    }
  return finish(new THREE.DataTexture(data, size, size, THREE.RGBAFormat));
}

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })!] as const;
};

/**
 * Wear: 18 m across the road by 96 m along it. Red is laid-down rubber from slides and starts, green is tar in cracks and
 * joints, blue is repaired strips a shade off the rest (half is no change), alpha is drips and stains.
 */
export function makeWear() {
  const W = 512,
    H = 2048,
    mx = W / 18,
    my = H / 96,
    r = rng(77),
    layer = () => {
      const q = canvas(W, H);
      q[1].fillStyle = '#000';
      q[1].fillRect(0, 0, W, H);
      q[1].lineCap = 'round';
      return q;
    };
  // everything is drawn three times, a tile apart, so lines that run off one end come back on at the other
  const wrap = (g: CanvasRenderingContext2D, draw: () => void) => {
    for (const o of [-H, 0, H]) {
      g.save();
      g.translate(0, o);
      draw();
      g.restore();
    }
  };
  const [skidC, skid] = layer(),
    [tarC, tar] = layer(),
    [patchC, patch] = layer(),
    [dripC, drip] = layer();
  patch.fillStyle = '#808080';
  patch.fillRect(0, 0, W, H);
  for (let n = 0; n < 30; n++) {
    // pairs of black lines, one per rear tyre, swinging out and gathered up again
    const x = W / 2 + (r() - 0.5) * W * 0.72,
      y = r() * H,
      long = (7 + r() * 34) * my,
      swing = (r() - 0.5) * 5.5 * mx,
      back = (r() - 0.5) * 3 * mx,
      w = (0.16 + r() * 0.2) * mx,
      a = 0.16 + r() * 0.5,
      both = r() < 0.7;
    wrap(skid, () => {
      for (const o of both ? [0, 1.55 * mx] : [0])
        for (let k = 0; k < 14; k++) {
          const t0 = k / 14,
            t1 = (k + 1.15) / 14,
            at = (t: number) => [x + o + swing * t * t * (1.5 - t) + back * t, y + long * t] as const;
          skid.strokeStyle = `rgba(255,255,255,${a * Math.sin(Math.PI * Math.min(1, t0 * 0.9 + 0.1)) ** 0.7})`;
          skid.lineWidth = w * (0.8 + 0.35 * Math.sin(k * 1.7 + n));
          skid.beginPath();
          skid.moveTo(...at(t0));
          skid.lineTo(...at(t1));
          skid.stroke();
        }
    });
  }
  for (let n = 0; n < 22; n++) {
    let x = r() * W,
      y = r() * H,
      a = (r() - 0.5) * 1.2 + (r() < 0.6 ? Math.PI / 2 : 0);
    const pts: [number, number][] = [[x, y]],
      steps = 8 + Math.floor(r() * 26);
    for (let k = 0; k < steps; k++) {
      a += (r() - 0.5) * 0.9;
      x += Math.cos(a) * 11;
      y += Math.sin(a) * 11;
      pts.push([x, y]);
    }
    const w = 0.8 + r() * 1.9;
    wrap(tar, () => {
      tar.strokeStyle = `rgba(255,255,255,${0.35 + r() * 0.5})`;
      tar.lineWidth = w;
      tar.beginPath();
      pts.forEach((p, i) => (i ? tar.lineTo(...p) : tar.moveTo(...p)));
      tar.stroke();
    });
  }
  tar.fillStyle = '#fff';
  tar.globalAlpha = 0.5;
  tar.fillRect(W / 2 - 1, 0, 2, H);
  tar.globalAlpha = 0.34;
  for (const y of [0.13, 0.46, 0.83]) tar.fillRect(0, y * H, W, 2);
  tar.globalAlpha = 1;
  for (let n = 0; n < 9; n++) {
    const w = (1.2 + r() * 3.6) * mx,
      h = (3 + r() * 17) * my,
      x = r() * (W - w),
      y = r() * H,
      t = 128 + (r() - 0.55) * 92;
    wrap(patch, () => {
      patch.fillStyle = `rgb(${t},${t},${t})`;
      patch.fillRect(x, y, w, h);
    });
    wrap(tar, () => {
      tar.strokeStyle = 'rgba(255,255,255,.62)';
      tar.lineWidth = 2;
      tar.strokeRect(x, y, w, h);
    });
  }
  for (let n = 0; n < 190; n++) {
    const x = W / 2 + (r() + r() - 1) * W * 0.42,
      y = r() * H,
      s = (0.03 + r() ** 3 * 0.55) * mx,
      a = 0.12 + r() * 0.4;
    wrap(drip, () => {
      drip.fillStyle = `rgba(255,255,255,${a})`;
      drip.beginPath();
      drip.ellipse(x, y, s, s * (1 + r() * 1.6), 0, 0, 7);
      drip.fill();
    });
  }
  const read = [skidC, tarC, patchC, dripC].map((c) => c.getContext('2d')!.getImageData(0, 0, W, H).data),
    data = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) for (let k = 0; k < 4; k++) data[i * 4 + k] = read[k][i * 4];
  return finish(new THREE.DataTexture(data, W, H, THREE.RGBAFormat));
}

/** Wind-ruffled water that tiles: red and green are the slope, blue the height, alpha where crests break. */
export function makeWaves(size = 256) {
  const r = rng(5),
    h = new Float32Array(size * size),
    n = size * size,
    data = new Uint8Array(n * 4),
    T = (Math.PI * 2) / size;
  for (let w = 0; w < 46; w++) {
    const f = 2 + Math.floor(r() ** 1.6 * 24),
      a = (r() - 0.5) * 2.1,
      kx = Math.round(Math.cos(a) * f),
      ky = Math.round(Math.sin(a) * f) || 1,
      ph = r() * 6.283,
      amp = 1 / (1.5 + Math.hypot(kx, ky)) ** 1.05;
    for (let y = 0, i = 0; y < size; y++)
      for (let x = 0; x < size; x++, i++) {
        const s = Math.sin((kx * x + ky * y) * T + ph);
        h[i] += amp * (1 - Math.abs(s)) * 1.4 - amp * 0.7 + amp * 0.35 * s;
      }
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x,
        at = (a: number, b: number) => h[((y + b + size) % size) * size + ((x + a + size) % size)];
      data[i * 4] = clamp(0.5 + (at(1, 0) - at(-1, 0)) * 1.5) * 255;
      data[i * 4 + 1] = clamp(0.5 + (at(0, 1) - at(0, -1)) * 1.5) * 255;
      data[i * 4 + 2] = clamp(0.5 + h[i] * 0.42) * 255;
      data[i * 4 + 3] = clamp((h[i] - 0.55) * 1.6) * 255;
    }
  return finish(new THREE.DataTexture(data, size, size, THREE.RGBAFormat));
}

/** Leaf cards, four to a sheet: broad leaves, needles, a palm frond, and grass. Red is how light a leaf is, green how warm, alpha its outline. */
export function makeLeaves() {
  const S = 512,
    Q = S / 2,
    [c, g] = canvas(S, S),
    r = rng(19);
  const leaf = (x: number, y: number, a: number, l: number, w: number, tone: number, warm: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = `rgb(${tone * 255},${warm * 255},0)`;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(l * 0.45, -w, l, 0);
    g.quadraticCurveTo(l * 0.45, w, 0, 0);
    g.fill();
    g.strokeStyle = `rgba(${tone * 160},${warm * 255},0,.6)`;
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(l, 0);
    g.stroke();
    g.restore();
  };
  const inside = (x: number, y: number, draw: () => void) => {
    g.save();
    g.beginPath();
    g.rect(x + 2, y + 2, Q - 4, Q - 4);
    g.clip();
    g.translate(x, y);
    draw();
    g.restore();
  };
  inside(0, 0, () => {
    for (let n = 0; n < 470; n++) {
      const t = n / 470,
        a = r() * 6.283,
        d = Math.sqrt(r()) * Q * 0.41 * (1 + 0.16 * Math.sin(a * 5)),
        x = Q / 2 + Math.cos(a) * d,
        y = Q / 2 + Math.sin(a) * d * 0.92;
      leaf(x, y, a + (r() - 0.5) * 2.4, 11 + r() * 12, 3.5 + r() * 3, 0.2 + 0.62 * t + r() * 0.18, r());
    }
  });
  inside(Q, 0, () => {
    for (let n = 0; n < 60; n++) {
      const t = n / 60,
        a = r() * 6.283,
        d = Math.sqrt(r()) * Q * 0.3,
        x = Q / 2 + Math.cos(a) * d,
        y = Q / 2 + Math.sin(a) * d * 0.8;
      for (let k = 0; k < 34; k++) {
        const q = r() * 6.283;
        leaf(x, y, q, 13 + r() * 14, 1.1, 0.22 + 0.55 * t + r() * 0.2, r());
      }
    }
  });
  inside(0, Q, () => {
    // the stem runs along the bottom to top of the card, leaflets hang either side
    for (let k = 0; k < 66; k++)
      for (const s of [-1, 1]) {
        const t = k / 66,
          l = Q * 0.47 * Math.sin(Math.PI * (0.1 + 0.86 * t)) ** 0.7,
          y = Q * (0.97 - t * 0.94);
        leaf(Q / 2, y, s > 0 ? -0.45 - t * 0.6 : Math.PI + 0.45 + t * 0.6, l, 3.4, 0.42 + r() * 0.42, r());
      }
    g.strokeStyle = 'rgb(150,200,0)';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(Q / 2, Q * 0.99);
    g.lineTo(Q / 2, Q * 0.06);
    g.stroke();
  });
  inside(Q, Q, () => {
    for (let n = 0; n < 230; n++) {
      const x = Q * (0.06 + 0.88 * r()),
        h = Q * (0.25 + r() * 0.68),
        lean = (r() - 0.5) * 0.7;
      leaf(x, Q, -Math.PI / 2 + lean, h, 2.4 + r() * 2, 0.25 + r() * 0.6, r());
    }
  });
  const src = g.getImageData(0, 0, S, S).data,
    data = new Uint8Array(src.length);
  data.set(src);
  // clear pixels take a neighbour's colour, so a leaf's edge never fades through black
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 3] < 8) {
      data[i] = 110;
      data[i + 1] = 128;
    }
  void c;
  return finish(new THREE.DataTexture(data, S, S, THREE.RGBAFormat), false, 2);
}

/** Diamond wire mesh. Red is the wire's light side, alpha the wire. */
export function makeMesh() {
  const S = 128,
    [, g] = canvas(S, S),
    n = 4,
    q = S / n;
  g.lineWidth = 2.2;
  g.strokeStyle = 'rgba(210,210,210,1)';
  for (let k = -n; k <= n * 2; k++) {
    g.beginPath();
    g.moveTo(k * q, 0);
    g.lineTo(k * q + S, S);
    g.stroke();
    g.beginPath();
    g.moveTo(k * q, 0);
    g.lineTo(k * q - S, S);
    g.stroke();
  }
  const src = g.getImageData(0, 0, S, S).data,
    data = new Uint8Array(src.length);
  data.set(src);
  return finish(new THREE.DataTexture(data, S, S, THREE.RGBAFormat), true, 2);
}

/** The baked cloud panorama, unpacked: lit by a low sun, lit by a high sun, cover, and light from the open sky. A plain empty sky if the file cannot be read. */
let sky: Promise<THREE.DataTexture> | null = null;
export const loadClouds = () =>
  (sky ??= (async () => {
    const W = 2048,
      H = 512,
      data = new Uint8Array(W * H * 4);
    try {
      const b = await createImageBitmap(
          await (await fetch(`${import.meta.env.BASE_URL}textures/clouds.webp`)).blob(),
        ),
        [, g] = canvas(W, H * 4);
      g.drawImage(b, 0, 0);
      b.close();
      for (let k = 0; k < 4; k++) {
        const band = g.getImageData(0, k * H, W, H).data;
        for (let y = 0; y < H; y++)
          for (let x = 0; x < W; x++) data[((H - 1 - y) * W + x) * 4 + k] = band[(y * W + x) * 4];
      }
    } catch (e) {
      console.warn('Clouds could not be loaded', e);
    }
    const t = finish(new THREE.DataTexture(data, W, H, THREE.RGBAFormat), true, 1) as THREE.DataTexture;
    t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  })());

export type LightMap = {
  pools: THREE.DataTexture;
  heads: THREE.DataTexture;
  origin: THREE.Vector2;
  scale: number;
};
export const FULL = 3.2; // brightest pool the light map can hold
/**
 * Night light, seen from above. Pools hold the light that lands on the ground, with the ground's height in alpha so
 * roofs and towers above the lamps stay dark. Heads mark the lamps themselves, which is what paint and wet road reflect.
 */
export function bakeLamps(lamps: Lamp[], size = 512): LightMap {
  let x0 = 1e9,
    x1 = -1e9,
    z0 = 1e9,
    z1 = -1e9;
  for (const l of lamps) {
    x0 = Math.min(x0, l.x);
    x1 = Math.max(x1, l.x);
    z0 = Math.min(z0, l.z);
    z1 = Math.max(z1, l.z);
  }
  if (!lamps.length) ((x0 = z0 = -100), (x1 = z1 = 100));
  const span = Math.max(x1 - x0, z1 - z0) + 160,
    ox = (x0 + x1) / 2 - span / 2,
    oz = (z0 + z1) / 2 - span / 2,
    m = span / size,
    sum = new Float32Array(size * size * 3),
    base = new Float32Array(size * size).fill(-1e3),
    weight = new Float32Array(size * size),
    pools = new Uint8Array(size * size * 4),
    heads = new Uint8Array(size * size * 4);
  for (const l of lamps) {
    const R = l.reach * 3,
      i0 = Math.max(0, Math.floor((l.x - R - ox) / m)),
      i1 = Math.min(size - 1, Math.ceil((l.x + R - ox) / m)),
      j0 = Math.max(0, Math.floor((l.z - R - oz) / m)),
      j1 = Math.min(size - 1, Math.ceil((l.z + R - oz) / m));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(ox + (i + 0.5) * m - l.x, oz + (j + 0.5) * m - l.z),
          fall = (1 + (d / l.reach) ** 2) ** -1.7 * clamp((R - d) / (R * 0.3)) * l.power,
          o = j * size + i;
        if (fall <= 0) continue;
        for (let k = 0; k < 3; k++) sum[o * 3 + k] += fall * l.colour[k];
        weight[o] += fall;
        base[o] = base[o] < -500 ? (l.y - l.height) * fall : base[o] + (l.y - l.height) * fall;
      }
    const ci = (l.x - ox) / m,
      cj = (l.z - oz) / m;
    for (let j = Math.floor(cj) - 1; j <= cj + 2; j++)
      for (let i = Math.floor(ci) - 1; i <= ci + 2; i++)
        if (i >= 0 && j >= 0 && i < size && j < size) {
          const w = clamp(1.25 - Math.hypot(i + 0.5 - ci, j + 0.5 - cj)),
            o = (j * size + i) * 4;
          for (let k = 0; k < 3; k++)
            heads[o + k] = Math.max(heads[o + k], clamp(w * l.colour[k] * Math.min(1, l.power)) * 255);
          heads[o + 3] = 255;
        }
  }
  for (let o = 0; o < size * size; o++) {
    for (let k = 0; k < 3; k++) pools[o * 4 + k] = Math.sqrt(clamp(sum[o * 3 + k] / FULL)) * 255;
    pools[o * 4 + 3] = weight[o] > 0 ? clamp((base[o] / weight[o] + 10) / 100) * 255 : 25;
  }
  const make = (d: Uint8Array) => {
    const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.colorSpace = THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { pools: make(pools), heads: make(heads), origin: new THREE.Vector2(ox, oz), scale: 1 / span };
}
