import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// --- Scene, Camera, Renderer ---
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fc7e8);
scene.fog = new THREE.Fog(0xbcd6ea, 90, 340);

// Gradient sky dome with a real sun disc, crescent moon and stars.
// Sun/moon directions and amounts are driven by the time-of-day system below.
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {
    topColor: { value: new THREE.Color(0x3d7dc4) },
    horizonColor: { value: new THREE.Color(0xd9e9f2) },
    sunDir: { value: new THREE.Vector3(0.3, 0.76, 0.42).normalize() },
    sunColor: { value: new THREE.Color(0xfff2d8) },
    sunAmount: { value: 1.0 },
    moonDir: { value: new THREE.Vector3(-0.3, -0.76, -0.42).normalize() },
    moonAmount: { value: 0.0 },
    starAmount: { value: 0.0 },
    duskAmount: { value: 0.0 },
    timeSec: { value: 0.0 }
  },
  vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `varying vec3 vDir;
    uniform vec3 topColor; uniform vec3 horizonColor;
    uniform vec3 sunDir; uniform vec3 sunColor; uniform float sunAmount;
    uniform vec3 moonDir; uniform float moonAmount;
    uniform float starAmount; uniform float duskAmount; uniform float timeSec;
    float hash13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    void main(){
      vec3 dir = normalize(vDir);
      float h = clamp(dir.y, 0.0, 1.0);
      vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
      // Warm band around the sun azimuth at dawn/dusk.
      float sunAz = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(sunDir.x, 0.0, sunDir.z))), 0.0);
      col += vec3(1.0, 0.45, 0.16) * pow(sunAz, 3.0) * (1.0 - h) * duskAmount * 0.45;
      // Stars fade in with darkness, only above the horizon glow.
      if (starAmount > 0.001 && dir.y > 0.02) {
        vec3 cell = floor(dir * 160.0);
        float star = step(0.9975, hash13(cell));
        float twinkle = 0.75 + 0.25 * sin(timeSec * 2.0 + hash13(cell + 7.0) * 40.0);
        col += vec3(0.9, 0.95, 1.0) * star * twinkle * starAmount * smoothstep(0.02, 0.25, dir.y);
      }
      // Moon: pale disc opposite the sun, with a phase shadow and faint maria.
      float m = dot(dir, moonDir);
      float moonDisc = smoothstep(0.99895, 0.99935, m);
      if (moonDisc > 0.0 && moonAmount > 0.001) {
        vec3 tangent = normalize(cross(moonDir, vec3(0.0, 1.0, 0.0)));
        vec3 shadowDir = normalize(moonDir + tangent * 0.030 + vec3(0.0, 0.010, 0.0));
        float phaseShadow = smoothstep(0.99895, 0.99935, dot(dir, shadowDir));
        float maria = 0.88 + 0.12 * sin(dir.x * 160.0) * sin(dir.y * 130.0 + 1.7) * sin(dir.z * 150.0);
        vec3 moonCol = vec3(0.92, 0.95, 1.0) * maria * (1.0 - phaseShadow * 0.85);
        col = mix(col, moonCol, moonDisc * moonAmount);
        col += vec3(0.55, 0.65, 0.9) * pow(max(m, 0.0), 220.0) * 0.22 * moonAmount;
      }
      // Sun: bright disc plus halo; both vanish below the horizon.
      float s = max(dot(dir, sunDir), 0.0);
      float sunDisc = smoothstep(0.99935, 0.99965, s);
      col += sunColor * (sunDisc * 1.6 + pow(s, 350.0) * 0.9 + pow(s, 18.0) * 0.20) * sunAmount;
      // Darken below the horizon so the dome edge never glows.
      col *= mix(0.55, 1.0, smoothstep(-0.12, 0.02, dir.y));
      gl_FragColor = vec4(col, 1.0);
    }`
});
scene.add(new THREE.Mesh(new THREE.SphereGeometry(480, 24, 16), skyMat));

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
renderer.toneMappingExposure = 0.88;
container.appendChild(renderer.domElement);

const pmremGenerator = new THREE.PMREMGenerator(renderer);
scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.22;

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI / 2.05;
controls.minDistance = 1.2;
controls.maxDistance = 160;
controls.target.set(0, 2, 0);

// --- Lighting ---
const ambientLight = new THREE.AmbientLight(0xdfeaf5, 0.38);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0xfff1dc, 2.6);
sunLight.position.set(45, 65, 35);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(4096, 4096);
sunLight.shadow.bias = -0.0004;
sunLight.shadow.normalBias = 0.03;
sunLight.shadow.radius = 2;
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 180;
const d = 75;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
scene.add(sunLight);

const hemiLight = new THREE.HemisphereLight(0xbdd9f2, 0x8a7f6a, 0.55);
scene.add(hemiLight);

// Moonlight takes over at night, from the moon's position opposite the sun.
// Only one of sun/moon casts shadows at a time (toggled by time of day).
const moonLight = new THREE.DirectionalLight(0xa9c4ee, 0.0);
moonLight.position.set(-30, 55, -25);
moonLight.castShadow = false;
moonLight.shadow.mapSize.set(2048, 2048);
moonLight.shadow.bias = -0.0004;
moonLight.shadow.normalBias = 0.03;
moonLight.shadow.radius = 3;
moonLight.shadow.camera.near = 10;
moonLight.shadow.camera.far = 200;
moonLight.shadow.camera.left = -d;
moonLight.shadow.camera.right = d;
moonLight.shadow.camera.top = d;
moonLight.shadow.camera.bottom = -d;
scene.add(moonLight);

// --- Procedural Canvas Textures (High-Detail) ---
// Seeded RNG so facades are stable between loads
function mulberry(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
function noiseOver(ctx,w,h,rng,n,alpha,dark=true){
  for(let i=0;i<n;i++){const v=dark?0:255;ctx.fillStyle=`rgba(${v},${v},${v},${alpha*rng()})`;
    ctx.fillRect(rng()*w,rng()*h,1+rng()*3,1+rng()*3);}
}
function stain(ctx,w,h,rng){
  for(let i=0;i<26;i++){const x=rng()*w,y=rng()*h*0.7,len=30+rng()*150;
    const g=ctx.createLinearGradient(x,y,x,y+len);
    g.addColorStop(0,'rgba(60,55,45,0.16)');g.addColorStop(1,'rgba(60,55,45,0)');
    ctx.fillStyle=g;ctx.fillRect(x,y,2+rng()*7,len);}
}

// One facade variant: weathered concrete/plaster, recessed glass windows with
// varied curtains/reflections, balconies, AC units and a shopfront base.
// Texture tile = 4 floors (512px), windows keep real-world scale via UVs.
function createFacadeVariant(seed, base, trim, glassTone){
  const rng=mulberry(seed);
  const c=document.createElement('canvas');c.width=512;c.height=512;
  const ctx=c.getContext('2d');
  const ec=document.createElement('canvas');ec.width=512;ec.height=512;
  const ectx=ec.getContext('2d');ectx.fillStyle='#000';ectx.fillRect(0,0,512,512);
  const bc=document.createElement('canvas');bc.width=512;bc.height=512;
  const bctx=bc.getContext('2d');bctx.fillStyle='#808080';bctx.fillRect(0,0,512,512);

  ctx.fillStyle=base;ctx.fillRect(0,0,512,512);
  // large soft tonal patches so walls are never one flat colour
  for(let i=0;i<40;i++){const x=rng()*512,y=rng()*512,r=40+rng()*130;
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    const dark=rng()>0.5;
    g.addColorStop(0,dark?'rgba(45,32,24,0.20)':'rgba(255,214,170,0.06)');
    g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;
    ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();}
  noiseOver(ctx,512,512,rng,9000,0.18);noiseOver(ctx,512,512,rng,1400,0.04,false);
  stain(ctx,512,512,rng);
  // floor slab lines + vertical panel joints
  ctx.strokeStyle='rgba(40,38,32,0.28)';ctx.lineWidth=2;
  for(let y=0;y<=512;y+=128){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(512,y);ctx.stroke();}
  ctx.strokeStyle='rgba(40,38,32,0.12)';
  for(let x=0;x<=512;x+=128){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,512);ctx.stroke();}

  const cols=4,rows=4,cw=512/cols,ch=512/rows;
  for(let r=0;r<rows;r++)for(let col=0;col<cols;col++){
    const x=col*cw+22,y=r*ch+20,w=cw-44,h=ch-52;
    const balcony=rng()>0.32;
    // recess shadow + frame
    ctx.fillStyle='rgba(30,28,24,0.55)';ctx.fillRect(x-4,y-3,w+8,h+7);
    ctx.fillStyle=trim;ctx.fillRect(x-3,y-3,w+6,h+6);
    // glass with sky reflection gradient and per-window variation
    const g=ctx.createLinearGradient(x,y,x+w*0.7,y+h);
    const t=rng();
    if(t<0.18){g.addColorStop(0,'#6b7c86');g.addColorStop(1,'#39454d');}        // curtained
    else if(t<0.30){g.addColorStop(0,'#20262b');g.addColorStop(1,'#11151a');}   // dark/open
    else{g.addColorStop(0,glassTone);g.addColorStop(0.55,'#7fa3b8');g.addColorStop(1,'#33475a');}
    ctx.fillStyle=g;ctx.fillRect(x,y,w,h);
    // diagonal reflection streak
    ctx.fillStyle='rgba(210,235,255,0.12)';
    ctx.beginPath();ctx.moveTo(x+w*0.15,y+h);ctx.lineTo(x+w*0.55,y);ctx.lineTo(x+w*0.75,y);ctx.lineTo(x+w*0.35,y+h);ctx.fill();
    // mullions
    ctx.strokeStyle='rgba(43,36,32,0.92)';ctx.lineWidth=3;
    ctx.strokeRect(x,y,w,h);
    ctx.beginPath();ctx.moveTo(x+w/2,y);ctx.lineTo(x+w/2,y+h);ctx.stroke();
    ctx.beginPath();ctx.moveTo(x,y+h*0.42);ctx.lineTo(x+w,y+h*0.42);ctx.stroke();
    // sill + grime under window
    ctx.fillStyle=trim;ctx.fillRect(x-5,y+h+3,w+10,5);
    const sg=ctx.createLinearGradient(0,y+h+8,0,y+h+30);
    sg.addColorStop(0,'rgba(60,55,45,0.25)');sg.addColorStop(1,'rgba(60,55,45,0)');
    ctx.fillStyle=sg;ctx.fillRect(x,y+h+8,w,22);
    if(balcony){
      // slab + railing bars
      ctx.fillStyle='rgba(50,48,44,0.85)';ctx.fillRect(x-10,y+h+10,w+20,7);
      ctx.strokeStyle='rgba(35,38,42,0.9)';ctx.lineWidth=2;
      for(let bx=x-8;bx<x+w+8;bx+=7){ctx.beginPath();ctx.moveTo(bx,y+h-16);ctx.lineTo(bx,y+h+10);ctx.stroke();}
      ctx.beginPath();ctx.moveTo(x-10,y+h-16);ctx.lineTo(x+w+10,y+h-16);ctx.stroke();
      if(rng()>0.55){ // laundry / towels on the balcony rail, very Pattaya
        const cloth=['#e4572e','#2e86ab','#f2c14e','#d94f70','#3f9e4d'];
        for(let ci=0;ci<3;ci++){ctx.fillStyle=cloth[Math.floor(rng()*cloth.length)];
          ctx.fillRect(x+4+ci*(w/3),y+h-15,w/4,13+rng()*8);}
      }
    }
    if(rng()>0.38){ // outdoor AC unit beside window (dense on Pattaya facades)
      const ax=x+w-16,ay=y+h-2;
      ctx.fillStyle='#8d9291';ctx.fillRect(ax,ay,26,18);
      ctx.strokeStyle='rgba(90,95,100,0.8)';ctx.lineWidth=1;ctx.strokeRect(ax,ay,26,18);
      ctx.beginPath();ctx.arc(ax+13,ay+9,6,0,7);ctx.stroke();
    }
    // bump: windows recessed, frames raised
    bctx.fillStyle='#4a4a4a';bctx.fillRect(x,y,w,h);
    bctx.strokeStyle='#c8c8c8';bctx.lineWidth=4;bctx.strokeRect(x,y,w,h);
    if(rng()>0.42){ectx.fillStyle=rng()>0.22?'#ffd98a':'#bfe3ff';ectx.fillRect(x+3,y+3,w-6,h-6);}
  }
  // tangled service cables stapled across the facade
  ctx.strokeStyle='rgba(25,25,28,0.55)';
  for(let i=0;i<7;i++){const y0=rng()*512;ctx.lineWidth=1+rng()*1.6;ctx.beginPath();
    ctx.moveTo(0,y0);ctx.bezierCurveTo(150,y0+14-rng()*28,360,y0+14-rng()*28,512,y0+(rng()-0.5)*30);ctx.stroke();}
  // darker weathered base band
  const bg=ctx.createLinearGradient(0,452,0,512);
  bg.addColorStop(0,'rgba(50,46,40,0)');bg.addColorStop(1,'rgba(50,46,40,0.35)');
  ctx.fillStyle=bg;ctx.fillRect(0,452,512,60);

  const mk=(cv,srgb)=>{const t=new THREE.CanvasTexture(cv);
    t.wrapS=t.wrapT=THREE.RepeatWrapping;if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t;};
  return {map:mk(c,true),emissiveMap:mk(ec,true),bumpMap:mk(bc,false)};
}

// Pattaya road palette (Soi Buakhao / Second Road / Beach Road reference):
// strongly saturated, weathered shophouse colours — peach, mint, pink,
// mustard yellow, blue and terracotta. Deliberately NO white, cream or
// light-grey bases/trims: pastel facades washed out to white buildings
// under ACES tone mapping + daylight, which is the bug this fixes.
const FACADE_STYLES=[
  ['#d97e4a','#8a3b24','#3d6e8c'],['#4fae8a','#1f5c46','#2c5a72'],
  ['#c94f73','#8c2f4d','#33566e'],['#d9a441','#8a5a17','#3a627a'],
  ['#4a7fb5','#274b73','#274b63'],['#b85c38','#6e2f1c','#31586b'],
  ['#3f9e94','#1c5a54','#2a5266'],['#b85a88','#7c3560','#334f6e']
];
const facadeVariants=FACADE_STYLES.map((st,i)=>createFacadeVariant(1000+i*7919,st[0],st[1],st[2]));

function createRoofTexture(){
  const rng=mulberry(777);const c=document.createElement('canvas');c.width=c.height=256;
  const ctx=c.getContext('2d');ctx.fillStyle='#5d4a3e';ctx.fillRect(0,0,256,256);
  noiseOver(ctx,256,256,rng,7000,0.26);noiseOver(ctx,256,256,rng,1200,0.06,false);
  for(let i=0;i<18;i++){ctx.fillStyle='rgba(60,58,52,0.16)';
    ctx.beginPath();ctx.arc(rng()*256,rng()*256,10+rng()*38,0,7);ctx.fill();}
  ctx.strokeStyle='rgba(45,43,40,0.35)';ctx.lineWidth=2;
  for(let i=0;i<=256;i+=64){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,256);ctx.stroke();
    ctx.beginPath();ctx.moveTo(0,i);ctx.lineTo(256,i);ctx.stroke();}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.colorSpace=THREE.SRGBColorSpace;return t;
}
const roofTexture=createRoofTexture();

function createRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#33373c';
  ctx.fillRect(0, 0, 256, 512);
  const rrng = mulberry(4242);
  for (let i = 0; i < 22; i++) { // repair patches / oil stains
    ctx.fillStyle = `rgba(18,20,24,${0.10 + rrng() * 0.18})`;
    ctx.beginPath(); ctx.ellipse(rrng()*256, rrng()*512, 18+rrng()*46, 10+rrng()*30, rrng()*3, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(15,16,18,0.5)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 9; i++) { // cracks
    let x = rrng()*256, y = rrng()*512; ctx.beginPath(); ctx.moveTo(x,y);
    for (let k = 0; k < 6; k++) { x += (rrng()-0.5)*36; y += rrng()*26; ctx.lineTo(x,y); }
    ctx.stroke();
  }

  // Asphalt grain noise
  for (let i = 0; i < 3500; i++) {
    const v = 42 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
  }

  // Curbs & yellow edge lines
  ctx.fillStyle = '#9aa0a4';
  ctx.fillRect(0, 0, 10, 512);
  ctx.fillRect(246, 0, 10, 512);
  ctx.fillStyle = 'rgba(212,175,55,0.85)';
  ctx.fillRect(16, 0, 4, 512);
  ctx.fillRect(236, 0, 4, 512);

  // Dashed white center line
  ctx.fillStyle = 'rgba(240,242,240,0.88)';
  for (let y = 20; y < 512; y += 64) {
    ctx.fillRect(124, y, 8, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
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

const roadTexture = createRoadTexture();
const waterNormalTex = createWaterNormalTexture();

function createGroundTexture() {
  const rng = mulberry(31337);
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b7ad9c'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) { // concrete / dirt / faint grass patches
    const cols = ['rgba(150,142,126,0.25)','rgba(196,188,170,0.25)','rgba(126,140,96,0.20)','rgba(110,102,88,0.22)'];
    ctx.fillStyle = cols[i % cols.length];
    ctx.beginPath(); ctx.ellipse(rng()*512, rng()*512, 24+rng()*80, 16+rng()*50, rng()*3, 0, 7); ctx.fill();
  }
  noiseOver(ctx, 512, 512, rng, 14000, 0.13);
  noiseOver(ctx, 512, 512, rng, 7000, 0.10, false);
  ctx.strokeStyle = 'rgba(90,84,72,0.35)'; ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.16, 0.16);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const groundTexture = createGroundTexture();
const maxAniso = renderer.capabilities.getMaxAnisotropy();
facadeVariants.forEach(v => { v.map.anisotropy = maxAniso; v.bumpMap.anisotropy = maxAniso; });
roofTexture.anisotropy = maxAniso;
roadTexture.anisotropy = maxAniso;
groundTexture.anisotropy = maxAniso;

// --- Ocean (Pattaya Bay) ---
const oceanGeo = new THREE.PlaneGeometry(1200, 1200, 64, 64);
oceanGeo.rotateX(-Math.PI / 2);
const oceanMat = new THREE.MeshStandardMaterial({
  color: 0x1b6f8e,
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
  color: 0xffffff,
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
const sandCanvas = document.createElement('canvas'); sandCanvas.width = sandCanvas.height = 256;
{ const sctx2 = sandCanvas.getContext('2d'); const srng = mulberry(99);
  sctx2.fillStyle = '#e3cd9e'; sctx2.fillRect(0,0,256,256);
  noiseOver(sctx2,256,256,srng,9000,0.12); noiseOver(sctx2,256,256,srng,6000,0.14,false);
  for (let i=0;i<24;i++){ sctx2.fillStyle='rgba(178,152,104,0.20)';
    sctx2.beginPath(); sctx2.ellipse(srng()*256,srng()*256,14+srng()*40,6+srng()*14,srng()*3,0,7); sctx2.fill(); } }
const sandTex = new THREE.CanvasTexture(sandCanvas);
sandTex.wrapS = sandTex.wrapT = THREE.RepeatWrapping; sandTex.repeat.set(0.25,0.25);
sandTex.colorSpace = THREE.SRGBColorSpace; sandTex.anisotropy = maxAniso;
const beachMat = new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.95 });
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
const roadMat = new THREE.MeshStandardMaterial({ map: roadTexture, roughness: 0.94 });
const paveCanvas = document.createElement('canvas'); paveCanvas.width = paveCanvas.height = 256;
{ const pctx2 = paveCanvas.getContext('2d'); const prng = mulberry(5150);
  pctx2.fillStyle = '#a9a49a'; pctx2.fillRect(0,0,256,256);
  noiseOver(pctx2,256,256,prng,8000,0.14); noiseOver(pctx2,256,256,prng,4000,0.10,false);
  pctx2.strokeStyle='rgba(80,76,68,0.55)'; pctx2.lineWidth=3;
  for (let i=0;i<=256;i+=64){ pctx2.beginPath();pctx2.moveTo(i,0);pctx2.lineTo(i,256);pctx2.stroke();
    pctx2.beginPath();pctx2.moveTo(0,i);pctx2.lineTo(256,i);pctx2.stroke(); } }
const paveTex = new THREE.CanvasTexture(paveCanvas);
paveTex.wrapS = paveTex.wrapT = THREE.RepeatWrapping; paveTex.repeat.set(2,10);
paveTex.colorSpace = THREE.SRGBColorSpace; paveTex.anisotropy = maxAniso;
const sidewalkMat = new THREE.MeshStandardMaterial({ map: paveTex, roughness: 0.92 });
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
// Material tints multiply the facade texture. These are saturated Pattaya
// hues aligned with FACADE_STYLES — never white/light-grey, or the texture
// renders as the washed-out white buildings seen in the screenshot.
const buildingColors = [0xf0a868, 0x7fd0aa, 0xe56a92, 0xf2c14e,
                        0x7fb2e0, 0xe08a5f, 0x6fd3c2, 0xd977ab];
const buildingMats = [];

// --- Pattaya shop signboards ---
// Big saturated boards in Thai + English are the defining look of Soi
// Buakhao / Second Road: massage, pharmacy, hotel, bar, cafe, tattoo,
// currency exchange. Procedural canvas signs, emissive at night.
const SIGN_DEFS=[
  ['MASSAGE','นวด','#c1272d','#ffffff'],['PHARMACY','ยา','#c1272d','#ffe9a8'],
  ['HOTEL','โรงแรม','#14477d','#ffd23f'],['BAR','บาร์','#14141c','#ff4d6d'],
  ['CAFE','กาแฟ','#0f6b4f','#ffffff'],['TATTOO','สัก','#f2c14e','#14141c'],
  ['EXCHANGE','แลกเงิน','#0b5fa5','#ffffff'],['RESTAURANT','อาหาร','#e4572e','#ffffff'],
  ['MART','ร้านค้า','#0f8a4d','#ffffff'],['ROOMS','ห้องพัก','#5b2a86','#ffffff']
];
function createSignTexture(def,vertical=false){
  const c=document.createElement('canvas');
  c.width=vertical?128:512;c.height=vertical?512:128;
  const ctx=c.getContext('2d');
  ctx.fillStyle=def[2];ctx.fillRect(0,0,c.width,c.height);
  ctx.strokeStyle=def[3];ctx.lineWidth=8;ctx.strokeRect(6,6,c.width-12,c.height-12);
  ctx.fillStyle=def[3];ctx.textAlign='center';ctx.textBaseline='middle';
  if(vertical){
    ctx.save();ctx.translate(64,256);ctx.rotate(-Math.PI/2);
    ctx.font='bold 62px sans-serif';ctx.fillText(def[0],0,0);ctx.restore();
  }else{
    ctx.font='bold 58px sans-serif';ctx.fillText(def[0],256,44);
    ctx.font='bold 40px sans-serif';ctx.fillText(def[1],256,96);
  }
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=maxAniso;return t;
}
const signMats=SIGN_DEFS.map(def=>{
  const tex=createSignTexture(def);
  const m=new THREE.MeshStandardMaterial({map:tex,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:0,roughness:0.55});
  buildingMats.push(m);return m;
});
const bladeSignMats=SIGN_DEFS.map(def=>{
  const tex=createSignTexture(def,true);
  const m=new THREE.MeshStandardMaterial({map:tex,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:0,roughness:0.55,side:THREE.DoubleSide});
  buildingMats.push(m);return m;
});
const awningMats=[0x0f8a6d,0xc1272d,0xe4572e,0x14477d,0xf2c14e,0x7a4fa3].map(col=>
  new THREE.MeshStandardMaterial({color:col,roughness:0.85,side:THREE.DoubleSide}));
const shopGlassMat=new THREE.MeshStandardMaterial({color:0x22333d,roughness:0.22,metalness:0.35});

const roofMat = new THREE.MeshStandardMaterial({ color: 0x9a6a52, map: roofTexture, roughness: 0.96 });
const parapetMat = new THREE.MeshStandardMaterial({ color: 0x8a4a32, roughness: 0.9 });
const roofUnitMat = new THREE.MeshStandardMaterial({ color: 0x6f7a7c, roughness: 0.7, metalness: 0.25 });
let buildingIndex = 0;

function createBuilding(x, z, w, d, h, colorHex) {
  const idx = buildingIndex++;
  const variant = facadeVariants[idx % facadeVariants.length];
  const geo = new THREE.BoxGeometry(w, h, d);
  // Scale UVs so windows/floors keep a constant real-world size on every
  // building instead of stretching one texture over any box.
  // Tile = 4 floors; one floor ~= 0.95 world units, one bay ~= 0.85.
  const uv = geo.attributes.uv;
  const faceU = [d, d, w, w, w, w]; // +x,-x,+y,-y,+z,-z
  const offU = (idx % 4) * 0.25, offV = (idx % 3) * 0.33;
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      if (f === 2 || f === 3) uv.setXY(i, uv.getX(i) * w * 0.5, uv.getY(i) * d * 0.5);
      else uv.setXY(i, offU + uv.getX(i) * Math.max(1, Math.round(faceU[f] / 3.4)),
                       offV + uv.getY(i) * Math.max(0.5, h / 3.8));
    }
  }
  const sideMat = new THREE.MeshStandardMaterial({
    color: colorHex || buildingColors[idx % buildingColors.length],
    map: variant.map,
    bumpMap: variant.bumpMap,
    bumpScale: 0.6,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: variant.emissiveMap,
    emissiveIntensity: 0,
    roughness: 0.82,
    metalness: 0.04
  });
  buildingMats.push(sideMat);
  const b = new THREE.Mesh(geo, [sideMat, sideMat, roofMat, roofMat, sideMat, sideMat]);
  b.position.set(x, 1.15 + h / 2, z);
  b.castShadow = true;
  b.receiveShadow = true;
  scene.add(b);

  // Roof parapet lip + rooftop units so tops are not flat blank slabs
  const topY = 1.15 + h;
  const lip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.16, d + 0.14), parapetMat);
  lip.position.set(x, topY + 0.05, z);
  lip.castShadow = true; lip.receiveShadow = true;
  scene.add(lip);
  const units = h > 6 ? 3 : (h > 3 ? 2 : 1);
  for (let u = 0; u < units; u++) {
    const uw = 0.35 + ((idx * 7 + u * 13) % 10) / 28;
    const unit = new THREE.Mesh(new THREE.BoxGeometry(uw, 0.22, uw * 0.8), roofUnitMat);
    unit.position.set(
      x + (((idx + u * 3) % 5) - 2) * w * 0.16,
      topY + 0.22,
      z + (((idx * 2 + u) % 5) - 2) * d * 0.16
    );
    unit.castShadow = true;
    scene.add(unit);
  }
  // Pattaya shophouse ground floor on every building: dark glass shopfront,
  // a big saturated signboard band, a sloped awning over the pavement and a
  // vertical blade sign sticking out over the street.
  const shopfront = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.62, d + 0.16), shopGlassMat);
  shopfront.position.set(x, 1.15 + 0.31, z);
  shopfront.castShadow = true; shopfront.receiveShadow = true;
  scene.add(shopfront);
  const signMat = signMats[idx % signMats.length];
  for (const side of [1, -1]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.34, 0.07),
      [signMat, signMat, signMat, signMat, signMat, signMat]);
    board.position.set(x, 1.15 + 0.82, z + side * (d / 2 + 0.13));
    board.castShadow = true;
    scene.add(board);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.045, 0.55),
      awningMats[idx % awningMats.length]);
    awning.position.set(x, 1.15 + 0.60, z + side * (d / 2 + 0.34));
    awning.rotation.x = side * 0.38;
    awning.castShadow = true; awning.receiveShadow = true;
    scene.add(awning);
  }
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, 0.30),
    bladeSignMats[(idx * 3 + 1) % bladeSignMats.length]);
  blade.position.set(x + w / 2 + 0.10, 1.15 + Math.min(h - 0.4, 1.75), z + d / 2 + 0.28);
  blade.castShadow = true;
  scene.add(blade);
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

    const w = 1.5 + rand() * 1.5;
    const d = 1.6 + rand() * 1.6;
    const nearBeach = gx < -2;
    // Pattaya roads are 3-5 floor shophouses; only an occasional hotel /
    // condo tower rises behind them. No generic white tower blocks.
    const tower = rand() < (nearBeach ? 0.14 : 0.05);
    const h = tower ? 6.5 + rand() * 5.5 : 1.9 + rand() * 2.5;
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
createBuilding(-9, -10, 5.5, 7.5, 6.2, 0xdfe6ea);

// 4. Terminal 21 block + Airplane
createBuilding(-6, -34, 5.0, 5.5, 5.5, 0xe8dcc8);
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
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5c42, roughness: 0.95 });
const crownGeo = new THREE.IcosahedronGeometry(1.05, 1);
const crownMat = new THREE.MeshStandardMaterial({ color: 0x2e7d43, roughness: 0.95, flatShading: true });

const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palmPositions.length);
const crowns = new THREE.InstancedMesh(crownGeo, crownMat, palmPositions.length);
const dummy = new THREE.Object3D();
palmPositions.forEach((p, i) => {
  const lean = ((i * 37) % 10 - 5) * 0.018;
  dummy.rotation.set(0, i * 1.7, lean);
  dummy.scale.set(1, 1, 1);
  dummy.position.set(p[0], p[1] + 1.2, p[2]);
  dummy.updateMatrix();
  trunks.setMatrixAt(i, dummy.matrix);
  dummy.position.set(p[0] - lean * 2.4, p[1] + 2.55, p[2]);
  dummy.scale.set(1.25, 0.42, 1.25); // flattened frond crown
  dummy.updateMatrix();
  crowns.setMatrixAt(i, dummy.matrix);
  dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0);
});
trunks.castShadow = true;
crowns.castShadow = true;
scene.add(trunks, crowns);

// --- Pattaya street furniture: overhead wire bundles, parked motorbikes,
// blue songthaew baht buses ---
{
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x6b6259, roughness: 0.9 });
  const wirePts = [];
  const wireRuns = [
    { x: -10.6, z0: -46, z1: 20 }, { x: -4.6, z0: -46, z1: 20 },
    { x: -1.4, z0: -46, z1: 20 }, { x: 8.6, z0: -46, z1: 20 }
  ];
  for (const run of wireRuns) {
    for (let z = run.z0; z <= run.z1; z += 11) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 3.4, 6), poleMat);
      pole.position.set(run.x, 1.15 + 1.7, z);
      pole.castShadow = true;
      scene.add(pole);
      if (z + 11 <= run.z1) {
        for (let wI = 0; wI < 4; wI++) { // sagging catenary-ish spans
          const y0 = 4.35 - wI * 0.16, sag = 0.32 + wI * 0.05;
          let prev = null;
          for (let k = 0; k <= 8; k++) {
            const t = k / 8;
            const pt = [run.x + (wI - 1.5) * 0.05, y0 - Math.sin(t * Math.PI) * sag, z + t * 11];
            if (prev) wirePts.push(...prev, ...pt);
            prev = pt;
          }
        }
      }
    }
  }
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3));
  scene.add(new THREE.LineSegments(wireGeo,
    new THREE.LineBasicMaterial({ color: 0x1c1e22, transparent: true, opacity: 0.75 })));

  // Parked motorbikes/scooters lining the kerbs
  const bikeCols = [0xc1272d, 0x14477d, 0x22262b, 0xe8e8e8, 0x0f8a6d, 0xe4572e];
  const bikeBodyGeo = new THREE.BoxGeometry(0.16, 0.30, 0.62);
  const bikeWheelGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.06, 10);
  bikeWheelGeo.rotateZ(Math.PI / 2);
  let bikeI = 0;
  for (const bx of [-10.9, -4.2, -1.8, 8.9]) {
    for (let z = -44; z <= 18; z += 2.3) {
      if ((bikeI * 29) % 7 === 0) { bikeI++; continue; }
      const bike = new THREE.Group();
      const body = new THREE.Mesh(bikeBodyGeo, new THREE.MeshStandardMaterial({
        color: bikeCols[bikeI % bikeCols.length], roughness: 0.45, metalness: 0.3 }));
      body.position.y = 0.30; body.castShadow = true;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.07, 0.34), wheelMat);
      seat.position.set(0, 0.48, -0.10);
      const wf = new THREE.Mesh(bikeWheelGeo, wheelMat); wf.position.set(0, 0.13, 0.30);
      const wb = new THREE.Mesh(bikeWheelGeo, wheelMat); wb.position.set(0, 0.13, -0.30);
      bike.add(body, seat, wf, wb);
      bike.position.set(bx + ((bikeI * 13) % 5 - 2) * 0.07, 1.46, z);
      bike.rotation.y = ((bikeI * 17) % 10 - 5) * 0.05;
      scene.add(bike);
      bikeI++;
    }
  }

  // Blue songthaew baht buses on Beach Road and Second Road
  const bahtBlue = new THREE.MeshStandardMaterial({ color: 0x1450a0, roughness: 0.5, metalness: 0.25 });
  for (let i = 0; i < 4; i++) {
    const bus = new THREE.Group();
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.55, 0.85), bahtBlue);
    cab.position.set(0, 0.48, 0.95); cab.castShadow = true;
    const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.30, 0.06), glassMat);
    cabGlass.position.set(0, 0.62, 1.39);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.30, 1.75), bahtBlue);
    bed.position.set(0, 0.38, -0.35); bed.castShadow = true;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 1.85),
      new THREE.MeshStandardMaterial({ color: 0x1b6ac9, roughness: 0.7 }));
    canopy.position.set(0, 1.02, -0.35); canopy.castShadow = true;
    bus.add(cab, cabGlass, bed, canopy);
    for (const px of [-0.40, 0.40]) for (const pz of [-1.18, 0.48]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6), poleMat);
      post.position.set(px, 0.75, pz); bus.add(post);
    }
    for (const px of [-0.30, 0.30]) { // bench seats in the open back
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 1.55),
        new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.85 }));
      bench.position.set(px, 0.55, -0.35); bus.add(bench);
    }
    [[-0.38, 0.95], [0.38, 0.95], [-0.38, -0.85], [0.38, -0.85]].forEach((wp) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wp[0], 0.16, wp[1]); w.scale.setScalar(1.25); bus.add(w);
    });
    const onBeach = i % 2 === 0;
    bus.position.set(onBeach ? -11.6 : -3.4, 1.5, -38 + i * 19);
    if (!onBeach) bus.rotation.y = Math.PI;
    scene.add(bus);
    cars.push({ mesh: bus, dir: onBeach ? 1 : -1, speed: 3.2 + i * 0.4 });
  }
}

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

// --- Time of Day: real sun/moon arc ---
// Buttons pick an hour; the clock then travels forward through the hours
// (day -> sunset -> night -> dawn -> day), so the sun crosses the sky,
// sets in the west, and the moon rises opposite it. Everything — sky
// colours, sun/moon discs, stars, light colour/intensity, shadow
// direction, fog, exposure, lit windows — is derived from the sun's
// elevation, so all of it stays in sync during the transition.
const timePresets = { day: 10.5, sunset: 17.75, night: 22.5 };
const skyPalette = {
  dayTop: new THREE.Color(0x3d7dc4), dayHor: new THREE.Color(0xd9e9f2),
  duskTop: new THREE.Color(0x46589e), duskHor: new THREE.Color(0xf6a45c),
  nightTop: new THREE.Color(0x060d1f), nightHor: new THREE.Color(0x1c2a44),
  sunHigh: new THREE.Color(0xfff1dc), sunLow: new THREE.Color(0xff8f3d),
  ambDay: new THREE.Color(0xdfeaf5), ambNight: new THREE.Color(0x93a9cc),
  hemiDay: new THREE.Color(0xbdd9f2), hemiNight: new THREE.Color(0x33455f)
};
const _sunDir = new THREE.Vector3();
const _moonDir = new THREE.Vector3();
const _colA = new THREE.Color();
const _colB = new THREE.Color();
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth01 = (a, b, v) => { const x = clamp01((v - a) / (b - a)); return x * x * (3 - 2 * x); };

function applyTimeOfDay(hour) {
  const h = ((hour % 24) + 24) % 24;
  // Sun arc: rises east (+X) at 6:00, highest at noon, sets west (-X) 18:00,
  // tilted south (+Z) like a northern-hemisphere sky. Moon is opposite.
  const ang = ((h - 6) / 12) * Math.PI;
  _sunDir.set(Math.cos(ang), Math.sin(ang) * 0.85, 0.45).normalize();
  _moonDir.copy(_sunDir).multiplyScalar(-1);
  const sunY = _sunDir.y;
  const daylight = smooth01(-0.08, 0.35, sunY);
  const darkness = 1 - smooth01(-0.25, 0.05, sunY);
  const dusk = Math.exp(-Math.pow(sunY / 0.20, 2)) * (1 - darkness * 0.4);

  // Sky gradient: night -> day by daylight, pulled toward dusk colours
  // when the sun is near the horizon.
  _colA.copy(skyPalette.nightTop).lerp(skyPalette.dayTop, daylight).lerp(skyPalette.duskTop, dusk * 0.55);
  skyMat.uniforms.topColor.value.copy(_colA);
  _colB.copy(skyPalette.nightHor).lerp(skyPalette.dayHor, daylight).lerp(skyPalette.duskHor, dusk * 0.8);
  skyMat.uniforms.horizonColor.value.copy(_colB);
  scene.background.copy(_colB);
  scene.fog.color.copy(_colB);
  scene.fog.near = 70 + daylight * 20;
  scene.fog.far = 260 + daylight * 80;

  // Sun + moon discs, stars.
  skyMat.uniforms.sunDir.value.copy(_sunDir);
  skyMat.uniforms.moonDir.value.copy(_moonDir);
  skyMat.uniforms.sunColor.value.copy(skyPalette.sunLow).lerp(skyPalette.sunHigh, smooth01(0.0, 0.45, sunY));
  skyMat.uniforms.sunAmount.value = clamp01((sunY + 0.09) / 0.12);
  skyMat.uniforms.moonAmount.value = darkness * smooth01(-0.02, 0.12, _moonDir.y);
  skyMat.uniforms.starAmount.value = darkness;
  skyMat.uniforms.duskAmount.value = dusk;

  // Lighting follows the same elevation: warm low sun with long shadows,
  // cool moonlight with its own shadows at night.
  sunLight.position.copy(_sunDir).multiplyScalar(90);
  sunLight.color.copy(skyMat.uniforms.sunColor.value);
  sunLight.intensity = 2.7 * Math.pow(Math.max(sunY, 0), 0.6);
  sunLight.castShadow = sunY > -0.03;
  moonLight.position.copy(_moonDir).multiplyScalar(90);
  moonLight.intensity = 0.55 * darkness * smooth01(0.0, 0.3, _moonDir.y);
  moonLight.castShadow = sunY <= -0.03 && _moonDir.y > 0.05;
  ambientLight.color.copy(skyPalette.ambNight).lerp(skyPalette.ambDay, daylight);
  ambientLight.intensity = 0.12 + daylight * 0.16 + dusk * 0.04;
  hemiLight.color.copy(skyPalette.hemiNight).lerp(skyPalette.hemiDay, daylight);
  hemiLight.intensity = 0.14 + daylight * 0.28;
  renderer.toneMappingExposure = 0.80 + daylight * 0.10 + dusk * 0.02;
  scene.environmentIntensity = 0.06 + daylight * 0.18;

  // Windows light up as daylight fades.
  const windowGlow = (1 - daylight) * 0.85;
  buildingMats.forEach((m) => { m.emissiveIntensity = windowGlow; });
}

// Smooth clock travel toward the chosen hour (always forward, like real time).
let clockHour = timePresets.day;
let clockFrom = clockHour;
let clockDelta = 0;
let clockT = 1;
let clockDuration = 1;
applyTimeOfDay(clockHour);

function setTimeOfDay(name) {
  const target = timePresets[name];
  if (target === undefined) return;
  clockFrom = clockHour;
  clockDelta = ((target - clockHour) % 24 + 24) % 24;
  clockT = 0;
  clockDuration = Math.min(4.2, 1.6 + clockDelta * 0.22);
  if (clockDelta === 0) clockT = 1;
}

function updateTimeOfDay(dt) {
  skyMat.uniforms.timeSec.value += dt;
  if (clockT >= 1) return;
  clockT = Math.min(1, clockT + dt / clockDuration);
  const e = clockT * clockT * clockT * (clockT * (clockT * 6 - 15) + 10); // smootherstep
  clockHour = clockFrom + clockDelta * e;
  applyTimeOfDay(clockHour);
  if (clockT >= 1) clockHour = ((clockHour % 24) + 24) % 24;
}

document.querySelectorAll('#time-buttons .pill-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#time-buttons .pill-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    setTimeOfDay(btn.dataset.time);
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

  updateTimeOfDay(dt);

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
