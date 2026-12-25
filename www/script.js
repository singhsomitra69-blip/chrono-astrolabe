const canvas = document.getElementById("sim-canvas");
const ctx = canvas.getContext("2d");

let width, height;
function resize() {
  width = canvas.width = window.innerWidth;
  height = canvas.height = window.innerHeight;
}
window.addEventListener("resize", resize);
resize();

// Simulation Parameters
let massScale = 150;
let speedMultiplier = 1.0;
let currentMode = "binary";
let simTime = 0;
const G = 0.075;
const softening = 3.8;

// 3D Camera State
let rotY = 0.6;
let rotX = 0.55;
let zoom = 1.0;
let isDragging = false;
let lastMouse = { x: 0, y: 0 };
let lastPinchDist = null;

// --- Desktop & Touch Camera Controls ---
canvas.addEventListener("mousedown", (e) => {
  isDragging = true;
  lastMouse = { x: e.clientX, y: e.clientY };
});
window.addEventListener("mouseup", () => (isDragging = false));
window.addEventListener("mousemove", (e) => {
  if (!isDragging) return;
  rotY += (e.clientX - lastMouse.x) * 0.007;
  rotX = Math.max(-1.4, Math.min(1.4, rotX + (e.clientY - lastMouse.y) * 0.007));
  lastMouse = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
    zoom = Math.max(0.35, Math.min(3.5, zoom * zoomFactor));
  },
  { passive: false }
);

function getTouchDistance(touches) {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.sqrt(dx * dx + dy * dy);
}

canvas.addEventListener(
  "touchstart",
  (e) => {
    e.preventDefault();
    if (e.touches.length === 1) {
      isDragging = true;
      lastMouse = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    } else if (e.touches.length === 2) {
      isDragging = false;
      lastPinchDist = getTouchDistance(e.touches);
    }
  },
  { passive: false }
);

canvas.addEventListener(
  "touchmove",
  (e) => {
    e.preventDefault();
    if (e.touches.length === 1 && isDragging) {
      const x = e.touches[0].clientX;
      const y = e.touches[0].clientY;
      rotY += (x - lastMouse.x) * 0.008;
      rotX = Math.max(-1.4, Math.min(1.4, rotX + (y - lastMouse.y) * 0.008));
      lastMouse = { x, y };
    } else if (e.touches.length === 2 && lastPinchDist !== null) {
      const newDist = getTouchDistance(e.touches);
      zoom = Math.max(0.35, Math.min(3.5, zoom * (newDist / lastPinchDist)));
      lastPinchDist = newDist;
    }
  },
  { passive: false }
);

canvas.addEventListener("touchend", () => {
  isDragging = false;
  lastPinchDist = null;
});

// --- Stellar Systems & Interaction Modes ---
let stars = [];
let probes = [];
let accretionStream = [];

const modeDescriptions = {
  binary: "“Two stellar wells locked in mutual orbit, radiating ripples across spacetime.”",
  accretion: "“A bloated crimson giant spills luminous plasma across the Roche lobe onto its dense companion.”",
  slingshot: "“Two rogue stars execute a hyperbolic close encounter, violently warping the metric.”",
  threebody: "“Three equal masses locked in an unstable relativistic dance with no closed solution.”"
};

function setupStellarSystem(mode) {
  currentMode = mode;
  const descEl = document.getElementById("mode-desc");
  if (descEl) descEl.textContent = modeDescriptions[mode];
  stars = [];
  probes = [];
  accretionStream = [];

  const mFactor = massScale / 150;

  if (mode === "binary") {
    const sep = 7.5;
    const baseM = 110;
    const vOrb = Math.sqrt((G * baseM * mFactor) / (4 * sep));
    stars.push(
      { x: -sep, z: 0, vx: 0, vz: vOrb, baseMass: baseM, coreColor: "#fff8e7", glowColor: "#d4a24c", trail: [] },
      { x: sep, z: 0, vx: 0, vz: -vOrb, baseMass: baseM, coreColor: "#e0faff", glowColor: "#00f0ff", trail: [] }
    );
    spawnProbe(21);
    spawnProbe(25);
  } else if (mode === "accretion") {
    const r1 = 4.2, r2 = 8.8;
    const totalSep = r1 + r2;
    const mDonor = 140, mAccretor = 70;
    const omega = Math.sqrt((G * (mDonor + mAccretor) * mFactor) / Math.pow(totalSep, 3));
    stars.push(
      { x: -r1, z: 0, vx: 0, vz: omega * r1, baseMass: mDonor, coreColor: "#ffd6e0", glowColor: "#ff2a6d", trail: [] },
      { x: r2, z: 0, vx: 0, vz: -omega * r2, baseMass: mAccretor, coreColor: "#e0faff", glowColor: "#00f0ff", trail: [] }
    );
    spawnProbe(22);
  } else if (mode === "slingshot") {
    const vFly = 0.65 * Math.sqrt(mFactor);
    stars.push(
      { x: -22, z: -6.5, vx: vFly, vz: 0.05, baseMass: 130, coreColor: "#fff8e7", glowColor: "#c5a059", trail: [] },
      { x: 22, z: 6.5, vx: -vFly, vz: -0.05, baseMass: 130, coreColor: "#ffd6e0", glowColor: "#ff2a6d", trail: [] }
    );
    spawnProbe(14);
  } else if (mode === "threebody") {
    const r = 9.0;
    const m = 85;
    const v = Math.sqrt((G * m * mFactor) / (Math.sqrt(3) * r)) * 0.88;
    const palettes = [
      { core: "#fff8e7", glow: "#c5a059" },
      { core: "#e0faff", glow: "#00f0ff" },
      { core: "#ffd6e0", glow: "#ff2a6d" }
    ];
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3;
      const pal = palettes.at(k);
      stars.push({
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        vx: -Math.sin(a) * v,
        vz: Math.cos(a) * v,
        baseMass: m,
        coreColor: pal.core,
        glowColor: pal.glow,
        trail: []
      });
    }
    spawnProbe(23);
  }
}

// Combined spacetime curvature from ALL stars + gravitational wave ripples
function getWellDepth(x, z) {
  let depth = 0;
  const mFactor = massScale / 150;

  for (let i = 0; i < stars.length; i++) {
    const s = stars.at(i);
    const dx = x - s.x;
    const dz = z - s.z;
    const r = Math.sqrt(dx * dx + dz * dz);
    depth += (s.baseMass * mFactor * 0.13) / Math.sqrt(r * r + softening * softening);
  }

  if (currentMode === "binary" && stars.length === 2) {
    const leadStar = stars.at(0);
    const rCenter = Math.sqrt(x * x + z * z);
    const angle = Math.atan2(z, x);
    const starAngle = Math.atan2(leadStar.z, leadStar.x);
    const waveAmp = Math.min(1.1, (rCenter / 28) * 0.85) * (mFactor * 0.65);
    depth += Math.sin(rCenter * 0.55 - simTime * 0.14 + 2 * (angle - starAngle)) * waveAmp;
  }

  return depth;
}

function project(x, y, z) {
  const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
  const x1 = x * cosY - z * sinY;
  const z1 = z * cosY + x * sinY;

  const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
  const y2 = y * cosX - z1 * sinX;
  const z2 = z1 * cosX + y * sinX;

  const baseScale = 14;
  const fov = 550;
  const denom = Math.max(40, fov + z2 * baseScale + 350);
  const perspective = fov / denom;
  const finalScale = perspective * zoom;

  return {
    sx: width / 2 + x1 * baseScale * finalScale,
    sy: height / 2 + y2 * baseScale * finalScale,
    scale: finalScale
  };
}

const probeColors = ["#00f0ff", "#e5b869", "#b87cff", "#39ff14"];

function spawnProbe(radius = 20) {
  const angle = Math.random() * Math.PI * 2;
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  const totalMass = stars.reduce((acc, s) => acc + s.baseMass * (massScale / 150), 0) || 150;
  const vCircular = Math.sqrt((G * totalMass) / radius) * speedMultiplier;

  probes.push({
    x,
    z,
    vx: -Math.sin(angle) * vCircular,
    vz: Math.cos(angle) * vCircular,
    color: probeColors.at(probes.length % probeColors.length),
    trail: []
  });
}

// --- UI Event Listeners ---
document.getElementById("mode-select").addEventListener("change", (e) => {
  setupStellarSystem(e.target.value);
});

const massSlider = document.getElementById("mass-slider");
const massVal = document.getElementById("mass-val");
massSlider.addEventListener("input", (e) => {
  massScale = parseFloat(e.target.value);
  massVal.textContent = massScale;
  setupStellarSystem(currentMode);
});

const speedSlider = document.getElementById("speed-slider");
const speedVal = document.getElementById("speed-val");
speedSlider.addEventListener("input", (e) => {
  speedMultiplier = parseFloat(e.target.value);
  speedVal.textContent = speedMultiplier.toFixed(1);
});

document.getElementById("launch-btn").addEventListener("click", () => {
  spawnProbe(16 + Math.random() * 10);
});

document.getElementById("reset-btn").addEventListener("click", () => {
  setupStellarSystem(currentMode);
});

const bgStars = Array.from({ length: 75 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: Math.random() * 1.3 + 0.3,
  alpha: Math.random() * 0.4 + 0.1
}));

setupStellarSystem("binary");

// --- Main Physics & Render Loop ---
function animate() {
  simTime += 1;
  ctx.fillStyle = "#08070b";
  ctx.fillRect(0, 0, width, height);

  // Background stars
  bgStars.forEach((s) => {
    ctx.fillStyle = `rgba(230, 222, 200, ${s.alpha})`;
    ctx.beginPath();
    ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
    ctx.fill();
  });

  // 1. Draw Warped Spacetime Grid
  const size = 28;
  const step = 2.5;
  ctx.lineWidth = 1;

  for (let x = -size; x <= size; x += step) {
    ctx.beginPath();
    ctx.strokeStyle = Math.abs(x) <= 7.5 ? "rgba(0, 240, 255, 0.3)" : "rgba(197, 160, 89, 0.2)";
    for (let z = -size; z <= size; z += step) {
      const p = project(x, getWellDepth(x, z), z);
      if (z === -size) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    }
    ctx.stroke();
  }

  for (let z = -size; z <= size; z += step) {
    ctx.beginPath();
    ctx.strokeStyle = Math.abs(z) <= 7.5 ? "rgba(0, 240, 255, 0.3)" : "rgba(197, 160, 89, 0.2)";
    for (let x = -size; x <= size; x += step) {
      const p = project(x, getWellDepth(x, z), z);
      if (x === -size) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    }
    ctx.stroke();
  }

  // 2. Update Star-to-Star N-Body Gravity
  const dt = 0.38;
  const mFactor = massScale / 150;
  const starSoftSq = currentMode === "threebody" ? 12.0 : 4.5;

  for (let i = 0; i < stars.length; i++) {
    let ax = 0, az = 0;
    const s1 = stars.at(i);
    for (let j = 0; j < stars.length; j++) {
if (i === j) continue;
const s2 = stars.at(j);
const dx = s2.x - s1.x;
const dz = s2.z - s1.z;
const rSq = dx * dx + dz * dz;
const r = Math.sqrt(rSq) || 0.001;
const accel = (G * s2.baseMass * mFactor) / (rSq + starSoftSq);
ax += accel * (dx / r);
az += accel * (dz / r);
}
s1.vx += ax * dt;
s1.vz += az * dt;
}
let escaped = false;
stars.forEach((s) => {
s.x += s.vx * dt;
s.z += s.vz * dt;
const y = getWellDepth(s.x, s.z) - 1.3;
s.trail.push({ x: s.x, y, z: s.z });
if (s.trail.length > 55) s.trail.shift();
if (!Number.isFinite(s.x) || !Number.isFinite(s.z) || Math.hypot(s.x, s.z) > 29) {
escaped = true;
}
});
if (escaped) {
setupStellarSystem(currentMode);
}
// 3. Roche Lobe Plasma Accretion Stream (Mode II)
if (currentMode === "accretion" && stars.length === 2) {
const donor = stars.at(0);
const accretor = stars.at(1);
if (Math.random() < 0.7 && accretionStream.length < 90) {
const dx = accretor.x - donor.x;
const dz = accretor.z - donor.z;
const dist = Math.hypot(dx, dz) || 1;
accretionStream.push({
x: donor.x + (dx / dist) * 2.2,
z: donor.z + (dz / dist) * 2.2,
vx: donor.vx + (dx / dist) * 0.25 - (dz / dist) * 0.14,
vz: donor.vz + (dz / dist) * 0.25 + (dx / dist) * 0.14,
life: 60
});
}
for (let i = accretionStream.length - 1; i >= 0; i--) {
const p = accretionStream.at(i);
const dx = accretor.x - p.x;
const dz = accretor.z - p.z;
const rSq = dx * dx + dz * dz;
const r = Math.sqrt(rSq) || 0.001;
p.life--;
if (r < 1.5 || p.life <= 0 || !Number.isFinite(p.x)) {
accretionStream.splice(i, 1);
continue;
}
const pull = (G * accretor.baseMass * mFactor * 1.4) / (rSq + 1.5);
p.vx += pull * (dx / r) * dt;
p.vz += pull * (dz / r) * dt;
p.x += p.vx * dt;
p.z += p.vz * dt;
const proj = project(p.x, getWellDepth(p.x, p.z) - 0.8, p.z);
if (Number.isFinite(proj.sx) && Number.isFinite(proj.sy)) {
ctx.fillStyle = "rgba(255, 110, 160, 0.85)";
ctx.beginPath();
ctx.arc(proj.sx, proj.sy, Math.max(0.5, 2.3 * proj.scale), 0, Math.PI * 2);
ctx.fill();
}
}
}
// 4. Draw Stars & Stellar Trails
stars.forEach((s) => {
if (s.trail.length > 1) {
ctx.strokeStyle = s.glowColor;
ctx.globalAlpha = 0.45;
ctx.lineWidth = 1.8;
ctx.beginPath();
s.trail.forEach((pt, idx) => {
const projPt = project(pt.x, pt.y, pt.z);
if (idx === 0) ctx.moveTo(projPt.sx, projPt.sy);
else ctx.lineTo(projPt.sx, projPt.sy);
});
ctx.stroke();
ctx.globalAlpha = 1.0;
}
const starY = getWellDepth(s.x, s.z) - 1.3;
const starProj = project(s.x, starY, s.z);
const starRadius = Math.max(1, (6.5 + s.baseMass * mFactor * 0.035) * starProj.scale);
if (Number.isFinite(starProj.sx) && Number.isFinite(starProj.sy)) {
const grad = ctx.createRadialGradient(
starProj.sx, starProj.sy, starRadius * 0.1,
starProj.sx, starProj.sy, starRadius * 2.3
);
grad.addColorStop(0, s.coreColor);
grad.addColorStop(0.35, s.glowColor);
grad.addColorStop(1, "rgba(8, 7, 11, 0)");
ctx.fillStyle = grad;
ctx.beginPath();
ctx.arc(starProj.sx, starProj.sy, starRadius * 2.3, 0, Math.PI * 2);
ctx.fill();
}
});
// 5. Update & Draw Test Probes
for (let i = probes.length - 1; i >= 0; i--) {
const p = probes.at(i);
let ax = 0, az = 0;
let swallowed = false;
for (let s of stars) {
const dx = s.x - p.x;
const dz = s.z - p.z;
const rSq = dx * dx + dz * dz;
const r = Math.sqrt(rSq) || 0.001;
if (r < 1.8) swallowed = true;
const accel = (G * s.baseMass * mFactor) / (rSq + 1.5);
ax += accel * (dx / r);
az += accel * (dz / r);
}
if (swallowed || !Number.isFinite(p.x) || Math.hypot(p.x, p.z) > 35) {
probes.splice(i, 1);
continue;
}
p.vx += ax * dt;
p.vz += az * dt;
p.x += p.vx * dt;
p.z += p.vz * dt;
const y = getWellDepth(p.x, p.z) - 0.5;
p.trail.push({ x: p.x, y, z: p.z });
if (p.trail.length > 45) p.trail.shift();
if (p.trail.length > 1) {
ctx.strokeStyle = p.color;
ctx.lineWidth = 1.5;
ctx.beginPath();
p.trail.forEach((pt, idx) => {
const projPt = project(pt.x, pt.y, pt.z);
if (idx === 0) ctx.moveTo(projPt.sx, projPt.sy);
else ctx.lineTo(projPt.sx, projPt.sy);
});
ctx.stroke();
}
const proj = project(p.x, y, p.z);
if (Number.isFinite(proj.sx) && Number.isFinite(proj.sy)) {
ctx.fillStyle = p.color;
ctx.beginPath();
ctx.arc(proj.sx, proj.sy, Math.max(1, 4.0 * proj.scale), 0, Math.PI * 2);
ctx.fill();
}
}
requestAnimationFrame(animate);
}
animate();
