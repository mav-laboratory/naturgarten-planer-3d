import * as THREE from 'three';

function createCanvas(w = 256, h = 256) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function createPainterlyGrassTexture(seasonObj) {
  const canvas = createCanvas(512, 512);
  const ctx = canvas.getContext('2d');
  const cols = seasonObj.grassPalette;

  ctx.fillStyle = cols[0];
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.35 + Math.random() * 0.7);
    ctx.fillStyle = cols[Math.floor(Math.random() * cols.length)];
    ctx.globalAlpha = 0.36 + Math.random() * 0.38;
    ctx.beginPath();
    ctx.ellipse(0, 0, 3 + Math.random() * 6, 8 + Math.random() * 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = seasonObj.fleckColor;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.arc(Math.random() * 512, Math.random() * 512, 1.5 + Math.random() * 2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.28, 0.28);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createZoneTexture(zoneId, seasonObj) {
  const canvas = createCanvas(256, 256);
  const ctx = canvas.getContext('2d');

  if (zoneId === 'kiesbeet') {
    ctx.fillStyle = '#c9b78e';
    ctx.fillRect(0, 0, 256, 256);
    const pebbles = ['#ded2b4', '#b09d74', '#8f846b', '#e6dec8'];
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = pebbles[i % pebbles.length];
      ctx.beginPath();
      ctx.ellipse(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 1.5 + Math.random() * 3, Math.random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (zoneId === 'mulchpfad') {
    ctx.fillStyle = '#61422a';
    ctx.fillRect(0, 0, 256, 256);
    const chips = ['#7a5538', '#4d331f', '#8c6645', '#3d2817'];
    for (let i = 0; i < 550; i++) {
      ctx.save();
      ctx.translate(Math.random() * 256, Math.random() * 256);
      ctx.rotate(Math.random() * Math.PI);
      ctx.fillStyle = chips[i % chips.length];
      ctx.fillRect(-6, -2, 12 + Math.random() * 8, 3 + Math.random() * 3);
      ctx.restore();
    }
  } else if (zoneId === 'naturstein_terrasse') {
    ctx.fillStyle = '#5c7349'; // mossy joints
    ctx.fillRect(0, 0, 256, 256);
    const stones = ['#9ea19c', '#8a8d88', '#abaead'];
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        ctx.fillStyle = stones[(row + col) % stones.length];
        const off = (row % 2) * 18;
        ctx.fillRect(col * 64 + 4 - off * 0.3, row * 64 + 4, 56, 56);
      }
    }
  } else if (zoneId === 'naturteich') {
    const isIce = seasonObj.snow;
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
    if (isIce) {
      grad.addColorStop(0, '#c7e3ed');
      grad.addColorStop(1, '#8fb2bf');
    } else {
      grad.addColorStop(0, '#1e5e78');
      grad.addColorStop(0.75, '#2f829e');
      grad.addColorStop(1, '#58826b');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  } else {
    // Wildwiese
    const cols = seasonObj.grassPalette;
    ctx.fillStyle = cols[1];
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = cols[i % cols.length];
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 10 + Math.random() * 8);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFoliageTexture(baseHex, highlightHex) {
  const canvas = createCanvas(256, 256);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const base = new THREE.Color(baseHex);
  const dark = base.clone().multiplyScalar(0.66).getStyle();
  const light = highlightHex || base.clone().offsetHSL(0.02, 0.05, 0.14).getStyle();
  const colors = [dark, baseHex, light];

  for (let i = 0; i < 650; i++) {
    ctx.save();
    ctx.translate(Math.random() * 256, Math.random() * 256);
    ctx.rotate(Math.random() * Math.PI);
    ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4 + Math.random() * 6, 9 + Math.random() * 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBarkTexture(barkHex, isBirch = false) {
  const canvas = createCanvas(128, 256);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = barkHex;
  ctx.fillRect(0, 0, 128, 256);

  if (isBirch) {
    for (let i = 0; i < 95; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#242220' : '#5e5a54';
      ctx.globalAlpha = 0.78;
      ctx.fillRect(Math.random() * 128, Math.random() * 256, 10 + Math.random() * 34, 2 + Math.random() * 4);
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

export function createWoodTexture(hex) {
  const canvas = createCanvas(256, 256);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 256, 256);

  const c = new THREE.Color(hex);
  const dark = c.clone().multiplyScalar(0.72).getStyle();
  const light = c.clone().multiplyScalar(1.18).getStyle();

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

export function createTextSprite(text, color = '#ffffff') {
  const canvas = createCanvas(256, 64);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(16, 25, 21, 0.78)';
  ctx.beginPath();
  ctx.roundRect(10, 14, 236, 36, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(126, 200, 118, 0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = 'bold 20px Segoe UI, sans-serif';
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.15, 0.28, 1);
  return sprite;
}
