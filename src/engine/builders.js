import * as THREE from 'three';
import { createFoliageTexture, createBarkTexture, createWoodTexture, createZoneTexture, createTextSprite } from './textures.js';
import { assets } from './assetLoader.js';

function buildCrossedCardPlant(tex, height, category) {
  const group = new THREE.Group();
  const aspect = tex.image && tex.image.height ? tex.image.width / tex.image.height : 0.85;
  const w = height * aspect * (category === 'perennial' ? 1.15 : 0.95);
  const geo = new THREE.PlaneGeometry(w, height);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.78
  });
  const angles = category === 'perennial' ? [0, Math.PI / 3, (2 * Math.PI) / 3] : [0, Math.PI / 2];
  angles.forEach(a => {
    const plane = new THREE.Mesh(geo, mat);
    plane.position.y = height * 0.5;
    plane.rotation.y = a;
    plane.castShadow = true;
    plane.receiveShadow = true;
    group.add(plane);
  });
  return group;
}

function getSeasonPalette(plant, seasonObj) {
  const months = seasonObj.months;
  const isBlooming = (plant.bloomMonths || []).some(m => months.includes(m));
  const hasFruit = (plant.fruitMonths || []).some(m => months.includes(m)) && plant.fruitColor;

  let leafColor = plant.foliageSummer;
  let leafScale = 1.0;

  if (!plant.evergreen) {
    if (seasonObj.leafPhase === 'bud') {
      leafScale = 0.25;
      leafColor = '#84a852';
    } else if (seasonObj.leafPhase === 'fresh') {
      leafColor = new THREE.Color(plant.foliageSummer).offsetHSL(0.03, 0.1, 0.1).getStyle();
    } else if (seasonObj.leafPhase === 'turning') {
      leafColor = new THREE.Color(plant.foliageSummer).lerp(new THREE.Color(plant.foliageAutumn), 0.45).getStyle();
    } else if (seasonObj.leafPhase === 'autumn') {
      leafColor = plant.foliageAutumn;
    } else if (seasonObj.leafPhase === 'falling') {
      leafColor = plant.foliageAutumn;
      leafScale = 0.55;
    } else if (seasonObj.leafPhase === 'bare') {
      leafScale = 0;
    }
  }

  const showLeaves = plant.evergreen || leafScale > 0.1;
  return { leafColor, leafScale, isBlooming, hasFruit, showLeaves };
}

function createFoliageCluster(radius, colorHex, detail = 2, scaleY = 0.85, glossy = false) {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
    const noise = 0.86 + 0.24 * Math.sin(vx * 5.1 + vy * 3.7) * Math.cos(vz * 4.3);
    pos.setXYZ(i, vx * noise, vy * noise * scaleY, vz * noise);
  }
  geo.computeVertexNormals();

  const tex = createFoliageTexture(colorHex);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: glossy ? 0.35 : 0.82,
    metalness: glossy ? 0.08 : 0.02,
    flatShading: true
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createBranch(points, rBottom, rTop, barkMat) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, 8, rBottom, 7, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ringIdx = Math.floor(i / 8);
    const t = Math.min(1, ringIdx / 8);
    const center = curve.getPointAt(t);
    const scale = (rBottom * (1 - t) + rTop * t) / rBottom;
    pos.setXYZ(
      i,
      center.x + (pos.getX(i) - center.x) * scale,
      center.y + (pos.getY(i) - center.y) * scale,
      center.z + (pos.getZ(i) - center.z) * scale
    );
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, barkMat);
  mesh.castShadow = true;
  return mesh;
}

export function buildPlantMesh(plant, nurseryForm, height, seasonObj, useFolderAssets = false) {
  const customArt = assets.getCustomPlantCutout(plant.id, seasonObj.id, useFolderAssets);
  if (customArt) {
    return buildCrossedCardPlant(customArt, height, plant.category);
  }
  const group = new THREE.Group();
  const { leafColor, leafScale, isBlooming, hasFruit, showLeaves } = getSeasonPalette(plant, seasonObj);
  const isBirch = plant.crownStyle === 'birch';
  const barkMat = new THREE.MeshStandardMaterial({
    map: createBarkTexture(plant.barkColor, isBirch),
    roughness: 0.9,
    flatShading: true
  });
  const h = height;

  if (plant.crownStyle === 'corkscrew_willow') {
    const stems = nurseryForm === 'mehrstaemmig' ? 4 : 1;
    for (let s = 0; s < stems; s++) {
      const a = (s / stems) * Math.PI * 2 + 0.3;
      const spread = stems > 1 ? 0.18 : 0.0;
      const pts = [
        [Math.cos(a) * spread * 0.4, 0, Math.sin(a) * spread * 0.4],
        [Math.cos(a + 0.7) * (spread + 0.14), h * 0.25, Math.sin(a + 0.7) * (spread + 0.14)],
        [Math.cos(a - 0.6) * (spread + 0.24), h * 0.52, Math.sin(a - 0.6) * (spread + 0.24)],
        [Math.cos(a + 0.5) * (spread + 0.34), h * 0.78, Math.sin(a + 0.5) * (spread + 0.34)]
      ];
      group.add(createBranch(pts, h * 0.036, h * 0.011, barkMat));

      for (let b = 0; b < 3; b++) {
        const ba = a + (b - 1) * 0.85;
        const startY = h * (0.45 + b * 0.14);
        const subPts = [
          [Math.cos(a) * (spread + 0.2), startY, Math.sin(a) * (spread + 0.2)],
          [Math.cos(ba + 0.5) * (spread + 0.48), startY + h * 0.14, Math.sin(ba + 0.5) * (spread + 0.48)],
          [Math.cos(ba - 0.4) * (spread + 0.62), startY + h * 0.06, Math.sin(ba - 0.4) * (spread + 0.62)]
        ];
        group.add(createBranch(subPts, h * 0.016, h * 0.005, barkMat));

        if (showLeaves) {
          const drape = createFoliageCluster(h * 0.16 * leafScale, leafColor, 1, 1.35);
          drape.position.set(
            Math.cos(ba - 0.3) * (spread + 0.58),
            startY + h * 0.04,
            Math.sin(ba - 0.3) * (spread + 0.58)
          );
          group.add(drape);
        }
      }
    }
    if (isBlooming && plant.bloomColor) {
      const catkinMat = new THREE.MeshStandardMaterial({ color: plant.bloomColor, roughness: 0.7 });
      for (let i = 0; i < 16; i++) {
        const ang = i * 1.9;
        const rad = h * (0.14 + (i % 4) * 0.05);
        const cat = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.045, 3, 5), catkinMat);
        cat.position.set(Math.cos(ang) * rad, h * (0.5 + (i % 5) * 0.07), Math.sin(ang) * rad);
        cat.rotation.z = 0.4;
        group.add(cat);
      }
    }
    return group;
  }

  // --- DISTINCTIVE NON-NATIVE & SPECIALIST SILHOUETTES ---
  if (plant.crownStyle === 'thuja') {
    // Tight columnar evergreen Thuja Smaragd
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.03, h * 0.05, h * 0.3, 6), barkMat);
    trunk.position.y = h * 0.15;
    group.add(trunk);
    const layers = 6;
    for (let l = 0; l < layers; l++) {
      const t = l / layers;
      const r = h * 0.19 * (1 - t * 0.65);
      const cone = createFoliageCluster(r, leafColor, 2, 1.55);
      cone.position.y = h * (0.2 + t * 0.68);
      group.add(cone);
    }
    return group;
  }

  if (plant.crownStyle === 'laurel') {
    // Dense glossy broad-leaved Cherry Laurel block/bush
    const count = 7;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const dist = i === 0 ? 0 : h * 0.22;
      const puff = createFoliageCluster(h * 0.28, leafColor, 2, 0.92, true);
      puff.position.set(Math.cos(a) * dist, h * (0.35 + (i % 3) * 0.16), Math.sin(a) * dist);
      group.add(puff);
    }
    if (isBlooming) {
      const candleMat = new THREE.MeshStandardMaterial({ color: plant.bloomColor });
      for (let i = 0; i < 12; i++) {
        const a = i * 2.1;
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, h * 0.18, 5), candleMat);
        c.position.set(Math.cos(a) * h * 0.34, h * 0.72, Math.sin(a) * h * 0.34);
        group.add(c);
      }
    }
    return group;
  }

  if (plant.crownStyle === 'bush_ivy') {
    // Strauch-Efeu (Arborescens): Compact rounded dark-green evergreen dome with distinct autumn umbels!
    const dome = createFoliageCluster(h * 0.44, leafColor, 2, 0.85, true);
    dome.position.y = h * 0.45;
    group.add(dome);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const sub = createFoliageCluster(h * 0.28, leafColor, 2, 0.78, true);
      sub.position.set(Math.cos(a) * h * 0.25, h * 0.38, Math.sin(a) * h * 0.25);
      group.add(sub);
    }
    if (isBlooming || hasFruit) {
      const mat = new THREE.MeshStandardMaterial({
        color: isBlooming ? plant.bloomColor : plant.fruitColor,
        emissive: isBlooming ? plant.bloomColor : '#000000',
        emissiveIntensity: isBlooming ? 0.18 : 0
      });
      for (let i = 0; i < 18; i++) {
        const theta = i * 2.4;
        const phi = 0.4 + (i % 5) * 0.22;
        const r = h * 0.47;
        const umbel = new THREE.Mesh(new THREE.DodecahedronGeometry(0.045, 0), mat);
        umbel.position.set(Math.sin(phi) * Math.cos(theta) * r, h * 0.46 + Math.cos(phi) * r * 0.75, Math.sin(phi) * Math.sin(theta) * r);
        group.add(umbel);
      }
    }
    return group;
  }

  if (plant.crownStyle === 'hydrangea') {
    // Low shrub with giant pastel spherical flower globes
    if (showLeaves) {
      const base = createFoliageCluster(h * 0.46 * leafScale, leafColor, 2, 0.65);
      base.position.y = h * 0.35;
      group.add(base);
    }
    if (isBlooming || seasonObj.leafPhase === 'falling' || seasonObj.leafPhase === 'bare') {
      const ballColor = isBlooming ? plant.bloomColor : '#947e63';
      const ballMat = new THREE.MeshStandardMaterial({ color: ballColor, roughness: 0.7, flatShading: true });
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const r = i === 0 ? 0 : h * 0.34;
        const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(h * 0.16, 1), ballMat);
        ball.position.set(Math.cos(a) * r, h * (i === 0 ? 0.78 : 0.62), Math.sin(a) * r);
        group.add(ball);
      }
    }
    return group;
  }

  if (plant.crownStyle === 'lavender') {
    // Silvery-green rounded cushion + dozens of vertical violet flower spikes
    const cushion = createFoliageCluster(h * 0.48, leafColor, 2, 0.58);
    cushion.position.y = h * 0.26;
    group.add(cushion);
    if (isBlooming) {
      const spikeMat = new THREE.MeshStandardMaterial({ color: plant.bloomColor, emissive: plant.bloomColor, emissiveIntensity: 0.15 });
      for (let i = 0; i < 20; i++) {
        const a = i * 2.39;
        const r = Math.sqrt(i / 20) * h * 0.44;
        const spike = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, h * 0.42, 5), spikeMat);
        spike.position.set(Math.cos(a) * r, h * 0.62, Math.sin(a) * r);
        spike.rotation.z = -Math.cos(a) * 0.25;
        spike.rotation.x = Math.sin(a) * 0.25;
        group.add(spike);
      }
    }
    return group;
  }

  // --- STANDARD TREES & SHRUBS ---
  if (plant.category === 'tree' || plant.category === 'shrub') {
    const isStandardTree = nurseryForm === 'hochstamm' || nurseryForm === 'halbstamm';
    const trunkRatio = nurseryForm === 'hochstamm' ? 0.48 : nurseryForm === 'halbstamm' ? 0.34 : 0.14;

    if (isStandardTree || nurseryForm === 'mehrstaemmig') {
      const stemCount = nurseryForm === 'mehrstaemmig' ? 3 : 1;
      for (let s = 0; s < stemCount; s++) {
        const angle = (s / stemCount) * Math.PI * 2;
        const spread = stemCount > 1 ? 0.14 * h : 0;
        const trunkH = h * (stemCount > 1 ? 0.42 : trunkRatio);
        const rBase = Math.max(0.035, h * 0.026);
        group.add(createBranch(
          [[Math.cos(angle) * spread * 0.3, 0, Math.sin(angle) * spread * 0.3],
           [Math.cos(angle) * spread * 0.7, trunkH * 0.55, Math.sin(angle) * spread * 0.7],
           [Math.cos(angle) * spread, trunkH, Math.sin(angle) * spread]],
          rBase, rBase * 0.65, barkMat
        ));
        for (let b = 0; b < 4; b++) {
          const ba = angle + (b / 4) * Math.PI * 2 + 0.4;
          const bx = Math.cos(angle) * spread, bz = Math.sin(angle) * spread;
          const reach = h * 0.24, topY = trunkH + h * 0.28;
          group.add(createBranch(
            [[bx, trunkH * 0.92, bz],
             [bx + Math.cos(ba) * reach * 0.6, trunkH + h * 0.14, bz + Math.sin(ba) * reach * 0.6],
             [bx + Math.cos(ba) * reach, topY, bz + Math.sin(ba) * reach]],
            rBase * 0.55, rBase * 0.2, barkMat
          ));
        }
      }
    } else {
      const stems = plant.crownStyle === 'forsythia' || plant.crownStyle === 'buddleja' ? 8 : 6;
      for (let s = 0; s < stems; s++) {
        const a = (s / stems) * Math.PI * 2 + (s % 2) * 0.25;
        const lean = h * (plant.crownStyle === 'wildrose' || plant.crownStyle === 'forsythia' || plant.crownStyle === 'buddleja' ? 0.42 : 0.26);
        const stemH = h * (0.65 + (s % 3) * 0.12);
        const rBase = Math.max(0.02, h * 0.014);
        group.add(createBranch(
          [[0, 0, 0],
           [Math.cos(a) * lean * 0.45, stemH * 0.62, Math.sin(a) * lean * 0.45],
           [Math.cos(a) * lean, stemH, Math.sin(a) * lean]],
          rBase, rBase * 0.26, barkMat
        ));

        // Arching flower wands for Forsythie & Buddleja!
        if (isBlooming && (plant.crownStyle === 'forsythia' || plant.crownStyle === 'buddleja')) {
          const flMat = new THREE.MeshStandardMaterial({
            color: plant.bloomColor,
            emissive: plant.bloomColor,
            emissiveIntensity: 0.2,
            flatShading: true
          });
          if (plant.crownStyle === 'buddleja') {
            // Long conical purple panicle at branch tip
            const cone = new THREE.Mesh(new THREE.ConeGeometry(0.065, h * 0.28, 6), flMat);
            cone.position.set(Math.cos(a) * lean * 1.05, stemH * 0.98, Math.sin(a) * lean * 1.05);
            cone.rotation.z = -Math.cos(a) * 0.65;
            cone.rotation.x = Math.sin(a) * 0.65;
            group.add(cone);
          } else {
            // Forsythie: bright yellow blossoms all along bare branches
            for (let f = 1; f <= 5; f++) {
              const ft = f / 5;
              const fl = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055, 0), flMat);
              fl.position.set(Math.cos(a) * lean * ft, stemH * (0.35 + ft * 0.65), Math.sin(a) * lean * ft);
              group.add(fl);
            }
          }
        }
      }
    }

    if (showLeaves) {
      if (plant.crownStyle === 'yew') {
        for (let l = 0; l < 5; l++) {
          const t = l / 5;
          const puff = createFoliageCluster(h * 0.32 * (1 - t * 0.72), leafColor, 2, 0.78);
          puff.position.y = h * (0.22 + t * 0.64);
          group.add(puff);
        }
      } else if (plant.crownStyle === 'birch') {
        [[0, h * 0.82, 0, h * 0.24], [h * 0.19, h * 0.68, h * 0.12, h * 0.2],
         [-h * 0.2, h * 0.7, h * 0.14, h * 0.19], [h * 0.08, h * 0.64, -h * 0.21, h * 0.2],
         [-h * 0.14, h * 0.58, -h * 0.15, h * 0.17]].forEach(([x, y, z, r]) => {
          const c = createFoliageCluster(r * leafScale, leafColor, 2, 1.15);
          c.position.set(x, y, z);
          group.add(c);
        });
      } else {
        const baseY = isStandardTree ? h * (trunkRatio + 0.18) : h * 0.36;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const dist = i === 0 ? 0 : h * 0.21;
          const cy = i === 0 ? h * 0.76 : baseY + (i % 3) * h * 0.14;
          const r = (i === 0 ? h * 0.27 : h * 0.21) * leafScale;
          const puff = createFoliageCluster(r, leafColor, 2, 0.82);
          puff.position.set(Math.cos(a) * dist, cy, Math.sin(a) * dist);
          group.add(puff);
        }
      }
    }

    // Blossoms or Berries for regular shrubs/trees (Lilac panicles, Elder flat umbels, Hawthorn, Rowan, Cornel)
    if ((isBlooming || hasFruit) && plant.crownStyle !== 'forsythia' && plant.crownStyle !== 'buddleja') {
      const dotColor = isBlooming ? plant.bloomColor : plant.fruitColor;
      const isPanicle = isBlooming && plant.crownStyle === 'lilac';
      const isFlatUmbel = isBlooming && (plant.crownStyle === 'elder' || plant.crownStyle === 'viburnum');
      const geo = isPanicle
        ? new THREE.ConeGeometry(h * 0.045, h * 0.16, 6)
        : isFlatUmbel
          ? new THREE.CylinderGeometry(h * 0.06, h * 0.04, 0.035, 7)
          : new THREE.DodecahedronGeometry(isBlooming ? Math.max(0.036, h * 0.022) : Math.max(0.03, h * 0.018), 0);

      const dotMat = new THREE.MeshStandardMaterial({
        color: dotColor,
        emissive: isBlooming ? dotColor : '#000000',
        emissiveIntensity: isBlooming ? 0.16 : 0,
        roughness: 0.5
      });
      const count = isPanicle || isFlatUmbel ? 18 : 34;
      for (let i = 0; i < count; i++) {
        const theta = i * 2.39996;
        const phi = Math.acos(1 - 2 * ((i + 0.5) / count));
        const rad = h * 0.34;
        const yCenter = isStandardTree ? h * 0.72 : h * 0.56;
        const m = new THREE.Mesh(geo, dotMat);
        m.position.set(
          Math.sin(phi) * Math.cos(theta) * rad,
          yCenter + Math.cos(phi) * rad * 0.75,
          Math.sin(phi) * Math.sin(theta) * rad
        );
        group.add(m);
      }
    }
  } else if (plant.category === 'climber') {
    const woodMat = new THREE.MeshStandardMaterial({ map: createWoodTexture('#7c5a38'), roughness: 0.88 });
    for (let p = 0; p < 4; p++) {
      const a = (p / 4) * Math.PI * 2 + Math.PI / 4;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, h, 6), woodMat);
      post.position.set(Math.cos(a) * 0.24, h * 0.5, Math.sin(a) * 0.24);
      post.rotation.z = Math.cos(a) * 0.08;
      post.rotation.x = -Math.sin(a) * 0.08;
      group.add(post);
    }
    if (showLeaves) {
      const clusters = Math.max(5, Math.floor(h * 3.5));
      for (let i = 0; i < clusters; i++) {
        const t = (i + 0.5) / clusters;
        const a = t * Math.PI * 5;
        const r = 0.26 * (1 - t * 0.35);
        const leaf = createFoliageCluster((0.18 + (1 - t) * 0.08) * leafScale, leafColor, 1, 0.85, plant.crownStyle === 'ivy');
        leaf.position.set(Math.cos(a) * r, t * h * 0.92, Math.sin(a) * r);
        group.add(leaf);
        if (isBlooming || hasFruit) {
          const b = new THREE.Mesh(
            new THREE.SphereGeometry(0.045, 6, 6),
            new THREE.MeshStandardMaterial({ color: isBlooming ? plant.bloomColor : plant.fruitColor })
          );
          b.position.set(Math.cos(a + 0.4) * (r + 0.08), t * h * 0.92, Math.sin(a + 0.4) * (r + 0.08));
          group.add(b);
        }
      }
    }
  } else {
    // Wild perennials & Goldenrod
    const isDormant = seasonObj.leafPhase === 'bare' || seasonObj.leafPhase === 'bud';
    const stemMat = new THREE.MeshStandardMaterial({
      color: isDormant ? '#7a684e' : plant.barkColor,
      roughness: 0.85
    });
    const stalkCount = nurseryForm === 'horst' ? 9 : 5;

    if (!isDormant) {
      const baseLeaf = createFoliageCluster(h * 0.32, leafColor, 1, 0.42);
      baseLeaf.position.y = h * 0.14;
      group.add(baseLeaf);
    }

    for (let s = 0; s < stalkCount; s++) {
      const a = (s / stalkCount) * Math.PI * 2 + s * 0.4;
      const rOff = (s % 3) * h * 0.11;
      const sh = h * (0.72 + (s % 3) * 0.14);

      if (isDormant && !plant.winterStanding) continue;

      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, sh, 6), stemMat);
      stalk.position.set(Math.cos(a) * rOff, sh * 0.5, Math.sin(a) * rOff);
      stalk.rotation.z = -Math.cos(a) * 0.09;
      stalk.rotation.x = Math.sin(a) * 0.09;
      group.add(stalk);

      if (plant.crownStyle === 'teasel') {
        const headColor = isDormant || seasonObj.leafPhase === 'falling' ? '#6e5844' : isBlooming ? plant.bloomColor : '#697d48';
        const head = new THREE.Mesh(
          new THREE.ConeGeometry(0.068, 0.17, 7),
          new THREE.MeshStandardMaterial({ color: headColor, roughness: 0.9, flatShading: true })
        );
        head.position.set(Math.cos(a) * rOff * 1.15, sh, Math.sin(a) * rOff * 1.15);
        group.add(head);
        const baseCone = head.clone();
        baseCone.rotation.x = Math.PI;
        baseCone.position.y = sh - 0.12;
        baseCone.scale.set(1, 0.6, 1);
        group.add(baseCone);
      } else if (plant.crownStyle === 'goldenrod') {
        if (isBlooming) {
          const plume = new THREE.Mesh(
            new THREE.ConeGeometry(0.09, 0.26, 6),
            new THREE.MeshStandardMaterial({ color: plant.bloomColor, emissive: plant.bloomColor, emissiveIntensity: 0.15, flatShading: true })
          );
          plume.position.set(Math.cos(a) * rOff * 1.15, sh, Math.sin(a) * rOff * 1.15);
          plume.rotation.z = 0.25;
          group.add(plume);
        }
      } else if (plant.crownStyle === 'echium' || plant.crownStyle === 'salvia' || plant.crownStyle === 'loosestrife') {
        if (isBlooming) {
          const spikeMat = new THREE.MeshStandardMaterial({
            color: plant.bloomColor, emissive: plant.bloomColor, emissiveIntensity: 0.15, flatShading: true
          });
          for (let f = 0; f < 6; f++) {
            const ft = f / 6;
            const floret = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055 * (1 - ft * 0.45), 0), spikeMat);
            floret.position.set(
              Math.cos(a) * rOff * 1.1 + Math.cos(f * 2.1) * 0.03,
              sh * (0.55 + ft * 0.44),
              Math.sin(a) * rOff * 1.1 + Math.sin(f * 2.1) * 0.03
            );
            group.add(floret);
          }
        }
      } else if (plant.crownStyle === 'umbel_perennial') {
        const col = isDormant ? '#63513a' : isBlooming ? plant.bloomColor : null;
        if (col) {
          const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.06, 0.03, 7), new THREE.MeshStandardMaterial({ color: col, flatShading: true }));
          disc.position.set(Math.cos(a) * rOff * 1.15, sh, Math.sin(a) * rOff * 1.15);
          group.add(disc);
        }
      } else if (plant.crownStyle === 'bellflower' && isBlooming) {
        const bell = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.09, 7, 1, true), new THREE.MeshStandardMaterial({ color: plant.bloomColor, side: THREE.DoubleSide }));
        bell.position.set(Math.cos(a) * rOff * 1.2, sh, Math.sin(a) * rOff * 1.2);
        bell.rotation.z = 0.45;
        group.add(bell);
      } else if (plant.crownStyle === 'goldenrod' && isBlooming) {
        const plume = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 6), new THREE.MeshStandardMaterial({ color: plant.bloomColor, emissive: plant.bloomColor, emissiveIntensity: 0.15, flatShading: true }));
        plume.position.set(Math.cos(a) * rOff * 1.15, sh, Math.sin(a) * rOff * 1.15);
        plume.rotation.z = 0.25;
        group.add(plume);
      } else if (plant.crownStyle === 'knapweed' && isBlooming) {
        const head = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.068, 1),
          new THREE.MeshStandardMaterial({ color: plant.bloomColor, flatShading: true })
        );
        head.position.set(Math.cos(a) * rOff * 1.15, sh, Math.sin(a) * rOff * 1.15);
        group.add(head);
      } else if (plant.crownStyle === 'nettle' && !isDormant) {
        for (let tier = 1; tier <= 4; tier++) {
          const puff = createFoliageCluster(0.11, leafColor, 1, 0.55);
          puff.position.set(Math.cos(a) * rOff, sh * (tier * 0.22), Math.sin(a) * rOff);
          group.add(puff);
        }
      }
    }
  }

  return group;
}

// --- ENHANCED GROUND ZONES WITH 3D VEGETATION & SURFACE DETAILS ---
export function buildZoneMesh(zoneDef, radius, seasonObj) {
  const group = new THREE.Group();
  const isWater = zoneDef.id === 'naturteich';
  const tex = createZoneTexture(zoneDef.id, seasonObj);

  const discGeo = new THREE.CircleGeometry(radius, 28);
  discGeo.rotateX(-Math.PI / 2);
  const discMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: isWater ? (seasonObj.snow ? 0.25 : 0.12) : 0.94,
    metalness: isWater ? 0.18 : 0.02
  });
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.y = isWater ? 0.022 : 0.014;
  disc.receiveShadow = true;
  group.add(disc);

  if (zoneDef.id === 'wildwiese' && !seasonObj.snow) {
    // 3D Meadow Grass Tufts & Seasonal Wildflower Dots!
    const tuftCount = Math.min(26, Math.floor(radius * 9));
    const grassMat = new THREE.MeshStandardMaterial({ color: seasonObj.grassPalette[2], roughness: 0.9, flatShading: true });
    const flowerColors = ['#fff59d', '#ffffff', '#d68be8', '#7aa9f5'];
    const showFlowers = seasonObj.months.some(m => m >= 4 && m <= 9);

    for (let i = 0; i < tuftCount; i++) {
      const a = i * 2.39996;
      const r = Math.sqrt((i + 0.5) / tuftCount) * (radius * 0.88);
      const tx = Math.cos(a) * r, tz = Math.sin(a) * r;
      const h = 0.14 + (i % 4) * 0.05;
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.07, h, 4), grassMat);
      tuft.position.set(tx, h * 0.5, tz);
      group.add(tuft);

      if (showFlowers && i % 2 === 0) {
        const fl = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.032, 0),
          new THREE.MeshStandardMaterial({ color: flowerColors[i % flowerColors.length] })
        );
        fl.position.set(tx, h + 0.02, tz);
        group.add(fl);
      }
    }
  } else if (zoneDef.id === 'naturteich') {
    // Natural stone shoreline + summer lily pads
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#7c807c', roughness: 0.9, flatShading: true });
    const stones = Math.max(12, Math.floor(radius * 8));
    for (let i = 0; i < stones; i++) {
      const a = (i / stones) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16 + (i % 3) * 0.04, 0), stoneMat);
      st.scale.set(1.2, 0.55, 1.0);
      st.position.set(Math.cos(a) * (radius * 0.96), 0.05, Math.sin(a) * (radius * 0.96));
      group.add(st);
    }
    if (!seasonObj.snow && seasonObj.months.some(m => m >= 5 && m <= 9)) {
      const padMat = new THREE.MeshStandardMaterial({ color: '#3b7a38', roughness: 0.6 });
      for (let p = 0; p < 5; p++) {
        const a = p * 1.4;
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.015, 8), padMat);
        pad.position.set(Math.cos(a) * radius * 0.42, 0.032, Math.sin(a) * radius * 0.42);
        group.add(pad);
      }
    }
  } else if (zoneDef.id === 'kiesbeet') {
    // Scattered warm fieldstones on gravel bed
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#aba28c', roughness: 0.92, flatShading: true });
    for (let i = 0; i < 8; i++) {
      const a = i * 2.1;
      const r = (0.25 + (i % 3) * 0.25) * radius;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12 + (i % 2) * 0.06, 0), stoneMat);
      rock.scale.set(1.3, 0.5, 1.0);
      rock.position.set(Math.cos(a) * r, 0.04, Math.sin(a) * r);
      group.add(rock);
    }
  }

  return group;
}

// --- FENCES & HEDGES ---
export function buildFenceSegmentMesh(fenceDef, p1, p2, height, seasonObj) {
  const group = new THREE.Group();
  const dx = p2.x - p1.x, dz = p2.z - p1.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.15) return group;

  group.position.set(p1.x, 0, p1.z);
  group.rotation.y = -Math.atan2(dz, dx);

  const woodMat = new THREE.MeshStandardMaterial({ map: createWoodTexture(fenceDef.color), roughness: 0.88, flatShading: true });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: fenceDef.accentColor, roughness: 0.9 });

  if (fenceDef.type === 'staketenzaun' || fenceDef.type === 'picket') {
    const posts = Math.max(2, Math.ceil(len / 1.4) + 1);
    for (let i = 0; i < posts; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, height + 0.08, 7), darkWoodMat);
      post.position.set((i / (posts - 1)) * len, (height + 0.08) * 0.5, 0);
      post.castShadow = true;
      group.add(post);
    }
    [0.28, 0.76].forEach(ry => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.03), darkWoodMat);
      rail.position.set(len * 0.5, height * ry, 0);
      group.add(rail);
    });
    const paleStep = fenceDef.type === 'staketenzaun' ? 0.13 : 0.22;
    const pales = Math.floor(len / paleStep);
    for (let i = 0; i <= pales; i++) {
      const x = i * paleStep;
      const jitterH = height * (0.95 + ((i * 17) % 10) * 0.012);
      const pale = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 5), woodMat);
      pale.position.set(x, jitterH, 0);
      group.add(pale);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, jitterH - 0.1, 5), woodMat);
      shaft.position.set(x, (jitterH - 0.1) * 0.5 + 0.08, 0);
      shaft.castShadow = true;
      group.add(shaft);
    }
  } else if (fenceDef.type === 'benjeshecke') {
    const posts = Math.max(2, Math.ceil(len / 1.1) + 1);
    for (let i = 0; i < posts; i++) {
      const x = (i / (posts - 1)) * len;
      [-0.28, 0.28].forEach(zOff => {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, height + 0.12, 6), darkWoodMat);
        stake.position.set(x, (height + 0.12) * 0.5, zOff);
        stake.castShadow = true;
        group.add(stake);
      });
    }
    const branchCount = Math.ceil(len * 18);
    for (let b = 0; b < branchCount; b++) {
      const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.026, 0.55 + ((b * 0.19) % 0.65), 5), woodMat);
      twig.position.set(((b * 0.37) % 1) * len, 0.08 + ((b * 0.23) % 1) * (height * 0.88), (((b * 0.53) % 1) - 0.5) * 0.44);
      twig.rotation.z = Math.PI / 2 + (((b * 7) % 10) - 5) * 0.04;
      twig.rotation.y = (((b * 13) % 10) - 5) * 0.08;
      twig.castShadow = true;
      group.add(twig);
    }
  } else if (fenceDef.type === 'drywall') {
    const stoneMat1 = new THREE.MeshStandardMaterial({ color: '#8f928e', roughness: 0.92, flatShading: true });
    const stoneMat2 = new THREE.MeshStandardMaterial({ color: '#757874', roughness: 0.95, flatShading: true });
    const rows = Math.max(3, Math.round(height / 0.22));
    const cols = Math.max(2, Math.round(len / 0.36));
    for (let r = 0; r < rows; r++) {
      const rowH = height / rows;
      const stagger = (r % 2) * 0.18;
      for (let c = 0; c < cols; c++) {
        const sx = (c + 0.5) * (len / cols) + (stagger - 0.09);
        if (sx < 0.1 || sx > len - 0.1) continue;
        const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 1), (r + c) % 2 === 0 ? stoneMat1 : stoneMat2);
        stone.scale.set(1.15, rowH * 2.5, 1.35 - r * 0.06);
        stone.position.set(sx, (r + 0.5) * rowH, (((r * 3 + c) % 5) - 2) * 0.02);
        stone.castShadow = true;
        group.add(stone);
      }
    }
  } else if (fenceDef.type === 'wattle') {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(len, height, 0.08), woodMat);
    panel.position.set(len * 0.5, height * 0.5, 0);
    panel.castShadow = true;
    group.add(panel);
    const posts = Math.max(2, Math.ceil(len / 1.5) + 1);
    for (let i = 0; i < posts; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, height + 0.1, 6), darkWoodMat);
      post.position.set((i / (posts - 1)) * len, (height + 0.1) * 0.5, 0);
      group.add(post);
    }
  } else {
    const isEvergreen = fenceDef.type === 'evergreen_hedge';
    let hedgeColor = fenceDef.color;
    if (!isEvergreen) {
      if (seasonObj.leafPhase === 'autumn' || seasonObj.leafPhase === 'turning') hedgeColor = '#c96f28';
      else if (seasonObj.leafPhase === 'fresh') hedgeColor = '#569144';
    }
    const count = Math.max(2, Math.ceil(len / 0.55));
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) / count) * len;
      if (!isEvergreen && (seasonObj.leafPhase === 'bare' || seasonObj.leafPhase === 'bud')) {
        const twig = new THREE.Mesh(new THREE.DodecahedronGeometry(height * 0.42, 1), darkWoodMat);
        twig.scale.set(0.9, 1.15, 0.75);
        twig.position.set(x, height * 0.48, 0);
        group.add(twig);
      } else {
        const puff = createFoliageCluster(height * 0.46, hedgeColor, 2, 1.1);
        puff.position.set(x, height * 0.5, (((i * 7) % 5) - 2) * 0.04);
        group.add(puff);
        if (seasonObj.leafPhase === 'autumn' || seasonObj.leafPhase === 'fresh') {
          const berry = new THREE.Mesh(
            new THREE.SphereGeometry(0.04, 5, 5),
            new THREE.MeshStandardMaterial({ color: seasonObj.leafPhase === 'fresh' ? '#fff8eb' : fenceDef.accentColor })
          );
          berry.position.set(x + 0.12, height * 0.72, 0.25);
          group.add(berry);
        }
      }
    }
  }

  return group;
}

// --- STRUCTURES (INCLUDING KOMPOSTTONNE!) ---
export function buildStructureMesh(structDef, seasonObj, isNight = false) {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: createWoodTexture(structDef.color), roughness: 0.85, flatShading: true });

  if (structDef.id === 'gartenhaus_klein' || structDef.id === 'gartenhaus_gross' || structDef.id === 'gartenhaus') {
    const isLarge = structDef.id === 'gartenhaus_gross';
    const { width: w, depth: d, height: h } = structDef;
    const bodyD = isLarge ? d * 0.72 : d;
    const bodyZ = isLarge ? -d * 0.14 : 0;
    const wallH = h * 0.66;

    const walls = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, bodyD), woodMat);
    walls.position.set(0, wallH * 0.5, bodyZ);
    walls.castShadow = true;
    walls.receiveShadow = true;
    group.add(walls);

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.82, wallH * 0.82, 0.08), new THREE.MeshStandardMaterial({ color: '#47311e' }));
    door.position.set(-w * 0.22, wallH * 0.41, bodyZ + bodyD * 0.5 + 0.02);
    group.add(door);

    const winMat = new THREE.MeshStandardMaterial({
      color: isNight ? '#ffe399' : '#a8d5e5',
      emissive: '#ffb84d',
      emissiveIntensity: isNight ? 1.55 : 0.2,
      roughness: 0.2
    });
    const win1 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.62, 0.08), winMat);
    win1.position.set(w * 0.22, wallH * 0.56, bodyZ + bodyD * 0.5 + 0.02);
    group.add(win1);

    if (isLarge) {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d * 0.28), woodMat);
      deck.position.set(0, 0.06, d * 0.36);
      deck.receiveShadow = true;
      group.add(deck);

      [-w * 0.44, 0, w * 0.44].forEach(px => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, wallH, 6), woodMat);
        post.position.set(px, wallH * 0.5, d * 0.46);
        post.castShadow = true;
        group.add(post);
      });

      const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.72), winMat);
      sideWin.position.set(w * 0.5 + 0.02, wallH * 0.56, bodyZ);
      group.add(sideWin);
    }

    const roofColor = seasonObj.snow ? '#dbe8e5' : seasonObj.leafPhase === 'autumn' ? '#9e6b3b' : '#588c43';
    const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.78, h * 0.42, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.9, flatShading: true }));
    roof.scale.set((w + 0.25) / Math.max(w, d), 1, (d + 0.25) / Math.max(w, d));
    roof.position.set(0, wallH + h * 0.2, 0);
    roof.castShadow = true;
    group.add(roof);
  } else if (structDef.id === 'lehm_loesswand') {
    const clayMat = new THREE.MeshStandardMaterial({ color: '#c9975b', roughness: 0.96, flatShading: true });
    const darkClayMat = new THREE.MeshStandardMaterial({ color: '#9e723e', roughness: 0.98, flatShading: true });
    const holeMat = new THREE.MeshStandardMaterial({ color: '#2b1e12', roughness: 1 });

    [-0.82, 0.82].forEach(px => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, 0.72), woodMat);
      post.position.set(px, 0.72, 0);
      post.castShadow = true;
      group.add(post);
    });

    const bankGeo = new THREE.BoxGeometry(1.52, 1.32, 0.62, 6, 6, 3);
    const pos = bankGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vy = pos.getY(i), vz = pos.getZ(i), vx = pos.getX(i);
      const batter = (vy + 0.66) * -0.11;
      const bump = Math.sin(vx * 7.5 + vy * 6.2) * 0.035;
      pos.setZ(i, vz + batter + bump);
    }
    bankGeo.computeVertexNormals();
    const bank = new THREE.Mesh(bankGeo, clayMat);
    bank.position.set(0, 0.68, 0);
    bank.castShadow = true;
    bank.receiveShadow = true;
    group.add(bank);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.16, 0.78), darkClayMat);
    plinth.position.set(0, 0.08, 0.02);
    group.add(plinth);

    for (let i = 0; i < 24; i++) {
      const hx = -0.58 + (i % 6) * 0.23 + ((i * 7) % 3) * 0.03;
      const hy = 0.28 + Math.floor(i / 6) * 0.24 + (i % 2) * 0.04;
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.06, 6), holeMat);
      hole.rotation.x = Math.PI / 2;
      hole.position.set(hx, hy, 0.24 - (hy - 0.68) * 0.11);
      group.add(hole);
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.08, 1.05), woodMat);
    roof.position.set(0, 1.44, 0.08);
    roof.rotation.x = 0.16;
    roof.castShadow = true;
    group.add(roof);
  } else if (structDef.id === 'komposttonne') {
    const binMat = new THREE.MeshStandardMaterial({ color: '#2f4f30', roughness: 0.72, flatShading: true });
    const lidMat = new THREE.MeshStandardMaterial({ color: '#213822', roughness: 0.68, flatShading: true });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.54, 0.92, 6), binMat);
    body.position.y = 0.46;
    body.castShadow = true;
    group.add(body);

    const humus = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.08, 6), new THREE.MeshStandardMaterial({ color: '#3b281a', roughness: 1 }));
    humus.position.y = 0.88;
    group.add(humus);

    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.46, 0.08, 6), lidMat);
    lid.position.set(0, 0.98, -0.05);
    lid.rotation.x = -0.22;
    lid.castShadow = true;
    group.add(lid);

    const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.08), lidMat);
    hatch.position.set(0, 0.16, 0.48);
    group.add(hatch);
  } else if (structDef.id === 'haengematte') {
    const arcCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.45, 1.05, 0), new THREE.Vector3(-0.75, 0.12, 0),
      new THREE.Vector3(0, 0.06, 0), new THREE.Vector3(0.75, 0.12, 0), new THREE.Vector3(1.45, 1.05, 0)
    ]);
    const arcMesh = new THREE.Mesh(new THREE.TubeGeometry(arcCurve, 18, 0.055, 7, false), woodMat);
    arcMesh.castShadow = true;
    group.add(arcMesh);
    [-0.85, 0.85].forEach(fx => {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.95), woodMat);
      foot.position.set(fx, 0.04, 0);
      group.add(foot);
    });
    const clothGeo = new THREE.PlaneGeometry(2.4, 0.85, 12, 6);
    clothGeo.rotateX(-Math.PI / 2);
    const pos = clothGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, Math.min(1.0, 0.42 + (x * x) * 0.36 + (z * z) * 0.45));
    }
    clothGeo.computeVertexNormals();
    const cloth = new THREE.Mesh(clothGeo, new THREE.MeshStandardMaterial({ color: '#e8dcc5', side: THREE.DoubleSide, roughness: 0.9 }));
    cloth.castShadow = true;
    group.add(cloth);
  } else if (structDef.id === 'sitzgruppe') {
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.07, 0.85), woodMat);
    tableTop.position.y = 0.74;
    tableTop.castShadow = true;
    group.add(tableTop);
    [[-0.7, -0.32], [0.7, -0.32], [-0.7, 0.32], [0.7, 0.32]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 0.08), woodMat);
      leg.position.set(lx, 0.37, lz);
      group.add(leg);
    });
    [-0.68, 0.68].forEach(bz => {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.34), woodMat);
      bench.position.set(0, 0.44, bz);
      bench.castShadow = true;
      group.add(bench);
    });
  } else if (structDef.id === 'wildbienenhotel') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.35, 0.36), woodMat);
    frame.position.y = 0.78;
    frame.castShadow = true;
    group.add(frame);
    const reeds = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 0.38), new THREE.MeshStandardMaterial({ color: '#d9be7e' }));
    reeds.position.set(0, 1.05, 0);
    group.add(reeds);
    const hardwood = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.45, 0.38), new THREE.MeshStandardMaterial({ color: '#7a5230' }));
    hardwood.position.set(0, 0.48, 0);
    group.add(hardwood);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.38, 4), new THREE.MeshStandardMaterial({ color: '#4d3c2e' }));
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 1.62;
    group.add(roof);
  } else if (structDef.id === 'totholzpyramide') {
    for (let i = 0; i < 11; i++) {
      const a = i * 1.1;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.1, 7), woodMat);
      log.position.set(Math.cos(a) * 0.25, 0.32 + (i % 3) * 0.12, Math.sin(a) * 0.25);
      log.rotation.set(0.65, a, 0.4);
      log.castShadow = true;
      group.add(log);
    }
  } else if (structDef.id === 'kraeuterspirale') {
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#8a8d89', roughness: 0.9, flatShading: true });
    const herbMat = new THREE.MeshStandardMaterial({ color: seasonObj.snow ? '#5e6b54' : '#538a45', roughness: 0.85, flatShading: true });
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      const angle = t * Math.PI * 3.6;
      const r = 0.92 * (1 - t * 0.72);
      const y = 0.12 + t * 0.65;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 1), stoneMat);
      stone.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      stone.castShadow = true;
      group.add(stone);
      const herb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 1), herbMat);
      herb.position.set(Math.cos(angle) * (r * 0.72), y + 0.08, Math.sin(angle) * (r * 0.72));
      group.add(herb);
    }
  }

  return group;
}

// --- RECOGNIZABLE ARTICULATED 3D FAUNA WITH OPTIONAL FLOATING NAME LABEL ---
export function buildAnimalMesh(fauna, showLabel = true) {
  const group = new THREE.Group();

  if (fauna.type === 'butterfly' || fauna.type === 'moth') {
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1f1c1a', roughness: 0.7 });
    const thorax = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.04, 4, 6), darkMat);
    thorax.rotation.x = Math.PI / 2;
    thorax.position.z = 0.02;
    group.add(thorax);

    const abdomen = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.075, 4, 6), darkMat);
    abdomen.rotation.x = Math.PI / 2;
    abdomen.position.z = -0.045;
    group.add(abdomen);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), darkMat);
    head.position.z = 0.055;
    group.add(head);

    // Antennae
    [-1, 1].forEach(side => {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.0015, 0.055, 4), darkMat);
      ant.position.set(side * 0.012, 0.02, 0.075);
      ant.rotation.set(0.65, 0, -side * 0.35);
      group.add(ant);
    });

    const wingMat = new THREE.MeshStandardMaterial({ color: fauna.wingColor, side: THREE.DoubleSide, roughness: 0.45 });
    const spotMat = new THREE.MeshStandardMaterial({ color: fauna.spotColor, side: THREE.DoubleSide });
    const veinMat = new THREE.MeshStandardMaterial({ color: '#2b221a', side: THREE.DoubleSide });

    [-1, 1].forEach(side => {
      const pivot = new THREE.Group();
      pivot.name = side === -1 ? 'wingL' : 'wingR';

      // Shaped Forewing
      const foreShape = new THREE.Shape();
      foreShape.moveTo(0, 0);
      foreShape.quadraticCurveTo(side * 0.09, 0.09, side * 0.16, 0.04);
      foreShape.quadraticCurveTo(side * 0.15, -0.02, side * 0.05, -0.03);
      foreShape.closePath();
      const foreGeo = new THREE.ShapeGeometry(foreShape);
      foreGeo.rotateX(-Math.PI / 2);
      const fore = new THREE.Mesh(foreGeo, wingMat);
      fore.position.set(0, 0, 0.035);
      pivot.add(fore);

      // Shaped Hindwing
      const hindShape = new THREE.Shape();
      hindShape.moveTo(0, 0);
      hindShape.quadraticCurveTo(side * 0.11, 0.01, side * 0.11, -0.06);
      hindShape.quadraticCurveTo(side * 0.05, -0.10, 0, -0.06);
      hindShape.closePath();
      const hindGeo = new THREE.ShapeGeometry(hindShape);
      hindGeo.rotateX(-Math.PI / 2);
      const hind = new THREE.Mesh(hindGeo, wingMat);
      hind.position.set(0, -0.002, -0.005);
      pivot.add(hind);

      // Eyespot / accent
      const spot = new THREE.Mesh(new THREE.CircleGeometry(0.024, 8), spotMat);
      spot.rotation.x = -Math.PI / 2;
      spot.position.set(side * 0.105, 0.003, 0.045);
      pivot.add(spot);

      const edge = new THREE.Mesh(new THREE.RingGeometry(0.022, 0.028, 8), veinMat);
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(side * 0.105, 0.0035, 0.045);
      pivot.add(edge);

      group.add(pivot);
    });

  } else if (fauna.type === 'bird') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: fauna.bodyColor, roughness: 0.75, flatShading: true });
    const breastMat = new THREE.MeshStandardMaterial({ color: fauna.headColor, roughness: 0.7, flatShading: true });
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#ede6d8', roughness: 0.8, flatShading: true });
    const stripeMat = new THREE.MeshStandardMaterial({ color: fauna.wingStripe || '#ffffff', roughness: 0.6 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.5 });

    // Torso & Belly
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.085, 9, 8), bodyMat);
    torso.scale.set(0.88, 0.92, 1.38);
    torso.position.y = 0.04;
    group.add(torso);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 7), bellyMat);
    belly.scale.set(0.85, 0.85, 1.2);
    belly.position.set(0, 0.022, 0.015);
    group.add(belly);

    const breast = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 7), breastMat);
    breast.position.set(0, 0.055, 0.068);
    group.add(breast);

    // Head + Crown + Eyes + Beak
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.054, 9, 8), fauna.id === 'blaumeise' ? breastMat : bodyMat);
    head.position.set(0, 0.118, 0.085);
    group.add(head);

    if (fauna.id === 'stieglitz') {
      const mask = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 7), breastMat);
      mask.position.set(0, 0.116, 0.105);
      group.add(mask);
    }

    [-1, 1].forEach(side => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), darkMat);
      eye.position.set(side * 0.038, 0.126, 0.112);
      group.add(eye);
    });

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.052, 5), darkMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.114, 0.152);
    group.add(beak);

    // Forked / Fanned Tail
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.012, 0.145), darkMat);
    tail.position.set(0, 0.045, -0.145);
    tail.rotation.x = 0.28;
    group.add(tail);

    // Folded/Flapping Wings with primary tips
    [-1, 1].forEach(side => {
      const wing = new THREE.Group();
      wing.name = side === -1 ? 'wingL' : 'wingR';
      wing.position.set(side * 0.068, 0.065, 0.01);

      const wInner = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.016, 0.085), bodyMat);
      wInner.position.set(side * 0.055, 0, 0);
      wing.add(wInner);

      const wOuter = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.012, 0.062), darkMat);
      wOuter.position.set(side * 0.14, -0.004, -0.012);
      wOuter.rotation.y = -side * 0.18;
      wing.add(wOuter);

      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.019, 0.026), stripeMat);
      bar.position.set(side * 0.075, 0.003, 0.012);
      wing.add(bar);

      group.add(wing);
    });

    // Legs (visible when hopping on ground)
    const legs = new THREE.Group();
    legs.name = 'legsGroup';
    [-1, 1].forEach(side => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.055, 4), darkMat);
      leg.position.set(side * 0.028, -0.022, 0.01);
      legs.add(leg);
    });
    group.add(legs);

  } else if (fauna.type === 'squirrel') {
    const furMat = new THREE.MeshStandardMaterial({ color: fauna.bodyColor, roughness: 0.85, flatShading: true });
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#f2e8dc', roughness: 0.85 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 7), furMat);
    body.scale.set(0.85, 1.05, 1.35);
    body.position.y = 0.11;
    group.add(body);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.068, 7, 6), bellyMat);
    belly.position.set(0, 0.09, 0.03);
    group.add(belly);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.056, 7, 7), furMat);
    head.position.set(0, 0.185, 0.105);
    group.add(head);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.1, -0.085), new THREE.Vector3(0, 0.24, -0.155), new THREE.Vector3(0, 0.34, -0.055)
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 10, 0.044, 6, false), furMat);
    group.add(tail);
  } else if (fauna.type === 'hedgehog') {
    // Articulated Braunbrustigel: layered spiky carapace + face mask + ears + 4 walking paws
    const spineMat = new THREE.MeshStandardMaterial({ color: fauna.bodyColor, roughness: 0.95, flatShading: true });
    const spineTipMat = new THREE.MeshStandardMaterial({ color: '#c4b299', roughness: 0.85, flatShading: true });
    const faceMat = new THREE.MeshStandardMaterial({ color: fauna.headColor, roughness: 0.85, flatShading: true });
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#7a6552', roughness: 0.9 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#171412', roughness: 0.4 });

    // Lower soft belly chassis
    const underbody = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.16, 5, 8), bellyMat);
    underbody.rotation.x = Math.PI / 2;
    underbody.scale.set(1.05, 0.72, 1.0);
    underbody.position.set(0, 0.065, -0.01);
    group.add(underbody);

    // Main bumpy spine mantle
    const mantleGeo = new THREE.IcosahedronGeometry(0.145, 2);
    const pos = mantleGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const spike = vy > -0.02 ? (1.0 + 0.18 * Math.sin(vx * 38) * Math.cos(vz * 38)) : 0.85;
      pos.setXYZ(i, vx * spike * 0.96, Math.max(-0.04, vy * spike * 0.78), vz * spike * 1.24);
    }
    mantleGeo.computeVertexNormals();
    const mantle = new THREE.Mesh(mantleGeo, spineMat);
    mantle.position.set(0, 0.105, -0.025);
    mantle.castShadow = true;
    group.add(mantle);

    // Distinct 3D Spine Clusters on back
    const spineCoords = [
      [0, 0.19, -0.04, 0.15, 0], [-0.06, 0.17, -0.03, 0.2, 0.35], [0.06, 0.17, -0.03, 0.2, -0.35],
      [0, 0.17, -0.12, -0.35, 0], [-0.07, 0.15, -0.10, -0.25, 0.4], [0.07, 0.15, -0.10, -0.25, -0.4],
      [-0.05, 0.16, 0.04, 0.35, 0.25], [0.05, 0.16, 0.04, 0.35, -0.25], [0, 0.18, 0.05, 0.45, 0]
    ];
    spineCoords.forEach(([sx, sy, sz, rx, rz]) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.055, 4), spineTipMat);
      cone.position.set(sx, sy, sz);
      cone.rotation.set(rx - 0.3, 0, rz);
      group.add(cone);
    });

    // Articulated Head & Snout Group (can sniff/bob during walk!)
    const headGroup = new THREE.Group();
    headGroup.name = 'headGroup';
    headGroup.position.set(0, 0.075, 0.13);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 7), faceMat);
    cheek.scale.set(0.95, 0.82, 1.15);
    headGroup.add(cheek);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.115, 7), faceMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.008, 0.085);
    headGroup.add(snout);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), darkMat);
    nose.position.set(0, -0.008, 0.142);
    headGroup.add(nose);

    [-1, 1].forEach(side => {
      // Round little ears
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), faceMat);
      ear.scale.set(0.45, 1.0, 0.85);
      ear.position.set(side * 0.054, 0.042, -0.01);
      headGroup.add(ear);

      // Glossy button eyes
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), darkMat);
      eye.position.set(side * 0.036, 0.018, 0.052);
      headGroup.add(eye);
    });
    group.add(headGroup);

    // 4 Articulated Paws for alternating gait
    const pawPositions = [
      { name: 'legFL', x: -0.062, z: 0.085 },
      { name: 'legFR', x: 0.062, z: 0.085 },
      { name: 'legBL', x: -0.065, z: -0.095 },
      { name: 'legBR', x: 0.065, z: -0.095 }
    ];
    pawPositions.forEach(p => {
      const legPivot = new THREE.Group();
      legPivot.name = p.name;
      legPivot.position.set(p.x, 0.042, p.z);
      const paw = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.025, 4, 6), darkMat);
      paw.rotation.x = Math.PI / 2;
      paw.position.set(0, -0.022, 0.008);
      legPivot.add(paw);
      group.add(legPivot);
    });

  } else if (fauna.type === 'lizard') {
    // Articulated Sand Lizard (Zauneidechse) with S-curving tail & sprawling legs
    const bodyMat = new THREE.MeshStandardMaterial({ color: fauna.bodyColor, roughness: 0.55, flatShading: true });
    const flankMat = new THREE.MeshStandardMaterial({ color: '#7bc44c', roughness: 0.5, flatShading: true });
    const backMat = new THREE.MeshStandardMaterial({ color: fauna.headColor, roughness: 0.65, flatShading: true });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#171412' });

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.12, 5, 7), flankMat);
    torso.rotation.x = Math.PI / 2;
    torso.scale.set(1.15, 1.0, 0.78);
    torso.position.y = 0.032;
    group.add(torso);

    const dorsal = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.012, 0.13), backMat);
    dorsal.position.set(0, 0.046, 0);
    group.add(dorsal);

    // Head
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.075, 5), bodyMat);
    head.rotation.x = Math.PI / 2;
    head.scale.set(1.0, 1.0, 0.68);
    head.position.set(0, 0.038, 0.11);
    group.add(head);

    [-1, 1].forEach(side => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.006, 5, 5), darkMat);
      eye.position.set(side * 0.018, 0.046, 0.095);
      group.add(eye);
    });

    // Two-segment articulated tail for realistic slithering wave
    const tailBase = new THREE.Group();
    tailBase.name = 'tailBase';
    tailBase.position.set(0, 0.028, -0.075);
    const tail1 = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.12, 5), backMat);
    tail1.rotation.x = -Math.PI / 2;
    tail1.position.z = -0.06;
    tailBase.add(tail1);

    const tailTip = new THREE.Group();
    tailTip.name = 'tailTip';
    tailTip.position.set(0, -0.004, -0.115);
    const tail2 = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.13, 5), bodyMat);
    tail2.rotation.x = -Math.PI / 2;
    tail2.position.z = -0.065;
    tailTip.add(tail2);
    tailBase.add(tailTip);
    group.add(tailBase);

    // 4 Sprawling Lizard Legs
    const legSpecs = [
      { name: 'legFL', side: -1, z: 0.055 },
      { name: 'legFR', side: 1, z: 0.055 },
      { name: 'legBL', side: -1, z: -0.05 },
      { name: 'legBR', side: 1, z: -0.05 }
    ];
    legSpecs.forEach(l => {
      const pivot = new THREE.Group();
      pivot.name = l.name;
      pivot.position.set(l.side * 0.024, 0.026, l.z);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.005, 0.042, 4), bodyMat);
      thigh.rotation.z = l.side * 1.15;
      thigh.position.set(l.side * 0.018, -0.006, 0);
      pivot.add(thigh);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.005, 0.022), bodyMat);
      foot.position.set(l.side * 0.036, -0.018, 0.006);
      pivot.add(foot);
      group.add(pivot);
    });

  } else if (fauna.type === 'dragonfly') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: fauna.wingColor, metalness: 0.35, roughness: 0.28 });
    const thoraxMat = new THREE.MeshStandardMaterial({ color: fauna.spotColor, metalness: 0.25, roughness: 0.35 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#143847', metalness: 0.5, roughness: 0.2 });

    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.022, 7, 6), thoraxMat);
    thorax.scale.set(0.9, 0.95, 1.35);
    thorax.position.z = 0.04;
    group.add(thorax);

    const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.006, 0.21, 6), bodyMat);
    abdomen.rotation.x = Math.PI / 2;
    abdomen.position.z = -0.08;
    group.add(abdomen);

    [-1, 1].forEach(side => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), eyeMat);
      eye.position.set(side * 0.012, 0.005, 0.072);
      group.add(eye);
    });

    const wingMat = new THREE.MeshStandardMaterial({ color: '#dff6ff', transparent: true, opacity: 0.62, side: THREE.DoubleSide });
    [-1, 1].forEach(side => {
      const pivot = new THREE.Group();
      pivot.name = side === -1 ? 'wingL' : 'wingR';
      const w1 = new THREE.Mesh(new THREE.PlaneGeometry(0.165, 0.026), wingMat);
      w1.rotation.x = -Math.PI / 2;
      w1.position.set(side * 0.088, 0.012, 0.048);
      pivot.add(w1);
      const w2 = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.024), wingMat);
      w2.rotation.x = -Math.PI / 2;
      w2.rotation.y = side * 0.14;
      w2.position.set(side * 0.082, 0.01, 0.015);
      pivot.add(w2);
      group.add(pivot);
    });

  } else if (fauna.type === 'bat') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: fauna.bodyColor || '#3d3028', roughness: 0.85 });
    const wingMat = new THREE.MeshStandardMaterial({ color: fauna.wingColor || '#241c18', side: THREE.DoubleSide, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.032, 7, 6), bodyMat);
    body.scale.set(0.85, 0.85, 1.45);
    group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), bodyMat);
    head.position.set(0, 0.008, 0.042);
    group.add(head);
    [-1, 1].forEach(side => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.022, 4), bodyMat);
      ear.position.set(side * 0.012, 0.026, 0.042);
      group.add(ear);
      const pivot = new THREE.Group();
      pivot.name = side === -1 ? 'wingL' : 'wingR';
      const wShape = new THREE.Shape();
      wShape.moveTo(0, 0);
      wShape.quadraticCurveTo(side * 0.09, 0.06, side * 0.17, 0.015);
      wShape.quadraticCurveTo(side * 0.11, -0.02, side * 0.07, -0.045);
      wShape.quadraticCurveTo(side * 0.035, -0.025, 0, -0.04);
      wShape.closePath();
      const wGeo = new THREE.ShapeGeometry(wShape);
      wGeo.rotateX(-Math.PI / 2);
      pivot.add(new THREE.Mesh(wGeo, wingMat));
      group.add(pivot);
    });
  } else if (fauna.type === 'firefly') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#2b241d', roughness: 0.7 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: fauna.glowColor || '#b8ff3b',
      emissive: fauna.glowColor || '#b8ff3b',
      emissiveIntensity: 2.3,
      roughness: 0.2
    });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.045, 4, 6), bodyMat);
    body.rotation.x = Math.PI / 2;
    body.position.z = 0.015;
    group.add(body);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.024, 7, 7), glowMat);
    lantern.position.z = -0.024;
    lantern.name = 'glowOrb';
    group.add(lantern);
    const wMat = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, side: THREE.DoubleSide });
    [-1, 1].forEach(side => {
      const pivot = new THREE.Group();
      pivot.name = side === -1 ? 'wingL' : 'wingR';
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.055, 0.018), wMat);
      w.rotation.x = -Math.PI / 2;
      w.position.set(side * 0.03, 0.012, 0.01);
      pivot.add(w);
      group.add(pivot);
    });
  } else if (fauna.type === 'frog') {
    const skinMat = new THREE.MeshStandardMaterial({ color: fauna.bodyColor || '#538c38', roughness: 0.45, flatShading: true });
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#d8e3b8', roughness: 0.6 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#171412' });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 7), skinMat);
    body.scale.set(1.05, 0.78, 1.25);
    body.position.y = 0.036;
    group.add(body);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.04, 7, 6), bellyMat);
    belly.position.set(0, 0.024, 0.01);
    group.add(belly);
    [-1, 1].forEach(side => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), darkMat);
      eye.position.set(side * 0.022, 0.068, 0.035);
      group.add(eye);
      const hind = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.035, 4, 5), skinMat);
      hind.position.set(side * 0.045, 0.022, -0.032);
      hind.rotation.set(0.4, 0, -side * 0.45);
      group.add(hind);
    });
  } else {
    // Wild bee / Bumblebee with thorax, striped abdomen, eyes & flapping wings
    const s = fauna.type === 'bumblebee' ? 1.45 : 1.05;
    const goldMat = new THREE.MeshStandardMaterial({ color: fauna.wingColor, roughness: 0.65 });
    const darkMat = new THREE.MeshStandardMaterial({ color: fauna.spotColor, roughness: 0.6 });

    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.028 * s, 7, 6), darkMat);
    thorax.position.z = 0.022 * s;
    group.add(thorax);

    const abd = new THREE.Mesh(new THREE.SphereGeometry(0.036 * s, 8, 7), goldMat);
    abd.scale.set(0.95, 0.92, 1.38);
    abd.position.z = -0.028 * s;
    group.add(abd);

    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.035 * s, 0.035 * s, 0.022 * s, 8), darkMat);
    stripe.rotation.x = Math.PI / 2;
    stripe.position.z = -0.026 * s;
    group.add(stripe);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.021 * s, 6, 6), darkMat);
    head.position.z = 0.052 * s;
    group.add(head);

    const wMat = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.68, side: THREE.DoubleSide });
    [-1, 1].forEach(side => {
      const pivot = new THREE.Group();
      pivot.name = side === -1 ? 'wingL' : 'wingR';
      const w = new THREE.Mesh(new THREE.CircleGeometry(0.044 * s, 7), wMat);
      w.scale.set(1.25, 0.65, 1);
      w.rotation.x = -Math.PI / 2;
      w.position.set(side * 0.042 * s, 0.022 * s, 0.015 * s);
      pivot.add(w);
      group.add(pivot);
    });
  }

  if (showLabel) {
    const label = createTextSprite(fauna.name);
    label.position.set(0, 0.34, 0);
    label.name = 'faunaLabel';
    group.add(label);
  }

  return group;
}
