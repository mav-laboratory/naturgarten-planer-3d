export class MinimapController {
  constructor(canvas, plotWidth, plotDepth) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.plotWidth = plotWidth;
    this.plotDepth = plotDepth;
  }

  worldToMap(x, z) {
    const pad = 14;
    const w = this.canvas.width - pad * 2;
    const h = this.canvas.height - pad * 2;
    const nx = (x + this.plotWidth / 2) / this.plotWidth;
    const nz = (z + this.plotDepth / 2) / this.plotDepth;
    return {
      x: pad + nx * w,
      y: pad + nz * h
    };
  }

  render({ season, zones, fences, structures, plants, animals, camera, target, selectedId }) {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    // Background outside plot
    ctx.fillStyle = '#1b2822';
    ctx.fillRect(0, 0, cw, ch);

    // Plot lawn fill by season
    const lawnColors = {
      spring: '#5c8a43',
      summer: '#4b7837',
      autumn: '#6c733b',
      winter: '#8fa198'
    };
    const tl = this.worldToMap(-this.plotWidth / 2, -this.plotDepth / 2);
    const br = this.worldToMap(this.plotWidth / 2, this.plotDepth / 2);
    ctx.fillStyle = lawnColors[season] || lawnColors.summer;
    ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);

    // Subtle 2m grid
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    for (let gx = -this.plotWidth / 2; gx <= this.plotWidth / 2; gx += 2) {
      const p1 = this.worldToMap(gx, -this.plotDepth / 2);
      const p2 = this.worldToMap(gx, this.plotDepth / 2);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    for (let gz = -this.plotDepth / 2; gz <= this.plotDepth / 2; gz += 2) {
      const p1 = this.worldToMap(-this.plotWidth / 2, gz);
      const p2 = this.worldToMap(this.plotWidth / 2, gz);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }

    // Ground zones
    zones.forEach(z => {
      const p = this.worldToMap(z.x, z.z);
      const rx = (z.radius / this.plotWidth) * (cw - 28);
      ctx.fillStyle = z.color;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(4, rx), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    });

    // Fences & Hedges
    fences.forEach(f => {
      const p1 = this.worldToMap(f.p1.x, f.p1.z);
      const p2 = this.worldToMap(f.p2.x, f.p2.z);
      ctx.strokeStyle = f.id === selectedId ? '#ffcf56' : f.color;
      ctx.lineWidth = f.type.includes('hedge') || f.type === 'benjeshecke' ? 5 : 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    });

    // Structures
    structures.forEach(s => {
      const p = this.worldToMap(s.x, s.z);
      const sw = (s.width / this.plotWidth) * (cw - 28);
      const sd = (s.depth / this.plotDepth) * (ch - 28);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(-s.rotation);
      ctx.fillStyle = s.color;
      ctx.fillRect(-sw / 2, -sd / 2, sw, sd);
      ctx.strokeStyle = s.id === selectedId ? '#ffcf56' : '#1f1a15';
      ctx.lineWidth = s.id === selectedId ? 2 : 1;
      ctx.strokeRect(-sw / 2, -sd / 2, sw, sd);
      ctx.restore();
    });

    // Plants
    plants.forEach(pl => {
      const p = this.worldToMap(pl.x, pl.z);
      const r = Math.max(3, Math.min(11, pl.height * 1.9));
      ctx.fillStyle = pl.foliageColor;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pl.uid === selectedId ? '#ffcf56' : 'rgba(0,0,0,0.45)';
      ctx.lineWidth = pl.uid === selectedId ? 2 : 1;
      ctx.stroke();
    });

    // Active Animals
    animals.forEach(a => {
      const p = this.worldToMap(a.x, a.z);
      ctx.fillStyle = '#ff6b8b';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.7, 0, Math.PI * 2);
      ctx.fill();
    });

    // Plot Border
    ctx.strokeStyle = '#9bb8a8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);

    // Camera Position & Field-of-View Cone!
    const camPos = this.worldToMap(camera.position.x, camera.position.z);
    const lookPos = this.worldToMap(target.x, target.z);
    const viewAngle = Math.atan2(lookPos.y - camPos.y, lookPos.x - camPos.x);
    const fovHalf = 0.48;
    const coneLen = 46;

    // Clamped camera dot inside minimap frame so user always sees direction even when zoomed out
    const cx = Math.max(8, Math.min(cw - 8, camPos.x));
    const cy = Math.max(8, Math.min(ch - 8, camPos.y));

    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, coneLen);
    grad.addColorStop(0, 'rgba(255, 207, 86, 0.55)');
    grad.addColorStop(1, 'rgba(255, 207, 86, 0.0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, coneLen, viewAngle - fovHalf, viewAngle + fovHalf);
    ctx.closePath();
    ctx.fill();

    // Camera marker dot
    ctx.fillStyle = '#ffcf56';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#121b17';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}
