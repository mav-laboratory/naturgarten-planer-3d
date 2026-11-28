import * as THREE from 'three';

function createCanvas(w = 256, h = 256) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Painterly grass texture with layered brush strokes (Guild Wars 2 / Spath concept-art feel)
export function createPainterlyGrassTexture(season = 'summer') {
  const canvas = createCanvas(512, 512);
  const ctx = canvas.getContext('2d');

  const palettes = {
    spring: ['#5f8f44', '#72a651', '#4d7836', '#89ba61', '#a3c96b'],
    summer: ['#4d7a38', '#5e8f44', '#3f662d', '#6fa152', '#7da858'],
    autumn: ['#6b753b', '#877e3e', '#596331', '#9e8442', '#786b38'],
    winter: ['#95a39b', '#adbab3', '#7f8f86', '#c4d1ca', '#8c9991']
  };

  const cols = palettes[season] || palettes.summer;
  ctx.fillStyle = cols[0];
  ctx.fillRect(0, 0, 512, 512);

  // Broad painterly strokes
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const len = 14 + Math.random() * 26;
    const width = 3 + Math.random() * 6;
    const angle = -0.35 + Math.random() * 0.7;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = cols[Math.floor(Math.random() * cols.length)];
    ctx.globalAlpha = 0.35 + Math.random() * 0.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, width, len * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Subtle wildflower / frost flecks
  const fleckColor = season === 'winter' ? '#eef7f5' : season === 'spring' ? '#f7f29c' : '#e6d88a';
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = fleckColor;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.arc(Math.random() * 512, Math.random() * 512, 1.5 + Math.random() * 2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Painterly foliage cluster texture with directional brush strokes
export function createFoliageTexture(baseHex, highlightHex) {
  const canvas = createCanvas(256, 256);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const base = new THREE.Color(baseHex);
  const dark = base.clone().multiplyScalar(0.68).getStyle();
  const light = highlightHex || base.clone().offsetHSL(0.02, 0.05, 0.14).getStyle();

  const colors = [dark, baseHex, light];
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.random() * Math.PI);
    ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
    ctx.globalAlpha = 0.48;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4 + Math.random() * 6, 9 + Math.random() * 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Bark texture (supports birch white-black lenticels or rough oak/hawthorn bark)
export function createBarkTexture(barkHex, isBirch = false) {
  const canvas = createCanvas(128, 256);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = barkHex;
  ctx.fillRect(0, 0, 128, 256);

  if (isBirch) {
    // Characteristic black horizontal birch bark lenticels & dark base cracks
    for (let i = 0; i < 95; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#242220' : '#5e5a54';
      ctx.globalAlpha = 0.75;
      const w = 10 + Math.random() * 34;
      const h = 2 + Math.random() * 4;
      ctx.fillRect(Math.random() * 128, Math.random() * 256, w, h);
    }
  } else {
    const c = new THREE.Color(barkHex);
    const dark = c.clone().multiplyScalar(0.6).getStyle();
    const light = c.clone().multiplyScalar(1.25).getStyle();
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = i % 2 === 0 ? dark : light;
      ctx.globalAlpha = 0.42;
      ctx.fillRect(Math.random() * 128, Math.random() * 256, 2 + Math.random() * 4, 16 + Math.random() * 35);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Wood plank texture for garden house & fences
export function createWoodTexture(hex) {
  const canvas = createCanvas(256, 256);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 256, 256);

  const c = new THREE.Color(hex);
  const dark = c.clone().multiplyScalar(0.72).getStyle();
  const light = c.clone().multiplyScalar(1.18).getStyle();

  // Horizontal planks + grain strokes
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = dark;
    ctx.fillRect(0, y, 256, 2);
  }
  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = i % 2 === 0 ? dark : light;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 24 + Math.random() * 60, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
