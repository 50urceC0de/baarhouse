import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// --- Scene, Camera, Renderer ---
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.FogExp2(0x87ceeb, 0.0042);

const camera = new THREE.PerspectiveCamera(
  48,
  window.innerWidth / window.innerHeight,
  0.5,
  600
);
camera.position.set(-48, 42, 58);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

const pmremGenerator = new THREE.PMREMGenerator(renderer);
scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI / 2.05;
controls.minDistance = 1.2;
controls.maxDistance = 160;
controls.target.set(0, 2, 0);

// --- Lighting ---
const ambientLight = new THREE.AmbientLight(0xffffff, 0.75);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0xfff5e4, 1.5);
sunLight.position.set(45, 65, 35);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 180;
const d = 75;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
scene.add(sunLight);

const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x334155, 0.45);
scene.add(hemiLight);

// --- Procedural Canvas Textures (High-Detail) ---
function createBuildingTextures() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle concrete panel lines
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.18)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const ec = document.createElement('canvas');
  ec.width = 256;
  ec.height = 512;
  const ectx = ec.getContext('2d');
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 512);

  for (let y = 10; y < 502; y += 32) {
    for (let x = 12; x < 244; x += 36) {
      const grad = ctx.createLinearGradient(x, y, x, y + 20);
      grad.addColorStop(0, '#1e293b');
      grad.addColorStop(1, '#334155');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, 24, 20);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, 24, 20);

      if (Math.random() > 0.35) {
        ectx.fillStyle = Math.random() > 0.2 ? '#fde047' : '#38bdf8';
        ectx.fillRect(x + 2, y + 2, 20, 16);
      }
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping;
  return { map, emissiveMap };
}

function createRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 256, 512);

  // Asphalt grain noise
  for (let i = 0; i < 3500; i++) {
    const v = 25 + Math.floor(Math.random() * 25);
    ctx.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
  }

  // Curbs & yellow edge lines
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 0, 10, 512);
  ctx.fillRect(246, 0, 10, 512);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(16, 0, 4, 512);
  ctx.fillRect(236, 0, 4, 512);

  // Dashed white center line
  ctx.fillStyle = '#f8fafc';
  for (let y = 20; y < 512; y += 64) {
    ctx.fillRect(124, y, 8, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  return tex;
}

function createWaterNormalTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgb(128, 128, 255)';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    const r = 4 + Math.random() * 10;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(160, 160, 255, 0.45)');
    grad.addColorStop(1, 'rgba(128, 128, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

const buildingTextures = createBuildingTextures();
const roadTexture = createRoadTexture();
const waterNormalTex = createWaterNormalTexture();

function createGroundTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.18, 0.18);
  return tex;
}
const groundTexture = createGroundTexture();
const maxAniso = renderer.capabilities.getMaxAnisotropy();
buildingTextures.map.anisotropy = maxAniso;
roadTexture.anisotropy = maxAniso;
groundTexture.anisotropy = maxAniso;

// --- Ocean (Pattaya Bay) ---
const oceanGeo = new THREE.PlaneGeometry(1200, 1200, 64, 64);
oceanGeo.rotateX(-Math.PI / 2);
const oceanMat = new THREE.MeshStandardMaterial({
  color: 0x0891b2,
  roughness: 0.12,
  metalness: 0.35,
  normalMap: waterNormalTex,
  normalScale: new THREE.Vector2(0.45, 0.45)
});
const ocean = new THREE.Mesh(oceanGeo, oceanMat);
ocean.position.y = -0.35;
ocean.receiveShadow = true;
scene.add(ocean);

const oceanBaseY = [];
const posAttr = oceanGeo.attributes.position;
for (let i = 0; i < posAttr.count; i++) {
  oceanBaseY.push(posAttr.getY(i));
}

// --- Landmass & Coastline ---
// East side is land, West side (-X) is Pattaya Bay
const landGroup = new THREE.Group();
scene.add(landGroup);

const landShape = new THREE.Shape();
landShape.moveTo(-12, -90);
landShape.bezierCurveTo(-18, -50, -22, -10, -14, 25); // Pattaya Bay curve
landShape.bezierCurveTo(-10, 42, -26, 52, -24, 68);  // Pratumnak headland
landShape.lineTo(-14, 90);                           // Jomtien coast
landShape.lineTo(28, 90);
landShape.lineTo(28, -72);
landShape.closePath();

const landGeo = new THREE.ExtrudeGeometry(landShape, {
  depth: 1.4,
  bevelEnabled: true,
  bevelThickness: 0.3,
  bevelSize: 0.4,
  bevelSegments: 2
});
landGeo.rotateX(Math.PI / 2);
const landMat = new THREE.MeshStandardMaterial({
  color: 0xe2e8f0,
  map: groundTexture,
  roughness: 0.9
});
const landMesh = new THREE.Mesh(landGeo, landMat);
landMesh.position.y = 1.1;
landMesh.receiveShadow = true;
landGroup.add(landMesh);

// Sandy Beach Strip along the bay
const beachShape = new THREE.Shape();
beachShape.moveTo(-13.5, -88);
beachShape.bezierCurveTo(-19.5, -50, -23.5, -10, -15.5, 25);
beachShape.lineTo(-12.5, 25);
beachShape.bezierCurveTo(-20.5, -10, -16.5, -50, -10.5, -88);
beachShape.closePath();

const beachGeo = new THREE.ExtrudeGeometry(beachShape, { depth: 0.5, bevelEnabled: false });
beachGeo.rotateX(Math.PI / 2);
const beachMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.9 });
const beachMesh = new THREE.Mesh(beachGeo, beachMat);
beachMesh.position.y = 1.15;
beachMesh.receiveShadow = true;
landGroup.add(beachMesh);

// Pratumnak Hill (Green elevated hill)
const hillGeo = new THREE.ConeGeometry(14, 7.5, 16);
function createFoliageTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#14532d';
  ctx.fillRect(0, 0, 256, 256);
  const greens = ['#166534', '#15803d', '#16a34a', '#0f3d21'];
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = greens[i % greens.length];
    ctx.beginPath();
    ctx.arc(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 4);
  tex.anisotropy = maxAniso;
  return tex;
}

const hillMat = new THREE.MeshStandardMaterial({
  map: createFoliageTexture(),
  roughness: 0.92
});
const hill = new THREE.Mesh(hillGeo, hillMat);
hill.position.set(-14, 4.2, 42);
hill.scale.set(1.1, 1, 1.4);
hill.castShadow = true;
hill.receiveShadow = true;
scene.add(hill);

// --- Roads & Sidewalks ---
const roadMat = new THREE.MeshStandardMaterial({ map: roadTexture, roughness: 0.85 });
const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
function addRoad(x, z, w, l, rotY = 0, isCrossStreet = false) {
  const sw = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, 0.08, l + 0.9), sidewalkMat);
  sw.position.set(x, 1.41, z);
  sw.rotation.y = rotY;
  sw.receiveShadow = true;
  scene.add(sw);

  const geo = new THREE.BoxGeometry(w, 0.1, l);
  const mesh = new THREE.Mesh(geo, roadMat);
  mesh.position.set(x, isCrossStreet ? 1.455 : 1.465, z);
  mesh.rotation.y = rotY;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// Walking Street (South Pattaya pedestrian road)
addRoad(-12, 22, 1.3, 18, 0.05);
// Third Road (North-South)
addRoad(10, -12, 1.4, 78, 0);
// Jomtien Beach Road
addRoad(-15, 68, 1.4, 34, -0.05);
// East-West Sois across the city
for (let z = -54; z <= 20; z += 11) {
  addRoad(6, z, 36, 1.1, 0, true);
}

// Beach Road (North-South)
addRoad(-12, -12, 1.4, 72, 0.04);
// Second Road
addRoad(-3, -10, 1.4, 74, 0.02);
// Sukhumvit Road (East highway)
addRoad(24, 0, 2.2, 140, 0);
// Pattaya Klang (Central Pattaya Rd)
addRoad(6, -12, 38, 1.5, 0);
// Pattaya Nuea (North Pattaya Rd)
addRoad(6, -34, 38, 1.4, 0);
// Pattaya Tai (South Pattaya Rd)
addRoad(5, 14, 38, 1.4, 0);

// --- City Buildings (Textured with Day/Night Windows) ---
const buildingColors = [0xe2e8f0, 0xcbd5e1, 0x94a3b8, 0xfef3c7, 0xe0f2fe, 0xf1f5f9];
const buildingMats = [];

function createBuilding(x, z, w, d, h, colorHex) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex || buildingColors[Math.floor(Math.random() * buildingColors.length)],
    map: buildingTextures.map,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: buildingTextures.emissiveMap,
    emissiveIntensity: 0,
    roughness: 0.55,
    metalness: 0.15
  });
  buildingMats.push(mat);
  const b = new THREE.Mesh(geo, mat);
  b.position.set(x, 1.15 + h / 2, z);
  b.castShadow = true;
  b.receiveShadow = true;
  scene.add(b);
  return b;
}

// Deterministic pseudo-random for clean city layout
let seed = 42;
function rand() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

for (let gx = -8; gx <= 18; gx += 4.2) {
  for (let gz = -46; gz <= 20; gz += 4.5) {
    if (rand() < 0.22) continue;
    // Skip road corridors
    if (Math.abs(gz + 12) < 2.2 || Math.abs(gz + 34) < 2.2 || Math.abs(gz - 14) < 2.2) continue;
    if (Math.abs(gx + 3) < 2.0) continue;

    const w = 1.6 + rand() * 1.8;
    const d = 1.6 + rand() * 1.8;
    const nearBeach = gx < -2;
    const h = nearBeach ? 3 + rand() * 10 : 1.8 + rand() * 5.5;
    createBuilding(gx + (rand() - 0.5) * 1.2, gz + (rand() - 0.5) * 1.2, w, d, h);
  }
}

// --- Boats in Pattaya Bay ---
const boats = [];
function createBoat(x, z) {
  const group = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.45, 2.6),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
  );
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.4, 1.0),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 })
  );
  cabin.position.y = 0.4;
  group.add(hull, cabin);
  group.position.set(x, -0.05, z);
  group.rotation.y = rand() * Math.PI;
  scene.add(group);
  boats.push({ mesh: group, baseZ: z, offset: rand() * Math.PI * 2 });
}

createBoat(-26, -18);
createBoat(-30, 5);
createBoat(-24, 24);
createBoat(-34, -35);

// --- Landmarks ---
const landmarksData = [
  {
    id: 'walking-street',
    name: 'Walking Street',
    category: 'Nightlife & Entertainment',
    color: 0xf43f5e,
    pos: [-12, 2.5, 22],
    viewPos: [-28, 16, 32],
    desc: 'Pattaya’s world-famous pedestrian nightlife street, stretching from South Pattaya to Bali Hai Pier with neon lights and live music.',
    meta: 'South Pattaya • Pedestrian Zone after 7 PM'
  },
  {
    id: 'central-pattaya',
    name: 'Central Pattaya',
    category: 'Shopping & Dining',
    color: 0x38bdf8,
    pos: [-9, 6.5, -10],
    viewPos: [-28, 22, -4],
    desc: 'Iconic beachfront shopping mall between Beach Road and Second Road, featuring ocean-view dining and entertainment.',
    meta: 'Beach Road • Central Pattaya'
  },
  {
    id: 'pattaya-sign',
    name: 'Pattaya City Sign',
    category: 'Viewpoint & Landmark',
    color: 0xfbbf24,
    pos: [-14, 8.8, 39],
    viewPos: [-32, 20, 52],
    desc: 'The famous Hollywood-style "PATTAYA CITY" sign perched on Pratumnak Hill, offering panoramic views of Pattaya Bay.',
    meta: 'Pratumnak Hill • Best at Sunset'
  },
  {
    id: 'bali-hai',
    name: 'Bali Hai Pier',
    category: 'Marina & Ferries',
    color: 0x2dd4bf,
    pos: [-18, 2.2, 29],
    viewPos: [-34, 15, 38],
    desc: 'Main departure point for ferries and speedboats to Koh Larn (Coral Island) and Pattaya Bay yacht cruises.',
    meta: 'South Pattaya • Gateway to Koh Larn'
  },
  {
    id: 'terminal-21',
    name: 'Terminal 21 Pattaya',
    category: 'Shopping & Landmark',
    color: 0xa855f7,
    pos: [-6, 6.0, -34],
    viewPos: [-26, 22, -26],
    desc: 'Airport-themed shopping mall in North Pattaya, famous for its outdoor full-scale airplane display and Eiffel Tower.',
    meta: 'North Pattaya • Dolphin Roundabout'
  },
  {
    id: 'sanctuary-truth',
    name: 'Sanctuary of Truth',
    category: 'Cultural Heritage',
    color: 0xf97316,
    pos: [-15, 7.5, -62],
    viewPos: [-36, 22, -54],
    desc: 'Awe-inspiring 105-meter-tall all-wood temple and museum on the Rachvate Cape, showcasing traditional Thai craftsmanship.',
    meta: 'Naklua • North Pattaya'
  },
  {
    id: 'jomtien-beach',
    name: 'Jomtien Beach',
    category: 'Beach & Resort',
    color: 0x22c55e,
    pos: [-16, 2.5, 68],
    viewPos: [-38, 20, 74],
    desc: 'A relaxed, 6-kilometer-long sandy coastline south of Pratumnak Hill, popular for water sports and beachfront cafes.',
    meta: 'South of Pratumnak • 6 km Coastline'
  }
];

// Special 3D models for key landmarks
// 1. Bali Hai Pier Jetty & Blue Wave Plaza
const pier = new THREE.Mesh(
  new THREE.BoxGeometry(10, 0.4, 2.2),
  new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 })
);
pier.position.set(-20, 0.6, 29);
scene.add(pier);

const plazaCanvas = document.createElement('canvas');
plazaCanvas.width = 256;
plazaCanvas.height = 256;
const pctx = plazaCanvas.getContext('2d');
pctx.fillStyle = '#0284c7';
pctx.fillRect(0, 0, 256, 256);
pctx.strokeStyle = '#38bdf8';
pctx.lineWidth = 14;
for (let r = 30; r < 220; r += 36) {
  pctx.beginPath();
  pctx.arc(128, 128, r, 0, Math.PI * 2);
  pctx.stroke();
}
const plazaTex = new THREE.CanvasTexture(plazaCanvas);
const plazaMesh = new THREE.Mesh(
  new THREE.CircleGeometry(4.2, 24),
  new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.6 })
);
plazaMesh.rotation.x = -Math.PI / 2;
plazaMesh.position.set(-16.5, 1.43, 29);
scene.add(plazaMesh);

// "PATTAYA CITY" Sign on Pratumnak Hill
const signCanvas = document.createElement('canvas');
signCanvas.width = 512;
signCanvas.height = 128;
const sctx = signCanvas.getContext('2d');
sctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
sctx.fillRect(0, 16, 512, 96);
sctx.font = 'bold 60px sans-serif';
sctx.textAlign = 'center';
sctx.textBaseline = 'middle';
sctx.fillStyle = '#ffffff';
sctx.shadowColor = '#f43f5e';
sctx.shadowBlur = 12;
sctx.fillText('PATTAYA CITY', 256, 66);
const signTex = new THREE.CanvasTexture(signCanvas);
const signMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(10, 2.5),
  new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide })
);
signMesh.position.set(-16.5, 6.2, 34);
signMesh.rotation.y = -0.35;
scene.add(signMesh);

// 2. Sanctuary of Truth stylized spire
const templeBase = new THREE.Mesh(
  new THREE.ConeGeometry(3.2, 7.5, 4),
  new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.8, flatShading: true })
);
templeBase.position.set(-15, 4.8, -62);
templeBase.castShadow = true;
scene.add(templeBase);

// 3. Central Pattaya Mall block
createBuilding(-9, -10, 5.5, 7.5, 6.2, 0x38bdf8);

// 4. Terminal 21 block + Airplane
createBuilding(-6, -34, 5.0, 5.5, 5.5, 0xc084fc);
const planeGroup = new THREE.Group();
const fuselage = new THREE.Mesh(
  new THREE.CylinderGeometry(0.35, 0.35, 3.2, 8),
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
);
fuselage.rotation.z = Math.PI / 2;
const wings = new THREE.Mesh(
  new THREE.BoxGeometry(0.8, 0.08, 3.4),
  new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4 })
);
planeGroup.add(fuselage, wings);
planeGroup.position.set(-9.5, 2.2, -34);
planeGroup.rotation.y = 0.4;
scene.add(planeGroup);

// 7. Moving Cars on Beach Rd & Second Rd
const cars = [];
const carColors = [0xef4444, 0x3b82f6, 0xfacc15, 0x22c55e, 0xf8fafc];
const wheelGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.12, 12);
wheelGeo.rotateZ(Math.PI / 2);
const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 });
const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.8 });
const headlightMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfef08a, emissiveIntensity: 0.8 });
const taillightMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.8 });

for (let i = 0; i < 8; i++) {
  const car = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.28, 1.45),
    new THREE.MeshStandardMaterial({ color: carColors[i % carColors.length], roughness: 0.25, metalness: 0.45 })
  );
  body.position.y = 0.22;
  body.castShadow = true;

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.78), glassMat);
  cabin.position.set(0, 0.45, -0.05);
  cabin.castShadow = true;

  const fl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.05), headlightMat);
  fl.position.set(-0.22, 0.22, 0.73);
  const fr = fl.clone();
  fr.position.x = 0.22;

  const rl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.05), taillightMat);
  rl.position.set(-0.22, 0.22, -0.73);
  const rr = rl.clone();
  rr.position.x = 0.22;

  car.add(body, cabin, fl, fr, rl, rr);

  [[-0.34, 0.14, 0.42], [0.34, 0.14, 0.42], [-0.34, 0.14, -0.42], [0.34, 0.14, -0.42]].forEach((wp) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(...wp);
    car.add(w);
  });

  const onBeachRd = i % 2 === 0;
  const x = onBeachRd ? -12 : -3;
  const z = -42 + i * 10;
  car.position.set(x, 1.5, z);
  if (!onBeachRd) car.rotation.y = Math.PI;
  scene.add(car);
  cars.push({ mesh: car, dir: onBeachRd ? 1 : -1, speed: 4 + (i % 3) });
}

// 5. Walking Street Neon Arch
const archGroup = new THREE.Group();
const archMat = new THREE.MeshStandardMaterial({
  color: 0xf43f5e,
  emissive: 0xf43f5e,
  emissiveIntensity: 0.9
});
const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.6, 0.4), archMat);
leftPillar.position.set(-1.8, 1.8, 0);
const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.6, 0.4), archMat);
rightPillar.position.set(1.8, 1.8, 0);
const topBar = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.7, 0.5), archMat);
topBar.position.set(0, 3.5, 0);
archGroup.add(leftPillar, rightPillar, topBar);
archGroup.position.set(-12, 1.15, 19);
scene.add(archGroup);

// 6. Palm Trees along Beach Road & Jomtien (InstancedMesh)
const palmPositions = [];
for (let z = -48; z <= 20; z += 6) {
  palmPositions.push([-14.2, 1.15, z]);
}
for (let z = 54; z <= 84; z += 6) {
  palmPositions.push([-15.5, 1.15, z]);
}
const trunkGeo = new THREE.CylinderGeometry(0.12, 0.18, 2.4, 6);
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.9 });
const crownGeo = new THREE.ConeGeometry(1.1, 1.0, 6);
const crownMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8, flatShading: true });

const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palmPositions.length);
const crowns = new THREE.InstancedMesh(crownGeo, crownMat, palmPositions.length);
const dummy = new THREE.Object3D();
palmPositions.forEach((p, i) => {
  dummy.position.set(p[0], p[1] + 1.2, p[2]);
  dummy.updateMatrix();
  trunks.setMatrixAt(i, dummy.matrix);
  dummy.position.set(p[0], p[1] + 2.6, p[2]);
  dummy.updateMatrix();
  crowns.setMatrixAt(i, dummy.matrix);
});
trunks.castShadow = true;
crowns.castShadow = true;
scene.add(trunks, crowns);

// Landmark list (no big 3D pins)
const landmarkListEl = document.getElementById('landmark-list');

landmarksData.forEach((lm) => {
  // Sidebar list item
  const li = document.createElement('li');
  li.className = 'landmark-item';
  li.innerHTML = `<span class="landmark-dot" style="background:#${lm.color.toString(16).padStart(6, '0')}"></span><span>${lm.name}</span>`;
  li.addEventListener('click', () => focusLandmark(lm));
  landmarkListEl.appendChild(li);
});

// --- UI & Camera Focus ---
const infoCard = document.getElementById('info-card');
const infoCategory = document.getElementById('info-category');
const infoTitle = document.getElementById('info-title');
const infoDesc = document.getElementById('info-desc');
const infoMeta = document.getElementById('info-meta');
const closeInfoBtn = document.getElementById('close-info');

let targetCamPos = null;
let targetLookAt = null;

function focusLandmark(lm) {
  infoCategory.textContent = lm.category;
  infoTitle.textContent = lm.name;
  infoDesc.textContent = lm.desc;
  infoMeta.textContent = lm.meta;
  infoCard.classList.remove('hidden');

  targetCamPos = new THREE.Vector3(...lm.viewPos);
  targetLookAt = new THREE.Vector3(...lm.pos);
}

closeInfoBtn.addEventListener('click', () => {
  infoCard.classList.add('hidden');
});

// Camera Presets
const presets = {
  overview: { pos: [-48, 42, 58], target: [0, 2, 0] },
  beach: { pos: [-34, 18, -10], target: [-8, 3, -10] },
  hill: { pos: [-34, 22, 56], target: [-14, 5, 40] },
  walking: { pos: [-28, 14, 30], target: [-12, 2, 22] }
};

document.querySelectorAll('#view-buttons .pill-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#view-buttons .pill-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const p = presets[btn.dataset.view];
    if (p) {
      targetCamPos = new THREE.Vector3(...p.pos);
      targetLookAt = new THREE.Vector3(...p.target);
    }
  });
});

// Time of Day Presets
const timePresets = {
  day: { bg: 0x87ceeb, sunColor: 0xfff5e4, sunInt: 1.5, ambInt: 0.75, sunPos: [45, 65, 35] },
  sunset: { bg: 0xfb923c, sunColor: 0xf97316, sunInt: 1.4, ambInt: 0.55, sunPos: [-55, 18, 25] },
  night: { bg: 0x0f172a, sunColor: 0x60a5fa, sunInt: 0.45, ambInt: 0.35, sunPos: [-30, 50, -20] }
};

document.querySelectorAll('#time-buttons .pill-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#time-buttons .pill-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const t = timePresets[btn.dataset.time];
    if (t) {
      scene.background.setHex(t.bg);
      scene.fog.color.setHex(t.bg);
      sunLight.color.setHex(t.sunColor);
      sunLight.intensity = t.sunInt;
      ambientLight.intensity = t.ambInt;
      sunLight.position.set(...t.sunPos);
      const isNight = btn.dataset.time === 'night';
      buildingMats.forEach((m) => {
        m.emissiveIntensity = isNight ? 0.85 : 0;
      });
    }
  });
});

// Resize handler
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Player Character ---
const player = new THREE.Group();
const skinMat = new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.6 });
const shirtMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
const capMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });

const torso = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.4), shirtMat);
torso.position.y = 1.15;
torso.castShadow = true;

const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), skinMat);
head.position.y = 1.85;
head.castShadow = true;

const cap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.54), capMat);
cap.position.set(0, 2.12, 0.04);

const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.7, 0.26), pantsMat);
leftLeg.position.set(-0.16, 0.35, 0);
leftLeg.castShadow = true;

const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.7, 0.26), pantsMat);
rightLeg.position.set(0.16, 0.35, 0);
rightLeg.castShadow = true;

const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.7, 0.22), skinMat);
leftArm.position.set(-0.46, 1.15, 0);
leftArm.castShadow = true;

const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.7, 0.22), skinMat);
rightArm.position.set(0.46, 1.15, 0);
rightArm.castShadow = true;

const ring = new THREE.Mesh(
  new THREE.RingGeometry(0.7, 0.95, 24),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
);
ring.rotation.x = -Math.PI / 2;
ring.position.y = 0.05;

player.add(torso, head, cap, leftLeg, rightLeg, leftArm, rightArm, ring);
player.scale.set(0.28, 0.28, 0.28);
player.position.set(-13, 1.52, 15);
scene.add(player);

// Keyboard & Walk Mode State
const keys = {};
let walkMode = false;
let playerVelY = 0;
const walkModeBtn = document.getElementById('walk-mode-btn');

walkModeBtn.addEventListener('click', () => {
  walkMode = !walkMode;
  walkModeBtn.classList.toggle('active', walkMode);
  if (walkMode) {
    targetCamPos = new THREE.Vector3(player.position.x - 1.8, player.position.y + 1.0, player.position.z + 1.8);
    targetLookAt = player.position.clone().add(new THREE.Vector3(0, 0.4, 0));
  }
});

window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

// --- Animation Loop ---
const clock = new THREE.Clock();
const moveDir = new THREE.Vector3();
const camForward = new THREE.Vector3();
const camRight = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // Player Movement (WASD / Arrow Keys)
  const forwardInput = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
  const sideInput = (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) - (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0);

  if (forwardInput !== 0 || sideInput !== 0) {
    targetCamPos = null;
    targetLookAt = null;
    camera.getWorldDirection(camForward);
    camForward.y = 0;
    camForward.normalize();
    camRight.crossVectors(camForward, camera.up).normalize();

    moveDir.set(0, 0, 0);
    moveDir.addScaledVector(camForward, forwardInput);
    moveDir.addScaledVector(camRight, sideInput);
    moveDir.normalize();

    const speed = (keys['ShiftLeft'] || keys['ShiftRight']) ? 6.0 : 3.2;
    const step = moveDir.clone().multiplyScalar(speed * dt);
    player.position.add(step);
    player.position.x = THREE.MathUtils.clamp(player.position.x, -22, 27);
    player.position.z = THREE.MathUtils.clamp(player.position.z, -70, 85);

    if (walkMode) {
      const backX = -Math.sin(player.rotation.y);
      const backZ = -Math.cos(player.rotation.y);
      const desiredCam = new THREE.Vector3(
        player.position.x + backX * 1.8,
        player.position.y + 1.0,
        player.position.z + backZ * 1.8
      );
      camera.position.lerp(desiredCam, 0.08);
      controls.target.lerp(new THREE.Vector3(player.position.x, player.position.y + 0.4, player.position.z), 0.15);
    }

    // Face movement direction
    const targetAngle = Math.atan2(moveDir.x, moveDir.z);
    player.rotation.y = targetAngle;

    // Walking limb swing
    const swing = Math.sin(t * 12) * 0.55;
    leftLeg.rotation.x = swing;
    rightLeg.rotation.x = -swing;
    leftArm.rotation.x = -swing * 0.8;
    rightArm.rotation.x = swing * 0.8;
  } else {
    leftLeg.rotation.x *= 0.85;
    rightLeg.rotation.x *= 0.85;
    leftArm.rotation.x *= 0.85;
    rightArm.rotation.x *= 0.85;
  }

  // Player Jump (Space)
  if (keys['Space'] && player.position.y <= 1.53) {
    playerVelY = 4.5;
  }
  playerVelY -= 14 * dt;
  player.position.y += playerVelY * dt;
  if (player.position.y < 1.52) {
    player.position.y = 1.52;
    playerVelY = 0;
  }

  // Moving Cars
  cars.forEach((c) => {
    c.mesh.position.z += c.dir * c.speed * dt;
    if (c.mesh.position.z > 24) c.mesh.position.z = -46;
    if (c.mesh.position.z < -46) c.mesh.position.z = 24;
  });

  // Gentle ocean waves & water normal scroll
  waterNormalTex.offset.x = t * 0.03;
  waterNormalTex.offset.y = t * 0.02;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, oceanBaseY[i] + Math.sin(x * 0.12 + t * 1.4) * 0.18 + Math.cos(z * 0.1 + t * 1.1) * 0.15);
  }
  posAttr.needsUpdate = true;

  // Bobbing boats
  boats.forEach((b) => {
    b.mesh.position.y = -0.05 + Math.sin(t * 1.8 + b.offset) * 0.1;
    b.mesh.rotation.z = Math.sin(t * 1.5 + b.offset) * 0.04;
  });

  // Smooth camera transition
  if (targetCamPos && targetLookAt) {
    camera.position.lerp(targetCamPos, 0.07);
    controls.target.lerp(targetLookAt, 0.07);
    if (camera.position.distanceTo(targetCamPos) < 0.25) {
      targetCamPos = null;
      targetLookAt = null;
    }
  }

  controls.update();
  renderer.render(scene, camera);
}

animate();
