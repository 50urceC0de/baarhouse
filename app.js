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
    starAmount: { value: 0.0 }, cloudAmount: { value: 1.0 },
    duskAmount: { value: 0.0 },
    timeSec: { value: 0.0 }
  },
  vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `varying vec3 vDir;
    uniform vec3 topColor; uniform vec3 horizonColor;
    uniform vec3 sunDir; uniform vec3 sunColor; uniform float sunAmount;
    uniform vec3 moonDir; uniform float moonAmount;
    uniform float starAmount; uniform float duskAmount; uniform float timeSec; uniform float cloudAmount;
    float hash13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    void main(){
      vec3 dir = normalize(vDir);
      float h = clamp(dir.y, 0.0, 1.0);
      vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
      // Warm band around the sun azimuth at dawn/dusk.
      float sunAz = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(sunDir.x, 0.0, sunDir.z))), 0.0);
      col += vec3(1.0, 0.45, 0.16) * pow(sunAz, 3.0) * (1.0 - h) * duskAmount * 0.45;
      // Soft daytime clouds (cheap layered bands, drift slowly).
      if (cloudAmount > 0.01 && dir.y > 0.03) {
        vec2 cuv = dir.xz / (dir.y + 0.35);
        float cl = sin(cuv.x * 2.1 + timeSec * 0.008) * sin(cuv.y * 3.0 - timeSec * 0.005)
                 + 0.6 * sin(cuv.x * 5.3 - cuv.y * 4.1 + 1.7);
        float cloud = smoothstep(0.55, 1.25, cl) * smoothstep(0.03, 0.22, dir.y) * (1.0 - smoothstep(0.65, 0.95, dir.y));
        col = mix(col, vec3(1.0, 0.99, 0.97), cloud * 0.55 * cloudAmount);
      }
      // Stars fade in with darkness, only above the horizon glow.
      if (starAmount > 0.001 && dir.y > 0.02) {
        vec3 cell = floor(dir * 110.0);
        float star = step(0.9945, hash13(cell));
        float twinkle = 0.75 + 0.25 * sin(timeSec * 2.0 + hash13(cell + 7.0) * 40.0);
        col += vec3(0.9, 0.95, 1.0) * star * twinkle * starAmount * smoothstep(0.02, 0.25, dir.y);
      }
      // Moon: pale disc opposite the sun, with a phase shadow and faint maria.
      float m = dot(dir, moonDir);
      float moonDisc = smoothstep(0.99720, 0.99790, m);
      if (moonDisc > 0.0 && moonAmount > 0.001) {
        vec3 tangent = normalize(cross(moonDir, vec3(0.0, 1.0, 0.0)));
        vec3 shadowDir = normalize(moonDir + tangent * 0.052 + vec3(0.0, 0.010, 0.0));
        float phaseShadow = smoothstep(0.99720, 0.99790, dot(dir, shadowDir));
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

const OVERVIEW_FOV = 48;
const WALK_FOV = 55; // wider at close range so the street stays readable
const camera = new THREE.PerspectiveCamera(
  OVERVIEW_FOV,
  window.innerWidth / window.innerHeight,
  0.1, // close walk camera must not clip nearby walls/character
  600
);
camera.position.set(-54, 47, 66); // temporary; snapped behind character below before first frame

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
container.appendChild(renderer.domElement);

const pmremGenerator = new THREE.PMREMGenerator(renderer);
scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.42;

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI / 2.05;
controls.minDistance = 3.0; // keep orbit from collapsing into a giant-character close-up
controls.maxDistance = 160;
controls.target.set(0, 2, 0);

// --- Lighting ---
const ambientLight = new THREE.AmbientLight(0xdfeaf5, 0.72);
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

const hemiLight = new THREE.HemisphereLight(0xbdd9f2, 0x9a8f76, 0.95);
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


// --- Walking Street club facades (rebuilt from the reference short) ---
// Frame-by-frame the short shows NO residential buildings: a continuous
// wall of 2-3 storey nightlife venues whose whole front is an LED panel —
// gold geometric tiles with a neon ring logo, black/red chevron panels,
// red vertical fins, multicolour LED canopies over open-air bars. Dark
// charcoal base, saturated neon, glowing open ground floor. No windows,
// no balconies, no white walls.
const CLUB_STYLES=[
  // [name, base, ledA, ledB, neon, pattern]
  ['CLUB X','#2a2a33','#ffd23f','#b8860b','#ff4dd8','gold'],
  ['NEON','#26262e','#ff2a3c','#7a0d18','#ffffff','chevron'],
  ['LIVE MUSIC','#26303c','#22d3ee','#0e7490','#ff4dd8','grid'],
  ['DISCO','#33263f','#a855f7','#5b21b6','#22d3ee','grid'],
  ['BAR','#263326','#4ade80','#166534','#ffd23f','gold'],
  ['KARAOKE','#3a2a1c','#fb923c','#9a3412','#ff2a3c','chevron'],
  ['SEAFOOD','#22384a','#38bdf8','#075985','#ffd23f','grid'],
  ['HOTEL','#3a2630','#f472b6','#9d174d','#ffffff','gold']
];
function createClubFacadeVariant(seed,style){
  const rng=mulberry(seed);
  const c=document.createElement('canvas');c.width=512;c.height=512;
  const ctx=c.getContext('2d');
  const ec=document.createElement('canvas');ec.width=512;ec.height=512;
  const ectx=ec.getContext('2d');ectx.fillStyle='#000';ectx.fillRect(0,0,512,512);
  const bc=document.createElement('canvas');bc.width=512;bc.height=512;
  const bctx=bc.getContext('2d');bctx.fillStyle='#808080';bctx.fillRect(0,0,512,512);
  const [name,base,ledA,ledB,neon,pattern]=style;
  ctx.fillStyle=base;ctx.fillRect(0,0,512,512);
  ectx.fillStyle='#050505';ectx.fillRect(0,0,512,512);
  // Upper LED panel (top ~62% of facade, like the short)
  const panelH=318;
  if(pattern==='gold'){
    // gold geometric tile wall: staggered bright/dark blocks
    for(let y=0;y<panelH;y+=26)for(let x=-26;x<512;x+=52){
      const off=(y/26)%2?26:0, t=rng();
      ctx.fillStyle=t>0.45?ledA:ledB;ctx.globalAlpha=0.55+t*0.45;
      ctx.fillRect(x+off+2,y+2,48,22);
      ectx.fillStyle=ledA;ectx.globalAlpha=0.25+t*0.55;
      ectx.fillRect(x+off+2,y+2,48,22);
    }
    ctx.globalAlpha=1;ectx.globalAlpha=1;
  }else if(pattern==='chevron'){
    // black panel, glowing chevrons >>> and diagonal slashes
    ctx.fillStyle='#23232b';ctx.fillRect(0,0,512,panelH);
    for(let i=0;i<3;i++){
      const x=70+i*150;
      for(const g of [ctx,ectx]){
        g.strokeStyle=ledA;g.lineWidth=20;g.lineCap='round';
        g.beginPath();g.moveTo(x,70);g.lineTo(x+80,panelH/2);g.lineTo(x,panelH-70);g.stroke();
        g.strokeStyle=neon;g.lineWidth=5;
        g.beginPath();g.moveTo(x+26,90);g.lineTo(x+92,panelH/2);g.lineTo(x+26,panelH-90);g.stroke();
      }
    }
    ctx.strokeStyle=ledA;ctx.globalAlpha=0.5;ctx.lineWidth=4;
    for(let i=0;i<14;i++){const x=rng()*512,y=rng()*panelH;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+34,y-18);ctx.stroke();}
    ctx.globalAlpha=1;
  }else{
    // multicolour LED grid canopy wall
    const cols=['#ff2a3c','#22d3ee','#4ade80','#ffd23f','#a855f7','#ff4dd8'];
    for(let y=0;y<panelH;y+=32)for(let x=0;x<512;x+=64){
      const col=cols[Math.floor(rng()*cols.length)];
      ctx.strokeStyle=col;ctx.lineWidth=5;ctx.globalAlpha=0.9;
      ctx.strokeRect(x+5,y+5,54,22);
      ectx.strokeStyle=col;ectx.lineWidth=5;ectx.globalAlpha=0.85;
      ectx.strokeRect(x+5,y+5,54,22);
    }
    ctx.globalAlpha=1;ectx.globalAlpha=1;
    ctx.fillStyle=ledA;ctx.globalAlpha=0.20;ctx.fillRect(0,0,512,panelH);ctx.globalAlpha=1;
  }
  // Big neon ring logo + letter, centre of panel (XS-style in the short)
  for(const g of [ctx,ectx]){
    g.strokeStyle=neon;g.lineWidth=9;
    g.beginPath();g.arc(256,panelH/2,74,0,7);g.stroke();
    g.strokeStyle='#ffffff';g.lineWidth=4;
    g.beginPath();g.arc(256,panelH/2,62,0,7);g.stroke();
    g.fillStyle='#ffffff';g.textAlign='center';g.textBaseline='middle';
    g.font='bold 84px sans-serif';g.fillText(name[0],256,panelH/2+4);
  }
  // Venue name band under panel
  ctx.fillStyle='#050507';ctx.fillRect(0,panelH,512,54);
  ectx.fillStyle='#000';ectx.fillRect(0,panelH,512,54);
  for(const g of [ctx,ectx]){
    g.fillStyle=ledA;g.textAlign='center';g.textBaseline='middle';
    g.font='bold 44px sans-serif';g.fillText(name,256,panelH+28);
  }
  // Open glowing ground floor: warm interior, bar counter, stools, people
  const gy=panelH+54;
  const ig=ctx.createLinearGradient(0,gy,0,512);
  ig.addColorStop(0,'#3a2410');ig.addColorStop(0.55,'#7a4a16');ig.addColorStop(1,'#2a1808');
  ctx.fillStyle=ig;ctx.fillRect(0,gy,512,512-gy);
  ectx.fillStyle='#8a5a20';ectx.fillRect(0,gy,512,512-gy);
  // hanging bulbs / screens inside
  for(let i=0;i<9;i++){const x=28+i*57;
    ctx.fillStyle=i%2?'#ffe9a8':'#7dd3fc';ctx.beginPath();ctx.arc(x,gy+22,7,0,7);ctx.fill();
    ectx.fillStyle='#ffd98a';ectx.beginPath();ectx.arc(x,gy+22,7,0,7);ectx.fill();}
  for(let i=0;i<3;i++){ctx.fillStyle='#123524';ctx.fillRect(40+i*170,gy+38,110,52);
    ctx.fillStyle='#4ade80';ctx.globalAlpha=0.55;ctx.fillRect(46+i*170,gy+44,98,40);ctx.globalAlpha=1;}
  // bar counter + stools + silhouettes
  ctx.fillStyle='#160f08';ctx.fillRect(0,452,512,34);
  ctx.fillStyle=ledA;ctx.fillRect(0,448,512,5);
  ectx.fillStyle=ledA;ectx.fillRect(0,448,512,5);
  for(let i=0;i<8;i++){const x=34+i*64;
    ctx.fillStyle='#0a0a0a';ctx.fillRect(x,486,26,8);ctx.fillRect(x+11,494,4,18);
    ctx.beginPath();ctx.arc(x+13,432,11,0,7);ctx.fill();ctx.fillRect(x+2,442,22,34);}
  // red step glow at entrance, as in the short
  ctx.fillStyle='#ff2a3c';ctx.fillRect(0,502,512,10);
  ectx.fillStyle='#ff2a3c';ectx.fillRect(0,502,512,10);
  noiseOver(ctx,512,512,rng,2500,0.10);
  const mk=(cv,srgb)=>{const t=new THREE.CanvasTexture(cv);
    t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t;};
  return {map:mk(c,true),emissiveMap:mk(ec,true),bumpMap:mk(bc,false),style};
}
const facadeVariants=CLUB_STYLES.map((st,i)=>createClubFacadeVariant(3000+i*104729,st));


function createRoofTexture(){
  const rng=mulberry(777);const c=document.createElement('canvas');c.width=c.height=256;
  const ctx=c.getContext('2d');ctx.fillStyle='#8a7a68';ctx.fillRect(0,0,256,256);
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
  ctx.fillStyle = '#575260';
  ctx.fillRect(0, 0, 256, 512);
  const rrng = mulberry(4242);
  for (let i = 0; i < 22; i++) { // repair patches / oil stains
    ctx.fillStyle = `rgba(30,30,36,${0.05 + rrng() * 0.09})`;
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
    const v = 78 + Math.floor(Math.random() * 42);
    ctx.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
  }

  // Brick pavers like Walking Street in the short: dark purple-grey
  // blocks with pale joints, neon sheen, no centre line (pedestrian).
  ctx.strokeStyle = 'rgba(190,180,205,0.28)'; ctx.lineWidth = 2;
  for (let y = 0; y <= 512; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
  for (let r = 0; r < 16; r++) for (let x = (r % 2) * 32; x <= 256; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, r * 32); ctx.lineTo(x, r * 32 + 32); ctx.stroke();
  }
  const sheen = ctx.createLinearGradient(0, 0, 256, 0);
  sheen.addColorStop(0, 'rgba(255,45,120,0.04)');
  sheen.addColorStop(0.5, 'rgba(90,80,200,0.06)');
  sheen.addColorStop(1, 'rgba(255,190,40,0.04)');
  ctx.fillStyle = sheen; ctx.fillRect(0, 0, 256, 512);
  // Edge lines + worn centre dashes so streets read from the air.
  ctx.fillStyle = 'rgba(245,240,220,0.75)';
  ctx.fillRect(8, 0, 5, 512); ctx.fillRect(243, 0, 5, 512);
  for (let y = 10; y < 512; y += 72) ctx.fillRect(124, y, 8, 38);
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
  noiseOver(ctx, 512, 512, rng, 9000, 0.07);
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
  color: 0x2a8fb0,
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
const groundSurfaces = [];
function groundHeightAt(x, z) {
  let h = 1.40;
  for (const g of groundSurfaces) {
    const dx = x - g.x, dz = z - g.z, c = Math.cos(-g.rotY), sn = Math.sin(-g.rotY);
    const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
    if (Math.abs(lx) <= g.w / 2 && Math.abs(lz) <= g.l / 2) h = Math.max(h, g.h);
  }
  return h;
}
// Every road footprint, so building placement can be audited against
// roads: no building may intersect a road (the Central mall block used
// to sit on Beach Road/Klang with cars driving through its edge).
const roadRects = [];
function rectsOverlap(a, b, margin = 0) {
  return a.minX < b.maxX + margin && a.maxX > b.minX - margin &&
         a.minZ < b.maxZ + margin && a.maxZ > b.minZ - margin;
}
function hitsRoad(rect, margin = 0.15) {
  return roadRects.some(r => rectsOverlap(rect, r, margin));
}
function addRoad(x, z, w, l, rotY = 0, isCrossStreet = false) {
  // Axis-aligned footprint (the one rotated road, Jomtien, is far from
  // every building row; its AABB is a safe over-approximation).
  const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
  const hw = (w * c + l * s) / 2, hd = (w * s + l * c) / 2;
  roadRects.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
  groundSurfaces.push({ x, z, w: w + 0.9, l: l + 0.9, rotY, h: 1.45 });
  groundSurfaces.push({ x, z, w, l, rotY, h: isCrossStreet ? 1.505 : 1.515 });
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
addRoad(-12, 22, 3.8, 20, 0);
// Third Road (North-South)
addRoad(10, -12, 3.2, 78, 0);
// Jomtien Beach Road
addRoad(-15, 68, 3.0, 34, -0.05);
// East-West Sois across the city
for (let z = -54; z <= 20; z += 11) {
  addRoad(6, z, 40, 2.4, 0, true);
}

// Beach Road (North-South)
addRoad(-12, -12, 3.6, 72, 0);
// Second Road
addRoad(-3, -10, 3.2, 74, 0);
// Sukhumvit Road (East highway)
addRoad(24, 0, 3.8, 140, 0);
// Pattaya Klang (Central Pattaya Rd)
addRoad(6, -12, 40, 3.0, 0);
// Pattaya Nuea (North Pattaya Rd)
addRoad(6, -34, 40, 2.8, 0);
// Pattaya Tai (South Pattaya Rd)
addRoad(5, 14, 40, 2.8, 0);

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
  ['CLUB X','คลับ','#14141c','#ff4dd8'],['LIVE MUSIC','ดนตรีสด','#0e7490','#ffffff'],
  ['NEON BAR','บาร์','#7a0d18','#ffd23f'],['DISCO','ดิสโก้','#5b21b6','#22d3ee'],
  ['KARAOKE','คาราโอเกะ','#9a3412','#ffffff'],['SEAFOOD','อาหารทะเล','#075985','#ffd23f'],
  ['HOTEL','โรงแรม','#9d174d','#ffffff'],['OPEN AIR','บาร์เปิด','#166534','#ffe9a8']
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


// Walking Street venue, rebuilt from the short: dark 2-3 storey block,
// whole front is the LED club facade, red vertical fins on the corner,
// glowing open ground floor, big blade sign, roof sign. No windows,
// balconies, awnings or white walls — those buildings are removed.
const finMats=[0xff2a3c,0xff4dd8,0x22d3ee,0xffd23f].map(col=>{
  const m=new THREE.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:0,roughness:0.4});
  buildingMats.push(m);return m;});
const darkBlockMat=new THREE.MeshStandardMaterial({color:0x4a3a32,roughness:0.85});
// Coloured Pattaya side walls + roofs: painted plaster (peach/mint/pink/
// mustard/blue/terracotta/teal) with windows, AC units and grime — the
// screenshot showed pure-black sides/roofs, which read as empty boxes.
function createSideTexture(baseHex, seed) {
  const rng = mulberry(seed);
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(255,255,255,${0.04 + rng() * 0.08})`;
    ctx.fillRect(rng() * 256, rng() * 256, 20 + rng() * 70, 8 + rng() * 30); }
  stain(ctx, 256, 256, rng); noiseOver(ctx, 256, 256, rng, 5000, 0.10);
  for (let r = 0; r < 3; r++) for (let col = 0; col < 3; col++) {
    const x = 28 + col * 78, y = 26 + r * 78;
    ctx.fillStyle = '#f3e9d2'; ctx.fillRect(x - 4, y - 4, 48, 58);
    ctx.fillStyle = rng() > 0.4 ? '#2e4a5e' : '#7fb2c9'; ctx.fillRect(x, y, 40, 50);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x + 4, y + 4, 14, 42);
    ctx.fillStyle = '#8a9296'; ctx.fillRect(x + 6, y + 54, 28, 14); // AC unit
    ctx.fillStyle = 'rgba(40,40,40,0.35)'; ctx.fillRect(x + 6, y + 68, 28, 3);
  }
  ctx.fillStyle = 'rgba(60,45,35,0.55)'; ctx.fillRect(0, 238, 256, 18);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso; return t;
}
const SIDE_HEX = ['#c98a62','#7fae96','#c28496','#c9a35e','#7d9fbc','#b87a58','#79a89f','#b98aa2'];
const sideMats = SIDE_HEX.map((hex, i) =>
  new THREE.MeshStandardMaterial({ map: createSideTexture(hex, 7000 + i * 331), roughness: 0.9 }));
const roofMats = [0x8a6a58, 0x6f7f7a, 0x9a7f5c, 0x6f7f8e, 0x8a6a6e, 0x7d8563].map(col =>
  new THREE.MeshStandardMaterial({ color: col, map: roofTexture, roughness: 0.95 }));
const colliders = []; // {minX,maxX,minZ,maxZ} solid footprints
function createBuilding(x, z, w, d, h, colorHex) {
  const idx = buildingIndex++;
  const variant = facadeVariants[idx % facadeVariants.length];
  // Taller venues: at 1.9-3.34 high (and sunk below road level) a 0.61
  // character reached 40% of a low venue and exceeded its ground floor.
  h = idx % 17 === 8 ? 5.2 : 2.7 + (idx % 5) * 0.45; // 2.7-4.5, rare taller hotel
  const group = new THREE.Group();
  const sideMat = sideMats[idx % sideMats.length];
  const roofSideMat = roofMats[idx % roofMats.length];
  const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
    [sideMat, sideMat, roofSideMat, darkBlockMat, sideMat, sideMat]);
  block.position.y = h / 2;
  block.castShadow = true; block.receiveShadow = true;
  group.add(block);
  // LED facade panels, front and back
  const panelMat = new THREE.MeshStandardMaterial({
    map: variant.map, emissive: 0xffffff, emissiveMap: variant.emissiveMap,
    emissiveIntensity: 0.08, roughness: 0.5, metalness: 0.1
  });
  buildingMats.push(panelMat);
  for (const side of [1, -1]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), panelMat);
    panel.position.set(0, h / 2, side * (d / 2 + 0.03));
    if (side < 0) panel.rotation.y = Math.PI;
    group.add(panel);
    // red/neon vertical fins down one corner, as beside XS in the short
    for (let f = 0; f < 4; f++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.07, h * 0.92, 0.16),
        finMats[idx % finMats.length]);
      fin.position.set(w / 2 - 0.12 - f * 0.16, h / 2, side * (d / 2 + 0.10));
      group.add(fin);
    }
    // glowing entrance step strip
    const step = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.30),
      finMats[(idx + 1) % finMats.length]);
    step.position.set(0, 0.03, side * (d / 2 + 0.22));
    group.add(step);
  }
  // flat dark roof + roof sign board
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.12, d + 0.16), roofSideMat);
  roof.position.y = h + 0.06; roof.castShadow = true; roof.receiveShadow = true;
  group.add(roof);
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 0.09, d + 0.22),
    roofSideMat); // muted parapet: neon here made roofs glow all night
  parapet.position.y = h + 0.15; group.add(parapet);
  const roofUnit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.28, 0.4), roofUnitMat);
  roofUnit.position.set(w * 0.22, h + 0.26, -d * 0.18); roofUnit.castShadow = true;
  group.add(roofUnit);
  const signMat = signMats[idx % signMats.length];
  const roofSign = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.26, 0.06),
    [signMat, signMat, signMat, signMat, signMat, signMat]);
  roofSign.position.set(0, h + 0.28, d / 2 - 0.2);
  group.add(roofSign);
  // tall vertical blade sign over the street
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.88, 0.26),
    bladeSignMats[(idx * 3 + 1) % bladeSignMats.length]);
  blade.position.set(-w / 2 + 0.10, h * 0.58, d / 2 + 0.10); // attached to facade, never floating
  blade.castShadow = true;
  group.add(blade);
  group.position.set(x, 1.40, z); // land level; 1.15 buried 0.37 of the facade under the road
  scene.add(group);
  return group;
}

// Deterministic pseudo-random for clean city layout
let seed = 42;
function rand() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}


// Continuous venue rows lining both sides of the streets, shoulder to
// shoulder like Walking Street in the short — no gaps, no towers.
// Landmark plots reserved before venue rows are laid out, sized to fit
// the clear block between Beach Road (x -13.8..-10.2) and Second Road
// (x -4.6..-1.4) and between cross streets — never on a road.
const landmarkPlots = [
  { minX: -9.7, maxX: -5.1, minZ: -7.5, maxZ: -1.5 },   // Central Pattaya
  { minX: -9.7, maxX: -5.1, minZ: -41.0, maxZ: -36.0 }, // Terminal 21
];
function venueRow(x0, z0, x1, z1, facing) {
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
  let t = 0;
  while (t < len - 1.6) {
    const w = 1.8 + rand() * 1.1;
    const cx = x0 + ux * (t + w / 2), cz = z0 + uz * (t + w / 2);
    const alongX = Math.abs(ux) > Math.abs(uz);
    const hw = (alongX ? w : 1.7) / 2, hd = (alongX ? 1.7 : w) / 2;
    const rect = { minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd };
    t += w + 0.55; // real gaps/alleys between venues, not a solid black wall
    // Audit: skip any venue that would sit on a road (rows used to run
    // straight across cross sois and Third Road) or inside a landmark.
    if (hitsRoad(rect) || landmarkPlots.some(p => rectsOverlap(rect, p, 0.1))) continue;
    const b = createBuilding(cx, cz, w, 1.7, 2.6);
    b.rotation.y = facing;
    colliders.push(rect);
  }
}
// Walking Street itself (x=-12): venue fronts ~4.7 apart, wide clear
// pedestrian street between them for walking (was ~1.9, cramped).
venueRow(-15.2, 12, -15.2, 32, Math.PI / 2);
venueRow(-8.8, 12, -8.8, 32, -Math.PI / 2);
// Beach Road (x=-12 north) and Second Road (x=-3), same wide spacing
venueRow(-15.2, -46, -15.2, 10, Math.PI / 2);
venueRow(-8.8, -46, -8.8, 10, -Math.PI / 2);
venueRow(-5.9, -46, -5.9, 20, Math.PI / 2);
venueRow(-0.1, -46, -0.1, 20, -Math.PI / 2);
// Cross streets Klang / Nuea / Tai: fronts ~5.1 apart
for (const cz of [-12, -34, 14]) {
  venueRow(0, cz - 3.4, 20, cz - 3.4, 0);
  venueRow(0, cz + 3.4, 20, cz + 3.4, Math.PI);
}
// East blocks: rows clear of Third Road (x=10) instead of sitting on it
venueRow(3.8, -44, 3.8, 18, Math.PI / 2);
venueRow(7.3, -44, 7.3, 18, -Math.PI / 2);
venueRow(12.7, -44, 12.7, 18, Math.PI / 2);
venueRow(16.9, -44, 16.9, 18, -Math.PI / 2);


// --- Walking Street dressing from the short: red lantern strings across
// the street and a standing crowd on the brick pavement ---
const lanternMat = new THREE.MeshStandardMaterial({ color: 0xff2a3c, emissive: 0xff2a3c, emissiveIntensity: 0.7, roughness: 0.5 });
buildingMats.push(lanternMat);
for (let lz = 14; lz <= 31; lz += 3.4) {
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), lanternMat);
    lantern.scale.y = 0.82;
    lantern.position.set(-14.2 + t * 4.4, 4.35 - Math.sin(t * Math.PI) * 0.35, lz);
    scene.add(lantern);
  }
}
const crowdMats = [0x1f2937, 0x111827, 0x7f1d2d, 0xe5e7eb, 0x334155, 0x9d174d].map(col =>
  new THREE.MeshStandardMaterial({ color: col, roughness: 0.8 }));
const crowdSkin = new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.7 });
// Human scale reference (verified ratios): player/NPCs are 0.41-0.45 tall.
// Venues rise 2.59-4.39 above the road (h 2.7-4.5 at land 1.40, road 1.515),
// so a person is 1/6 to 1/10 of a venue. The facade ground floor is the
// bottom 140/512 = 27% of the front, i.e. 0.71-1.19 high, so a person is
// roughly half the ground-floor/door height. Cars are 0.51 high (person
// 0.84x car roof), songthaews 0.80 (person 0.54x), scooters 0.55 to mirror.
const crowdHairMats = [0x1c1917, 0x3b2f2f, 0x6b4f35, 0x111827].map(col =>
  new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }));
function createCrowdPerson(i) {
  const person = new THREE.Group();
  const shirt = crowdMats[i % crowdMats.length];
  const trousers = crowdMats[(i + 2) % crowdMats.length];
  for (const sx of [-0.038, 0.038]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.25, 8), trousers);
    leg.position.set(sx, 0.125, 0); leg.castShadow = true; person.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 0.10), crowdHairMats[0]);
    shoe.position.set(sx, 0.013, 0.018); person.add(shoe);
  }
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.21, 10), shirt);
  torso.scale.z = 0.62; torso.position.y = 0.355; torso.castShadow = true; person.add(torso);
  for (const sx of [-0.105, 0.105]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.024, 0.22, 8), shirt);
    arm.position.set(sx, 0.35, 0); arm.rotation.z = sx < 0 ? 0.10 : -0.10;
    arm.castShadow = true; person.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.023, 8, 6), crowdSkin);
    hand.position.set(sx * 1.10, 0.235, 0); person.add(hand);
  }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.045, 8), crowdSkin);
  neck.position.y = 0.478; person.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 10), crowdSkin);
  head.scale.y = 1.12; head.position.y = 0.535; head.castShadow = true; person.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.054, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    crowdHairMats[i % crowdHairMats.length]);
  hair.scale.y = 1.05; hair.position.y = 0.543; person.add(hair);
  person.scale.setScalar(0.68 + (i % 5) * 0.02); // 0.41-0.45 incl. hair, same scale as player
  return person;
}
for (let i = 0; i < 42; i++) {
  // Keep both venue-front bands populated and the middle 2.6 units clear
  // for walking; nobody stands in the player's central path.
  const px = i % 2 === 0 ? -14.02 + rand() * 0.58 : -10.56 + rand() * 0.58;
  const pz = 12.7 + rand() * 18.6;
  const person = createCrowdPerson(i);
  person.position.set(px, 1.515, pz);
  person.rotation.y = (i % 2 === 0 ? Math.PI / 2 : -Math.PI / 2) + (rand() - 0.5) * 0.9;
  scene.add(person);
}


// Planters + street lamps: greenery setback and real night lighting pools.
const streetLampLights = [];
const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffd98a, emissiveIntensity: 0.15, roughness: 0.4 });
buildingMats.push(lampHeadMat);
{
  const planterMat = new THREE.MeshStandardMaterial({ color: 0x7a5a42, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3e7d46, roughness: 0.95, flatShading: true });
  const poleMat2 = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.6, metalness: 0.5 });
  for (let z = 13.5; z <= 31; z += 3.5) for (const px of [-14.55, -9.45]) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.9), planterMat);
    box.position.set(px, 1.62, z); box.castShadow = true; scene.add(box);
    const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.30, 1), leafMat);
    bush.scale.set(0.8, 0.65, 1.5); bush.position.set(px, 1.92, z); bush.castShadow = true; scene.add(bush);
    colliders.push({ minX: px - 0.22, maxX: px + 0.22, minZ: z - 0.46, maxZ: z + 0.46 });
  }
  let lampI = 0;
  for (let z = -42; z <= 30; z += 8) for (const px of [-14.35, -9.65]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 2.5, 8), poleMat2);
    pole.position.set(px, 2.75, z); pole.castShadow = true; scene.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.05), poleMat2);
    arm.position.set(px + (px < -12 ? 0.26 : -0.26), 3.98, z); scene.add(arm);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), lampHeadMat);
    head.position.set(px + (px < -12 ? 0.52 : -0.52), 3.92, z); scene.add(head);
    if (lampI++ % 3 === 0) {
      const pl = new THREE.PointLight(0xffd9a0, 0, 9, 1.6);
      pl.position.copy(head.position); scene.add(pl); streetLampLights.push(pl);
    }
    colliders.push({ minX: px - 0.08, maxX: px + 0.08, minZ: z - 0.08, maxZ: z + 0.08 });
  }
}

// --- Real vehicle materials/helpers (Pattaya traffic) ---
const vehicleGlassMat = new THREE.MeshPhysicalMaterial({ color: 0x10202e, roughness: 0.05, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.8, transparent: true, opacity: 0.88 });
const vehicleChromeMat = new THREE.MeshStandardMaterial({ color: 0xd7dde3, roughness: 0.12, metalness: 1.0, envMapIntensity: 1.6 });
const vehicleBlackMat = new THREE.MeshStandardMaterial({ color: 0x14171b, roughness: 0.72, metalness: 0.08 });
const vehicleTireMat = new THREE.MeshStandardMaterial({ color: 0x0b0d0f, roughness: 0.96, metalness: 0 });
const vehicleRimMat = new THREE.MeshStandardMaterial({ color: 0xb9c1c9, roughness: 0.22, metalness: 0.95, envMapIntensity: 1.4 });
const vehicleInteriorMat = new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.92 });
const vehicleHeadlightMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffdf8a, emissiveIntensity: 0.35, roughness: 0.15, metalness: 0.2 });
const vehicleTaillightMat = new THREE.MeshStandardMaterial({ color: 0x8f1016, emissive: 0xff1d25, emissiveIntensity: 0.35, roughness: 0.2 });
const vehicleAmberMat = new THREE.MeshStandardMaterial({ color: 0xb45309, emissive: 0xff8a00, emissiveIntensity: 0.25, roughness: 0.25 });
const vehicleLightMats = [vehicleHeadlightMat, vehicleTaillightMat, vehicleAmberMat];
function vehiclePaint(color, rough = 0.28) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: 0.12, clearcoat: 0.9, clearcoatRoughness: 0.12, envMapIntensity: 1.25 });
}
function vBox(parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
function vCyl(parent, r1, r2, h, mat, x, y, z, rx = 0, ry = 0, rz = 0, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
// Extrude a side profile (points are [z,y]) across width x: gives real
// sloped bonnet/boot/windscreen silhouettes instead of stacked boxes.
function vProfile(parent, pts, width, mat) {
  const shape = new THREE.Shape();
  pts.forEach(([z, y], i) => i ? shape.lineTo(z, y) : shape.moveTo(z, y));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2, steps: 1 });
  geo.translate(0, 0, -width / 2); geo.rotateY(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
function makeWheel(radius = 0.16, width = 0.11) {
  const wheel = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.78, radius * 0.30, 10, 24), vehicleTireMat);
  tire.rotation.y = Math.PI / 2; tire.castShadow = true; wheel.add(tire);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width * 0.72, 20), vehicleRimMat);
  rim.rotation.z = Math.PI / 2; rim.castShadow = true; wheel.add(rim);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, radius * 1.08, radius * 0.16), vehicleRimMat);
    spoke.rotation.x = i * Math.PI / 5; wheel.add(spoke);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.20, radius * 0.20, width * 0.9, 12), vehicleBlackMat);
  hub.rotation.z = Math.PI / 2; wheel.add(hub);
  return wheel;
}
function addWheels(parent, x, y, zFront, zRear, radius = 0.16, width = 0.11) {
  const wheels = [];
  for (const sx of [-x, x]) for (const z of [zFront, zRear]) {
    // dark wheel-arch disc behind each tyre
    const arch = new THREE.Mesh(new THREE.CircleGeometry(radius * 1.22, 20), vehicleBlackMat);
    arch.position.set(sx * 0.99, y + 0.015, z); arch.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    parent.add(arch);
    const w = makeWheel(radius, width); w.position.set(sx, y, z); parent.add(w); wheels.push(w);
  }
  return wheels;
}
function addPlate(parent, y, z, ry = 0) {
  const plate = vBox(parent, 0.30, 0.09, 0.015, new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.45 }), 0, y, z, 0, ry);
  vBox(parent, 0.20, 0.035, 0.017, vehicleBlackMat, 0, y, z + (ry ? -0.002 : 0.002), 0, ry);
  return plate;
}
function addLightPair(parent, mat, y, z, spread = 0.24, w = 0.17) {
  for (const sx of [-spread, spread]) {
    vBox(parent, w + 0.035, 0.095, 0.035, vehicleBlackMat, sx, y, z);
    vBox(parent, w, 0.065, 0.045, mat, sx, y, z + (z > 0 ? 0.008 : -0.008));
  }
}

// --- Boats in Pattaya Bay ---
const boats = [];
function createBoat(x, z, kind = 0) {
  const group = new THREE.Group();
  const hullCols = [0xf4f6f8, 0x0e6ba8, 0xf4f6f8, 0x123c5e];
  const stripeCols = [0x0e7cc4, 0xf2b705, 0xe33e4e, 0x19b5a6];
  const hullMat = vehiclePaint(hullCols[kind % 4], 0.32);
  const stripeMat = vehiclePaint(stripeCols[kind % 4], 0.35);
  // Tapered hull: wide stern, raised pointed bow (+Z), raked keel.
  vProfile(group, [[-1.55,0.28],[-1.55,-0.18],[-0.7,-0.34],[0.75,-0.30],[1.45,0.02],[1.72,0.38],[1.25,0.46],[-1.25,0.46]], 0.92, hullMat);
  vProfile(group, [[-1.56,0.16],[-1.56,0.02],[0.8,-0.02],[1.48,0.24],[1.62,0.36],[1.2,0.30],[-1.25,0.30]], 0.96, stripeMat);
  vBox(group, 0.98, 0.07, 2.75, new THREE.MeshStandardMaterial({ color: 0xd8cfc0, roughness: 0.75 }), 0, 0.50, -0.12); // deck
  // Cabin with wraparound tinted windows and white roof
  vProfile(group, [[-0.72,0.52],[-0.66,1.02],[-0.25,1.16],[0.55,1.13],[0.88,0.78],[0.92,0.52]], 0.74, hullMat);
  vProfile(group, [[-0.58,0.78],[-0.52,1.00],[-0.18,1.10],[0.48,1.08],[0.76,0.82],[0.78,0.78]], 0.77, vehicleGlassMat);
  vBox(group, 0.86, 0.07, 1.55, hullMat, 0, 1.20, 0.02);
  vBox(group, 0.50, 0.10, 0.42, vehicleBlackMat, 0, 1.30, -0.18); // radar / AC pod
  vCyl(group, 0.018, 0.018, 0.85, vehicleChromeMat, 0.30, 1.62, -0.48, 0, 0, -0.08, 8); // antenna
  vCyl(group, 0.035, 0.035, 0.55, vehicleChromeMat, -0.28, 1.48, -0.50, 0, 0, 0.05, 8); // mast
  // Stainless bow rails
  for (const sx of [-0.40, 0.40]) {
    vCyl(group, 0.016, 0.016, 1.05, vehicleChromeMat, sx, 0.78, 0.92, Math.PI/2 - 0.16, 0, 0, 8);
    for (const pz of [0.55, 0.95, 1.30]) vCyl(group, 0.014, 0.014, 0.30, vehicleChromeMat, sx, 0.66, pz, 0, 0, 0, 8);
  }
  // Life ring, fenders, nav lights
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.045, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 }));
  ring.position.set(0.43, 0.88, -0.55); ring.rotation.y = Math.PI/2; ring.castShadow = true; group.add(ring);
  for (const sx of [-0.52, 0.52]) for (const pz of [-0.85, 0.05])
    vCyl(group, 0.07, 0.07, 0.34, vehicleBlackMat, sx, 0.22, pz, 0, 0, 0, 10);
  vBox(group, 0.05, 0.05, 0.05, vehicleTaillightMat, -0.42, 0.72, 1.22);
  const greenNav = new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 0.5 });
  vehicleLightMats.push(greenNav);
  vBox(group, 0.05, 0.05, 0.05, greenNav, 0.42, 0.72, 1.22);
  // Twin outboard motors at the stern
  for (const sx of [-0.24, 0.24]) {
    vBox(group, 0.20, 0.34, 0.24, vehicleBlackMat, sx, 0.34, -1.68);
    vBox(group, 0.16, 0.12, 0.20, vehiclePaint(0x1f4e79, 0.4), sx, 0.56, -1.68);
    vBox(group, 0.05, 0.42, 0.10, vehicleBlackMat, sx, -0.02, -1.72);
  }
  // Foam wake trailing behind
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 3.4),
    new THREE.MeshBasicMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.34, depthWrite: false }));
  wake.rotation.x = -Math.PI/2; wake.position.set(0, -0.30, -3.15); group.add(wake);
  group.position.set(x, -0.05, z);
  group.rotation.y = rand() * Math.PI;
  scene.add(group);
  boats.push({ mesh: group, baseZ: z, offset: rand() * Math.PI * 2 });
}

createBoat(-26, -18, 0);
createBoat(-30, 5, 1);
createBoat(-24, 24, 2);
createBoat(-34, -35, 3);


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
    pos: [-7.4, 6.5, -4.5],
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
    pos: [-7.4, 6.0, -38.5],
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
for (const sx of [-3.6, 3.6]) {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x5b4a3a, roughness: 0.9 }));
  post.position.set(-16.5 + sx * Math.cos(-0.35), 4.4, 34 - sx * Math.sin(-0.35));
  scene.add(post);
}

// 2. Sanctuary of Truth stylized spire
const templeBase = new THREE.Mesh(
  new THREE.ConeGeometry(3.2, 7.5, 4),
  new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.8, flatShading: true })
);
templeBase.position.set(-15, 4.8, -62);
templeBase.castShadow = true;
scene.add(templeBase);

// 3. Central Pattaya Mall block — was 5.5x7.5 at (-9,-10), sitting on
// Beach Road and Klang with Beach Road cars clipping through its west
// edge. Now fits its reserved plot between Beach/Second Roads and
// between Klang/soi cross streets, clear of every road and traffic lane.
createBuilding(-7.4, -4.5, 4.6, 6.0, 6.2, 0xdfe6ea); colliders.push({minX:-9.7,maxX:-5.1,minZ:-7.5,maxZ:-1.5});

// 4. Terminal 21 block + Airplane — was 5.0x5.5 at (-6,-34), overlapping
// Second Road and Pattaya Nuea. Now on its reserved plot north of Nuea,
// clear of Beach/Second Roads and the cross sois.
createBuilding(-7.4, -38.5, 4.6, 5.0, 5.5, 0xe8dcc8); colliders.push({minX:-9.7,maxX:-5.1,minZ:-41.0,maxZ:-36.0});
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
planeGroup.position.set(-7.4, 6.9, -38.5); // roof display, was parked on Pattaya Nuea road
planeGroup.rotation.y = 0.4;
scene.add(planeGroup);

// 7. Moving Cars on Beach Rd & Second Rd — detailed Pattaya traffic:
// sedans, a pickup and a taxi with clearcoat paint, glasshouse, chrome,
// LED lights, mirrors, plates and spinning alloy wheels.
const cars = [];
const carColors = [0xf2f4f6, 0x15181d, 0xb9c1c9, 0x9e1b24, 0x1450a0, 0x3c4652, 0xf7c948, 0xe8e8e8];
const wheelGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.12, 12);
wheelGeo.rotateZ(Math.PI / 2);
const wheelMat = vehicleTireMat;
const glassMat = vehicleGlassMat;
const headlightMat = vehicleHeadlightMat;
const taillightMat = vehicleTaillightMat;

for (let i = 0; i < 8; i++) {
  const car = new THREE.Group();
  const paint = vehiclePaint(carColors[i % carColors.length]);
  const isPickup = i === 3, isTaxi = i === 6;
  // Lower body: sloped bonnet, shoulder line, short boot / pickup bed
  if (isPickup) {
    vProfile(car, [[-0.86,0.18],[-0.88,0.52],[-0.20,0.54],[-0.12,0.40],[0.42,0.42],[0.78,0.36],[0.90,0.24],[0.88,0.16]], 0.76, paint);
    vBox(car, 0.66, 0.05, 0.62, vehicleBlackMat, 0, 0.50, -0.55); // open bed floor
    for (const sx of [-0.36, 0.36]) vBox(car, 0.05, 0.16, 0.66, paint, sx, 0.56, -0.55);
    vBox(car, 0.74, 0.16, 0.05, paint, 0, 0.56, -0.87);
  } else {
    vProfile(car, [[-0.88,0.17],[-0.90,0.42],[-0.62,0.50],[0.30,0.52],[0.72,0.44],[0.92,0.30],[0.90,0.17]], 0.76, paint);
  }
  // Glasshouse with painted roof and pillars
  const cabZ = isPickup ? 0.18 : -0.04, cabLen = isPickup ? 0.62 : 0.92;
  vProfile(car, [[cabZ-cabLen/2,0.50],[cabZ-cabLen/2+0.16,0.76],[cabZ+cabLen/2-0.20,0.78],[cabZ+cabLen/2,0.52]], 0.68, vehicleGlassMat);
  vBox(car, 0.66, 0.045, cabLen * 0.62, paint, 0, 0.795, cabZ - 0.02);
  for (const sx of [-0.345, 0.345]) {
    vBox(car, 0.025, 0.28, 0.05, paint, sx, 0.64, cabZ - cabLen/2 + 0.10, 0.35); // A-pillar
    vBox(car, 0.025, 0.27, 0.045, vehicleBlackMat, sx, 0.64, cabZ + 0.02);       // B-pillar
    vBox(car, 0.025, 0.28, 0.06, paint, sx, 0.64, cabZ + cabLen/2 - 0.10, -0.35); // C-pillar
    // mirrors, door handles, side skirt, chrome window strip
    vBox(car, 0.10, 0.07, 0.05, paint, sx * 1.16, 0.62, cabZ + cabLen/2 - 0.04);
    vBox(car, 0.02, 0.025, 0.13, vehicleChromeMat, sx * 1.02, 0.46, 0.18);
    vBox(car, 0.02, 0.025, 0.13, vehicleChromeMat, sx * 1.02, 0.46, -0.28);
    vBox(car, 0.03, 0.09, 1.05, vehicleBlackMat, sx * 1.01, 0.16, 0);
    vBox(car, 0.015, 0.02, cabLen * 0.9, vehicleChromeMat, sx * 1.01, 0.525, cabZ);
  }
  if (isTaxi) { // roof sign
    vBox(car, 0.34, 0.11, 0.16, new THREE.MeshStandardMaterial({ color: 0xfff7cc, emissive: 0xffd54d, emissiveIntensity: 0.55 }), 0, 0.89, -0.02);
    vehicleLightMats.push(car.children[car.children.length - 1].material);
  }
  // Front: grille, chrome bar, LED headlights, bumper, plate, fog lamps
  vBox(car, 0.52, 0.13, 0.04, vehicleBlackMat, 0, 0.33, 0.905);
  vBox(car, 0.56, 0.025, 0.045, vehicleChromeMat, 0, 0.40, 0.91);
  addLightPair(car, vehicleHeadlightMat, 0.40, 0.90, 0.27, 0.18);
  vBox(car, 0.78, 0.13, 0.07, paint, 0, 0.18, 0.90);
  vBox(car, 0.60, 0.06, 0.05, vehicleBlackMat, 0, 0.13, 0.93);
  for (const sx of [-0.28, 0.28]) vCyl(car, 0.035, 0.035, 0.03, vehicleHeadlightMat, sx, 0.19, 0.94, Math.PI/2, 0, 0, 12);
  addPlate(car, 0.27, 0.945);
  // Rear: full-width tail-light bar, bumper, plate, exhaust
  addLightPair(car, vehicleTaillightMat, 0.42, -0.90, 0.26, 0.20);
  vBox(car, 0.34, 0.035, 0.04, vehicleTaillightMat, 0, 0.42, -0.905);
  vBox(car, 0.78, 0.14, 0.07, paint, 0, 0.19, -0.90);
  addPlate(car, 0.30, -0.945, Math.PI);
  vCyl(car, 0.035, 0.04, 0.12, vehicleChromeMat, 0.26, 0.12, -0.94, Math.PI/2, 0, 0, 12);
  const wheels = addWheels(car, 0.39, 0.165, 0.58, -0.58, 0.165, 0.12);

  const onBeachRd = i % 2 === 0;
  const x = onBeachRd ? -12 : -3;
  const z = -42 + i * 10;
  car.scale.setScalar(0.62); car.position.set(x, 1.5, z); // roof 0.51 vs person 0.43
  if (!onBeachRd) car.rotation.y = Math.PI;
  scene.add(car);
  cars.push({ mesh: car, dir: onBeachRd ? 1 : -1, speed: 4 + (i % 3), wheels });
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

  // Parked motorbikes/scooters lining the kerbs — detailed scooters with
  // leg shield, floorboard, seat, handlebar mirrors, exhaust and lean.
  const bikeCols = [0xc1272d, 0x14477d, 0x22262b, 0xe8e8e8, 0x0f8a6d, 0xe4572e, 0x7c3aed, 0xf2b705];
  const helmetCols = [0xf43f5e, 0x2563eb, 0xfacc15, 0x111827];
  let bikeI = 0;
  for (const bx of [-10.02, -4.88, -1.12, 8.12]) {
    for (let z = -44; z <= 8; z += 3.4) {
      if ((bikeI * 29) % 7 === 0) { bikeI++; continue; }
      const bike = new THREE.Group();
      const paint = vehiclePaint(bikeCols[bikeI % bikeCols.length], 0.35);
      // Scooter body profile: front leg shield, low floor, raised tail
      vProfile(bike, [[0.42,0.16],[0.46,0.58],[0.34,0.72],[0.20,0.50],[0.02,0.34],[-0.38,0.42],[-0.50,0.58],[-0.52,0.34],[-0.34,0.18]], 0.17, paint);
      vBox(bike, 0.20, 0.035, 0.34, vehicleBlackMat, 0, 0.30, 0.02); // floorboard
      vProfile(bike, [[-0.50,0.56],[-0.46,0.66],[-0.02,0.68],[0.10,0.60],[0.04,0.54]], 0.19, vehicleInteriorMat); // seat
      vCyl(bike, 0.022, 0.022, 0.34, vehicleChromeMat, 0, 0.82, 0.34, 0.5, 0, 0, 8); // steering column
      vCyl(bike, 0.018, 0.018, 0.42, vehicleBlackMat, 0, 0.94, 0.27, 0, 0, Math.PI/2, 8); // handlebar
      for (const sx of [-0.24, 0.24]) { // mirrors
        vCyl(bike, 0.010, 0.010, 0.20, vehicleBlackMat, sx * 0.82, 1.02, 0.27, 0, 0, sx > 0 ? -0.5 : 0.5, 6);
        vBox(bike, 0.11, 0.07, 0.02, vehicleBlackMat, sx, 1.11, 0.27);
        vBox(bike, 0.09, 0.05, 0.012, vehicleChromeMat, sx, 1.11, 0.255);
      }
      vCyl(bike, 0.055, 0.065, 0.05, vehicleHeadlightMat, 0, 0.72, 0.46, Math.PI/2, 0, 0, 14); // headlamp
      vBox(bike, 0.10, 0.05, 0.03, vehicleTaillightMat, 0, 0.58, -0.53);
      addPlate(bike, 0.42, -0.545, Math.PI);
      // Front/rear mudguards, exhaust, engine case, kickstand
      const fg = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 6, 14, Math.PI * 0.85), paint);
      fg.position.set(0, 0.15, 0.42); fg.rotation.y = Math.PI/2; fg.rotation.x = 0.25; fg.castShadow = true; bike.add(fg);
      const rg = fg.clone(); rg.position.z = -0.42; rg.rotation.x = -0.2; bike.add(rg);
      vCyl(bike, 0.045, 0.055, 0.42, vehicleChromeMat, 0.13, 0.20, -0.28, Math.PI/2, 0, 0, 12); // exhaust
      vCyl(bike, 0.09, 0.09, 0.10, vehicleBlackMat, 0, 0.22, -0.30, 0, 0, Math.PI/2, 14); // engine
      vCyl(bike, 0.012, 0.012, 0.34, vehicleBlackMat, -0.14, 0.14, -0.05, 0, 0, 0.65, 6); // stand
      const wf = makeWheel(0.155, 0.07); wf.position.set(0, 0.155, 0.42); bike.add(wf);
      const wb = makeWheel(0.155, 0.07); wb.position.set(0, 0.155, -0.42); bike.add(wb);
      if (bikeI % 3 === 0) { // helmet resting on the seat
        const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 10, 0, Math.PI*2, 0, Math.PI*0.62),
          vehiclePaint(helmetCols[bikeI % helmetCols.length], 0.25));
        helmet.position.set(0, 0.70, -0.30); helmet.castShadow = true; bike.add(helmet);
        vBox(bike, 0.16, 0.035, 0.03, vehicleGlassMat, 0, 0.72, -0.20);
      }
      bike.scale.setScalar(0.48); bike.position.set(bx + ((bikeI * 13) % 5 - 2) * 0.05, 1.46, z); // mirror 0.55, seat 0.33
      bike.rotation.y = ((bikeI * 17) % 10 - 5) * 0.05;
      bike.rotation.z = 0.055; // parked lean on the stand
      scene.add(bike);
      bikeI++;
    }
  }

  // Blue songthaew baht buses — detailed Pattaya pickup conversions:
  // cab with glasshouse, open bench bed, canopy, rails, passengers, step.
  const bahtBlue = vehiclePaint(0x1450a0, 0.38);
  const bahtLightBlue = vehiclePaint(0x1b6ac9, 0.45);
  for (let i = 0; i < 4; i++) {
    const bus = new THREE.Group();
    // Pickup cab + bonnet profile
    vProfile(bus, [[0.42,0.18],[0.44,0.78],[0.62,1.02],[1.02,1.04],[1.18,0.72],[1.52,0.62],[1.66,0.40],[1.64,0.18]], 0.80, bahtBlue);
    vProfile(bus, [[0.52,0.80],[0.68,1.00],[0.98,1.01],[1.10,0.80]], 0.83, vehicleGlassMat); // windscreen/side glass
    vBox(bus, 0.82, 0.05, 0.62, bahtBlue, 0, 1.065, 0.80); // cab roof
    for (const sx of [-0.42, 0.42]) {
      vBox(bus, 0.10, 0.07, 0.05, bahtBlue, sx * 1.08, 0.82, 1.08); // mirrors
      vBox(bus, 0.02, 0.025, 0.13, vehicleChromeMat, sx, 0.68, 0.72); // handle
      vBox(bus, 0.03, 0.10, 0.55, vehicleBlackMat, sx, 0.20, 0.95); // side step/skirt
    }
    vBox(bus, 0.56, 0.16, 0.04, vehicleBlackMat, 0, 0.42, 1.655); // grille
    vBox(bus, 0.60, 0.03, 0.045, vehicleChromeMat, 0, 0.52, 1.66);
    addLightPair(bus, vehicleHeadlightMat, 0.52, 1.65, 0.29, 0.17);
    vBox(bus, 0.84, 0.14, 0.08, vehicleBlackMat, 0, 0.20, 1.65); // bumper
    addPlate(bus, 0.31, 1.70);
    // Open passenger bed: floor, low side walls, white stripe, bench seats
    vBox(bus, 0.86, 0.10, 1.95, bahtBlue, 0, 0.34, -0.55);
    for (const sx of [-0.42, 0.42]) {
      vBox(bus, 0.045, 0.34, 1.95, bahtBlue, sx, 0.55, -0.55);
      vBox(bus, 0.05, 0.09, 1.95, new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.5 }), sx, 0.66, -0.55);
      vBox(bus, 0.20, 0.055, 1.70, new THREE.MeshStandardMaterial({ color: 0x6d4c2f, roughness: 0.85 }), sx * 0.72, 0.58, -0.55); // bench
      vBox(bus, 0.045, 0.30, 1.70, vehicleBlackMat, sx * 0.88, 0.78, -0.55); // bench back pads
    }
    // Canopy on steel posts with side rails
    for (const px of [-0.42, 0.42]) for (const pz of [-1.48, -0.55, 0.38])
      vCyl(bus, 0.022, 0.022, 0.72, vehicleChromeMat, px, 0.94, pz, 0, 0, 0, 8);
    for (const px of [-0.42, 0.42])
      vCyl(bus, 0.016, 0.016, 1.90, vehicleChromeMat, px, 1.12, -0.55, Math.PI/2, 0, 0, 8);
    vProfile(bus, [[-1.58,1.28],[-1.52,1.40],[0.42,1.40],[0.48,1.28]], 0.96, bahtLightBlue); // canopy roof
    vBox(bus, 0.70, 0.16, 0.03, new THREE.MeshStandardMaterial({ color: 0xfff7cc, emissive: 0xffd54d, emissiveIntensity: 0.35 }), 0, 1.18, 0.47); // route sign
    vehicleLightMats.push(bus.children[bus.children.length - 1].material);
    // Seated passengers silhouettes on both benches
    const riderCols = [0x334155, 0x9d174d, 0xe5e7eb, 0x14532d];
    for (let rI = 0; rI < 4; rI++) {
      const sx = rI % 2 ? 0.30 : -0.30, pz = -1.15 + Math.floor(rI / 2) * 0.85 + i * 0.08;
      const torso = vBox(bus, 0.15, 0.24, 0.11, new THREE.MeshStandardMaterial({ color: riderCols[(rI + i) % 4], roughness: 0.85 }), sx, 0.76, pz);
      torso.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), crowdSkin);
      head.position.set(sx, 0.945, pz); head.castShadow = true; bus.add(head);
      vBox(bus, 0.13, 0.07, 0.26, vehicleBlackMat, sx, 0.60, pz + (sx > 0 ? -0.05 : 0.05)); // legs
    }
    // Rear step, tail lights, mudflaps, plate
    vBox(bus, 0.72, 0.05, 0.24, vehicleBlackMat, 0, 0.24, -1.62);
    addLightPair(bus, vehicleTaillightMat, 0.48, -1.54, 0.32, 0.14);
    addPlate(bus, 0.36, -1.565, Math.PI);
    for (const sx of [-0.40, 0.40]) vBox(bus, 0.20, 0.24, 0.03, vehicleBlackMat, sx, 0.16, -1.18);
    const wheels = addWheels(bus, 0.42, 0.19, 1.12, -0.98, 0.19, 0.13);
    const onBeach = i % 2 === 0;
    bus.scale.setScalar(0.57); bus.position.set(onBeach ? -11.6 : -3.4, 1.5, -38 + i * 15); // canopy 0.80 vs person 0.43
    if (!onBeach) bus.rotation.y = Math.PI;
    scene.add(bus);
    cars.push({ mesh: bus, dir: onBeach ? 1 : -1, speed: 3.2 + i * 0.4, wheels });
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
  dayTop: new THREE.Color(0x2e6cb5), dayHor: new THREE.Color(0xcfe6f5),
  duskTop: new THREE.Color(0x46589e), duskHor: new THREE.Color(0xf6a45c),
  nightTop: new THREE.Color(0x050818), nightHor: new THREE.Color(0x1a1440),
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
  skyMat.uniforms.cloudAmount.value = daylight;
  streetLampLights.forEach((pl) => { pl.intensity = darkness * 14; });
  oceanMat.color.setHex(0x0d2f4a).lerp(new THREE.Color(0x2a8fb0), daylight);

  // Lighting follows the same elevation: warm low sun with long shadows,
  // cool moonlight with its own shadows at night.
  sunLight.position.copy(_sunDir).multiplyScalar(90);
  sunLight.color.copy(skyMat.uniforms.sunColor.value);
  sunLight.intensity = 3.4 * Math.pow(Math.max(sunY, 0), 0.55);
  sunLight.castShadow = sunY > -0.03;
  moonLight.position.copy(_moonDir).multiplyScalar(90);
  moonLight.intensity = 0.85 * darkness * smooth01(0.0, 0.3, _moonDir.y);
  moonLight.castShadow = sunY <= -0.03 && _moonDir.y > 0.05;
  ambientLight.color.copy(skyPalette.ambNight).lerp(skyPalette.ambDay, daylight);
  ambientLight.intensity = 0.30 + daylight * 0.48 + dusk * 0.06;
  hemiLight.color.copy(skyPalette.hemiNight).lerp(skyPalette.hemiDay, daylight);
  hemiLight.intensity = 0.32 + daylight * 0.68;
  renderer.toneMappingExposure = 0.98 + daylight * 0.22 + dusk * 0.04;
  scene.environmentIntensity = 0.16 + daylight * 0.34;

  // Windows light up as daylight fades.
  const windowGlow = 0.07 + (1 - daylight) * 1.05; // facades readable by day, neon by night; roofs have no emissive // LED facades glow day and night, strongest after dark like the short
  buildingMats.forEach((m) => { m.emissiveIntensity = windowGlow; });
  vehicleLightMats.forEach((m) => { m.emissiveIntensity = 0.30 + (1 - daylight) * 2.1; });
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
  clockDuration = Math.min(1.8, 0.85 + clockDelta * 0.075); // snappy: click reads immediately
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

// Human proportions built 0.61 tall, then scaled 0.70 to 0.43 in the city:
// about half the ground-floor/door height, 0.84x a car roof, 1/6-1/10 of
// a venue. At full 0.61 the character looked giant against the buildings.
const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.094, 0.22, 12), shirtMat);
torso.scale.z = 0.62;
torso.position.y = 0.365;
torso.castShadow = true;

const head = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 12), skinMat);
head.scale.y = 1.12;
head.position.y = 0.545;
head.castShadow = true;

const cap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.48), capMat);
cap.position.y = 0.555;
const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.012, 0.07), capMat);
capBrim.position.set(0, 0.568, 0.065);

// Limbs pivot at hip/shoulder so the walk cycle actually swings.
function makeLimb(r1, r2, len, mat, endMat, endSize) {
  const pivot = new THREE.Group();
  const limb = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, len, 10), mat);
  limb.position.y = -len / 2; limb.castShadow = true; pivot.add(limb);
  const end = new THREE.Mesh(new THREE.BoxGeometry(...endSize), endMat);
  end.position.set(0, -len - 0.012, endSize[2] * 0.22); end.castShadow = true; pivot.add(end);
  return pivot;
}
const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
const leftLeg = makeLimb(0.030, 0.026, 0.235, pantsMat, shoeMat, [0.055, 0.028, 0.105]);
leftLeg.position.set(-0.042, 0.255, 0);
const rightLeg = makeLimb(0.030, 0.026, 0.235, pantsMat, shoeMat, [0.055, 0.028, 0.105]);
rightLeg.position.set(0.042, 0.255, 0);
const leftArm = makeLimb(0.024, 0.020, 0.215, shirtMat, skinMat, [0.038, 0.045, 0.038]);
leftArm.position.set(-0.112, 0.455, 0); leftArm.rotation.z = 0.10;
const rightArm = makeLimb(0.024, 0.020, 0.215, shirtMat, skinMat, [0.038, 0.045, 0.038]);
rightArm.position.set(0.112, 0.455, 0); rightArm.rotation.z = -0.10;
const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.05, 10), skinMat);
neck.position.y = 0.492;
const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.098, 0.09, 12), pantsMat);
shorts.scale.z = 0.62; shorts.position.y = 0.272;

const ring = new THREE.Mesh(
  new THREE.RingGeometry(0.16, 0.205, 32),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
);
ring.rotation.x = -Math.PI / 2;
ring.position.y = 0.012;

player.add(torso, head, cap, capBrim, leftLeg, rightLeg, leftArm, rightArm, neck, shorts, ring);
player.scale.setScalar(0.70); // 0.61 built height -> 0.43 city height
player.position.set(-12, 1.515, 15);
scene.add(player);

// Keyboard & Walk Mode State
const keys = {};
let walkMode = false;
let playerVelY = 0;
const walkModeBtn = document.getElementById('walk-mode-btn');

// Close third-person walk camera: near the character, not far above/behind.
const WALK_CAM_DISTANCE = 1.7; // near the 0.43 character, not giant close-up
const WALK_CAM_HEIGHT = 0.78;
const WALK_CAM_MIN_DISTANCE = 0.5;

function desiredWalkCameraPosition() {
  const backX = -Math.sin(player.rotation.y);
  const backZ = -Math.cos(player.rotation.y);
  // Slight shoulder offset so the character does not block the centre view.
  const rightX = Math.cos(player.rotation.y);
  const rightZ = -Math.sin(player.rotation.y);
  let distance = WALK_CAM_DISTANCE;
  const offsetX = backX * distance + rightX * 0.20;
  const offsetZ = backZ * distance + rightZ * 0.20;
  // Pull the camera in before it enters a building/prop collider, instead
  // of clipping through the wall behind the character.
  const steps = 24;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = player.position.x + offsetX * t;
    const z = player.position.z + offsetZ * t;
    const hit = colliders.some(c =>
      x > c.minX - 0.18 && x < c.maxX + 0.18 &&
      z > c.minZ - 0.18 && z < c.maxZ + 0.18);
    if (hit) {
      distance = Math.max(WALK_CAM_MIN_DISTANCE, WALK_CAM_DISTANCE * (i - 1) / steps);
      break;
    }
  }
  const scale = distance / WALK_CAM_DISTANCE;
  return new THREE.Vector3(
    player.position.x + offsetX * scale,
    player.position.y + WALK_CAM_HEIGHT,
    player.position.z + offsetZ * scale
  );
}

function setWalkMode(on) {
  walkMode = on;
  walkModeBtn.classList.toggle('active', walkMode);
  walkModeBtn.textContent = walkMode ? 'Overview (Esc)' : 'Walk Mode (WASD)';
  camera.fov = walkMode ? WALK_FOV : OVERVIEW_FOV;
  camera.updateProjectionMatrix();
  // OrbitControls minDistance was 3.0, which kept pushing the walk camera
  // away from the character every frame; allow the close follow distance.
  controls.minDistance = walkMode ? 0.8 : 3.0;
  if (walkMode) {
    targetCamPos = desiredWalkCameraPosition();
    targetLookAt = player.position.clone().add(new THREE.Vector3(0, 0.26, 0));
  } else {
    targetCamPos = new THREE.Vector3(-54, 47, 66); // back to overview
    targetLookAt = new THREE.Vector3(0, 2, 0);
  }
}
walkModeBtn.addEventListener('click', () => setWalkMode(!walkMode));

// Default view: character, not top view. Start in walk mode with the close
// third-person camera already behind the character on the first frame;
// the Overview button (or Esc) toggles to the top/overview view.
setWalkMode(true);
camera.position.copy(desiredWalkCameraPosition());
controls.target.copy(player.position).add(new THREE.Vector3(0, 0.26, 0));
targetCamPos = null;
targetLookAt = null;

window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Escape' && walkMode) setWalkMode(false);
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

  const prevX = player.position.x;
  const prevZ = player.position.z;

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

    const speed = (keys['ShiftLeft'] || keys['ShiftRight']) ? 4.2 : 2.2; // scaled to 0.43 character
    const step = moveDir.clone().multiplyScalar(speed * dt);
    const PR = 0.15;
    const blocked = (x, z) => colliders.some(c =>
      x > c.minX - PR && x < c.maxX + PR && z > c.minZ - PR && z < c.maxZ + PR);
    if (!blocked(player.position.x + step.x, player.position.z)) player.position.x += step.x;
    if (!blocked(player.position.x, player.position.z + step.z)) player.position.z += step.z;
    player.position.x = THREE.MathUtils.clamp(player.position.x, -22, 27);
    player.position.z = THREE.MathUtils.clamp(player.position.z, -70, 85);

    // Face movement direction
    const targetAngle = Math.atan2(moveDir.x, moveDir.z);
    player.rotation.y = targetAngle;

    // Walking limb swing
    const swing = Math.sin(t * 11) * 0.55;
    torso.position.y = 0.365 + Math.abs(Math.sin(t * 11)) * 0.018; // bob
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
  const groundY = groundHeightAt(player.position.x, player.position.z);
  if (keys['Space'] && player.position.y <= groundY + 0.02) playerVelY = 3.2;
  playerVelY -= 14 * dt;
  player.position.y += playerVelY * dt;
  if (player.position.y < groundY) { player.position.y = groundY; playerVelY = 0; }

  // Keep camera following player's movement without rotating in circles
  if (walkMode && !targetCamPos) {
    const dx = player.position.x - prevX;
    const dz = player.position.z - prevZ;
    camera.position.x += dx;
    camera.position.z += dz;
    controls.target.lerp(
      new THREE.Vector3(player.position.x, player.position.y + 0.26, player.position.z),
      1 - Math.exp(-14 * dt)
    );
  }

  // Moving Cars
  cars.forEach((c) => {
    c.mesh.position.z += c.dir * c.speed * dt;
    if (c.wheels) c.wheels.forEach((w) => { w.rotation.x += c.speed * dt / 0.17; });
    if (Math.abs(player.position.x - c.mesh.position.x) < 0.65 &&
        Math.abs(player.position.z - c.mesh.position.z) < 1.15)
      player.position.x = c.mesh.position.x + (player.position.x >= c.mesh.position.x ? 0.65 : -0.65);
    // Traffic stops before Walking Street (z>=12 is pedestrian): no cars
    // driving through the spawn / crowd any more.
    if (c.mesh.position.z > 9) c.mesh.position.z = -46;
    if (c.mesh.position.z < -46) c.mesh.position.z = 9;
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
    camera.position.lerp(targetCamPos, 0.13);
    controls.target.lerp(targetLookAt, 0.13);
    if (camera.position.distanceTo(targetCamPos) < 0.25) {
      targetCamPos = null;
      targetLookAt = null;
    }
  }

  controls.update();
  renderer.render(scene, camera);
}

animate();
