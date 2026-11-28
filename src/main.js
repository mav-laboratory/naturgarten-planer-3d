import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PLANTS } from './data/plants.js';
import { FENCES } from './data/fences.js';
import { STRUCTURES, GROUND_ZONES } from './data/structures.js';
import { FAUNA } from './data/fauna.js';
import { createPainterlyGrassTexture } from './engine/textures.js';
import { buildPlantMesh, buildFenceSegmentMesh, buildStructureMesh, buildAnimalMesh } from './engine/builders.js';
import { MinimapController } from './engine/minimap.js';

const PLOT_W = 18;
const PLOT_D = 14;

const state = {
  season: 'summer',
  activeTab: 'plants',
  toolMode: 'place', // 'place' | 'select' | 'zone'
  selectedPlantId: PLANTS[0].id,
  nurseryForm: PLANTS[0].nurseryForms[0].id,
  nurseryHeight: PLANTS[0].defaultHeight,
  placementRot: 0,
  selectedFenceId: FENCES[0].id,
  fenceHeight: 1.4,
  fenceStartPoint: null,
  selectedStructId: STRUCTURES[0].id,
  structRot: 0,
  selectedZoneId: GROUND_ZONES[0].id,

  // Placed entities
  placedPlants: [],
  placedFences: [],
  placedStructures: [],
  placedZones: [],
  selectedEntityUid: null
};

// --- THREE.JS SETUP ---
const canvas = document.getElementById('three-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#8ec3d6');
scene.fog = new THREE.FogExp2('#8ec3d6', 0.014);

const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 150);
camera.position.set(11, 10.5, 13.5);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0.8, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 2.5;
controls.maxDistance = 32;
controls.mouseButtons = {
  LEFT: null, // Handled by our placement/selection raycaster
  MIDDLE: THREE.MOUSE.DOLLY,
  RIGHT: THREE.MOUSE.ROTATE
};

// Lighting
const hemiLight = new THREE.HemisphereLight('#fff8e8', '#425e3c', 0.95);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight('#fff1d6', 1.9);
sunLight.position.set(12, 18, 10);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 48;
const d = 14;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// Ground Plane (Garden Plot)
const groundGeo = new THREE.PlaneGeometry(PLOT_W, PLOT_D, 24, 24);
groundGeo.rotateX(-Math.PI / 2);
const groundMat = new THREE.MeshStandardMaterial({
  map: createPainterlyGrassTexture('summer'),
  roughness: 0.92
});
const groundMesh = new THREE.Mesh(groundGeo, groundMat);
groundMesh.receiveShadow = true;
groundMesh.name = 'ground';
scene.add(groundMesh);

// Surrounding meadow apron for depth
const apronGeo = new THREE.PlaneGeometry(110, 110);
apronGeo.rotateX(-Math.PI / 2);
const apronMat = new THREE.MeshStandardMaterial({ color: '#456936', roughness: 1 });
const apronMesh = new THREE.Mesh(apronGeo, apronMat);
apronMesh.position.y = -0.03;
apronMesh.receiveShadow = true;
scene.add(apronMesh);

// Subtle plot border frame
const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(PLOT_W, 0.06, PLOT_D));
const borderLine = new THREE.LineSegments(borderGeo, new THREE.LineBasicMaterial({ color: '#d8e8dc' }));
borderLine.position.y = 0.03;
scene.add(borderLine);

// Containers
const zonesGroup = new THREE.Group();
const entitiesGroup = new THREE.Group();
const faunaGroup = new THREE.Group();
const previewGroup = new THREE.Group();
scene.add(zonesGroup, entitiesGroup, faunaGroup, previewGroup);

// Fence start marker
const startMarker = new THREE.Mesh(
  new THREE.CylinderGeometry(0.14, 0.14, 0.6, 10),
  new THREE.MeshStandardMaterial({ color: '#ffcf56', emissive: '#ff9900', emissiveIntensity: 0.4 })
);
startMarker.visible = false;
scene.add(startMarker);

// Minimap
const minimap = new MinimapController(document.getElementById('minimap-canvas'), PLOT_W, PLOT_D);

// --- SCENE REBUILD & SEASON UPDATES ---
function applySeasonAtmosphere() {
  const configs = {
    spring: { sky: '#9cd1e3', sunColor: '#fff5e0', sunInt: 1.85, sunPos: [10, 17, 11], apron: '#53823e' },
    summer: { sky: '#84bfe0', sunColor: '#fff0d1', sunInt: 2.05, sunPos: [12, 20, 9], apron: '#436934' },
    autumn: { sky: '#c9b393', sunColor: '#ffd194', sunInt: 1.75, sunPos: [14, 12, 12], apron: '#666936' },
    winter: { sky: '#b5c7cf', sunColor: '#e3f0ff', sunInt: 1.35, sunPos: [11, 9, 14], apron: '#82948b' }
  };
  const c = configs[state.season];
  scene.background.set(c.sky);
  scene.fog.color.set(c.sky);
  sunLight.color.set(c.sunColor);
  sunLight.intensity = c.sunInt;
  sunLight.position.set(...c.sunPos);
  groundMat.map = createPainterlyGrassTexture(state.season);
  groundMat.needsUpdate = true;
  apronMat.color.set(c.apron);
}

function rebuildAllMeshes() {
  // Zones
  zonesGroup.clear();
  state.placedZones.forEach(z => {
    const def = GROUND_ZONES.find(g => g.id === z.zoneId);
    if (!def) return;
    const isWater = def.id === 'naturteich';
    const geo = new THREE.CircleGeometry(z.radius, 24);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: isWater && state.season === 'winter' ? '#b8dce8' : def.color,
      roughness: isWater ? 0.15 : 0.95,
      metalness: isWater ? 0.2 : 0
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(z.x, isWater ? 0.018 : 0.012, z.z);
    m.receiveShadow = true;
    zonesGroup.add(m);
  });

  // Plants, Fences, Structures
  entitiesGroup.clear();

  state.placedPlants.forEach(item => {
    const def = PLANTS.find(p => p.id === item.plantId);
    if (!def) return;
    const mesh = buildPlantMesh(def, item.nurseryForm, item.height, state.season);
    mesh.position.set(item.x, 0, item.z);
    mesh.rotation.y = item.rotation;
    mesh.userData = { uid: item.uid, kind: 'plant', label: `${def.name} (${item.height.toFixed(1)} m)` };
    entitiesGroup.add(mesh);
  });

  state.placedFences.forEach(item => {
    const def = FENCES.find(f => f.id === item.fenceId);
    if (!def) return;
    const mesh = buildFenceSegmentMesh(def, item.p1, item.p2, item.height, state.season);
    mesh.userData = { uid: item.uid, kind: 'fence', label: def.name };
    entitiesGroup.add(mesh);
  });

  state.placedStructures.forEach(item => {
    const def = STRUCTURES.find(s => s.id === item.structId);
    if (!def) return;
    const mesh = buildStructureMesh(def, state.season);
    mesh.position.set(item.x, 0, item.z);
    mesh.rotation.y = item.rotation;
    mesh.userData = { uid: item.uid, kind: 'structure', label: def.name };
    entitiesGroup.add(mesh);
  });

  updateEcologyAndFauna();
}

// --- ECOLOGY & ANIMATED FAUNA ENGINE ---
let activeFaunaAgents = [];

function updateEcologyAndFauna() {
  const plantIds = new Set(state.placedPlants.map(p => p.plantId));
  const tagIds = new Set([
    ...state.placedFences.map(f => f.fenceId),
    ...state.placedStructures.map(s => s.structId),
    ...state.placedZones.map(z => z.zoneId)
  ]);

  let score = 0;
  state.placedPlants.forEach(p => {
    const d = PLANTS.find(x => x.id === p.plantId);
    if (d) score += d.ecoScore;
  });
  state.placedFences.forEach(f => {
    const d = FENCES.find(x => x.id === f.fenceId);
    if (d) score += d.ecoScore;
  });
  state.placedStructures.forEach(s => {
    const d = STRUCTURES.find(x => x.id === s.structId);
    if (d) score += d.ecoScore;
  });
  const uniqueZones = new Set(state.placedZones.map(z => z.zoneId));
  uniqueZones.forEach(zid => {
    const d = GROUND_ZONES.find(x => x.id === zid);
    if (d) score += d.ecoScore * 2;
  });

  document.getElementById('bio-score').textContent = score;
  const rankEl = document.getElementById('bio-rank');
  const sumEl = document.getElementById('bio-summary');
  if (score === 0) {
    rankEl.textContent = 'Neuanlage';
    sumEl.textContent = 'Platziere heimische Gehölze, Wildstauden und Kleinstrukturen, um Spezialisten anzulocken.';
  } else if (score < 45) {
    rankEl.textContent = 'Naturgarten-Start';
    sumEl.textContent = 'Erste Nektarquellen sind vorhanden. Kombiniere Wildsträucher und Strukturen für mehr Vielfalt.';
  } else if (score < 110) {
    rankEl.textContent = 'Artenreiches Biotop';
    sumEl.textContent = 'Starke Vernetzung! Schmetterlinge, Wildbienen und Gartenvögel finden Nahrung & Schutz.';
  } else {
    rankEl.textContent = 'Ökologisches Vorzeige-Refugium';
    sumEl.textContent = 'Herausragende Strukturvielfalt mit Ganzjahres-Tracht, Nistplätzen und Winterquartieren.';
  }

  // Evaluate each fauna species
  faunaGroup.clear();
  activeFaunaAgents = [];
  const listEl = document.getElementById('animal-list');
  listEl.innerHTML = '';
  let presentCount = 0;

  FAUNA.forEach(f => {
    const plantMatches = (f.requiredPlants || []).filter(pid => plantIds.has(pid));
    const tagMatches = (f.requiredTags || []).filter(tid => tagIds.has(tid));
    const totalMatches = plantMatches.length + tagMatches.length;
    const seasonOk = f.activeSeasons.includes(state.season);
    const unlocked = totalMatches >= f.minMatches && seasonOk;

    if (unlocked) {
      presentCount++;
      // Find anchor positions in garden matching this animal
      const anchors = [];
      state.placedPlants.forEach(p => {
        if ((f.requiredPlants || []).includes(p.plantId)) anchors.push({ x: p.x, y: p.height * 0.75, z: p.z });
      });
      state.placedStructures.forEach(s => {
        if ((f.requiredTags || []).includes(s.structId)) anchors.push({ x: s.x, y: 0.5, z: s.z });
      });
      state.placedZones.forEach(z => {
        if ((f.requiredTags || []).includes(z.zoneId)) anchors.push({ x: z.x, y: 0.4, z: z.z });
      });
      if (anchors.length === 0) anchors.push({ x: 0, y: 0.8, z: 0 });

      const spawnCount = Math.min(3, Math.max(1, totalMatches));
      for (let i = 0; i < spawnCount; i++) {
        const anchor = anchors[i % anchors.length];
        const mesh = buildAnimalMesh(f);
        const startY = f.type === 'hedgehog' ? 0.02 : Math.max(0.45, anchor.y + 0.3);
        mesh.position.set(anchor.x, startY, anchor.z);
        faunaGroup.add(mesh);
        activeFaunaAgents.push({
          mesh,
          type: f.type,
          anchor,
          phase: Math.random() * Math.PI * 2,
          radius: 0.7 + Math.random() * 1.4,
          speed: f.type === 'hedgehog' ? 0.45 : f.type === 'dragonfly' ? 1.8 : 1.25
        });
      }
    }

    const card = document.createElement('div');
    card.className = `animal-card ${unlocked ? '' : 'locked'}`;
    card.innerHTML = `
      <div class="animal-card-header">
        <span>${unlocked ? '✅' : '🔒'} ${f.name}</span>
        <small><em>${f.latin}</em></small>
      </div>
      <p>${unlocked ? f.reason : (!seasonOk && totalMatches >= f.minMatches ? 'Im Winter in Winterruhe / Zugvogel.' : f.reason)}</p>
    `;
    listEl.appendChild(card);
  });

  document.getElementById('animal-count').textContent = presentCount;
}

// --- RAYCASTING & INTERACTION ---
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let isDraggingZone = false;
let lastZoneDrop = null;

function getPointerGroundHit(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObject(groundMesh);
  return hits.length > 0 ? hits[0].point : null;
}

function getPointerEntityHit(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(entitiesGroup.children, true);
  if (hits.length === 0) return null;
  let obj = hits[0].object;
  while (obj.parent && obj.parent !== entitiesGroup) obj = obj.parent;
  return obj.userData?.uid ? obj : null;
}

function updateHoverPreview(pt) {
  previewGroup.clear();
  if (!pt || state.toolMode !== 'place') return;

  if (state.activeTab === 'plants') {
    const def = PLANTS.find(p => p.id === state.selectedPlantId);
    const ghost = buildPlantMesh(def, state.nurseryForm, state.nurseryHeight, state.season);
    ghost.position.set(pt.x, 0, pt.z);
    ghost.rotation.y = THREE.MathUtils.degToRad(state.placementRot);
    ghost.traverse(c => {
      if (c.isMesh) {
        c.material = c.material.clone();
        c.material.transparent = true;
        c.material.opacity = 0.58;
      }
    });
    previewGroup.add(ghost);
  } else if (state.activeTab === 'structures') {
    const def = STRUCTURES.find(s => s.id === state.selectedStructId);
    const ghost = buildStructureMesh(def, state.season);
    ghost.position.set(pt.x, 0, pt.z);
    ghost.rotation.y = THREE.MathUtils.degToRad(state.structRot);
    ghost.traverse(c => {
      if (c.isMesh) {
        c.material = c.material.clone();
        c.material.transparent = true;
        c.material.opacity = 0.58;
      }
    });
    previewGroup.add(ghost);
  } else if (state.activeTab === 'fences' && state.fenceStartPoint) {
    const def = FENCES.find(f => f.id === state.selectedFenceId);
    const ghost = buildFenceSegmentMesh(def, state.fenceStartPoint, pt, state.fenceHeight, state.season);
    previewGroup.add(ghost);
  }
}

canvas.addEventListener('pointermove', e => {
  const pt = getPointerGroundHit(e);
  if (isDraggingZone && pt && state.toolMode === 'zone') {
    if (!lastZoneDrop || pt.distanceTo(lastZoneDrop) > 0.75) {
      paintZoneAt(pt);
      lastZoneDrop = pt.clone();
    }
    return;
  }
  updateHoverPreview(pt);
});

canvas.addEventListener('pointerdown', e => {
  if (e.button === 2) {
    // Cancel active fence line on right click
    if (state.fenceStartPoint) {
      state.fenceStartPoint = null;
      startMarker.visible = false;
      previewGroup.clear();
    }
    return;
  }
  if (e.button !== 0) return;

  if (state.toolMode === 'select') {
    const hitObj = getPointerEntityHit(e);
    if (hitObj) {
      selectEntity(hitObj.userData.uid, hitObj.userData.label);
    } else {
      clearSelection();
    }
    return;
  }

  const pt = getPointerGroundHit(e);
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
      x: pt.x,
      z: pt.z,
      rotation: THREE.MathUtils.degToRad(state.placementRot)
    });
    rebuildAllMeshes();
  } else if (state.activeTab === 'structures') {
    const def = STRUCTURES.find(s => s.id === state.selectedStructId);
    state.placedStructures.push({
      uid: 'st_' + Date.now() + Math.random(),
      structId: def.id,
      x: pt.x,
      z: pt.z,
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
      // Continue chain from endpoint!
      state.fenceStartPoint = { x: pt.x, z: pt.z };
      startMarker.position.set(pt.x, 0.3, pt.z);
      rebuildAllMeshes();
    }
  }
});

window.addEventListener('pointerup', () => {
  isDraggingZone = false;
});

window.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    state.fenceStartPoint = null;
    startMarker.visible = false;
    previewGroup.clear();
    clearSelection();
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
    x: pt.x,
    z: pt.z,
    radius: def.radius
  });
  rebuildAllMeshes();
}

function selectEntity(uid, label) {
  state.selectedEntityUid = uid;
  const bar = document.getElementById('inspector-bar');
  bar.classList.remove('hidden');
  document.getElementById('inspector-title').textContent = `Ausgewählt: ${label}`;
}

function clearSelection() {
  state.selectedEntityUid = null;
  document.getElementById('inspector-bar').classList.add('hidden');
}

function deleteSelectedEntity() {
  if (!state.selectedEntityUid) return;
  const uid = state.selectedEntityUid;
  state.placedPlants = state.placedPlants.filter(x => x.uid !== uid);
  state.placedFences = state.placedFences.filter(x => x.uid !== uid);
  state.placedStructures = state.placedStructures.filter(x => x.uid !== uid);
  clearSelection();
  rebuildAllMeshes();
}

// --- UI INITIALIZATION ---
function setToolMode(mode, labelText) {
  state.toolMode = mode;
  state.fenceStartPoint = null;
  startMarker.visible = false;
  previewGroup.clear();

  const statusBar = document.getElementById('tool-status');
  const statusText = document.getElementById('tool-status-text');
  statusBar.classList.toggle('select-active', mode === 'select');
  statusText.textContent = labelText;
}

function renderPlantCatalog() {
  const cat = document.getElementById('filter-category').value;
  const light = document.getElementById('filter-light').value;
  const container = document.getElementById('plant-list');
  container.innerHTML = '';

  PLANTS.filter(p => {
    if (cat !== 'all' && p.category !== cat) return false;
    if (light !== 'all' && !p.light.includes(light)) return false;
    return true;
  }).forEach(p => {
    const card = document.createElement('div');
    card.className = `item-card ${p.id === state.selectedPlantId ? 'selected' : ''}`;
    card.innerHTML = `
      <div class="item-card-top">
        <span class="item-swatch" style="background:${p.foliageSummer}"></span>
        <strong>${p.name}</strong>
      </div>
      <small><em>${p.latin}</em></small>
      <small>${p.minHeight}–${p.maxHeight} m · ${p.light.join('/')}</small>
    `;
    card.onclick = () => {
      state.selectedPlantId = p.id;
      state.nurseryForm = p.nurseryForms[0].id;
      state.nurseryHeight = p.defaultHeight;
      setToolMode('place', `Modus: ${p.name} platzieren`);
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
  document.getElementById('selected-plant-desc').textContent = p.desc;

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
  tagsEl.innerHTML = p.ecoTags.map(t => `<span class="eco-tag">${t}</span>`).join('');
}

function renderFenceCatalog() {
  const container = document.getElementById('fence-list');
  container.innerHTML = '';
  FENCES.forEach(f => {
    const card = document.createElement('div');
    card.className = `item-card ${f.id === state.selectedFenceId ? 'selected' : ''}`;
    card.innerHTML = `
      <div class="item-card-top">
        <span class="item-swatch" style="background:${f.color}"></span>
        <strong>${f.name}</strong>
      </div>
      <small>${f.desc}</small>
    `;
    card.onclick = () => {
      state.selectedFenceId = f.id;
      setToolMode('place', `Modus: ${f.name} ziehen (Start/Ziel klicken)`);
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
        <span class="item-swatch" style="background:${s.color}"></span>
        <strong>${s.name}</strong>
      </div>
      <small>${s.desc}</small>
    `;
    card.onclick = () => {
      state.selectedStructId = s.id;
      setToolMode('place', `Modus: ${s.name} platzieren`);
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
        <span class="item-swatch" style="background:${z.color}"></span>
        <strong>${z.name}</strong>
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

// Event bindings
document.querySelectorAll('.season-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.season-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.season = btn.dataset.season;
    applySeasonAtmosphere();
    rebuildAllMeshes();
  });
});

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    state.activeTab = btn.dataset.tab;
    document.getElementById(`panel-${state.activeTab}`).classList.add('active');

    if (state.activeTab !== 'ecology') {
      setToolMode('place', 'Modus: Objekt platzieren (Klick in 3D-Szene)');
    }
  });
});

document.getElementById('btn-select-mode').addEventListener('click', () => {
  if (state.toolMode === 'select') {
    setToolMode('place', 'Modus: Objekt platzieren (Klick in 3D-Szene)');
  } else {
    setToolMode('select', 'Auswahlmodus: Objekt anklicken zum Drehen/Löschen');
  }
});

document.getElementById('filter-category').addEventListener('change', renderPlantCatalog);
document.getElementById('filter-light').addEventListener('change', renderPlantCatalog);

document.getElementById('nursery-form').addEventListener('change', e => {
  state.nurseryForm = e.target.value;
});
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

// Export / Import / Clear / Demo Garden
document.getElementById('btn-export').addEventListener('click', () => {
  const payload = {
    version: '1.0',
    plot: { width: PLOT_W, depth: PLOT_D },
    placedPlants: state.placedPlants,
    placedFences: state.placedFences,
    placedStructures: state.placedStructures,
    placedZones: state.placedZones
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'mein-naturgarten.json';
  a.click();
});

document.getElementById('input-import').addEventListener('change', e => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      state.placedPlants = data.placedPlants || [];
      state.placedFences = data.placedFences || [];
      state.placedStructures = data.placedStructures || [];
      state.placedZones = data.placedZones || [];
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
  state.placedZones = [
    { uid: 'z1', zoneId: 'wildwiese', x: 1.5, z: 1.2, radius: 3.2 },
    { uid: 'z2', zoneId: 'naturteich', x: 4.2, z: -1.8, radius: 2.1 },
    { uid: 'z3', zoneId: 'kiesbeet', x: -1.8, z: 3.4, radius: 2.0 },
    { uid: 'z4', zoneId: 'mulchpfad', x: -2.2, z: -0.5, radius: 1.3 }
  ];

  state.placedStructures = [
    { uid: 's1', structId: 'gartenhaus', x: -5.8, z: -4.2, rotation: 0 },
    { uid: 's2', structId: 'haengematte', x: -1.2, z: -3.8, rotation: 0.35 },
    { uid: 's3', structId: 'wildbienenhotel', x: -3.2, z: 3.8, rotation: 0.4 },
    { uid: 's4', structId: 'totholzpyramide', x: 6.5, z: 4.5, rotation: 0.8 }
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
    { uid: 'p5', plantId: 'taxus_baccata', nurseryForm: 'solitaer', height: 2.6, x: -7.2, z: -1.4, rotation: 0.2 },
    { uid: 'p6', plantId: 'cornus_mas', nurseryForm: 'strauch', height: 2.2, x: -7.0, z: 2.2, rotation: 1.4 },
    { uid: 'p7', plantId: 'dipsacus_fullonum', nurseryForm: 'horst', height: 1.7, x: 2.6, z: 2.4, rotation: 0.4 },
    { uid: 'p8', plantId: 'echium_vulgare', nurseryForm: 'horst', height: 1.0, x: -1.6, z: 3.5, rotation: 0.8 },
    { uid: 'p9', plantId: 'salvia_pratensis', nurseryForm: 'horst', height: 0.8, x: -0.6, z: 3.1, rotation: 1.2 },
    { uid: 'p10', plantId: 'lythrum_salicaria', nurseryForm: 'horst', height: 1.3, x: 3.2, z: -0.6, rotation: 0.6 },
    { uid: 'p11', plantId: 'urtica_dioica', nurseryForm: 'horst', height: 1.2, x: 7.2, z: 3.4, rotation: 0.1 },
    { uid: 'p12', plantId: 'centaurea_jacea', nurseryForm: 'horst', height: 0.85, x: 1.2, z: 0.8, rotation: 1.9 }
  ];

  rebuildAllMeshes();
}

document.getElementById('btn-preset').addEventListener('click', loadDemoGarden);

// Resize & Render Loop
function onResize() {
  const wrap = canvas.parentElement;
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener('resize', onResize);

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();

  // Animate fauna organically
  activeFaunaAgents.forEach(agent => {
    const a = t * agent.speed + agent.phase;
    if (agent.type === 'hedgehog') {
      agent.mesh.position.x = agent.anchor.x + Math.cos(a * 0.6) * agent.radius;
      agent.mesh.position.z = agent.anchor.z + Math.sin(a * 0.6) * agent.radius;
      agent.mesh.rotation.y = Math.atan2(Math.cos(a * 0.6), -Math.sin(a * 0.6));
    } else {
      agent.mesh.position.x = agent.anchor.x + Math.cos(a) * agent.radius;
      agent.mesh.position.z = agent.anchor.z + Math.sin(a * 1.3) * (agent.radius * 0.75);
      agent.mesh.position.y = Math.max(0.45, agent.anchor.y + 0.35 + Math.sin(a * 3.1) * 0.18);
      agent.mesh.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a * 1.3) * 1.3);

      const flap = Math.sin(t * (agent.type === 'bee' ? 36 : 16) + agent.phase) * 0.65;
      const wL = agent.mesh.getObjectByName('wingL');
      const wR = agent.mesh.getObjectByName('wingR');
      if (wL && wR) {
        wL.rotation.z = flap;
        wR.rotation.z = -flap;
      }
    }
  });

  controls.update();
  renderer.render(scene, camera);

  // Update 2D Minimap with live camera position & field-of-view cone
  minimap.render({
    season: state.season,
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
      return { ...p, foliageColor: d ? d.foliageSummer : '#4d7a38' };
    }),
    animals: activeFaunaAgents.map(a => ({ x: a.mesh.position.x, z: a.mesh.position.z })),
    camera,
    target: controls.target,
    selectedId: state.selectedEntityUid
  });
}

// Boot
onResize();
updateNurseryConfigurator();
renderPlantCatalog();
renderFenceCatalog();
renderStructureAndZoneCatalog();
loadDemoGarden();
animate();
