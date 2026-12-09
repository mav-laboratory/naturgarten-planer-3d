import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PHENOLOGICAL_SEASONS } from './data/seasons.js';
let PLANTS = [];
import { FENCES } from './data/fences.js';
import { STRUCTURES, GROUND_ZONES } from './data/structures.js';
let FAUNA = [];
import { assets } from './engine/assetLoader.js';
import { createPainterlyGrassTexture } from './engine/textures.js';
import { buildPlantMesh, buildZoneMesh, buildFenceSegmentMesh, buildStructureMesh, buildAnimalMesh } from './engine/builders.js';
import { MinimapController } from './engine/minimap.js';

const PLOT_PRESETS = {
  rect: [
    { x: -9, z: -7 }, { x: 9, z: -7 }, { x: 9, z: 7 }, { x: -9, z: 7 }
  ],
  large: [
    { x: -12, z: -9 }, { x: 12, z: -9 }, { x: 12, z: 9 }, { x: -12, z: 9 }
  ],
  lshape: [
    { x: -10, z: -8 }, { x: 10, z: -8 }, { x: 10, z: 0 }, { x: 2, z: 0 }, { x: 2, z: 8 }, { x: -10, z: 8 }
  ],
  trapez: [
    { x: -8, z: -7 }, { x: 10, z: -8 }, { x: 9, z: 7 }, { x: -10, z: 6 }
  ]
};

const state = {
  seasonIndex: 4, // Hochsommer
  activeTab: 'plants',
  toolMode: 'place', // 'place' | 'select' | 'zone' | 'erase-zone' | 'plot-edit'
  showFaunaLabels: true,

  useFolderAssets: false,
  timeOfDay: 'day',
  weather: 'clear',
  selectedPlantId: '',
  nurseryForm: '',
  nurseryHeight: 2.5,
  placementRot: 0,

  selectedFenceId: FENCES[0].id,
  fenceHeight: 1.4,
  fenceStartPoint: null,

  selectedStructId: STRUCTURES[0].id,
  structRot: 0,

  selectedZoneId: GROUND_ZONES[0].id,
  zoneRadius: 1.8,

  plotPoints: PLOT_PRESETS.rect.map(p => ({ ...p })),
  placedPlants: [],
  placedFences: [],
  placedStructures: [],
  placedZones: [],

  selectedEntityUid: null,
  selectedEntityKind: null
};

function currentSeason() {
  return PHENOLOGICAL_SEASONS[state.seasonIndex];
}

// --- THREE.JS SETUP ---
const canvas = document.getElementById('three-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#7ab8de');
scene.fog = new THREE.FogExp2('#7ab8de', 0.013);

const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 180);
camera.position.set(12, 11, 14.5);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.8, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 2.5;
controls.maxDistance = 42;
controls.mouseButtons = {
  LEFT: null,
  MIDDLE: THREE.MOUSE.DOLLY,
  RIGHT: THREE.MOUSE.ROTATE
};

const hemiLight = new THREE.HemisphereLight('#fff8e8', '#425e3c', 0.95);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight('#ffefd0', 2.0);
sunLight.position.set(13, 22, 8);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 58;
const d = 18;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// Warm window point light for night mode
const nightPointLight = new THREE.PointLight('#ffbb66', 0, 15, 1.5);
nightPointLight.position.set(0, 1.6, 0);
scene.add(nightPointLight);

// Starfield for Night Mode
const starCount = 260;
const starPos = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
  const theta = (i * 2.39996) % (Math.PI * 2);
  const phi = Math.acos(0.18 + ((i * 37) % 100) * 0.008);
  const r = 68;
  starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
  starPos[i * 3 + 1] = r * Math.cos(phi);
  starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
const starMat = new THREE.PointsMaterial({ color: '#eef4ff', size: 0.44, transparent: true, opacity: 0 });
const starField = new THREE.Points(starGeo, starMat);
scene.add(starField);

// Rain particle system for Rain Weather
const rainCount = 650;
const rainPos = new Float32Array(rainCount * 3);
for (let i = 0; i < rainCount; i++) {
  rainPos[i * 3] = (Math.random() - 0.5) * 34;
  rainPos[i * 3 + 1] = Math.random() * 16;
  rainPos[i * 3 + 2] = (Math.random() - 0.5) * 34;
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainMat = new THREE.PointsMaterial({ color: '#b8d8f0', size: 0.11, transparent: true, opacity: 0.65 });
const rainSystem = new THREE.Points(rainGeo, rainMat);
rainSystem.visible = false;
scene.add(rainSystem);

// Infinite virtual drag plane at y=0
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

// Surrounding Meadow Apron
const apronGeo = new THREE.PlaneGeometry(140, 140);
apronGeo.rotateX(-Math.PI / 2);
const apronMat = new THREE.MeshStandardMaterial({ color: '#466934', roughness: 1 });
const apronMesh = new THREE.Mesh(apronGeo, apronMat);
apronMesh.position.y = -0.04;
apronMesh.receiveShadow = true;
scene.add(apronMesh);

// Groups
const plotGroup = new THREE.Group();
const plotHandlesGroup = new THREE.Group();
const zonesGroup = new THREE.Group();
const entitiesGroup = new THREE.Group();
const faunaGroup = new THREE.Group();
const previewGroup = new THREE.Group();
scene.add(plotGroup, zonesGroup, entitiesGroup, faunaGroup, previewGroup, plotHandlesGroup);

// Selection Highlight Ring
const selectionRing = new THREE.Mesh(
  new THREE.RingGeometry(0.55, 0.72, 28),
  new THREE.MeshBasicMaterial({ color: '#ffcf56', side: THREE.DoubleSide })
);
selectionRing.rotation.x = -Math.PI / 2;
selectionRing.position.y = 0.05;
selectionRing.visible = false;
scene.add(selectionRing);

// Fence Start Marker
const startMarker = new THREE.Mesh(
  new THREE.CylinderGeometry(0.14, 0.14, 0.6, 10),
  new THREE.MeshStandardMaterial({ color: '#ffcf56', emissive: '#ff9900', emissiveIntensity: 0.4 })
);
startMarker.visible = false;
scene.add(startMarker);

const minimap = new MinimapController(document.getElementById('minimap-canvas'));

// --- CUSTOM POLYGON PLOT BUILDER ---
let plotMesh = null;

function computePolygonArea(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    area += pts[i].x * pts[j].z - pts[j].x * pts[i].z;
  }
  return Math.abs(area) * 0.5;
}

function rebuildPlotGeometry() {
  plotGroup.clear();
  plotHandlesGroup.clear();

  const shape = new THREE.Shape();
  state.plotPoints.forEach((p, idx) => {
    if (idx === 0) shape.moveTo(p.x, -p.z);
    else shape.lineTo(p.x, -p.z);
  });
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.MeshStandardMaterial({
    map: createPainterlyGrassTexture(currentSeason()),
    roughness: 0.92
  });
  plotMesh = new THREE.Mesh(geo, mat);
  plotMesh.receiveShadow = true;
  plotGroup.add(plotMesh);

  // Crisp Border Line
  const linePts = state.plotPoints.map(p => new THREE.Vector3(p.x, 0.04, p.z));
  linePts.push(new THREE.Vector3(state.plotPoints[0].x, 0.04, state.plotPoints[0].z));
  const borderLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(linePts),
    new THREE.LineBasicMaterial({ color: state.toolMode === 'plot-edit' ? '#ffcf56' : '#dcebe0' })
  );
  plotGroup.add(borderLine);

  // Area Display
  const area = Math.round(computePolygonArea(state.plotPoints));
  document.getElementById('plot-area-label').textContent = `${area} m²`;

  // Interactive Corner & Midpoint Handles when in Plot Edit Mode
  if (state.toolMode === 'plot-edit') {
    const cornerMat = new THREE.MeshStandardMaterial({ color: '#ffcf56', emissive: '#b87a00', emissiveIntensity: 0.35 });
    const midMat = new THREE.MeshStandardMaterial({ color: '#4dabf7', emissive: '#1864ab', emissiveIntensity: 0.35 });

    state.plotPoints.forEach((p, i) => {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.65, 12), cornerMat);
      handle.position.set(p.x, 0.32, p.z);
      handle.userData = { handleType: 'corner', index: i };
      plotHandlesGroup.add(handle);

      // Midpoint handle to insert a new vertex
      const next = state.plotPoints[(i + 1) % state.plotPoints.length];
      const mid = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), midMat);
      mid.position.set((p.x + next.x) * 0.5, 0.24, (p.z + next.z) * 0.5);
      mid.userData = { handleType: 'midpoint', afterIndex: i };
      plotHandlesGroup.add(mid);
    });
  }
}

function applySeasonAtmosphere() {
  const s = currentSeason();
  document.getElementById('season-name').textContent = s.name;
  document.getElementById('season-indicator').textContent = s.indicator;
  document.getElementById('season-slider').value = state.seasonIndex;

  const isNight = state.timeOfDay === 'night';
  const w = state.weather;

  let skyHex = isNight ? '#0c1424' : s.sky;
  let fogDensity = isNight ? 0.0155 : 0.013;
  let sunCol = isNight ? '#8cb2e8' : s.sunColor;
  let sunInt = isNight ? 0.42 : s.sunInt;
  let hemiInt = isNight ? 0.36 : 0.95;

  if (w === 'overcast') {
    skyHex = isNight ? '#141a24' : '#8d9ba6';
    fogDensity = 0.019;
    sunInt *= 0.55;
    hemiInt *= 0.85;
  } else if (w === 'rain') {
    skyHex = isNight ? '#0e1520' : '#6b7b8a';
    fogDensity = 0.024;
    sunInt *= 0.42;
    hemiInt *= 0.78;
  } else if (w === 'mist') {
    skyHex = isNight ? '#192334' : '#c6d4d9';
    fogDensity = 0.036;
    sunInt *= 0.65;
  }

  scene.background.set(skyHex);
  scene.fog.color.set(skyHex);
  scene.fog.density = fogDensity;
  sunLight.color.set(sunCol);
  sunLight.intensity = sunInt;
  if (isNight) {
    sunLight.position.set(-15, 22, -13);
    hemiLight.color.set('#304878');
    hemiLight.groundColor.set('#131c18');
  } else {
    sunLight.position.set(...s.sunPos);
    hemiLight.color.set('#fff8e8');
    hemiLight.groundColor.set('#425e3c');
  }
  hemiLight.intensity = hemiInt;

  starMat.opacity = (isNight && w === 'clear') ? 0.9 : (isNight && w === 'mist' ? 0.35 : 0);
  rainSystem.visible = (w === 'rain');

  const house = state.placedStructures.find(st =>
    st.structId === 'gartenhaus_klein' || st.structId === 'gartenhaus_gross' || st.structId === 'gartenhaus'
  );
  if (isNight && house) {
    nightPointLight.position.set(house.x, 1.55, house.z);
    nightPointLight.intensity = 2.4;
  } else {
    nightPointLight.intensity = 0;
  }

  apronMat.color.set(s.apron);
  rebuildPlotGeometry();
}

function rebuildAllMeshes() {
  const sObj = currentSeason();

  zonesGroup.clear();
  state.placedZones.forEach(z => {
    const def = GROUND_ZONES.find(g => g.id === z.zoneId);
    if (!def) return;
    const mesh = buildZoneMesh(def, z.radius, sObj);
    mesh.position.set(z.x, 0, z.z);
    mesh.userData = { uid: z.uid, kind: 'zone', label: `${def.name} (Boden)` };
    zonesGroup.add(mesh);
  });

  entitiesGroup.clear();

  state.placedPlants.forEach(item => {
    const def = PLANTS.find(p => p.id === item.plantId);
    if (!def) return;
    const mesh = buildPlantMesh(def, item.nurseryForm, item.height, sObj, state.useFolderAssets);
    mesh.position.set(item.x, 0, item.z);
    mesh.rotation.y = item.rotation;
    mesh.userData = { uid: item.uid, kind: 'plant', label: `${def.name} (${item.height.toFixed(1)} m)` };
    entitiesGroup.add(mesh);
  });

  state.placedFences.forEach(item => {
    const def = FENCES.find(f => f.id === item.fenceId);
    if (!def) return;
    const mesh = buildFenceSegmentMesh(def, item.p1, item.p2, item.height, sObj);
    mesh.userData = { uid: item.uid, kind: 'fence', label: def.name };
    entitiesGroup.add(mesh);
  });

  state.placedStructures.forEach(item => {
    const def = STRUCTURES.find(s => s.id === item.structId);
    if (!def) return;
    const mesh = buildStructureMesh(def, sObj, state.timeOfDay === 'night');
    mesh.position.set(item.x, 0, item.z);
    mesh.rotation.y = item.rotation;
    mesh.userData = { uid: item.uid, kind: 'structure', label: def.name };
    entitiesGroup.add(mesh);
  });

  updateSelectionRing();
  updateEcologyAndFauna();
}

function updateSelectionRing() {
  if (!state.selectedEntityUid) {
    selectionRing.visible = false;
    return;
  }
  const item =
    state.placedPlants.find(x => x.uid === state.selectedEntityUid) ||
    state.placedStructures.find(x => x.uid === state.selectedEntityUid) ||
    state.placedZones.find(x => x.uid === state.selectedEntityUid);
  if (item) {
    selectionRing.position.set(item.x, 0.05, item.z);
    const scale = item.radius ? item.radius * 1.35 : 1.1;
    selectionRing.scale.set(scale, scale, 1);
    selectionRing.visible = true;
  } else {
    selectionRing.visible = false;
  }
}

// --- ECOLOGY & FAUNA ENGINE ---
let activeFaunaAgents = [];

function updateEcologyAndFauna() {
  const sObj = currentSeason();
  const plantIds = new Set(state.placedPlants.map(p => p.plantId));
  const tagIds = new Set([
    ...state.placedFences.map(f => f.fenceId),
    ...state.placedStructures.map(s => s.structId),
    ...state.placedZones.map(z => z.zoneId)
  ]);

  let score = 0;
  let invasiveList = [];
  state.placedPlants.forEach(p => {
    const d = PLANTS.find(x => x.id === p.plantId);
    if (d) {
      score += d.ecoScore;
      if (d.origin === 'invasiv' && !invasiveList.includes(d.name)) invasiveList.push(d.name);
    }
  });
  state.placedFences.forEach(f => {
    const d = FENCES.find(x => x.id === f.fenceId);
    if (d) score += d.ecoScore;
  });
  state.placedStructures.forEach(s => {
    const d = STRUCTURES.find(x => x.id === s.structId);
    if (d) score += d.ecoScore;
  });
  new Set(state.placedZones.map(z => z.zoneId)).forEach(zid => {
    const d = GROUND_ZONES.find(x => x.id === zid);
    if (d) score += d.ecoScore * 2;
  });

  const warnBox = document.getElementById('invasive-warning');
  if (invasiveList.length > 0) {
    warnBox.classList.remove('hidden');
    warnBox.innerHTML = `🚨 <strong>Invasive Arten im Garten:</strong> ${invasiveList.join(', ')}. Diese verdrängen heimische Flora und senken deinen Öko-Score.`;
  } else {
    warnBox.classList.add('hidden');
  }

  document.getElementById('bio-score').textContent = Math.max(0, score);
  const rankEl = document.getElementById('bio-rank');
  const sumEl = document.getElementById('bio-summary');
  if (score <= 5) {
    rankEl.textContent = 'Konventioneller Ziergarten';
    sumEl.textContent = 'Kaum Nahrung für heimische Spezialisten. Ergänze heimische Wildsträucher & Stauden.';
  } else if (score < 55) {
    rankEl.textContent = 'Naturgarten-Start';
    sumEl.textContent = 'Erste Lebensräume stehen! Kombiniere Gehölze, Kompost/Totholz und offene Blüten.';
  } else if (score < 120) {
    rankEl.textContent = 'Artenreiches Biotop';
    sumEl.textContent = 'Starke Vernetzung: Schmetterlinge, Wildbienen und Gartenvögel finden Nahrung & Schutz.';
  } else {
    rankEl.textContent = 'Ökologisches Vorzeige-Refugium';
    sumEl.textContent = 'Herausragende Strukturvielfalt durch alle 10 phänologischen Jahreszeiten!';
  }

  faunaGroup.clear();
  activeFaunaAgents = [];
  const listEl = document.getElementById('animal-list');
  listEl.innerHTML = '';
  let presentCount = 0;

  FAUNA.forEach(f => {
    const plantMatches = (f.requiredPlants || []).filter(pid => plantIds.has(pid));
    const tagMatches = (f.requiredTags || []).filter(tid => tagIds.has(tid));
    const totalMatches = plantMatches.length + tagMatches.length;
    const seasonOk = (f.activeMonths || []).some(m => sObj.months.includes(m));
    const act = f.activity || 'day';
    const timeOk = state.timeOfDay === 'night'
      ? (act === 'night' || act === 'both')
      : (act === 'day' || act === 'both');
    const rainOk = state.weather !== 'rain' || f.type === 'frog' || f.type === 'hedgehog';
    const unlocked = totalMatches >= f.minMatches && seasonOk && timeOk && rainOk;

    if (unlocked) {
      presentCount++;
      const anchors = [];
      state.placedPlants.forEach(p => {
        if ((f.requiredPlants || []).includes(p.plantId)) anchors.push({ x: p.x, y: p.height * 0.75, z: p.z });
      });
      state.placedStructures.forEach(s => {
        if ((f.requiredTags || []).includes(s.structId)) anchors.push({ x: s.x, y: 0.45, z: s.z });
      });
      state.placedZones.forEach(z => {
        if ((f.requiredTags || []).includes(z.zoneId)) anchors.push({ x: z.x, y: 0.35, z: z.z });
      });
      if (anchors.length === 0) anchors.push({ x: 0, y: 0.8, z: 0 });

      const spawnCount = Math.min(3, Math.max(1, totalMatches));
      for (let i = 0; i < spawnCount; i++) {
        const anchor = anchors[i % anchors.length];
        const mesh = buildAnimalMesh(f, state.showFaunaLabels && i === 0);
        const isGround = f.type === 'hedgehog' || f.type === 'lizard' || f.type === 'squirrel' || f.type === 'frog';
        const startY = isGround ? 0.015 : Math.max(0.45, anchor.y + 0.3);
        const startAngle = Math.random() * Math.PI * 2;
        const startDist = 0.4 + Math.random() * 0.9;
        const sx = anchor.x + Math.cos(startAngle) * startDist;
        const sz = anchor.z + Math.sin(startAngle) * startDist;
        mesh.position.set(sx, startY, sz);
        faunaGroup.add(mesh);

        // Build multiple waypoints around matching plants/structures so movement looks purposeful
        const waypoints = [
          { x: sx, y: startY, z: sz },
          ...anchors.map(a => ({
            x: a.x + (Math.random() - 0.5) * 1.3,
            y: isGround ? 0.015 : Math.max(0.45, a.y + 0.25 + Math.random() * 0.35),
            z: a.z + (Math.random() - 0.5) * 1.3
          })),
          {
            x: anchor.x + (Math.random() - 0.5) * 1.8,
            y: startY,
            z: anchor.z + (Math.random() - 0.5) * 1.8
          }
        ];

        activeFaunaAgents.push({
          mesh,
          type: f.type,
          anchor,
          waypoints,
          wpIndex: 1 % waypoints.length,
          pauseTimer: Math.random() * 1.8,
          gaitPhase: Math.random() * Math.PI * 2,
          phase: Math.random() * Math.PI * 2,
          baseSpeed:
            f.type === 'hedgehog' ? 0.32 :
            f.type === 'lizard' ? 0.78 :
            f.type === 'bird' ? 1.15 :
            f.type === 'dragonfly' ? 1.55 : 0.92
        });
      }
    }

    const card = document.createElement('div');
    card.className = `animal-card ${unlocked ? '' : 'locked'}`;
    card.innerHTML = `
      <div class="animal-card-header">
        <div class="animal-title-wrap">
          <img class="fauna-thumb" src="./assets/fauna/${f.id}.png" alt="${f.name}" onerror="this.style.display='none'" />
          <span>${unlocked ? '✅' : '🔒'} ${f.name}</span>
        </div>
        <small><em>${f.latin}</em></small>
      </div>
      <p>${unlocked ? f.reason : (!seasonOk && totalMatches >= f.minMatches
        ? 'In dieser phänologischen Phase in Winterruhe / inaktiv.'
        : (!timeOk && totalMatches >= f.minMatches
          ? (act === 'night' ? '🌙 Nachtaktiv – schalte oben auf „Nacht“, um diese Art zu beobachten.' : '☀️ Tagaktiv – ruht nachts im Versteck.')
          : (!rainOk && totalMatches >= f.minMatches ? '🌧️ Sucht bei Regen Unterschlupf im dichten Laub & Gehölz.' : f.reason)))}</p>
    `;
    listEl.appendChild(card);
  });

  document.getElementById('animal-count').textContent = presentCount;
}

// --- RAYCASTING, DRAG-MOVE, ZONE ERASER & PLOT EDITING ---
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

let isDraggingZone = false;
let lastZoneDrop = null;
let draggingEntity = null; // { uid, kind, offsetX, offsetZ }
let draggingPlotCornerIdx = null;

function setPointer(e) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
}

function getGroundHit(e, allowOutsidePlot = false) {
  setPointer(e);
  if (!allowOutsidePlot && plotMesh) {
    const hits = raycaster.intersectObject(plotMesh);
    if (hits.length > 0) return hits[0].point;
    return null;
  }
  const target = new THREE.Vector3();
  return raycaster.ray.intersectPlane(dragPlane, target) ? target : null;
}

function getHitFromGroup(e, group) {
  setPointer(e);
  const hits = raycaster.intersectObjects(group.children, true);
  if (hits.length === 0) return null;
  let obj = hits[0].object;
  while (obj.parent && obj.parent !== group) obj = obj.parent;
  return obj;
}

function updateHoverPreview(pt) {
  previewGroup.clear();
  if (!pt || state.toolMode !== 'place') return;
  const sObj = currentSeason();

  if (state.activeTab === 'plants') {
    const def = PLANTS.find(p => p.id === state.selectedPlantId);
    const ghost = buildPlantMesh(def, state.nurseryForm, state.nurseryHeight, sObj, state.useFolderAssets);
    ghost.position.set(pt.x, 0, pt.z);
    ghost.rotation.y = THREE.MathUtils.degToRad(state.placementRot);
    ghost.traverse(c => {
      if (c.isMesh) {
        c.material = c.material.clone();
        c.material.transparent = true;
        c.material.opacity = 0.56;
      }
    });
    previewGroup.add(ghost);
  } else if (state.activeTab === 'structures') {
    const def = STRUCTURES.find(s => s.id === state.selectedStructId);
    const ghost = buildStructureMesh(def, sObj, state.timeOfDay === 'night');
    ghost.position.set(pt.x, 0, pt.z);
    ghost.rotation.y = THREE.MathUtils.degToRad(state.structRot);
    ghost.traverse(c => {
      if (c.isMesh) {
        c.material = c.material.clone();
        c.material.transparent = true;
        c.material.opacity = 0.56;
      }
    });
    previewGroup.add(ghost);
  } else if (state.activeTab === 'fences' && state.fenceStartPoint) {
    const def = FENCES.find(f => f.id === state.selectedFenceId);
    const ghost = buildFenceSegmentMesh(def, state.fenceStartPoint, pt, state.fenceHeight, sObj);
    previewGroup.add(ghost);
  }
}

canvas.addEventListener('pointermove', e => {
  // 1. Dragging a Plot Corner Vertex
  if (draggingPlotCornerIdx !== null) {
    const pt = getGroundHit(e, true);
    if (pt) {
      state.plotPoints[draggingPlotCornerIdx].x = Math.max(-24, Math.min(24, Math.round(pt.x * 2) / 2));
      state.plotPoints[draggingPlotCornerIdx].z = Math.max(-24, Math.min(24, Math.round(pt.z * 2) / 2));
      rebuildPlotGeometry();
    }
    return;
  }

  // 2. Dragging a Selected Object (Plant, Structure, or Zone!)
  if (draggingEntity) {
    const pt = getGroundHit(e, true);
    if (pt) {
      const nx = pt.x + draggingEntity.offsetX;
      const nz = pt.z + draggingEntity.offsetZ;
      const targetList =
        draggingEntity.kind === 'plant' ? state.placedPlants :
        draggingEntity.kind === 'structure' ? state.placedStructures :
        draggingEntity.kind === 'zone' ? state.placedZones : null;
      const item = targetList?.find(x => x.uid === draggingEntity.uid);
      if (item) {
        item.x = nx;
        item.z = nz;
        const container = draggingEntity.kind === 'zone' ? zonesGroup : entitiesGroup;
        const mesh = container.children.find(c => c.userData.uid === draggingEntity.uid);
        if (mesh) mesh.position.set(nx, 0, nz);
        updateSelectionRing();
      }
    }
    return;
  }

  // 3. Painting or Erasing Ground Zones while holding left mouse
  if (isDraggingZone) {
    const pt = getGroundHit(e, false);
    if (pt && state.toolMode === 'zone') {
      if (!lastZoneDrop || pt.distanceTo(lastZoneDrop) > 0.7) {
        paintZoneAt(pt);
        lastZoneDrop = pt.clone();
      }
    } else if (state.toolMode === 'erase-zone') {
      eraseZoneAtPointer(e);
    }
    return;
  }

  const pt = getGroundHit(e, false);
  updateHoverPreview(pt);
});

canvas.addEventListener('pointerdown', e => {
  // Right-click handling
  if (e.button === 2) {
    if (state.toolMode === 'plot-edit' && state.plotPoints.length > 3) {
      const h = getHitFromGroup(e, plotHandlesGroup);
      if (h && h.userData.handleType === 'corner') {
        state.plotPoints.splice(h.userData.index, 1);
        rebuildPlotGeometry();
        return;
      }
    }
    if (state.fenceStartPoint) {
      state.fenceStartPoint = null;
      startMarker.visible = false;
      previewGroup.clear();
    }
    return;
  }
  if (e.button !== 0) return;

  // PLOT EDIT MODE
  if (state.toolMode === 'plot-edit') {
    const h = getHitFromGroup(e, plotHandlesGroup);
    if (h) {
      if (h.userData.handleType === 'corner') {
        draggingPlotCornerIdx = h.userData.index;
      } else if (h.userData.handleType === 'midpoint') {
        const idx = h.userData.afterIndex;
        const p1 = state.plotPoints[idx];
        const p2 = state.plotPoints[(idx + 1) % state.plotPoints.length];
        state.plotPoints.splice(idx + 1, 0, { x: (p1.x + p2.x) * 0.5, z: (p1.z + p2.z) * 0.5 });
        draggingPlotCornerIdx = idx + 1;
        rebuildPlotGeometry();
      }
    }
    return;
  }

  // ZONE ERASER MODE
  if (state.toolMode === 'erase-zone') {
    isDraggingZone = true;
    eraseZoneAtPointer(e);
    return;
  }

  // SELECT & DRAG-MOVE MODE
  if (state.toolMode === 'select') {
    const hitEntity = getHitFromGroup(e, entitiesGroup);
    const hitZone = !hitEntity ? getHitFromGroup(e, zonesGroup) : null;
    const hitObj = hitEntity || hitZone;

    if (hitObj && hitObj.userData?.uid) {
      selectEntity(hitObj.userData.uid, hitObj.userData.kind, hitObj.userData.label);
      if (hitObj.userData.kind !== 'fence') {
        const pt = getGroundHit(e, true);
        if (pt) {
          draggingEntity = {
            uid: hitObj.userData.uid,
            kind: hitObj.userData.kind,
            offsetX: hitObj.position.x - pt.x,
            offsetZ: hitObj.position.z - pt.z
          };
        }
      }
    } else {
      clearSelection();
    }
    return;
  }

  // PLACEMENT & ZONE PAINTING
  const pt = getGroundHit(e, false);
  if (!pt) return;

  if (state.toolMode === 'zone') {
    isDraggingZone = true;
    lastZoneDrop = pt.clone();
    paintZoneAt(pt);
    return;
  }

  if (state.activeTab === 'plants') {
    const def = PLANTS.find(p => p.id === state.selectedPlantId);
    state.placedPlants.push({
      uid: 'pl_' + Date.now() + Math.random(),
      plantId: def.id,
      nurseryForm: state.nurseryForm,
      height: state.nurseryHeight,
      x: pt.x, z: pt.z,
      rotation: THREE.MathUtils.degToRad(state.placementRot)
    });
    rebuildAllMeshes();
  } else if (state.activeTab === 'structures') {
    const def = STRUCTURES.find(s => s.id === state.selectedStructId);
    state.placedStructures.push({
      uid: 'st_' + Date.now() + Math.random(),
      structId: def.id,
      x: pt.x, z: pt.z,
      rotation: THREE.MathUtils.degToRad(state.structRot)
    });
    rebuildAllMeshes();
  } else if (state.activeTab === 'fences') {
    if (!state.fenceStartPoint) {
      state.fenceStartPoint = { x: pt.x, z: pt.z };
      startMarker.position.set(pt.x, 0.3, pt.z);
      startMarker.visible = true;
    } else {
      const def = FENCES.find(f => f.id === state.selectedFenceId);
      state.placedFences.push({
        uid: 'fn_' + Date.now() + Math.random(),
        fenceId: def.id,
        p1: { ...state.fenceStartPoint },
        p2: { x: pt.x, z: pt.z },
        height: state.fenceHeight
      });
      state.fenceStartPoint = { x: pt.x, z: pt.z };
      startMarker.position.set(pt.x, 0.3, pt.z);
      rebuildAllMeshes();
    }
  }
});

window.addEventListener('pointerup', () => {
  isDraggingZone = false;
  if (draggingEntity) {
    draggingEntity = null;
    updateEcologyAndFauna();
  }
  draggingPlotCornerIdx = null;
});

window.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    state.fenceStartPoint = null;
    startMarker.visible = false;
    previewGroup.clear();
    clearSelection();
    if (state.toolMode === 'plot-edit') exitPlotEditMode();
  } else if (e.key.toLowerCase() === 'r') {
    state.placementRot = (state.placementRot + 45) % 360;
    state.structRot = (state.structRot + 45) % 360;
    document.getElementById('placement-rot').value = state.placementRot;
    document.getElementById('placement-rot-val').textContent = state.placementRot + '°';
    document.getElementById('struct-rot').value = state.structRot;
    document.getElementById('struct-rot-val').textContent = state.structRot + '°';
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedEntityUid) {
    deleteSelectedEntity();
  }
});

function paintZoneAt(pt) {
  const def = GROUND_ZONES.find(z => z.id === state.selectedZoneId);
  if (!def) return;
  state.placedZones.push({
    uid: 'zn_' + Date.now() + Math.random(),
    zoneId: def.id,
    x: pt.x, z: pt.z,
    radius: state.zoneRadius
  });
  rebuildAllMeshes();
}

function eraseZoneAtPointer(e) {
  const hitZone = getHitFromGroup(e, zonesGroup);
  if (hitZone && hitZone.userData?.uid) {
    state.placedZones = state.placedZones.filter(z => z.uid !== hitZone.userData.uid);
    if (state.selectedEntityUid === hitZone.userData.uid) clearSelection();
    rebuildAllMeshes();
  }
}

function selectEntity(uid, kind, label) {
  state.selectedEntityUid = uid;
  state.selectedEntityKind = kind;
  document.getElementById('inspector-bar').classList.remove('hidden');
  document.getElementById('inspector-title').textContent = `Ausgewählt: ${label}`;
  document.getElementById('btn-rotate-selected').style.display = (kind === 'plant' || kind === 'structure') ? 'inline-block' : 'none';
  updateSelectionRing();
}

function clearSelection() {
  state.selectedEntityUid = null;
  state.selectedEntityKind = null;
  document.getElementById('inspector-bar').classList.add('hidden');
  selectionRing.visible = false;
}

function deleteSelectedEntity() {
  if (!state.selectedEntityUid) return;
  const uid = state.selectedEntityUid;
  state.placedPlants = state.placedPlants.filter(x => x.uid !== uid);
  state.placedFences = state.placedFences.filter(x => x.uid !== uid);
  state.placedStructures = state.placedStructures.filter(x => x.uid !== uid);
  state.placedZones = state.placedZones.filter(x => x.uid !== uid);
  clearSelection();
  rebuildAllMeshes();
}

// --- UI RENDERING & EVENTS ---
function setToolMode(mode, labelText) {
  state.toolMode = mode;
  state.fenceStartPoint = null;
  startMarker.visible = false;
  previewGroup.clear();

  const statusBar = document.getElementById('tool-status');
  statusBar.classList.toggle('select-active', mode === 'select');
  statusBar.classList.toggle('eraser-active', mode === 'erase-zone');
  document.getElementById('tool-status-text').textContent = labelText;

  document.getElementById('btn-zone-eraser').classList.toggle('active-btn', mode === 'erase-zone');
  document.getElementById('btn-plot-mode').classList.toggle('active-btn', mode === 'plot-edit');
  document.getElementById('plot-editor-bar').classList.toggle('hidden', mode !== 'plot-edit');
  rebuildPlotGeometry();
}

function exitPlotEditMode() {
  setToolMode('place', 'Modus: Objekt platzieren');
}

function originLabel(origin) {
  if (origin === 'heimisch') return 'Heimisch';
  if (origin === 'invasiv') return 'Invasiv!';
  return 'Nicht heimisch';
}

const FENCE_ICONS = {
  benjeshecke: `<svg viewBox="0 0 36 36" width="28" height="28" fill="none" stroke="#b5895a" stroke-width="2.2" stroke-linecap="round"><path d="M5 29V9M31 29V9M18 29V11"/><path d="M3 14l30 3M3 20l30-2M3 25l30 2"/><circle cx="11" cy="12" r="2.2" fill="#7da868" stroke="none"/><circle cx="25" cy="18" r="2.4" fill="#7da868" stroke="none"/></svg>`,
  wildstrauchhecke: `<svg viewBox="0 0 36 36" width="28" height="28" fill="none"><circle cx="11" cy="21" r="7" fill="#4f823b"/><circle cx="24" cy="20" r="8" fill="#5e9646"/><circle cx="17" cy="14" r="7.5" fill="#74ad58"/><circle cx="13" cy="14" r="1.8" fill="#e05a5a"/><circle cx="24" cy="17" r="1.8" fill="#e05a5a"/><circle cx="19" cy="22" r="1.8" fill="#f2d16b"/></svg>`,
  trockenmauer: `<svg viewBox="0 0 36 36" width="28" height="28" fill="none"><rect x="4" y="23" width="12" height="6" rx="2" fill="#8e928f"/><rect x="18" y="23" width="14" height="6" rx="2" fill="#787c79"/><rect x="6" y="16" width="15" height="6" rx="2" fill="#9ea39f"/><rect x="23" y="16" width="9" height="6" rx="2" fill="#858986"/><rect x="4" y="9" width="10" height="6" rx="2" fill="#858986"/><rect x="16" y="9" width="14" height="6" rx="2" fill="#9ea39f"/><circle cx="21" cy="15" r="2.2" fill="#6aa34e"/></svg>`,
  staketenzaun: `<svg viewBox="0 0 36 36" width="28" height="28" fill="none" stroke="#c49a66" stroke-width="2.2" stroke-linecap="round"><path d="M7 29V11l2-3 2 3v18M16 29V11l2-3 2 3v18M25 29V11l2-3 2 3v18"/><path d="M4 16h28M4 23h28" stroke="#9e7646" stroke-width="1.8"/></svg>`,
  flechtzaun: `<svg viewBox="0 0 36 36" width="28" height="28" fill="none" stroke="#a67444" stroke-width="2"><rect x="5" y="9" width="26" height="20" rx="2" stroke="#7d542f"/><path d="M5 14c7-2 19 2 26 0M5 19c7 2 19-2 26 0M5 24c7-2 19 2 26 0"/></svg>`,
  eibenhecke: `<svg viewBox="0 0 36 36" width="28" height="28" fill="none"><rect x="5" y="10" width="26" height="19" rx="4" fill="#2a4f2d" stroke="#427345" stroke-width="1.5"/><circle cx="12" cy="16" r="1.6" fill="#d94848"/><circle cx="23" cy="21" r="1.6" fill="#d94848"/></svg>`,
  jaegerzaun_offen: `<svg viewBox="0 0 36 36" width="28" height="28" fill="none" stroke="#8c6844" stroke-width="2.2" stroke-linecap="round"><path d="M6 28L22 10M14 28L30 10M22 28L6 10M30 28L14 10"/></svg>`
};

const STRUCT_ICONS = {
  gartenhaus_klein: `<svg viewBox="0 0 36 36" width="28" height="28" fill="none"><path d="M6 17L18 8l12 9" stroke="#5d9446" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><rect x="9" y="16" width="18" height="13" rx="1.5" fill="#9c7248"/><rect x="12" y="20" width="5" height="9" fill="#4f3620"/><rect x="20" y="19" width="4.5" height="4.5" fill="#ffe18c"/></svg>`,
  gartenhaus_gross: `<svg viewBox="0 0 36 36" width="28" height="28" fill="none"><path d="M3 16L18 7l15 9" stroke="#5d9446" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><rect x="5" y="15" width="18" height="14" rx="1.5" fill="#8a623c"/><path d="M23 15h8v14h-2V17h-6z" fill="#b38659"/><rect x="8" y="20" width="5" height="9" fill="#47301b"/><rect x="15" y="19" width="5" height="4.5" fill="#ffe18c"/></svg>`,
  lehm_loesswand: `<svg viewBox="0 0 36 36" width="28" height="28" fill="none"><path d="M5 10h26" stroke="#7d5836" stroke-width="2.6" stroke-linecap="round"/><path d="M8 10h20l2 19H6l2-19z" fill="#c9965b"/><circle cx="13" cy="16" r="1.4" fill="#3a2818"/><circle cx="19" cy="15" r="1.4" fill="#3a2818"/><circle cx="24" cy="17" r="1.4" fill="#3a2818"/><circle cx="12" cy="22" r="1.4" fill="#3a2818"/><circle cx="18" cy="23" r="1.4" fill="#3a2818"/><circle cx="23" cy="24" r="1.4" fill="#3a2818"/></svg>`,
  wildbienenhotel: `<svg viewBox="0 0 36 36" width="28" height="28" fill="none"><path d="M8 14L18 6l10 8" stroke="#634832" stroke-width="2.5" stroke-linecap="round"/><rect x="10" y="13" width="16" height="16" rx="1.5" fill="#b88a50"/><rect x="12" y="15" width="12" height="5" fill="#e6cf8e"/><rect x="12" y="22" width="12" height="5" fill="#7c5230"/></svg>`,
  totholzpyramide: `<svg viewBox="0 0 36 36" width="28" height="28" fill="none" stroke="#6e5138" stroke-width="2.8" stroke-linecap="round"><path d="M8 28L20 10M28 28L15 11M11 28L25 14M6 26h24"/><circle cx="24" cy="25" r="3" fill="#689948" stroke="none"/></svg>`,
  kraeuterspirale: `<svg viewBox="0 0 36 36" width="28" height="28" fill="none"><path d="M18 18c2 0 3 2 2 4-2 3-7 3-9 0-3-4-2-10 3-13 6-4 14-2 17 5 3 7-1 15-9 17" stroke="#969a97" stroke-width="3" stroke-linecap="round"/><circle cx="18" cy="17" r="3" fill="#63a349"/><circle cx="12" cy="22" r="2.4" fill="#78b85c"/><circle cx="24" cy="13" r="2.4" fill="#548f3d"/></svg>`,
  komposttonne: `<svg viewBox="0 0 36 36" width="28" height="28" fill="none"><path d="M10 12h16l2 17H8l2-17z" fill="#365c35"/><path d="M8 11l18-3" stroke="#244023" stroke-width="2.8" stroke-linecap="round"/><rect x="14" y="23" width="8" height="5" rx="1" fill="#213820"/></svg>`,
  haengematte: `<svg viewBox="0 0 36 36" width="28" height="28" fill="none"><path d="M5 13c4 13 22 13 26 0" stroke="#b3824d" stroke-width="2.5" stroke-linecap="round"/><path d="M7 14c6 9 16 9 22 0" fill="#efe4ce" stroke="#d4c3a3" stroke-width="1.5"/></svg>`,
  sitzgruppe: `<svg viewBox="0 0 36 36" width="28" height="28" fill="none" stroke="#9e7347" stroke-width="2.4" stroke-linecap="round"><path d="M9 16h18M12 16v12M24 16v12M5 21h5M7 21v7M26 21h5M29 21v7"/></svg>`
};

const ZONE_ICONS = {
  wildwiese: `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><rect x="4" y="6" width="28" height="24" rx="6" fill="#4f8239"/><path d="M11 26V15M18 26V12M25 26V16" stroke="#85bd66" stroke-width="2" stroke-linecap="round"/><circle cx="11" cy="14" r="2.2" fill="#ffe169"/><circle cx="18" cy="11" r="2.2" fill="#ffffff"/><circle cx="25" cy="15" r="2.2" fill="#e685b5"/></svg>`,
  naturteich: `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><ellipse cx="18" cy="19" rx="14" ry="10" fill="#2e7d99" stroke="#8c918e" stroke-width="2.2"/><circle cx="14" cy="18" r="3" fill="#5da145"/><circle cx="22" cy="21" r="2.4" fill="#5da145"/><circle cx="15" cy="17" r="1.4" fill="#f7b2c4"/></svg>`,
  kiesbeet: `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><rect x="4" y="6" width="28" height="24" rx="6" fill="#cbb78c"/><circle cx="12" cy="15" r="2.5" fill="#9c9e9b"/><circle cx="22" cy="21" r="3" fill="#888b87"/><circle cx="24" cy="13" r="1.6" fill="#a8946c"/><circle cx="13" cy="23" r="1.8" fill="#a8946c"/></svg>`,
  mulchpfad: `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M10 30C10 20 26 16 26 6" stroke="#6e4c32" stroke-width="9" stroke-linecap="round"/><path d="M10 30C10 20 26 16 26 6" stroke="#8c6445" stroke-width="2" stroke-dasharray="2 4" stroke-linecap="round"/></svg>`,
  naturstein_terrasse: `<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><rect x="5" y="7" width="11" height="10" rx="2" fill="#949894"/><rect x="19" y="7" width="12" height="10" rx="2" fill="#828682"/><rect x="5" y="20" width="13" height="9" rx="2" fill="#828682"/><rect x="20" y="20" width="11" height="9" rx="2" fill="#949894"/></svg>`
};

function renderPlantCatalog() {
  const query = document.getElementById('search-plant').value.trim().toLowerCase();
  const origin = document.getElementById('filter-origin').value;
  const cat = document.getElementById('filter-category').value;
  const light = document.getElementById('filter-light').value;
  const container = document.getElementById('plant-list');
  container.innerHTML = '';

  PLANTS.filter(p => {
    if (origin !== 'all' && p.origin !== origin) return false;
    if (cat !== 'all' && p.category !== cat) return false;
    if (light !== 'all' && !p.light.includes(light)) return false;
    if (query && !p.name.toLowerCase().includes(query) && !p.latin.toLowerCase().includes(query) && !p.ecoTags.join(' ').toLowerCase().includes(query)) return false;
    return true;
  }).forEach(p => {
    const isSelected = p.id === state.selectedPlantId;
    const card = document.createElement('div');
    card.className = `item-card plant-card ${isSelected ? 'selected' : ''}`;
    card.innerHTML = `
      <div class="card-icon-badge" style="border-color:${p.foliageSummer}66">
        <img src="./assets/plants/${p.id}.png" alt="" loading="lazy" />
      </div>
      <div class="card-body">
        <div class="item-card-top">
          <strong>${p.name}</strong>
          <span class="mini-dot ${p.origin}" title="${originLabel(p.origin)}"></span>
        </div>
        <small class="latin-line">${p.latin}</small>
        <div class="card-meta-row">
          <span>${p.minHeight}–${p.maxHeight} m</span>
          ${isSelected ? '<span class="active-pill">Aktiv</span>' : ''}
        </div>
      </div>
    `;
    card.onclick = () => {
      state.selectedPlantId = p.id;
      state.nurseryForm = p.nurseryForms[0].id;
      state.nurseryHeight = p.defaultHeight;
      setToolMode('place', `Platzieren: ${p.name}`);
      updateNurseryConfigurator();
      renderPlantCatalog();
    };
    container.appendChild(card);
  });
}

function updateNurseryConfigurator() {
  const p = PLANTS.find(x => x.id === state.selectedPlantId);
  if (!p) return;
  document.getElementById('selected-plant-name').textContent = p.name;
  document.getElementById('selected-plant-latin').textContent = p.latin;
  document.getElementById('selected-plant-asset-id').textContent = `assets/plants/${p.id}.png`;
  const thumb = document.getElementById('selected-plant-thumb');
  if (thumb) { thumb.style.display = 'block'; thumb.src = `./assets/plants/${p.id}.png`; }
  document.getElementById('selected-plant-desc').textContent = p.desc;

  const badge = document.getElementById('selected-plant-origin-badge');
  badge.className = `origin-badge origin-${p.origin}`;
  badge.textContent = originLabel(p.origin);

  const formSelect = document.getElementById('nursery-form');
  formSelect.innerHTML = '';
  p.nurseryForms.forEach(nf => {
    const opt = document.createElement('option');
    opt.value = nf.id;
    opt.textContent = nf.label;
    formSelect.appendChild(opt);
  });
  formSelect.value = state.nurseryForm;

  const heightSlider = document.getElementById('nursery-height');
  heightSlider.min = p.minHeight;
  heightSlider.max = p.maxHeight;
  heightSlider.value = state.nurseryHeight;
  document.getElementById('nursery-height-val').textContent = `${state.nurseryHeight.toFixed(1)} m`;

  const tagsEl = document.getElementById('selected-plant-eco');
  tagsEl.innerHTML = p.ecoTags.map(t => `<span class="eco-tag ${t.includes('⚠️') || t.includes('🚨') ? 'tag-warn' : ''}">${t}</span>`).join('');
}

function updateFenceFocusBox() {
  const f = FENCES.find(x => x.id === state.selectedFenceId) || FENCES[0];
  if (!f) return;
  const nameEl = document.getElementById('selected-fence-name');
  const descEl = document.getElementById('selected-fence-desc');
  const iconEl = document.getElementById('selected-fence-icon');
  if (nameEl) nameEl.textContent = f.name;
  if (descEl) descEl.textContent = f.desc;
  if (iconEl) iconEl.innerHTML = FENCE_ICONS[f.id] || '🌿';
}

function renderFenceCatalog() {
  updateFenceFocusBox();
  const container = document.getElementById('fence-list');
  container.innerHTML = '';
  FENCES.forEach(f => {
    const isSelected = f.id === state.selectedFenceId;
    const card = document.createElement('div');
    card.className = `item-card ${isSelected ? 'selected' : ''}`;
    card.innerHTML = `
      <div class="card-icon-badge">
        ${FENCE_ICONS[f.id] || `<span class="item-swatch" style="background:${f.color}"></span>`}
      </div>
      <div class="card-body">
        <div class="item-card-top">
          <strong>${f.name}</strong>
          ${isSelected ? '<span class="active-pill">Aktiv</span>' : ''}
        </div>
        <small>${f.desc}</small>
      </div>
    `;
    card.onclick = () => {
      state.selectedFenceId = f.id;
      setToolMode('place', `Ziehen: ${f.name} (Start/Ziel klicken)`);
      renderFenceCatalog();
    };
    container.appendChild(card);
  });
}

function updateStructureFocusBox() {
  const s = STRUCTURES.find(x => x.id === state.selectedStructId) || STRUCTURES[0];
  if (!s) return;
  const nameEl = document.getElementById('selected-struct-name');
  const descEl = document.getElementById('selected-struct-desc');
  const iconEl = document.getElementById('selected-struct-icon');
  if (nameEl) nameEl.textContent = s.name;
  if (descEl) descEl.textContent = s.desc;
  if (iconEl) iconEl.innerHTML = STRUCT_ICONS[s.id] || '🏡';
}

function renderStructureAndZoneCatalog() {
  updateStructureFocusBox();
  const sContainer = document.getElementById('structure-list');
  sContainer.innerHTML = '';
  STRUCTURES.forEach(s => {
    const isSelected = s.id === state.selectedStructId && state.toolMode === 'place';
    const card = document.createElement('div');
    card.className = `item-card ${isSelected ? 'selected' : ''}`;
    card.innerHTML = `
      <div class="card-icon-badge">
        ${STRUCT_ICONS[s.id] || `<span class="item-swatch" style="background:${s.color}"></span>`}
      </div>
      <div class="card-body">
        <div class="item-card-top">
          <strong>${s.name}</strong>
          ${isSelected ? '<span class="active-pill">Aktiv</span>' : ''}
        </div>
        <small>${s.desc}</small>
      </div>
    `;
    card.onclick = () => {
      state.selectedStructId = s.id;
      setToolMode('place', `Platzieren: ${s.name}`);
      renderStructureAndZoneCatalog();
    };
    sContainer.appendChild(card);
  });

  const zContainer = document.getElementById('zone-list');
  zContainer.innerHTML = '';
  GROUND_ZONES.forEach(z => {
    const isSelected = z.id === state.selectedZoneId && state.toolMode === 'zone';
    const card = document.createElement('div');
    card.className = `item-card ${isSelected ? 'selected' : ''}`;
    card.innerHTML = `
      <div class="card-icon-badge">
        ${ZONE_ICONS[z.id] || `<span class="item-swatch" style="background:${z.color}"></span>`}
      </div>
      <div class="card-body">
        <div class="item-card-top">
          <strong>${z.name}</strong>
          ${isSelected ? '<span class="active-pill">Aktiv</span>' : ''}
        </div>
        <small>${z.desc}</small>
      </div>
    `;
    card.onclick = () => {
      state.selectedZoneId = z.id;
      setToolMode('zone', `Boden-Zone: ${z.name}`);
      renderStructureAndZoneCatalog();
    };
    zContainer.appendChild(card);
  });
}

function updateEcologyAndFauna() {
  const sObj = currentSeason();
  const plantIds = new Set(state.placedPlants.map(p => p.plantId));
  const tagIds = new Set([
    ...state.placedFences.map(f => f.fenceId),
    ...state.placedStructures.map(s => s.structId),
    ...state.placedZones.map(z => z.zoneId)
  ]);

  let score = 0;
  let invasiveList = [];
  state.placedPlants.forEach(p => {
    const d = PLANTS.find(x => x.id === p.plantId);
    if (d) {
      score += d.ecoScore;
      if (d.origin === 'invasiv' && !invasiveList.includes(d.name)) invasiveList.push(d.name);
    }
  });
  state.placedFences.forEach(f => {
    const d = FENCES.find(x => x.id === f.fenceId);
    if (d) score += d.ecoScore;
  });
  state.placedStructures.forEach(s => {
    const d = STRUCTURES.find(x => x.id === s.structId);
    if (d) score += d.ecoScore;
  });
  new Set(state.placedZones.map(z => z.zoneId)).forEach(zid => {
    const d = GROUND_ZONES.find(x => x.id === zid);
    if (d) score += d.ecoScore * 2;
  });

  const warnBox = document.getElementById('invasive-warning');
  if (invasiveList.length > 0) {
    warnBox.classList.remove('hidden');
    warnBox.innerHTML = `🚨 <strong>Invasive Arten im Garten:</strong> ${invasiveList.join(', ')}. Diese verdrängen heimische Flora und senken deinen Öko-Score.`;
  } else {
    warnBox.classList.add('hidden');
  }

  document.getElementById('bio-score').textContent = Math.max(0, score);
  const rankEl = document.getElementById('bio-rank');
  const sumEl = document.getElementById('bio-summary');
  if (score <= 5) {
    rankEl.textContent = 'Konventioneller Ziergarten';
    sumEl.textContent = 'Kaum Nahrung für heimische Spezialisten. Ergänze heimische Wildsträucher & Stauden.';
  } else if (score < 55) {
    rankEl.textContent = 'Naturgarten-Start';
    sumEl.textContent = 'Erste Lebensräume stehen! Kombiniere Gehölze, Kompost/Totholz und offene Blüten.';
  } else if (score < 120) {
    rankEl.textContent = 'Artenreiches Biotop';
    sumEl.textContent = 'Starke Vernetzung: Schmetterlinge, Wildbienen und Gartenvögel finden Nahrung & Schutz.';
  } else {
    rankEl.textContent = 'Ökologisches Vorzeige-Refugium';
    sumEl.textContent = 'Herausragende Strukturvielfalt durch alle 10 phänologischen Jahreszeiten!';
  }

  faunaGroup.clear();
  activeFaunaAgents = [];
  const listEl = document.getElementById('animal-list');
  listEl.innerHTML = '';
  let presentCount = 0;

  FAUNA.forEach(f => {
    const plantMatches = (f.requiredPlants || []).filter(pid => plantIds.has(pid));
    const tagMatches = (f.requiredTags || []).filter(tid => tagIds.has(tid));
    const totalMatches = plantMatches.length + tagMatches.length;
    const seasonOk = (f.activeMonths || []).some(m => sObj.months.includes(m));
    const act = f.activity || 'day';
    const timeOk = state.timeOfDay === 'night'
      ? (act === 'night' || act === 'both')
      : (act === 'day' || act === 'both');
    const rainOk = state.weather !== 'rain' || f.type === 'frog' || f.type === 'hedgehog';
    const unlocked = totalMatches >= f.minMatches && seasonOk && timeOk && rainOk;

    if (unlocked) {
      presentCount++;
      const anchors = [];
      state.placedPlants.forEach(p => {
        if ((f.requiredPlants || []).includes(p.plantId)) anchors.push({ x: p.x, y: p.height * 0.75, z: p.z });
      });
      state.placedStructures.forEach(s => {
        if ((f.requiredTags || []).includes(s.structId)) anchors.push({ x: s.x, y: 0.45, z: s.z });
      });
      state.placedZones.forEach(z => {
        if ((f.requiredTags || []).includes(z.zoneId)) anchors.push({ x: z.x, y: 0.35, z: z.z });
      });
      if (anchors.length === 0) anchors.push({ x: 0, y: 0.8, z: 0 });

      const spawnCount = Math.min(3, Math.max(1, totalMatches));
      for (let i = 0; i < spawnCount; i++) {
        const anchor = anchors[i % anchors.length];
        const mesh = buildAnimalMesh(f, state.showFaunaLabels && i === 0);
        const isGround = f.type === 'hedgehog' || f.type === 'lizard' || f.type === 'squirrel' || f.type === 'frog';
        const startY = isGround ? 0.015 : Math.max(0.45, anchor.y + 0.3);
        const startAngle = Math.random() * Math.PI * 2;
        const startDist = 0.4 + Math.random() * 0.9;
        const sx = anchor.x + Math.cos(startAngle) * startDist;
        const sz = anchor.z + Math.sin(startAngle) * startDist;
        mesh.position.set(sx, startY, sz);
        faunaGroup.add(mesh);

        // Build multiple waypoints around matching plants/structures so movement looks purposeful
        const waypoints = [
          { x: sx, y: startY, z: sz },
          ...anchors.map(a => ({
            x: a.x + (Math.random() - 0.5) * 1.3,
            y: isGround ? 0.015 : Math.max(0.45, a.y + 0.25 + Math.random() * 0.35),
            z: a.z + (Math.random() - 0.5) * 1.3
          })),
          {
            x: anchor.x + (Math.random() - 0.5) * 1.8,
            y: startY,
            z: anchor.z + (Math.random() - 0.5) * 1.8
          }
        ];

        activeFaunaAgents.push({
          mesh,
          type: f.type,
          anchor,
          waypoints,
          wpIndex: 1 % waypoints.length,
          pauseTimer: Math.random() * 1.8,
          gaitPhase: Math.random() * Math.PI * 2,
          phase: Math.random() * Math.PI * 2,
          baseSpeed:
            f.type === 'hedgehog' ? 0.32 :
            f.type === 'lizard' ? 0.78 :
            f.type === 'bird' ? 1.15 :
            f.type === 'dragonfly' ? 1.55 : 0.92
        });
      }
    }

    const card = document.createElement('div');
    card.className = `animal-card ${unlocked ? '' : 'locked'}`;
    card.innerHTML = `
      <div class="animal-card-header">
        <div class="animal-title-wrap">
          <img class="fauna-thumb" src="./assets/fauna/${f.id}.png" alt="${f.name}" onerror="this.style.display='none'" />
          <span>${unlocked ? '✅' : '🔒'} ${f.name}</span>
        </div>
        <small><em>${f.latin}</em></small>
      </div>
      <p>${unlocked ? f.reason : (!seasonOk && totalMatches >= f.minMatches
        ? 'In dieser phänologischen Phase in Winterruhe / inaktiv.'
        : (!timeOk && totalMatches >= f.minMatches
          ? (act === 'night' ? '🌙 Nachtaktiv – schalte oben auf „Nacht“, um diese Art zu beobachten.' : '☀️ Tagaktiv – ruht nachts im Versteck.')
          : (!rainOk && totalMatches >= f.minMatches ? '🌧️ Sucht bei Regen Unterschlupf im dichten Laub & Gehölz.' : f.reason)))}</p>
    `;
    listEl.appendChild(card);
  });

  document.getElementById('animal-count').textContent = presentCount;
}

// --- RAYCASTING, DRAG-MOVE, ZONE ERASER & PLOT EDITING ---
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

let isDraggingZone = false;
let lastZoneDrop = null;
let draggingEntity = null; // { uid, kind, offsetX, offsetZ }
let draggingPlotCornerIdx = null;

function setPointer(e) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
}

function getGroundHit(e, allowOutsidePlot = false) {
  setPointer(e);
  if (!allowOutsidePlot && plotMesh) {
    const hits = raycaster.intersectObject(plotMesh);
    if (hits.length > 0) return hits[0].point;
    return null;
  }
  const target = new THREE.Vector3();
  return raycaster.ray.intersectPlane(dragPlane, target) ? target : null;
}

function getHitFromGroup(e, group) {
  setPointer(e);
  const hits = raycaster.intersectObjects(group.children, true);
  if (hits.length === 0) return null;
  let obj = hits[0].object;
  while (obj.parent && obj.parent !== group) obj = obj.parent;
  return obj;
}

function updateHoverPreview(pt) {
  previewGroup.clear();
  if (!pt || state.toolMode !== 'place') return;
  const sObj = currentSeason();

  if (state.activeTab === 'plants') {
    const def = PLANTS.find(p => p.id === state.selectedPlantId);
    const ghost = buildPlantMesh(def, state.nurseryForm, state.nurseryHeight, sObj, state.useFolderAssets);
    ghost.position.set(pt.x, 0, pt.z);
    ghost.rotation.y = THREE.MathUtils.degToRad(state.placementRot);
    ghost.traverse(c => {
      if (c.isMesh) {
        c.material = c.material.clone();
        c.material.transparent = true;
        c.material.opacity = 0.56;
      }
    });
    previewGroup.add(ghost);
  } else if (state.activeTab === 'structures') {
    const def = STRUCTURES.find(s => s.id === state.selectedStructId);
    const ghost = buildStructureMesh(def, sObj, state.timeOfDay === 'night');
    ghost.position.set(pt.x, 0, pt.z);
    ghost.rotation.y = THREE.MathUtils.degToRad(state.structRot);
    ghost.traverse(c => {
      if (c.isMesh) {
        c.material = c.material.clone();
        c.material.transparent = true;
        c.material.opacity = 0.56;
      }
    });
    previewGroup.add(ghost);
  } else if (state.activeTab === 'fences' && state.fenceStartPoint) {
    const def = FENCES.find(f => f.id === state.selectedFenceId);
    const ghost = buildFenceSegmentMesh(def, state.fenceStartPoint, pt, state.fenceHeight, sObj);
    previewGroup.add(ghost);
  }
}

canvas.addEventListener('pointermove', e => {
  // 1. Dragging a Plot Corner Vertex
  if (draggingPlotCornerIdx !== null) {
    const pt = getGroundHit(e, true);
    if (pt) {
      state.plotPoints[draggingPlotCornerIdx].x = Math.max(-24, Math.min(24, Math.round(pt.x * 2) / 2));
      state.plotPoints[draggingPlotCornerIdx].z = Math.max(-24, Math.min(24, Math.round(pt.z * 2) / 2));
      rebuildPlotGeometry();
    }
    return;
  }

  // 2. Dragging a Selected Object (Plant, Structure, or Zone!)
  if (draggingEntity) {
    const pt = getGroundHit(e, true);
    if (pt) {
      const nx = pt.x + draggingEntity.offsetX;
      const nz = pt.z + draggingEntity.offsetZ;
      const targetList =
        draggingEntity.kind === 'plant' ? state.placedPlants :
        draggingEntity.kind === 'structure' ? state.placedStructures :
        draggingEntity.kind === 'zone' ? state.placedZones : null;
      const item = targetList?.find(x => x.uid === draggingEntity.uid);
      if (item) {
        item.x = nx;
        item.z = nz;
        const container = draggingEntity.kind === 'zone' ? zonesGroup : entitiesGroup;
        const mesh = container.children.find(c => c.userData.uid === draggingEntity.uid);
        if (mesh) mesh.position.set(nx, 0, nz);
        updateSelectionRing();
      }
    }
    return;
  }

  // 3. Painting or Erasing Ground Zones while holding left mouse
  if (isDraggingZone) {
    const pt = getGroundHit(e, false);
    if (pt && state.toolMode === 'zone') {
      if (!lastZoneDrop || pt.distanceTo(lastZoneDrop) > 0.7) {
        paintZoneAt(pt);
        lastZoneDrop = pt.clone();
      }
    } else if (state.toolMode === 'erase-zone') {
      eraseZoneAtPointer(e);
    }
    return;
  }

  const pt = getGroundHit(e, false);
  updateHoverPreview(pt);
});

canvas.addEventListener('pointerdown', e => {
  // Right-click handling
  if (e.button === 2) {
    if (state.toolMode === 'plot-edit' && state.plotPoints.length > 3) {
      const h = getHitFromGroup(e, plotHandlesGroup);
      if (h && h.userData.handleType === 'corner') {
        state.plotPoints.splice(h.userData.index, 1);
        rebuildPlotGeometry();
        return;
      }
    }
    if (state.fenceStartPoint) {
      state.fenceStartPoint = null;
      startMarker.visible = false;
      previewGroup.clear();
    }
    return;
  }
  if (e.button !== 0) return;

  // PLOT EDIT MODE
  if (state.toolMode === 'plot-edit') {
    const h = getHitFromGroup(e, plotHandlesGroup);
    if (h) {
      if (h.userData.handleType === 'corner') {
        draggingPlotCornerIdx = h.userData.index;
      } else if (h.userData.handleType === 'midpoint') {
        const idx = h.userData.afterIndex;
        const p1 = state.plotPoints[idx];
        const p2 = state.plotPoints[(idx + 1) % state.plotPoints.length];
        state.plotPoints.splice(idx + 1, 0, { x: (p1.x + p2.x) * 0.5, z: (p1.z + p2.z) * 0.5 });
        draggingPlotCornerIdx = idx + 1;
        rebuildPlotGeometry();
      }
    }
    return;
  }

  // ZONE ERASER MODE
  if (state.toolMode === 'erase-zone') {
    isDraggingZone = true;
    eraseZoneAtPointer(e);
    return;
  }

  // SELECT & DRAG-MOVE MODE
  if (state.toolMode === 'select') {
    const hitEntity = getHitFromGroup(e, entitiesGroup);
    const hitZone = !hitEntity ? getHitFromGroup(e, zonesGroup) : null;
    const hitObj = hitEntity || hitZone;

    if (hitObj && hitObj.userData?.uid) {
      selectEntity(hitObj.userData.uid, hitObj.userData.kind, hitObj.userData.label);
      if (hitObj.userData.kind !== 'fence') {
        const pt = getGroundHit(e, true);
        if (pt) {
          draggingEntity = {
            uid: hitObj.userData.uid,
            kind: hitObj.userData.kind,
            offsetX: hitObj.position.x - pt.x,
            offsetZ: hitObj.position.z - pt.z
          };
        }
      }
    } else {
      clearSelection();
    }
    return;
  }

  // PLACEMENT & ZONE PAINTING
  const pt = getGroundHit(e, false);
  if (!pt) return;

  if (state.toolMode === 'zone') {
    isDraggingZone = true;
    lastZoneDrop = pt.clone();
    paintZoneAt(pt);
    return;
  }

  if (state.activeTab === 'plants') {
    const def = PLANTS.find(p => p.id === state.selectedPlantId);
    state.placedPlants.push({
      uid: 'pl_' + Date.now() + Math.random(),
      plantId: def.id,
      nurseryForm: state.nurseryForm,
      height: state.nurseryHeight,
      x: pt.x, z: pt.z,
      rotation: THREE.MathUtils.degToRad(state.placementRot)
    });
    rebuildAllMeshes();
  } else if (state.activeTab === 'structures') {
    const def = STRUCTURES.find(s => s.id === state.selectedStructId);
    state.placedStructures.push({
      uid: 'st_' + Date.now() + Math.random(),
      structId: def.id,
      x: pt.x, z: pt.z,
      rotation: THREE.MathUtils.degToRad(state.structRot)
    });
    rebuildAllMeshes();
  } else if (state.activeTab === 'fences') {
    if (!state.fenceStartPoint) {
      state.fenceStartPoint = { x: pt.x, z: pt.z };
      startMarker.position.set(pt.x, 0.3, pt.z);
      startMarker.visible = true;
    } else {
      const def = FENCES.find(f => f.id === state.selectedFenceId);
      state.placedFences.push({
        uid: 'fn_' + Date.now() + Math.random(),
        fenceId: def.id,
        p1: { ...state.fenceStartPoint },
        p2: { x: pt.x, z: pt.z },
        height: state.fenceHeight
      });
      state.fenceStartPoint = { x: pt.x, z: pt.z };
      startMarker.position.set(pt.x, 0.3, pt.z);
      rebuildAllMeshes();
    }
  }
});

window.addEventListener('pointerup', () => {
  isDraggingZone = false;
  if (draggingEntity) {
    draggingEntity = null;
    updateEcologyAndFauna();
  }
  draggingPlotCornerIdx = null;
});

window.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    state.fenceStartPoint = null;
    startMarker.visible = false;
    previewGroup.clear();
    clearSelection();
    if (state.toolMode === 'plot-edit') exitPlotEditMode();
  } else if (e.key.toLowerCase() === 'r') {
    state.placementRot = (state.placementRot + 45) % 360;
    state.structRot = (state.structRot + 45) % 360;
    document.getElementById('placement-rot').value = state.placementRot;
    document.getElementById('placement-rot-val').textContent = state.placementRot + '°';
    document.getElementById('struct-rot').value = state.structRot;
    document.getElementById('struct-rot-val').textContent = state.structRot + '°';
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedEntityUid) {
    deleteSelectedEntity();
  }
});

function paintZoneAt(pt) {
  const def = GROUND_ZONES.find(z => z.id === state.selectedZoneId);
  if (!def) return;
  state.placedZones.push({
    uid: 'zn_' + Date.now() + Math.random(),
    zoneId: def.id,
    x: pt.x, z: pt.z,
    radius: state.zoneRadius
  });
  rebuildAllMeshes();
}

function eraseZoneAtPointer(e) {
  const hitZone = getHitFromGroup(e, zonesGroup);
  if (hitZone && hitZone.userData?.uid) {
    state.placedZones = state.placedZones.filter(z => z.uid !== hitZone.userData.uid);
    if (state.selectedEntityUid === hitZone.userData.uid) clearSelection();
    rebuildAllMeshes();
  }
}

function selectEntity(uid, kind, label) {
  state.selectedEntityUid = uid;
  state.selectedEntityKind = kind;
  document.getElementById('inspector-bar').classList.remove('hidden');
  document.getElementById('inspector-title').textContent = `Ausgewählt: ${label}`;
  document.getElementById('btn-rotate-selected').style.display = (kind === 'plant' || kind === 'structure') ? 'inline-block' : 'none';
  updateSelectionRing();
}

function clearSelection() {
  state.selectedEntityUid = null;
  state.selectedEntityKind = null;
  document.getElementById('inspector-bar').classList.add('hidden');
  selectionRing.visible = false;
}

function deleteSelectedEntity() {
  if (!state.selectedEntityUid) return;
  const uid = state.selectedEntityUid;
  state.placedPlants = state.placedPlants.filter(x => x.uid !== uid);
  state.placedFences = state.placedFences.filter(x => x.uid !== uid);
  state.placedStructures = state.placedStructures.filter(x => x.uid !== uid);
  state.placedZones = state.placedZones.filter(x => x.uid !== uid);
  clearSelection();
  rebuildAllMeshes();
}

// --- UI RENDERING & EVENTS ---
function setToolMode(mode, labelText) {
  state.toolMode = mode;
  state.fenceStartPoint = null;
  startMarker.visible = false;
  previewGroup.clear();

  const statusBar = document.getElementById('tool-status');
  statusBar.classList.toggle('select-active', mode === 'select');
  statusBar.classList.toggle('eraser-active', mode === 'erase-zone');
  document.getElementById('tool-status-text').textContent = labelText;

  document.getElementById('btn-zone-eraser').classList.toggle('active-btn', mode === 'erase-zone');
  document.getElementById('btn-plot-mode').classList.toggle('active-btn', mode === 'plot-edit');
  document.getElementById('plot-editor-bar').classList.toggle('hidden', mode !== 'plot-edit');
  rebuildPlotGeometry();
}

function exitPlotEditMode() {
  setToolMode('place', 'Modus: Objekt platzieren');
}

function originLabel(origin) {
  if (origin === 'heimisch') return 'Heimisch';
  if (origin === 'invasiv') return 'Invasiv!';
  return 'Nicht heimisch';
}

function renderPlantCatalog() {
  const query = document.getElementById('search-plant').value.trim().toLowerCase();
  const origin = document.getElementById('filter-origin').value;
  const cat = document.getElementById('filter-category').value;
  const light = document.getElementById('filter-light').value;
  const container = document.getElementById('plant-list');
  container.innerHTML = '';

  PLANTS.filter(p => {
    if (origin !== 'all' && p.origin !== origin) return false;
    if (cat !== 'all' && p.category !== cat) return false;
    if (light !== 'all' && !p.light.includes(light)) return false;
    if (query && !p.name.toLowerCase().includes(query) && !p.latin.toLowerCase().includes(query) && !p.ecoTags.join(' ').toLowerCase().includes(query)) return false;
    return true;
  }).forEach(p => {
    const card = document.createElement('div');
    card.className = `item-card ${p.id === state.selectedPlantId ? 'selected' : ''}`;
    card.innerHTML = `
      <div class="item-card-top">
        <div class="item-card-title">
          <span class="item-swatch" style="background:${p.foliageSummer}"></span>
          <strong>${p.name}</strong>
        </div>
        <span class="mini-dot ${p.origin}" title="${originLabel(p.origin)}"></span>
      </div>
      <small><em>${p.latin}</em></small>
      <small>${p.minHeight}–${p.maxHeight} m · ${originLabel(p.origin)}</small>
    `;
    card.onclick = () => {
      state.selectedPlantId = p.id;
      state.nurseryForm = p.nurseryForms[0].id;
      state.nurseryHeight = p.defaultHeight;
      setToolMode('place', `Platzieren: ${p.name}`);
      updateNurseryConfigurator();
      renderPlantCatalog();
    };
    container.appendChild(card);
  });
}

function updateNurseryConfigurator() {
  const p = PLANTS.find(x => x.id === state.selectedPlantId);
  if (!p) return;
  document.getElementById('selected-plant-name').textContent = p.name;
  document.getElementById('selected-plant-latin').textContent = p.latin;
  document.getElementById('selected-plant-asset-id').textContent = `assets/plants/${p.id}.png`;
  const thumb = document.getElementById('selected-plant-thumb');
  if (thumb) { thumb.style.display = 'block'; thumb.src = `./assets/plants/${p.id}.png`; }
  document.getElementById('selected-plant-desc').textContent = p.desc;

  const badge = document.getElementById('selected-plant-origin-badge');
  badge.className = `origin-badge origin-${p.origin}`;
  badge.textContent = originLabel(p.origin);

  const formSelect = document.getElementById('nursery-form');
  formSelect.innerHTML = '';
  p.nurseryForms.forEach(nf => {
    const opt = document.createElement('option');
    opt.value = nf.id;
    opt.textContent = nf.label;
    formSelect.appendChild(opt);
  });
  formSelect.value = state.nurseryForm;

  const heightSlider = document.getElementById('nursery-height');
  heightSlider.min = p.minHeight;
  heightSlider.max = p.maxHeight;
  heightSlider.value = state.nurseryHeight;
  document.getElementById('nursery-height-val').textContent = `${state.nurseryHeight.toFixed(1)} m`;

  const tagsEl = document.getElementById('selected-plant-eco');
  tagsEl.innerHTML = p.ecoTags.map(t => `<span class="eco-tag ${t.includes('⚠️') || t.includes('🚨') ? 'tag-warn' : ''}">${t}</span>`).join('');
}

function renderFenceCatalog() {
  const container = document.getElementById('fence-list');
  container.innerHTML = '';
  FENCES.forEach(f => {
    const card = document.createElement('div');
    card.className = `item-card ${f.id === state.selectedFenceId ? 'selected' : ''}`;
    card.innerHTML = `
      <div class="item-card-top">
        <div class="item-card-title">
          <span class="item-swatch" style="background:${f.color}"></span>
          <strong>${f.name}</strong>
        </div>
      </div>
      <small>${f.desc}</small>
    `;
    card.onclick = () => {
      state.selectedFenceId = f.id;
      setToolMode('place', `Ziehen: ${f.name} (Start/Ziel klicken)`);
      renderFenceCatalog();
    };
    container.appendChild(card);
  });
}

function renderStructureAndZoneCatalog() {
  const sContainer = document.getElementById('structure-list');
  sContainer.innerHTML = '';
  STRUCTURES.forEach(s => {
    const card = document.createElement('div');
    card.className = `item-card ${s.id === state.selectedStructId && state.toolMode === 'place' ? 'selected' : ''}`;
    card.innerHTML = `
      <div class="item-card-top">
        <div class="item-card-title">
          <span class="item-swatch" style="background:${s.color}"></span>
          <strong>${s.name}</strong>
        </div>
      </div>
      <small>${s.desc}</small>
    `;
    card.onclick = () => {
      state.selectedStructId = s.id;
      setToolMode('place', `Platzieren: ${s.name}`);
      renderStructureAndZoneCatalog();
    };
    sContainer.appendChild(card);
  });

  const zContainer = document.getElementById('zone-list');
  zContainer.innerHTML = '';
  GROUND_ZONES.forEach(z => {
    const card = document.createElement('div');
    card.className = `item-card ${z.id === state.selectedZoneId && state.toolMode === 'zone' ? 'selected' : ''}`;
    card.innerHTML = `
      <div class="item-card-top">
        <div class="item-card-title">
          <span class="item-swatch" style="background:${z.color}"></span>
          <strong>${z.name}</strong>
        </div>
      </div>
      <small>${z.desc}</small>
    `;
    card.onclick = () => {
      state.selectedZoneId = z.id;
      setToolMode('zone', `Bodenpinsel: ${z.name} aufmalen`);
      renderStructureAndZoneCatalog();
    };
    zContainer.appendChild(card);
  });
}

// Season Controls
function setSeasonIndex(idx) {
  state.seasonIndex = (idx + PHENOLOGICAL_SEASONS.length) % PHENOLOGICAL_SEASONS.length;
  applySeasonAtmosphere();
  rebuildAllMeshes();
}
document.getElementById('season-slider').addEventListener('input', e => setSeasonIndex(parseInt(e.target.value, 10)));
document.getElementById('btn-season-prev').addEventListener('click', () => setSeasonIndex(state.seasonIndex - 1));
document.getElementById('btn-season-next').addEventListener('click', () => setSeasonIndex(state.seasonIndex + 1));

// Tabs
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    state.activeTab = btn.dataset.tab;
    document.getElementById(`panel-${state.activeTab}`).classList.add('active');
    if (state.activeTab !== 'ecology' && state.toolMode !== 'plot-edit') {
      setToolMode('place', 'Modus: Objekt platzieren');
    }
  });
});

document.getElementById('btn-select-mode').addEventListener('click', () => {
  if (state.toolMode === 'select') setToolMode('place', 'Modus: Objekt platzieren');
  else setToolMode('select', 'Auswahlmodus: Anklicken & Ziehen zum Verschieben');
});

document.getElementById('btn-zone-eraser').addEventListener('click', () => {
  if (state.toolMode === 'erase-zone') setToolMode('zone', 'Bodenpinsel aktiv');
  else setToolMode('erase-zone', 'Radiergummi: Klicke/ziehe über Bodenzonen zum Löschen');
  renderStructureAndZoneCatalog();
});

document.getElementById('btn-plot-mode').addEventListener('click', () => {
  if (state.toolMode === 'plot-edit') exitPlotEditMode();
  else setToolMode('plot-edit', 'Grundriss-Editor aktiv (Ecken verschieben)');
});
document.getElementById('btn-plot-done').addEventListener('click', exitPlotEditMode);

document.querySelectorAll('.plot-preset-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const preset = PLOT_PRESETS[btn.dataset.preset];
    if (preset) {
      state.plotPoints = preset.map(p => ({ ...p }));
      rebuildPlotGeometry();
    }
  });
});

document.getElementById('filter-origin').addEventListener('change', renderPlantCatalog);
document.getElementById('filter-category').addEventListener('change', renderPlantCatalog);
document.getElementById('filter-light').addEventListener('change', renderPlantCatalog);

document.getElementById('nursery-form').addEventListener('change', e => { state.nurseryForm = e.target.value; });
document.getElementById('nursery-height').addEventListener('input', e => {
  state.nurseryHeight = parseFloat(e.target.value);
  document.getElementById('nursery-height-val').textContent = `${state.nurseryHeight.toFixed(1)} m`;
});
document.getElementById('placement-rot').addEventListener('input', e => {
  state.placementRot = parseInt(e.target.value, 10);
  document.getElementById('placement-rot-val').textContent = `${state.placementRot}°`;
});
document.getElementById('fence-height').addEventListener('input', e => {
  state.fenceHeight = parseFloat(e.target.value);
  document.getElementById('fence-height-val').textContent = `${state.fenceHeight.toFixed(1)} m`;
});
document.getElementById('struct-rot').addEventListener('input', e => {
  state.structRot = parseInt(e.target.value, 10);
  document.getElementById('struct-rot-val').textContent = `${state.structRot}°`;
});
document.getElementById('zone-radius').addEventListener('input', e => {
  state.zoneRadius = parseFloat(e.target.value);
  document.getElementById('zone-radius-val').textContent = `${state.zoneRadius.toFixed(1)} m`;
});
document.getElementById('toggle-fauna-labels').addEventListener('change', e => {
  state.showFaunaLabels = e.target.checked;
  updateEcologyAndFauna();
});

document.getElementById('btn-delete-selected').addEventListener('click', deleteSelectedEntity);
document.getElementById('btn-rotate-selected').addEventListener('click', () => {
  const uid = state.selectedEntityUid;
  if (!uid) return;
  const item = state.placedPlants.find(x => x.uid === uid) || state.placedStructures.find(x => x.uid === uid);
  if (item) {
    item.rotation += Math.PI / 6;
    rebuildAllMeshes();
  }
});

// Export / Import / Clear / Demo
document.getElementById('btn-export').addEventListener('click', () => {
  const payload = {
    version: '2.0',
    plotPoints: state.plotPoints,
    placedPlants: state.placedPlants,
    placedFences: state.placedFences,
    placedStructures: state.placedStructures,
    placedZones: state.placedZones
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'mein-naturgarten-v2.json';
  a.click();
});

document.getElementById('input-import').addEventListener('change', e => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (Array.isArray(data.plotPoints) && data.plotPoints.length >= 3) state.plotPoints = data.plotPoints;
      state.placedPlants = data.placedPlants || [];
      state.placedFences = data.placedFences || [];
      state.placedStructures = data.placedStructures || [];
      state.placedZones = data.placedZones || [];
      rebuildPlotGeometry();
      rebuildAllMeshes();
    } catch {
      alert('Ungültige Naturgarten-JSON-Datei.');
    }
  };
  reader.readAsText(file);
});

document.getElementById('btn-clear').addEventListener('click', () => {
  state.placedPlants = [];
  state.placedFences = [];
  state.placedStructures = [];
  state.placedZones = [];
  clearSelection();
  rebuildAllMeshes();
});

function loadDemoGarden() {
  state.plotPoints = PLOT_PRESETS.rect.map(p => ({ ...p }));
  state.placedZones = [
    { uid: 'z1', zoneId: 'wildwiese', x: 1.5, z: 1.4, radius: 3.1 },
    { uid: 'z2', zoneId: 'naturteich', x: 4.4, z: -1.8, radius: 2.1 },
    { uid: 'z3', zoneId: 'kiesbeet', x: -1.8, z: 3.4, radius: 2.0 },
    { uid: 'z4', zoneId: 'mulchpfad', x: -2.4, z: -0.5, radius: 1.3 },
    { uid: 'z5', zoneId: 'naturstein_terrasse', x: -5.4, z: -2.2, radius: 1.7 }
  ];

  state.placedStructures = [
    { uid: 's1', structId: 'gartenhaus_gross', x: -5.6, z: -4.2, rotation: 0 },
    { uid: 's2', structId: 'haengematte', x: -0.9, z: -3.9, rotation: 0.35 },
    { uid: 's3', structId: 'komposttonne', x: 7.4, z: -5.2, rotation: 0.2 },
    { uid: 's4', structId: 'lehm_loesswand', x: -3.4, z: 3.9, rotation: 0.35 },
    { uid: 's5', structId: 'wildbienenhotel', x: -1.3, z: 4.3, rotation: 0.1 },
    { uid: 's6', structId: 'totholzpyramide', x: 6.5, z: 4.5, rotation: 0.8 }
  ];

  state.placedFences = [
    { uid: 'f1', fenceId: 'benjeshecke', p1: { x: 8.5, z: -6.5 }, p2: { x: 8.5, z: 6.2 }, height: 1.3 },
    { uid: 'f2', fenceId: 'wildstrauchhecke', p1: { x: -8.5, z: -6.5 }, p2: { x: 8.5, z: -6.5 }, height: 1.8 },
    { uid: 'f3', fenceId: 'staketenzaun', p1: { x: -8.5, z: 6.5 }, p2: { x: 4.0, z: 6.5 }, height: 1.1 },
    { uid: 'f4', fenceId: 'trockenmauer', p1: { x: -3.5, z: 2.2 }, p2: { x: 0.4, z: 2.4 }, height: 0.7 }
  ];

  state.placedPlants = [
    { uid: 'p1', plantId: 'betula_pendula', nurseryForm: 'mehrstaemmig', height: 5.4, x: 5.8, z: -4.4, rotation: 0.3 },
    { uid: 'p2', plantId: 'sorbus_aucuparia', nurseryForm: 'hochstamm', height: 4.3, x: -3.4, z: -4.8, rotation: 1.1 },
    { uid: 'p3', plantId: 'crataegus_monogyna', nurseryForm: 'strauch', height: 2.8, x: 6.8, z: 1.2, rotation: 0.5 },
    { uid: 'p4', plantId: 'frangula_alnus', nurseryForm: 'strauch', height: 2.3, x: 2.2, z: -4.6, rotation: 2.1 },
    { uid: 'p5', plantId: 'hedera_arborescens', nurseryForm: 'strauch', height: 1.4, x: -7.2, z: -1.4, rotation: 0.2 },
    { uid: 'p6', plantId: 'cornus_mas', nurseryForm: 'strauch', height: 2.2, x: -7.0, z: 2.2, rotation: 1.4 },
    { uid: 'p7', plantId: 'dipsacus_fullonum', nurseryForm: 'horst', height: 1.7, x: 2.6, z: 2.4, rotation: 0.4 },
    { uid: 'p8', plantId: 'echium_vulgare', nurseryForm: 'horst', height: 1.0, x: -1.6, z: 3.5, rotation: 0.8 },
    { uid: 'p9', plantId: 'salvia_pratensis', nurseryForm: 'horst', height: 0.8, x: -0.6, z: 3.1, rotation: 1.2 },
    { uid: 'p10', plantId: 'lythrum_salicaria', nurseryForm: 'horst', height: 1.3, x: 3.2, z: -0.6, rotation: 0.6 },
    { uid: 'p11', plantId: 'urtica_dioica', nurseryForm: 'horst', height: 1.2, x: 7.2, z: 3.4, rotation: 0.1 },
    { uid: 'p12', plantId: 'lavandula_angustifolia', nurseryForm: 'horst', height: 0.6, x: -4.2, z: -1.2, rotation: 0.5 },
    { uid: 'p13', plantId: 'salix_matsudana_tortuosa', nurseryForm: 'mehrstaemmig', height: 5.0, x: 5.2, z: 1.8, rotation: 0.6 },
    { uid: 'p14', plantId: 'oenothera_biennis', nurseryForm: 'horst', height: 1.2, x: 1.4, z: 3.6, rotation: 0.2 }
  ];

  rebuildPlotGeometry();
  rebuildAllMeshes();
}

document.getElementById('btn-preset').addEventListener('click', loadDemoGarden);

function onResize() {
  const wrap = canvas.parentElement;
  camera.aspect = wrap.clientWidth / wrap.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(wrap.clientWidth, wrap.clientHeight, false);
}
window.addEventListener('resize', onResize);

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (rainSystem.visible) {
    const rAttr = rainSystem.geometry.attributes.position;
    for (let i = 0; i < rAttr.count; i++) {
      let y = rAttr.getY(i) - dt * 15.5;
      if (y < 0) y = 16;
      rAttr.setY(i, y);
    }
    rAttr.needsUpdate = true;
  }

  activeFaunaAgents.forEach(agent => {
    const m = agent.mesh;
    const target = agent.waypoints[agent.wpIndex];

    if (agent.type === 'hedgehog') {
      // Braunbrustigel: trotts with alternating paws, then stops to sniff & forage in leaves
      if (agent.pauseTimer > 0) {
        agent.pauseTimer -= dt;
        const head = m.getObjectByName('headGroup');
        if (head) {
          head.rotation.x = 0.22 + Math.sin(t * 9 + agent.phase) * 0.14;
          head.rotation.y = Math.sin(t * 3.5 + agent.phase) * 0.25;
        }
        m.rotation.z = Math.sin(t * 5 + agent.phase) * 0.03;
      } else {
        const dx = target.x - m.position.x;
        const dz = target.z - m.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.08) {
          agent.wpIndex = (agent.wpIndex + 1) % agent.waypoints.length;
          agent.pauseTimer = 1.4 + Math.random() * 2.4; // sniff pause
        } else {
          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - m.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          m.rotation.y += diff * Math.min(1, dt * 4.5);

          const step = Math.min(dist, agent.baseSpeed * dt);
          m.position.x += Math.sin(m.rotation.y) * step;
          m.position.z += Math.cos(m.rotation.y) * step;

          agent.gaitPhase += dt * 13;
          const swing = Math.sin(agent.gaitPhase) * 0.45;
          const bob = Math.abs(Math.sin(agent.gaitPhase)) * 0.012;
          m.position.y = 0.012 + bob;
          m.rotation.z = Math.sin(agent.gaitPhase) * 0.055;

          const legFL = m.getObjectByName('legFL');
          const legFR = m.getObjectByName('legFR');
          const legBL = m.getObjectByName('legBL');
          const legBR = m.getObjectByName('legBR');
          if (legFL && legFR && legBL && legBR) {
            legFL.rotation.x = swing;
            legBR.rotation.x = swing;
            legFR.rotation.x = -swing;
            legBL.rotation.x = -swing;
          }
          const head = m.getObjectByName('headGroup');
          if (head) {
            head.rotation.x = 0.06 + Math.sin(agent.gaitPhase * 0.5) * 0.06;
            head.rotation.y = 0;
          }
        }
      }
    } else if (agent.type === 'lizard' || agent.type === 'squirrel') {
      // Zauneidechse: quick darting sprints with S-tail wiggle, then motionless basking
      if (agent.pauseTimer > 0) {
        agent.pauseTimer -= dt;
        const tailBase = m.getObjectByName('tailBase');
        if (tailBase) tailBase.rotation.y = Math.sin(t * 1.5 + agent.phase) * 0.08;
      } else {
        const dx = target.x - m.position.x;
        const dz = target.z - m.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.08) {
          agent.wpIndex = (agent.wpIndex + 1) % agent.waypoints.length;
          agent.pauseTimer = 1.8 + Math.random() * 2.8; // basking pause
        } else {
          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - m.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          m.rotation.y += diff * Math.min(1, dt * 8.0);

          const step = Math.min(dist, agent.baseSpeed * dt);
          m.position.x += Math.sin(m.rotation.y) * step;
          m.position.z += Math.cos(m.rotation.y) * step;

          agent.gaitPhase += dt * 24;
          const wiggle = Math.sin(agent.gaitPhase) * 0.42;
          const tailBase = m.getObjectByName('tailBase');
          const tailTip = m.getObjectByName('tailTip');
          if (tailBase) tailBase.rotation.y = wiggle;
          if (tailTip) tailTip.rotation.y = -wiggle * 1.25;

          const legFL = m.getObjectByName('legFL');
          const legFR = m.getObjectByName('legFR');
          const legBL = m.getObjectByName('legBL');
          const legBR = m.getObjectByName('legBR');
          if (legFL && legFR && legBL && legBR) {
            legFL.rotation.y = wiggle * 1.1;
            legBR.rotation.y = wiggle * 1.1;
            legFR.rotation.y = -wiggle * 1.1;
            legBL.rotation.y = -wiggle * 1.1;
          }
        }
      }
    } else if (agent.type === 'bird') {
      // Songbirds: fly between shrubs/perches, then perch & look around
      if (agent.pauseTimer > 0) {
        agent.pauseTimer -= dt;
        m.rotation.y += Math.sin(t * 2.6 + agent.phase) * dt * 1.4;
        m.position.y = target.y + Math.abs(Math.sin(t * 5 + agent.phase)) * 0.025;
        const wL = m.getObjectByName('wingL');
        const wR = m.getObjectByName('wingR');
        if (wL && wR) {
          wL.rotation.z = -0.35;
          wR.rotation.z = 0.35;
        }
      } else {
        const dx = target.x - m.position.x;
        const dy = target.y - m.position.y;
        const dz = target.z - m.position.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 0.12) {
          agent.wpIndex = (agent.wpIndex + 1) % agent.waypoints.length;
          agent.pauseTimer = 1.6 + Math.random() * 2.4;
        } else {
          const desiredYaw = Math.atan2(dx, dz);
          m.rotation.y = desiredYaw;
          const step = Math.min(dist, agent.baseSpeed * dt);
          m.position.x += (dx / dist) * step;
          m.position.y += (dy / dist) * step + Math.sin(t * 10 + agent.phase) * 0.004;
          m.position.z += (dz / dist) * step;

          const flap = Math.sin(t * 20 + agent.phase) * 0.72;
          const wL = m.getObjectByName('wingL');
          const wR = m.getObjectByName('wingR');
          if (wL && wR) {
            wL.rotation.z = flap;
            wR.rotation.z = -flap;
          }
        }
      }
    } else if (agent.type === 'frog') {
      if (agent.pauseTimer > 0) {
        agent.pauseTimer -= dt;
        m.position.y = 0.015;
      } else {
        const dx = target.x - m.position.x;
        const dz = target.z - m.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.09) {
          agent.wpIndex = (agent.wpIndex + 1) % agent.waypoints.length;
          agent.pauseTimer = 1.6 + Math.random() * 2.5;
        } else {
          m.rotation.y = Math.atan2(dx, dz);
          const hop = Math.abs(Math.sin(t * 7 + agent.phase));
          const step = Math.min(dist, (0.45 + hop * 0.65) * dt);
          m.position.x += (dx / dist) * step;
          m.position.z += (dz / dist) * step;
          m.position.y = 0.015 + hop * 0.14;
        }
      }
    } else if (agent.type === 'firefly') {
      const orb = m.getObjectByName('glowOrb');
      if (orb && orb.material) {
        orb.material.emissiveIntensity = 1.1 + Math.max(0, Math.sin(t * 3.2 + agent.phase)) * 2.6;
      }
      const dx = target.x - m.position.x;
      const dy = target.y - m.position.y;
      const dz = target.z - m.position.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 0.12) {
        agent.wpIndex = (agent.wpIndex + 1) % agent.waypoints.length;
      } else {
        m.rotation.y = Math.atan2(dx, dz);
        const step = Math.min(dist, 0.55 * dt);
        m.position.x += (dx / dist) * step + Math.sin(t * 3 + agent.phase) * 0.004;
        m.position.y += (dy / dist) * step + Math.sin(t * 2.4 + agent.phase) * 0.005;
        m.position.z += (dz / dist) * step;
      }
    } else {
      // Butterflies, Moths, Bats, Bees, Bumblebees & Dragonflies
      if (agent.pauseTimer > 0) {
        agent.pauseTimer -= dt;
        const gentleFlap = Math.sin(t * (agent.type === 'butterfly' ? 5 : 28) + agent.phase) * 0.35;
        const wL = m.getObjectByName('wingL');
        const wR = m.getObjectByName('wingR');
        if (wL && wR) {
          wL.rotation.z = gentleFlap;
          wR.rotation.z = -gentleFlap;
        }
      } else {
        const dx = target.x - m.position.x;
        const dy = target.y - m.position.y;
        const dz = target.z - m.position.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 0.1) {
          agent.wpIndex = (agent.wpIndex + 1) % agent.waypoints.length;
          agent.pauseTimer = agent.type === 'dragonfly' ? 0.6 + Math.random() * 1.1 : 1.0 + Math.random() * 1.8;
        } else {
          m.rotation.y = Math.atan2(dx, dz);
          const step = Math.min(dist, agent.baseSpeed * dt);
          const flutter = agent.type === 'butterfly' ? Math.sin(t * 9 + agent.phase) * 0.008 : 0;
          m.position.x += (dx / dist) * step + flutter;
          m.position.y += (dy / dist) * step + Math.sin(t * 7 + agent.phase) * 0.006;
          m.position.z += (dz / dist) * step - flutter;

          const flapFreq = (agent.type === 'bee' || agent.type === 'bumblebee') ? 38 : agent.type === 'dragonfly' ? 30 : 15;
          const flap = Math.sin(t * flapFreq + agent.phase) * 0.68;
          const wL = m.getObjectByName('wingL');
          const wR = m.getObjectByName('wingR');
          if (wL && wR) {
            wL.rotation.z = flap;
            wR.rotation.z = -flap;
          }
        }
      }
    }
  });

  controls.update();
  renderer.render(scene, camera);

  minimap.render({
    seasonObj: currentSeason(),
    plotPoints: state.plotPoints,
    zones: state.placedZones.map(z => {
      const d = GROUND_ZONES.find(x => x.id === z.zoneId);
      return { ...z, color: d ? d.color : '#668844' };
    }),
    fences: state.placedFences.map(f => {
      const d = FENCES.find(x => x.id === f.fenceId);
      return { ...f, color: d ? d.color : '#886644', type: d ? d.type : 'fence' };
    }),
    structures: state.placedStructures.map(s => {
      const d = STRUCTURES.find(x => x.id === s.structId);
      return { ...s, width: d ? d.width : 1, depth: d ? d.depth : 1, color: d ? d.color : '#886644' };
    }),
    plants: state.placedPlants.map(p => {
      const d = PLANTS.find(x => x.id === p.plantId);
      return { ...p, foliageColor: d ? d.foliageSummer : '#4d7a38', origin: d ? d.origin : 'heimisch' };
    }),
    animals: activeFaunaAgents.map(a => ({ x: a.mesh.position.x, z: a.mesh.position.z })),
    camera,
    target: controls.target,
    selectedId: state.selectedEntityUid
  });
}

document.getElementById('search-plant').addEventListener('input', renderPlantCatalog);

assets.setOnAssetLoaded(() => {
  rebuildPlotGeometry();
  rebuildAllMeshes();
});

// Collapsible Left Sidebar
const workspaceEl = document.getElementById('workspace');
const reopenPillEl = document.getElementById('btn-expand-sidebar');

function toggleSidebar(forceCollapsed = null) {
  const collapsed = forceCollapsed !== null
    ? forceCollapsed
    : !workspaceEl.classList.contains('sidebar-collapsed');
  workspaceEl.classList.toggle('sidebar-collapsed', collapsed);
  reopenPillEl.classList.toggle('hidden', !collapsed);
  // Recalculate 3D canvas aspect smoothly during & after CSS transition
  setTimeout(onResize, 60);
  setTimeout(onResize, 260);
}

document.getElementById('btn-toggle-sidebar').addEventListener('click', () => toggleSidebar());
reopenPillEl.addEventListener('click', () => toggleSidebar(false));

// Collapsible Season Drawer
const seasonDrawerEl = document.getElementById('phenology-drawer');
const btnToggleSeasonDrawer = document.getElementById('btn-toggle-season-drawer');
const btnCollapseSeason = document.getElementById('btn-collapse-season');

function toggleSeasonDrawer(forceOpen = null) {
  const isCollapsed = seasonDrawerEl.classList.contains('collapsed');
  const nextOpen = forceOpen !== null ? forceOpen : isCollapsed;
  seasonDrawerEl.classList.toggle('collapsed', !nextOpen);
  btnToggleSeasonDrawer.classList.toggle('active-btn', nextOpen);
}

btnToggleSeasonDrawer.addEventListener('click', () => toggleSeasonDrawer());
btnCollapseSeason.addEventListener('click', () => toggleSeasonDrawer(false));

document.getElementById('btn-toggle-time').addEventListener('click', e => {
  state.timeOfDay = state.timeOfDay === 'day' ? 'night' : 'day';
  e.target.textContent = state.timeOfDay === 'night' ? '🌙 Nacht' : '☀️ Tag';
  e.target.classList.toggle('night-active', state.timeOfDay === 'night');
  applySeasonAtmosphere();
  rebuildAllMeshes();
});

document.getElementById('select-weather').addEventListener('change', e => {
  state.weather = e.target.value;
  applySeasonAtmosphere();
  updateEcologyAndFauna();
});

async function boot() {
  const [pRes, fRes] = await Promise.all([
    fetch('./src/data/plants.json'),
    fetch('./src/data/fauna.json')
  ]);
  PLANTS = await pRes.json();
  FAUNA = await fRes.json();

  state.selectedPlantId = PLANTS[0].id;
  state.nurseryForm = PLANTS[0].nurseryForms[0].id;
  state.nurseryHeight = PLANTS[0].defaultHeight;
  document.getElementById('plant-total-count').textContent = PLANTS.length;

  onResize();
  applySeasonAtmosphere();
  updateNurseryConfigurator();
  renderPlantCatalog();
  renderFenceCatalog();
  renderStructureAndZoneCatalog();
  loadDemoGarden();
  animate();
}

boot();
