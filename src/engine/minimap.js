export class MinimapController {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.bounds = { minX: -12, maxX: 12, minZ: -10, maxZ: 10 };
  }

  updateBounds(plotPoints) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    plotPoints.forEach(p => {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    });
    const padX = Math.max(2, (maxX - minX) * 0.14);
    const padZ = Math.max(2, (maxZ - minZ) * 0.14);
    this.bounds = { minX: minX - padX, maxX: maxX + padX, minZ: minZ - padZ, maxZ: maxZ + padZ };
  }

  worldToMap(x, z) {
    const { minX, maxX, minZ, maxZ } = this.bounds;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min((this.canvas.width - 16) / spanX, (this.canvas.height - 16) / spanZ);
    const cx = this.canvas.width * 0.5;
    const cy = this.canvas.height * 0.5;
    const midX = (minX + maxX) * 0.5;
    const midZ = (minZ + maxZ) * 0.5;
    return {
      x: cx + (x - midX) * scale,
      y: cy + (z - midZ) * scale,
      scale
    };
  }

  render({ seasonObj, plotPoints, zones, fences, structures, plants, animals, camera, target, selectedId }) {
    this.updateBounds(plotPoints);
    const ctx = this.ctx;
    const cw = this.canvas.width, ch = this.canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    ctx.fillStyle = '#18241e';
    ctx.fillRect(0, 0, cw, ch);

    // Draw Custom Polygon Plot
    ctx.beginPath();
    plotPoints.forEach((pt, idx) => {
      const m = this.worldToMap(pt.x, pt.z);
      if (idx === 0) ctx.moveTo(m.x, m.y);
      else ctx.lineTo(m.x, m.y);
    });
    ctx.closePath();
    ctx.fillStyle = seasonObj.grassPalette[0];
    ctx.fill();
    ctx.strokeStyle = '#a7c4b5';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Zones
    zones.forEach(z => {
      const p = this.worldToMap(z.x, z.z);
      ctx.fillStyle = z.color;
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(4, z.radius * p.scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (z.uid === selectedId) {
        ctx.strokeStyle = '#ffcf56';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    });

    // Fences
    fences.forEach(f => {
      const p1 = this.worldToMap(f.p1.x, f.p1.z);
      const p2 = this.worldToMap(f.p2.x, f.p2.z);
      ctx.strokeStyle = f.uid === selectedId ? '#ffcf56' : f.color;
      ctx.lineWidth = f.type.includes('hedge') || f.type === 'benjeshecke' ? 4.5 : 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    });

    // Structures
    structures.forEach(s => {
      const p = this.worldToMap(s.x, s.z);
      const sw = s.width * p.scale;
      const sd = s.depth * p.scale;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(-s.rotation);
      ctx.fillStyle = s.color;
      ctx.fillRect(-sw / 2, -sd / 2, sw, sd);
      ctx.strokeStyle = s.uid === selectedId ? '#ffcf56' : '#1f1a15';
      ctx.lineWidth = s.uid === selectedId ? 2 : 1;
      ctx.strokeRect(-sw / 2, -sd / 2, sw, sd);
      ctx.restore();
    });

    // Plants
    plants.forEach(pl => {
      const p = this.worldToMap(pl.x, pl.z);
      const r = Math.max(3, Math.min(10, pl.height * 1.7));
      ctx.fillStyle = pl.foliageColor;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pl.uid === selectedId ? '#ffcf56' : (pl.origin === 'invasiv' ? '#ff6b6b' : 'rgba(0,0,0,0.45)');
      ctx.lineWidth = pl.uid === selectedId || pl.origin === 'invasiv' ? 1.8 : 1;
      ctx.stroke();
    });

    // Animals
    animals.forEach(a => {
      const p = this.worldToMap(a.x, a.z);
      ctx.fillStyle = '#ff6b8b';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.7, 0, Math.PI * 2);
      ctx.fill();
    });

    // Camera Position & Field of View Cone
    const camPos = this.worldToMap(camera.position.x, camera.position.z);
    const lookPos = this.worldToMap(target.x, target.z);
    const viewAngle = Math.atan2(lookPos.y - camPos.y, lookPos.x - camPos.x);
    const cx = Math.max(9, Math.min(cw - 9, camPos.x));
    const cy = Math.max(9, Math.min(ch - 9, camPos.y));

    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 46);
    grad.addColorStop(0, 'rgba(255, 207, 86, 0.58)');
    grad.addColorStop(1, 'rgba(255, 207, 86, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 46, viewAngle - 0.48, viewAngle + 0.48);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffcf56';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#121b17';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}
