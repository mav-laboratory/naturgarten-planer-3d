import * as THREE from 'three';
import { createFoliageTexture, createBarkTexture, createWoodTexture } from './textures.js';

const seasonMonthMap = {
  spring: 4,
  summer: 6,
  autumn: 10,
  winter: 1
};

function getSeasonPalette(plant, season) {
  const month = seasonMonthMap[season] || 6;
  const isBlooming = plant.bloomMonths.includes(month);
  const hasFruit = (season === 'autumn' || (season === 'winter' && plant.winterStanding)) && plant.fruitColor;

  let leafColor = plant.foliageSummer;
  if (season === 'spring') {
    leafColor = new THREE.Color(plant.foliageSummer).offsetHSL(0.03, 0.08, 0.09).getStyle();
  } else if (season === 'autumn') {
    leafColor = plant.foliageAutumn;
  } else if (season === 'winter') {
    leafColor = plant.evergreen ? plant.foliageSummer : '#6b5e4c';
  }

  const showLeaves = season !== 'winter' || plant.evergreen;
  return { leafColor, isBlooming, hasFruit, showLeaves };
}

// Helper to create organic faceted foliage puff with painterly texture
function createFoliageCluster(radius, colorHex, detail = 2, scaleY = 0.85) {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const noise = 0.86 + 0.24 * Math.sin(vx * 5.1 + vy * 3.7) * Math.cos(vz * 4.3);
    pos.setXYZ(i, vx * noise, vy * noise * scaleY, vz * noise);
  }
  geo.computeVertexNormals();

  const tex = createFoliageTexture(colorHex);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.82,
    metalness: 0.03,
    flatShading: true
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Helper to create multi-segment curved branch / trunk
function createBranch(points, rBottom, rTop, barkMat) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, 8, rBottom, 7, false);
  // Taper radius toward tip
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

export function buildPlantMesh(plant, nurseryForm, height, season) {
  const group = new THREE.Group();
  const { leafColor, isBlooming, hasFruit, showLeaves } = getSeasonPalette(plant, season);
  const isBirch = plant.crownStyle === 'birch';
  const barkTex = createBarkTexture(plant.barkColor, isBirch);
  const barkMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.9, flatShading: true });

  // Scale normalized to target height
  const h = height;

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

        // Main scaffold limbs
        for (let b = 0; b < 4; b++) {
          const ba = angle + (b / 4) * Math.PI * 2 + 0.4;
          const bx = Math.cos(angle) * spread;
          const bz = Math.sin(angle) * spread;
          const reach = h * 0.24;
          const topY = trunkH + h * 0.28;
          group.add(createBranch(
            [[bx, trunkH * 0.92, bz],
             [bx + Math.cos(ba) * reach * 0.6, trunkH + h * 0.14, bz + Math.sin(ba) * reach * 0.6],
             [bx + Math.cos(ba) * reach, topY, bz + Math.sin(ba) * reach]],
            rBase * 0.55, rBase * 0.2, barkMat
          ));
        }
      }
    } else {
      // Multi-stemmed shrub habit (5-7 arching stems from base)
      const stems = 6;
      for (let s = 0; s < stems; s++) {
        const a = (s / stems) * Math.PI * 2 + (s % 2) * 0.25;
        const lean = h * (plant.crownStyle === 'wildrose' ? 0.38 : 0.26);
        const stemH = h * (0.65 + (s % 3) * 0.12);
        const rBase = Math.max(0.02, h * 0.014);
        group.add(createBranch(
          [[0, 0, 0],
           [Math.cos(a) * lean * 0.45, stemH * 0.55, Math.sin(a) * lean * 0.45],
           [Math.cos(a) * lean, stemH, Math.sin(a) * lean]],
          rBase, rBase * 0.28, barkMat
        ));
      }
    }

    // Species-specific crown silhouettes
    if (showLeaves) {
      if (plant.crownStyle === 'yew') {
        // Dense conical / pyramidal evergreen yew
        const layers = 5;
        for (let l = 0; l < layers; l++) {
          const t = l / layers;
          const r = h * 0.32 * (1 - t * 0.72);
          const puff = createFoliageCluster(r, leafColor, 2, 0.78);
          puff.position.y = h * (0.22 + t * 0.64);
          group.add(puff);
        }
      } else if (plant.crownStyle === 'birch') {
        // Airy weeping birch sub-crowns
        const crownBase = h * 0.44;
        const clusters = [
          [0, h * 0.82, 0, h * 0.24],
          [h * 0.19, h * 0.68, h * 0.12, h * 0.2],
          [-h * 0.2, h * 0.7, h * 0.14, h * 0.19],
          [h * 0.08, h * 0.64, -h * 0.21, h * 0.2],
          [-h * 0.14, h * 0.58, -h * 0.15, h * 0.17]
        ];
        clusters.forEach(([x, y, z, r]) => {
          if (y >= crownBase * 0.8) {
            const c = createFoliageCluster(r, leafColor, 2, 1.15);
            c.position.set(x, y, z);
            group.add(c);
          }
        });
      } else if (plant.crownStyle === 'rowan') {
        // Pinnate-feel airy rounded crown
        const offsets = [
          [0, h * 0.78, 0, h * 0.28],
          [h * 0.22, h * 0.68, 0.1, h * 0.22],
          [-h * 0.22, h * 0.7, -0.08, h * 0.22],
          [0.05, h * 0.66, h * 0.22, h * 0.21],
          [-0.06, h * 0.65, -h * 0.21, h * 0.21]
        ];
        offsets.forEach(([x, y, z, r]) => {
          const c = createFoliageCluster(r, leafColor, 2, 0.72);
          c.position.set(x, y, z);
          group.add(c);
        });
      } else {
        // Natural multi-lobed shrub/tree crown
        const baseY = isStandardTree ? h * (trunkRatio + 0.18) : h * 0.35;
        const count = 6;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2;
          const dist = i === 0 ? 0 : h * 0.2;
          const cy = i === 0 ? h * 0.76 : baseY + (i % 3) * h * 0.14;
          const r = i === 0 ? h * 0.27 : h * 0.21;
          const puff = createFoliageCluster(r, leafColor, 2, 0.82);
          puff.position.set(Math.cos(a) * dist, cy, Math.sin(a) * dist);
          group.add(puff);
        }
      }
    }

    // Blossoms or Berries
    if (isBlooming || hasFruit) {
      const dotColor = isBlooming ? plant.bloomColor : plant.fruitColor;
      const dotGeo = new THREE.DodecahedronGeometry(isBlooming ? Math.max(0.035, h * 0.022) : Math.max(0.028, h * 0.017), 0);
      const dotMat = new THREE.MeshStandardMaterial({
        color: dotColor,
        emissive: isBlooming ? dotColor : '#000000',
        emissiveIntensity: isBlooming ? 0.14 : 0,
        roughness: 0.5
      });
      const count = plant.crownStyle === 'viburnum' ? 22 : 34;
      for (let i = 0; i < count; i++) {
        const theta = i * 2.39996;
        const phi = Math.acos(1 - 2 * ((i + 0.5) / count));
        const rad = h * 0.33;
        const yCenter = isStandardTree ? h * 0.72 : h * 0.56;
        const m = new THREE.Mesh(dotGeo, dotMat);
        m.position.set(
          Math.sin(phi) * Math.cos(theta) * rad,
          yCenter + Math.cos(phi) * rad * 0.75,
          Math.sin(phi) * Math.sin(theta) * rad
        );
        group.add(m);
      }
    }
  } else if (plant.category === 'climber') {
    // Wooden obelisk / trellis + twining vines & leaves
    const woodTex = createWoodTexture('#7c5a38');
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.88 });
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
        const leaf = createFoliageCluster(0.18 + (1 - t) * 0.08, leafColor, 1, 0.85);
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
    // Wild perennials (Stauden): species-recognizable silhouettes!
    const stemMat = new THREE.MeshStandardMaterial({
      color: season === 'winter' ? '#7a684e' : plant.barkColor,
      roughness: 0.85
    });
    const stalkCount = nurseryForm === 'horst' ? 9 : 5;

    // Basal foliage rosette (unless winter dead)
    if (season !== 'winter') {
      const baseLeaf = createFoliageCluster(h * 0.32, leafColor, 1, 0.42);
      baseLeaf.position.y = h * 0.14;
      group.add(baseLeaf);
    }

    for (let s = 0; s < stalkCount; s++) {
      const a = (s / stalkCount) * Math.PI * 2 + s * 0.4;
      const rOff = (s % 3) * h * 0.11;
      const sh = h * (0.72 + (s % 3) * 0.14);

      if (season === 'winter' && !plant.winterStanding) continue;

      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, sh, 6), stemMat);
      stalk.position.set(Math.cos(a) * rOff, sh * 0.5, Math.sin(a) * rOff);
      stalk.rotation.z = -Math.cos(a) * 0.09;
      stalk.rotation.x = Math.sin(a) * 0.09;
      group.add(stalk);

      // Species-distinct flower head / seed head
      if (plant.crownStyle === 'teasel') {
        // Characteristic egg-shaped spiky teasel head (even in winter!)
        const headColor = season === 'winter' ? '#6e5844' : isBlooming ? plant.bloomColor : '#697d48';
        const head = new THREE.Mesh(
          new THREE.ConeGeometry(0.065, 0.17, 7),
          new THREE.MeshStandardMaterial({ color: headColor, roughness: 0.9, flatShading: true })
        );
        head.position.set(Math.cos(a) * rOff * 1.15, sh, Math.sin(a) * rOff * 1.15);
        group.add(head);
        const baseCone = head.clone();
        baseCone.rotation.x = Math.PI;
        baseCone.position.y = sh - 0.12;
        baseCone.scale.set(1, 0.6, 1);
        group.add(baseCone);
      } else if (plant.crownStyle === 'echium' || plant.crownStyle === 'salvia' || plant.crownStyle === 'loosestrife') {
        // Tall vertical flower spikes (Natternkopf, Wiesensalbei, Blutweiderich)
        if (isBlooming) {
          const spikeMat = new THREE.MeshStandardMaterial({
            color: plant.bloomColor,
            emissive: plant.bloomColor,
            emissiveIntensity: 0.15,
            flatShading: true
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
      } else if (plant.crownStyle === 'knapweed') {
        // Round brush-like Centaurea flower heads
        if (isBlooming) {
          const head = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.065, 1),
            new THREE.MeshStandardMaterial({ color: plant.bloomColor, flatShading: true })
          );
          head.position.set(Math.cos(a) * rOff * 1.15, sh, Math.sin(a) * rOff * 1.15);
          group.add(head);
        }
      } else if (plant.crownStyle === 'nettle' && season !== 'winter') {
        // Serrated leaf tiers along nettle stems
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

// Build detailed fence / dry stone wall / living hedge segment between p1 and p2
export function buildFenceSegmentMesh(fenceDef, p1, p2, height, season) {
  const group = new THREE.Group();
  const dx = p2.x - p1.x;
  const dz = p2.z - p1.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.15) return group;

  const angle = Math.atan2(dz, dx);
  group.position.set(p1.x, 0, p1.z);
  group.rotation.y = -angle;

  const woodTex = createWoodTexture(fenceDef.color);
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.88, flatShading: true });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: fenceDef.accentColor, roughness: 0.9 });

  if (fenceDef.type === 'staketenzaun' || fenceDef.type === 'picket') {
    const postSpacing = 1.4;
    const posts = Math.max(2, Math.ceil(len / postSpacing) + 1);
    for (let i = 0; i < posts; i++) {
      const x = (i / (posts - 1)) * len;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, height + 0.08, 7), darkWoodMat);
      post.position.set(x, (height + 0.08) * 0.5, 0);
      post.castShadow = true;
      group.add(post);
    }
    // Horizontal rails / wire
    [0.28, 0.76].forEach(ry => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.03), darkWoodMat);
      rail.position.set(len * 0.5, height * ry, 0);
      group.add(rail);
    });
    // Vertical chestnut pales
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
    // Double row of wooden stakes + dense tangled branches & leaves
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
      const bx = ((b * 0.37) % 1) * len;
      const by = 0.08 + ((b * 0.23) % 1) * (height * 0.88);
      const bz = (((b * 0.53) % 1) - 0.5) * 0.44;
      const bLen = 0.55 + ((b * 0.19) % 0.65);
      const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.026, bLen, 5), woodMat);
      twig.position.set(bx, by, bz);
      twig.rotation.z = Math.PI / 2 + (((b * 7) % 10) - 5) * 0.04;
      twig.rotation.y = (((b * 13) % 10) - 5) * 0.08;
      twig.castShadow = true;
      group.add(twig);
    }
  } else if (fenceDef.type === 'drywall') {
    // Stacked natural fieldstones with crevices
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
        const stone = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.22, 1),
          (r + c) % 2 === 0 ? stoneMat1 : stoneMat2
        );
        stone.scale.set(1.15, rowH * 2.5, 1.35 - r * 0.06);
        stone.position.set(sx, (r + 0.5) * rowH, (((r * 3 + c) % 5) - 2) * 0.02);
        stone.castShadow = true;
        stone.receiveShadow = true;
        group.add(stone);
      }
    }
  } else if (fenceDef.type === 'wattle') {
    // Woven willow panels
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
    // Living hedges (Wildstrauchhecke / Eibenhecke)
    const isEvergreen = fenceDef.type === 'evergreen_hedge';
    let hedgeColor = fenceDef.color;
    if (!isEvergreen) {
      if (season === 'autumn') hedgeColor = '#c96f28';
      else if (season === 'winter') hedgeColor = '#665848';
      else if (season === 'spring') hedgeColor = '#569144';
    }
    const count = Math.max(2, Math.ceil(len / 0.55));
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) / count) * len;
      if (season === 'winter' && !isEvergreen) {
        // Dense bare winter twigs
        const twig = new THREE.Mesh(new THREE.DodecahedronGeometry(height * 0.42, 1), darkWoodMat);
        twig.scale.set(0.9, 1.15, 0.75);
        twig.position.set(x, height * 0.48, 0);
        group.add(twig);
      } else {
        const puff = createFoliageCluster(height * 0.46, hedgeColor, 2, 1.1);
        puff.position.set(x, height * 0.5, (((i * 7) % 5) - 2) * 0.04);
        group.add(puff);
        if (season === 'autumn' || season === 'spring') {
          const berry = new THREE.Mesh(
            new THREE.SphereGeometry(0.04, 5, 5),
            new THREE.MeshStandardMaterial({ color: season === 'spring' ? '#fff8eb' : fenceDef.accentColor })
          );
          berry.position.set(x + 0.12, height * 0.72, 0.25);
          group.add(berry);
        }
      }
    }
  }

  return group;
}

// Build Garden House, Hammock, Seating, Insect Hotel, Deadwood Pile, Herb Spiral
export function buildStructureMesh(structDef, season) {
  const group = new THREE.Group();
  const woodTex = createWoodTexture(structDef.color);
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85, flatShading: true });

  if (structDef.id === 'gartenhaus') {
    const { width: w, depth: d, height: h } = structDef;
    const wallH = h * 0.68;
    const walls = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), woodMat);
    walls.position.y = wallH * 0.5;
    walls.castShadow = true;
    walls.receiveShadow = true;
    group.add(walls);

    // Door & Windows
    const doorMat = new THREE.MeshStandardMaterial({ color: '#4d3724', roughness: 0.8 });
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.85, wallH * 0.82, 0.08), doorMat);
    door.position.set(-0.55, wallH * 0.41, d * 0.5 + 0.02);
    group.add(door);

    const glassMat = new THREE.MeshStandardMaterial({
      color: '#a8d5e5',
      emissive: '#f5d27a',
      emissiveIntensity: 0.25,
      roughness: 0.2
    });
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 0.08), glassMat);
    win.position.set(0.65, wallH * 0.56, d * 0.5 + 0.02);
    group.add(win);

    // Pitched Green Sedum Roof
    const roofColor = season === 'winter' ? '#dbe8e5' : season === 'autumn' ? '#9e6b3b' : '#588c43';
    const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.9, flatShading: true });
    const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.78, h * 0.42, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    roof.position.y = wallH + h * 0.2;
    roof.castShadow = true;
    group.add(roof);
  } else if (structDef.id === 'haengematte') {
    // Curved larch wooden arc stand + woven fabric hammock
    const arcCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.45, 1.05, 0),
      new THREE.Vector3(-0.75, 0.12, 0),
      new THREE.Vector3(0, 0.06, 0),
      new THREE.Vector3(0.75, 0.12, 0),
      new THREE.Vector3(1.45, 1.05, 0)
    ]);
    const arcMesh = new THREE.Mesh(new THREE.TubeGeometry(arcCurve, 18, 0.055, 7, false), woodMat);
    arcMesh.castShadow = true;
    group.add(arcMesh);

    // Cross feet
    [-0.85, 0.85].forEach(fx => {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.95), woodMat);
      foot.position.set(fx, 0.04, 0);
      group.add(foot);
    });

    // Sagging woven hammock cloth
    const clothGeo = new THREE.PlaneGeometry(2.4, 0.85, 12, 6);
    clothGeo.rotateX(-Math.PI / 2);
    const pos = clothGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const sag = 0.42 + (x * x) * 0.36 + (z * z) * 0.45;
      pos.setY(i, Math.min(1.0, sag));
    }
    clothGeo.computeVertexNormals();
    const clothMat = new THREE.MeshStandardMaterial({
      color: '#e8dcc5',
      side: THREE.DoubleSide,
      roughness: 0.9
    });
    const cloth = new THREE.Mesh(clothGeo, clothMat);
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
    // Timber frame filled with bamboo reeds, drilled hardwood blocks & red clay
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.35, 0.36), woodMat);
    frame.position.y = 0.78;
    frame.castShadow = true;
    group.add(frame);

    const reedMat = new THREE.MeshStandardMaterial({ color: '#d9be7e', roughness: 0.8 });
    const clayMat = new THREE.MeshStandardMaterial({ color: '#b55d3d', roughness: 0.9 });
    const reeds = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 0.38), reedMat);
    reeds.position.set(0, 1.05, 0);
    group.add(reeds);
    const clay = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.45, 0.38), clayMat);
    clay.position.set(0, 0.48, 0);
    group.add(clay);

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
    const herbMat = new THREE.MeshStandardMaterial({
      color: season === 'winter' ? '#5e6b54' : '#538a45',
      roughness: 0.85,
      flatShading: true
    });
    const steps = 26;
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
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

// Build Species-Recognizable 3D Animal Meshes!
export function buildAnimalMesh(fauna) {
  const group = new THREE.Group();

  if (fauna.type === 'butterfly') {
    // Detailed 4-wing butterfly with body, antennae & characteristic wing markings
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.014, 0.09, 4, 6),
      new THREE.MeshStandardMaterial({ color: '#1f1c1a' })
    );
    body.rotation.x = Math.PI / 2;
    group.add(body);

    const wingMat = new THREE.MeshStandardMaterial({
      color: fauna.wingColor,
      side: THREE.DoubleSide,
      roughness: 0.5
    });
    const spotMat = new THREE.MeshStandardMaterial({
      color: fauna.spotColor,
      side: THREE.DoubleSide
    });

    [-1, 1].forEach(side => {
      const pivot = new THREE.Group();
      pivot.name = side === -1 ? 'wingL' : 'wingR';

      // Forewing
      const foreGeo = new THREE.CircleGeometry(0.095, 7);
      foreGeo.scale(1.15, 0.85, 1);
      foreGeo.rotateX(-Math.PI / 2);
      const fore = new THREE.Mesh(foreGeo, wingMat);
      fore.position.set(side * 0.08, 0, 0.02);
      pivot.add(fore);

      // Hindwing
      const hindGeo = new THREE.CircleGeometry(0.072, 7);
      hindGeo.rotateX(-Math.PI / 2);
      const hind = new THREE.Mesh(hindGeo, wingMat);
      hind.position.set(side * 0.065, 0, -0.05);
      pivot.add(hind);

      // Characteristic eye-spot / orange dot
      const spot = new THREE.Mesh(new THREE.CircleGeometry(0.024, 6), spotMat);
      spot.rotation.x = -Math.PI / 2;
      spot.position.set(side * 0.11, 0.003, 0.025);
      pivot.add(spot);

      group.add(pivot);
    });
  } else if (fauna.type === 'bird') {
    // Recognizable songbird (Robin with orange breast / Goldfinch with red face & yellow wing bar)
    const bodyMat = new THREE.MeshStandardMaterial({ color: fauna.bodyColor, roughness: 0.75, flatShading: true });
    const breastMat = new THREE.MeshStandardMaterial({ color: fauna.headColor, roughness: 0.7, flatShading: true });
    const stripeMat = new THREE.MeshStandardMaterial({ color: fauna.wingStripe || '#ffffff', roughness: 0.6 });

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 7), bodyMat);
    torso.scale.set(0.9, 0.95, 1.35);
    group.add(torso);

    const breast = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 7), breastMat);
    breast.position.set(0, 0.015, 0.052);
    group.add(breast);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 7), bodyMat);
    head.position.set(0, 0.075, 0.068);
    group.add(head);

    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.014, 0.042, 5),
      new THREE.MeshStandardMaterial({ color: '#2b2623' })
    );
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.072, 0.125);
    group.add(beak);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.012, 0.11), bodyMat);
    tail.position.set(0, 0.02, -0.12);
    tail.rotation.x = 0.25;
    group.add(tail);

    [-1, 1].forEach(side => {
      const wing = new THREE.Group();
      wing.name = side === -1 ? 'wingL' : 'wingR';
      const wMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.07), bodyMat);
      wMesh.position.set(side * 0.08, 0.02, 0);
      wing.add(wMesh);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.015, 0.025), stripeMat);
      bar.position.set(side * 0.08, 0.022, 0.01);
      wing.add(bar);
      group.add(wing);
    });
  } else if (fauna.type === 'hedgehog') {
    // Spiky dome + pointy snout
    const spineMat = new THREE.MeshStandardMaterial({ color: fauna.bodyColor, roughness: 0.95, flatShading: true });
    const faceMat = new THREE.MeshStandardMaterial({ color: fauna.headColor, roughness: 0.85 });

    const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), spineMat);
    dome.scale.set(0.95, 0.72, 1.3);
    dome.position.y = 0.11;
    dome.castShadow = true;
    group.add(dome);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.14, 7), faceMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.07, 0.21);
    group.add(snout);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), new THREE.MeshStandardMaterial({ color: '#141210' }));
    nose.position.set(0, 0.07, 0.28);
    group.add(nose);
  } else if (fauna.type === 'dragonfly') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.008, 0.22, 6),
      new THREE.MeshStandardMaterial({ color: fauna.wingColor, metalness: 0.3, roughness: 0.3 })
    );
    body.rotation.x = Math.PI / 2;
    group.add(body);

    const wingMat = new THREE.MeshStandardMaterial({
      color: '#dff6ff',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide
    });
    [-1, 1].forEach(side => {
      const w1 = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.025), wingMat);
      w1.rotation.x = -Math.PI / 2;
      w1.position.set(side * 0.075, 0.01, 0.03);
      group.add(w1);
      const w2 = w1.clone();
      w2.position.set(side * 0.07, 0.01, -0.01);
      group.add(w2);
    });
  } else {
    // Wild bee / Hoverfly with striped abdomen & translucent wings
    const abd = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 7, 6),
      new THREE.MeshStandardMaterial({ color: fauna.wingColor, roughness: 0.6 })
    );
    abd.scale.set(0.9, 0.9, 1.45);
    group.add(abd);

    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.033, 0.033, 0.02, 7),
      new THREE.MeshStandardMaterial({ color: fauna.spotColor })
    );
    stripe.rotation.x = Math.PI / 2;
    group.add(stripe);

    const wMat = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, side: THREE.DoubleSide });
    [-1, 1].forEach(side => {
      const w = new THREE.Mesh(new THREE.CircleGeometry(0.038, 6), wMat);
      w.rotation.x = -Math.PI / 2;
      w.position.set(side * 0.04, 0.02, 0);
      group.add(w);
    });
  }

  return group;
}
