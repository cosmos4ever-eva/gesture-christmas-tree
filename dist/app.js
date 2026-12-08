import { FilesetResolver, HandLandmarker, DrawingUtils } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/vision_bundle.mjs';

const stageNames = ['等待你的手势', '点亮灯串', '挂上彩球', '放入糖果', '铺开银色丝带', '星星点亮了'];
const treeZone = document.querySelector('.tree-zone');
const cameraCard = document.querySelector('.camera-card');
const cameraButton = document.querySelector('#cameraButton');
const cameraStatus = document.querySelector('#cameraStatus');
const webcam = document.querySelector('#webcam');
const canvas = document.querySelector('#handCanvas');
const ctx = canvas.getContext('2d');
const fingerCount = document.querySelector('#fingerCount');
const poetryLine = document.querySelector('#poetryLine');
const poetrySource = document.querySelector('#poetrySource');
const poems = [
  { text: '醉后不知天在水，满船清梦压星河。', source: '唐温如《题龙阳县青草湖》' },
  { text: '东风夜放花千树，更吹落、星如雨。', source: '辛弃疾《青玉案·元夕》' },
  { text: '微微风簇浪，散作满河星。', source: '查慎行《舟夜书所见》' },
  { text: '微微风簇浪，散作满河星。', source: '查慎行《舟夜书所见》' },
  { text: '素月分辉，明河共影，表里俱澄澈。', source: '张孝祥《念奴娇·过洞庭》' },
  { text: '醉后不知天在水，满船清梦压星河。', source: '唐温如《题龙阳县青草湖》' }
];
const snowPoem = { text: '东风夜放花千树，更吹落、星如雨。', source: '辛弃疾《青玉案·元夕》' };
let poemTimer;
let lastPoem = '';
function showPoem(poem) {
  const { text, source } = poem;
  if (lastPoem === text) return;
  lastPoem = text;
  clearTimeout(poemTimer);
  poetryLine.classList.add('leaving');
  poetrySource.classList.add('leaving');
  poemTimer = setTimeout(() => {
    poetryLine.replaceChildren();
    poetryLine.setAttribute('aria-label', text);
    poetrySource.textContent = `—— ${source}`;
    [...text].forEach((character, index) => {
      const span = document.createElement('span');
      span.textContent = character;
      span.setAttribute('aria-hidden', 'true');
      span.style.setProperty('--letter', index);
      span.style.setProperty('--drift', `${Math.sin(index * .55) * 2}px`);
      poetryLine.append(span);
    });
    poetryLine.classList.remove('leaving');
    poetrySource.classList.remove('leaving');
  }, poetryLine.childElementCount ? 300 : 0);
}
showPoem(poems[0]);
const holdProgress = document.querySelector('#holdProgress');
const gestureHint = document.querySelector('#gestureHint');
const stageButtons = document.querySelector('#stageButtons');

let stage = 0;
let snowArmed = false;
let snowUntil = 0;
let meteorUntil = 0;
let meteorLatched = false;
let meteors = [];
function startMeteors(now) {
  meteorUntil = now + 12000;
  meteors = Array.from({ length: 32 }, (_, index) => ({
    start: now + index * 330 + Math.random() * 180,
    x: .2 + Math.random() * .95, y: Math.random() * .42,
    duration: 950 + Math.random() * 750, length: .08 + Math.random() * .1
  }));
  showPoem(snowPoem);
  gestureHint.textContent = '流星雨来了！换个手势再比耶，可以再看一次。';
}
function applyGesture(count, now) {
  if (stage === 5) {
    if (count === 'peace') {
      if (!meteorLatched) { startMeteors(now); meteorLatched = true; }
      return;
    }
    meteorLatched = false;
    if (count === 5) { snowArmed = true; gestureHint.textContent = '现在握拳，让雪花落下'; }
    else if (count === 0 && snowArmed) {
      snowUntil = now + 12000;
      showPoem(snowPoem);
      snowArmed = false;
      gestureHint.textContent = '下雪啦！再次张开手再握拳，可以继续下雪';
    }
    return;
  }
  setStage(count, 'gesture');
  snowArmed = count === 5;
  gestureHint.textContent = count === 5 ? '装饰完成！握拳下雪；比耶 ✌ 看流星雨。' : `${stageNames[count]} · 换一个手势继续`;
}
let stream = null;
let handLandmarker = null;
let drawingUtils = null;
let animationId = 0;
let lastVideoTime = -1;
let candidate = null;
let candidateSince = 0;
let lastAppliedAt = 0;
const HOLD_MS = 580;
const revealAnimations = new Set();

function setStage(value, source = 'manual') {
  if (source === 'manual') { snowArmed = false; snowUntil = 0; meteorUntil = 0; meteors = []; meteorLatched = false; }
  const previous = stage;
  stage = Math.max(0, Math.min(5, Number(value)));
  treeZone.dataset.stage = String(stage);
  if (stage !== previous || source === 'manual') showPoem(poems[stage]);
  if (stage !== previous) {
    // Stop unfinished reveals when the stage changes, without cancelling ambient CSS motion.
    revealAnimations.forEach(animation => animation.cancel());
    revealAnimations.clear();
    let revealOffset = 0;
    document.querySelectorAll('.decor').forEach((group, index) => {
      if (index < stage && index >= previous && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const items = [...group.querySelectorAll('path, circle')];
        items.forEach((item, itemIndex) => {
          // Red/white candy strokes and ribbon highlights belong to the same ornament.
          const order = index === 2 ? Math.floor(itemIndex / 2) : index === 3 ? 0 : itemIndex;
          const animation = item.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 650, delay: revealOffset + order * 110, easing: 'ease-in-out', fill: 'backwards'
          });
          revealAnimations.add(animation);
          animation.onfinish = () => revealAnimations.delete(animation);
        });
        revealOffset += (index === 3 ? 1 : index === 2 ? 3 : items.length) * 110 + 180;
      }
    });
  }
  document.querySelectorAll('#stageButtons button').forEach((button) => {
    button.setAttribute('aria-pressed', String(Number(button.dataset.stage) === stage));
  });
}

for (let i = 0; i <= 5; i += 1) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.stage = String(i);
  button.textContent = String(i);
  button.setAttribute('aria-label', `${i} 根手指：${stageNames[i]}`);
  button.addEventListener('click', () => setStage(i));
  stageButtons.append(button);
}
setStage(0);

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
}

function angle(a, b, c) {
  const ab = { x: a.x - b.x, y: a.y - b.y, z: (a.z || 0) - (b.z || 0) };
  const cb = { x: c.x - b.x, y: c.y - b.y, z: (c.z || 0) - (b.z || 0) };
  const dot = ab.x * cb.x + ab.y * cb.y + ab.z * cb.z;
  const mag = Math.hypot(ab.x, ab.y, ab.z) * Math.hypot(cb.x, cb.y, cb.z);
  return Math.acos(Math.max(-1, Math.min(1, dot / Math.max(mag, 1e-6)))) * 180 / Math.PI;
}

function countExtendedFingers(points) {
  const wrist = points[0];
  const fingers = [[1, 2, 4, 142], [5, 6, 8, 156], [9, 10, 12, 156], [13, 14, 16, 154], [17, 18, 20, 150]];
  return fingers.reduce((count, [mcp, pip, tip, threshold]) => {
    const straight = angle(points[mcp], points[pip], points[tip]) > threshold;
    const outward = distance(points[tip], wrist) > distance(points[pip], wrist) * 1.08;
    return count + Number(straight && outward);
  }, 0);
}

function updateCandidate(count, now) {
  fingerCount.textContent = count === 'peace' ? '2' : String(count);
  if (candidate !== count) {
    candidate = count;
    candidateSince = now;
    holdProgress.style.width = '0%';
    gestureHint.textContent = count === 'peace' ? '识别到比耶 ✌，请保持，唤来流星雨…' : `识别到 ${count} 根手指，请保持…`;
    return;
  }
  const elapsed = now - candidateSince;
  const progress = Math.min(100, elapsed / HOLD_MS * 100);
  holdProgress.style.width = `${progress}%`;
  if (elapsed >= HOLD_MS && now - lastAppliedAt > 800) {
    applyGesture(count, now);
    lastAppliedAt = now;
    candidateSince = now;
  }
}

async function loadModel() {
  cameraStatus.textContent = '正在载入识别模型';
  const vision = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm');
  handLandmarker = await HandLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
      delegate: 'GPU'
    },
    runningMode: 'VIDEO',
    numHands: 1,
    minHandDetectionConfidence: 0.55,
    minHandPresenceConfidence: 0.55,
    minTrackingConfidence: 0.5
  });
  drawingUtils = new DrawingUtils(ctx);
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('当前浏览器不支持摄像头访问');
  if (!handLandmarker) await loadModel();
  cameraStatus.textContent = '正在请求摄像头';
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } }, audio: false });
  webcam.srcObject = stream;
  await webcam.play();
  canvas.width = webcam.videoWidth;
  canvas.height = webcam.videoHeight;
  cameraCard.classList.add('is-live');
  cameraStatus.textContent = '实时识别中';
  cameraButton.textContent = '关闭摄像头';
  predict();
}

function stopCamera() {
  cancelAnimationFrame(animationId);
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  webcam.srcObject = null;
  cameraCard.classList.remove('is-live');
  cameraStatus.textContent = '摄像头已关闭';
  cameraButton.textContent = '打开摄像头';
  fingerCount.textContent = '—';
  holdProgress.style.width = '0%';
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function predict() {
  if (!stream || !handLandmarker) return;
  const now = performance.now();
  if (webcam.currentTime !== lastVideoTime) {
    lastVideoTime = webcam.currentTime;
    const results = handLandmarker.detectForVideo(webcam, now);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (results.landmarks?.length) {
      const points = results.landmarks[0];
      drawingUtils.drawConnectors(points, HandLandmarker.HAND_CONNECTIONS, { color: '#f8d66e', lineWidth: 3 });
      drawingUtils.drawLandmarks(points, { color: '#fff3bd', fillColor: '#e95463', radius: 3 });
      const count = countExtendedFingers(points);
      const extended = (mcp, pip, tip) => angle(points[mcp], points[pip], points[tip]) > 156 && distance(points[tip], points[0]) > distance(points[pip], points[0]) * 1.08;
      const peace = count === 2 && extended(5, 6, 8) && extended(9, 10, 12);
      updateCandidate(stage === 5 && peace ? 'peace' : count, now);
    } else {
      candidate = null;
      fingerCount.textContent = '—';
      holdProgress.style.width = '0%';
      gestureHint.textContent = '没有检测到手，请把一只手完整放进画面。';
    }
  }
  animationId = requestAnimationFrame(predict);
}

cameraButton.addEventListener('click', async () => {
  cameraButton.disabled = true;
  try {
    if (stream) stopCamera();
    else await startCamera();
  } catch (error) {
    console.error(error);
    cameraStatus.textContent = '无法使用摄像头';
    gestureHint.textContent = error.name === 'NotAllowedError' ? '请在浏览器地址栏中允许摄像头权限后重试。' : `启动失败：${error.message}`;
  } finally {
    cameraButton.disabled = false;
  }
});

window.addEventListener('beforeunload', stopCamera);

// Ambient snow and short-lived gesture bursts; camera inference stays independent.
const fx = document.createElement('canvas');
fx.className = 'effects-canvas';
fx.setAttribute('aria-hidden', 'true');
document.querySelector('.scene').append(fx);
const brush = fx.getContext('2d');
let width = 0, height = 0, bursts = [], lastFrame = 0;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let snowfall = 0;
const scene = document.querySelector('.scene');
const flakes = Array.from({ length: 180 }, (_, i) => {
  const depth = i < 110 ? 0 : i < 165 ? 1 : 2;
  return { x: Math.random(), y: Math.random(), depth, speed: 20 + depth * 27 + Math.random() * 20, radius: [.6, 1.3, 2.8][depth] + Math.random() * [.7, 1, 1.8][depth], phase: Math.random() * Math.PI * 2 };
});
// Pre-render soft near flakes so the animation avoids per-frame blur filters.
const snowGlow = document.createElement('canvas');
snowGlow.width = snowGlow.height = 48;
const snowInk = snowGlow.getContext('2d');
const snowGradient = snowInk.createRadialGradient(24, 24, 0, 24, 24, 24);
snowGradient.addColorStop(0, '#ffffff'); snowGradient.addColorStop(.2, '#eef8ffe0'); snowGradient.addColorStop(.55, '#e7f5ff55'); snowGradient.addColorStop(1, '#e7f5ff00');
snowInk.fillStyle = snowGradient; snowInk.fillRect(0, 0, 48, 48);
const snowButton = document.createElement('button');
snowButton.textContent = '试试下雪';
snowButton.type = 'button';
snowButton.className = 'snow-button';
snowButton.addEventListener('click', () => { setStage(5); snowUntil = performance.now() + 12000; showPoem(snowPoem); });
document.querySelector('.manual-controls').append(snowButton);
const meteorButton = document.createElement('button');
meteorButton.type = 'button'; meteorButton.className = 'snow-button';
meteorButton.textContent = '✌ 试试流星雨';
meteorButton.style.marginLeft = '8px';
meteorButton.addEventListener('click', () => { if (stage !== 5) setStage(5); startMeteors(performance.now()); });
document.querySelector('.manual-controls').append(meteorButton);
function resizeEffects() {
  width = fx.clientWidth; height = fx.clientHeight;
  const ratio = Math.min(devicePixelRatio, 2);
  fx.width = width * ratio; fx.height = height * ratio;
  brush.setTransform(ratio, 0, 0, ratio, 0, 0);
}
new ResizeObserver(resizeEffects).observe(fx);
treeZone.addEventListener('decorate', ({ detail }) => {
  if (reducedMotion.matches) return;
  const bounds = treeZone.getBoundingClientRect(), area = fx.getBoundingClientRect();
  if (!detail.stage) { bursts = []; return; }
  // Match the SVG's centered, bottom-aligned viewBox, including narrow screens.
  const scale = Math.min(bounds.width / 520, bounds.height / 650);
  const left = bounds.left - area.left + (bounds.width - 520 * scale) / 2;
  const top = bounds.bottom - area.top - 650 * scale;
  for (let i = 0; i < 28; i++) {
    const t = i / 27, spread = 30 + t * 115;
    const x = left + (260 + Math.sin(t * Math.PI * 6) * spread) * scale;
    const y = top + (145 + t * 390) * scale;
    bursts.push({ x, y, age: -t * .65, duration: 1.1 + Math.random() * .5, radius: (1.4 + Math.random() * 1.4) * scale, phase: Math.random() * Math.PI * 2, star: i % 5 === 0 });
  }
  bursts = bursts.slice(-84);
});
function paintEffects(time) {
  const dt = Math.min((time - lastFrame) / 1000, .05); lastFrame = time;
  paintSky(time, dt);
  brush.clearRect(0, 0, width, height);
  const snowTarget = time < snowUntil ? Math.min(1, (snowUntil - time) / 2500) : 0;
  snowfall += (snowTarget - snowfall) * Math.min(1, dt * (snowTarget > snowfall ? 2 : 1.2));
  scene.classList.toggle('is-snowing', snowfall > .1);
  if (!reducedMotion.matches && !document.hidden) {
    for (const flake of flakes) {
      if (snowfall < .005) break;
      flake.y += flake.speed * dt / Math.max(height, 1);
      flake.x += (8 + Math.sin(time / 4500) * 14) * (1 + flake.depth * .5) * dt / Math.max(width, 1);
      if (flake.y > 1.02) flake.y = -.02;
      if (flake.x > 1.04) flake.x = -.04;
      if (flake.x < -.04) flake.x = 1.04;
      const x = flake.x * width + Math.sin(time / 2100 + flake.phase) * (7 + flake.depth * 8);
      const y = flake.y * height;
      const landingFade = Math.min(1, Math.max(0, (1 - flake.y) / .09));
      brush.globalAlpha = [.32, .65, .42][flake.depth] * snowfall * landingFade;
      if (flake.depth === 2) {
        const size = flake.radius * 5;
        brush.drawImage(snowGlow, x - size / 2, y - size / 2, size, size);
        continue;
      }
      brush.fillStyle = '#e5f4ff'; brush.beginPath();
      brush.ellipse(x, y, flake.radius, flake.radius * .75, Math.sin(time / 2000 + flake.phase), 0, Math.PI * 2); brush.fill();
    }
    for (const p of bursts) {
      p.age += dt;
      if (p.age < 0 || p.age >= p.duration) continue;
      const glow = Math.sin(Math.PI * p.age / p.duration);
      const x = p.x + Math.sin(p.age * 2 + p.phase) * 5;
      const y = p.y - p.age * 14;
      brush.globalAlpha = glow * .7;
      const halo = brush.createRadialGradient(x, y, 0, x, y, p.radius * 5);
      halo.addColorStop(0, '#ffe6a980'); halo.addColorStop(1, '#ffe6a900');
      brush.fillStyle = halo; brush.beginPath(); brush.arc(x, y, p.radius * 5, 0, Math.PI * 2); brush.fill();
      brush.fillStyle = '#fff5dc'; brush.globalAlpha = glow * .9;
      brush.beginPath();
      if (p.star) {
        const r = p.radius * (1 + glow);
        brush.moveTo(x, y - r * 2); brush.quadraticCurveTo(x + r * .2, y - r * .2, x + r, y);
        brush.quadraticCurveTo(x + r * .2, y + r * .2, x, y + r * 2);
        brush.quadraticCurveTo(x - r * .2, y + r * .2, x - r, y);
        brush.quadraticCurveTo(x - r * .2, y - r * .2, x, y - r * 2);
      } else { brush.arc(x, y, p.radius * .55, 0, Math.PI * 2); }
      brush.fill();
    }
    bursts = bursts.filter(p => p.age < p.duration);
  }
  brush.globalAlpha = 1;
  requestAnimationFrame(paintEffects);
}
requestAnimationFrame(paintEffects);

// A separate, low-resolution sky keeps soft light behind the tree and interface.
const sky = document.createElement('canvas');
sky.className = 'aurora-sky';
sky.setAttribute('aria-hidden', 'true');
document.querySelector('.scene').prepend(sky);
const skyBrush = sky.getContext('2d');
const galaxy = document.createElement('canvas');
const galaxyBrush = galaxy.getContext('2d');
let skyWidth = 0, skyHeight = 0, skyEnergy = 0, skyFrame = 0;
const skyStars = Array.from({ length: 300 }, () => ({ x: Math.random(), y: Math.random() * .85, r: .25 + Math.random() * .85, a: .15 + Math.random() * .65 }));
function resizeSky() {
  skyWidth = Math.min(1200, sky.clientWidth);
  skyHeight = Math.round(skyWidth * sky.clientHeight / Math.max(1, sky.clientWidth));
  sky.width = galaxy.width = skyWidth; sky.height = galaxy.height = skyHeight;
  galaxyBrush.clearRect(0, 0, skyWidth, skyHeight);
  // Dense, irregular star clouds along a diagonal, with a dark dust lane.
  for (let i = 0; i < 6500; i++) {
    const along = Math.random(), spread = (Math.random() + Math.random() + Math.random() - 1.5);
    const x = (along * 1.35 - .17) * skyWidth;
    const center = (.73 - along * .62) * skyHeight;
    const y = center + spread * skyHeight * .13;
    if (Math.abs(spread + .08 * Math.sin(along * 20)) < .035 && Math.random() < .8) continue;
    galaxyBrush.fillStyle = i % 3 ? 'rgba(207,220,255,.34)' : 'rgba(210,174,242,.28)';
    const radius = Math.random() < .98 ? .35 + Math.random() * .55 : 1.2;
    galaxyBrush.beginPath(); galaxyBrush.arc(x, y, radius, 0, Math.PI * 2); galaxyBrush.fill();
  }
}
new ResizeObserver(resizeSky).observe(sky);
function paintSky(time, dt) {
  const target = Math.max(time < snowUntil ? Math.min(1, (snowUntil - time) / 2500) : 0, time < meteorUntil ? .65 * Math.min(1, (meteorUntil - time) / 2000) : 0);
  skyEnergy += (target - skyEnergy) * Math.min(1, dt * (target > skyEnergy ? 5 : .65));
  if (document.hidden || time - skyFrame < 40 || !skyWidth) return;
  skyFrame = time;
  const c = skyBrush, w = skyWidth, h = skyHeight;
  c.clearRect(0, 0, w, h);
  for (const s of skyStars) {
    c.globalAlpha = s.a; c.fillStyle = '#c9deed'; c.beginPath(); c.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2); c.fill();
  }
  c.globalAlpha = skyEnergy * .95;
  c.drawImage(galaxy, 0, 0);
  c.globalCompositeOperation = 'screen';
  const phase = reducedMotion.matches ? 0 : time / 6500;
  for (let band = 0; band < 3; band++) {
    for (let x = -10; x < w + 10; x += 5) {
      const u = x / w;
      const bottom = h * (.32 + band * .085 + Math.sin(u * 6 + phase + band * 1.8) * .09 + Math.sin(u * 15 - phase * .6) * .018);
      const length = h * (.16 + .07 * Math.sin(u * 9 + phase + band));
      const gradient = c.createLinearGradient(0, bottom - length, 0, bottom + 12);
      gradient.addColorStop(0, 'rgba(76,48,159,0)');
      gradient.addColorStop(.3, 'rgba(104,66,192,.12)');
      gradient.addColorStop(.8, band === 1 ? 'rgba(69,163,221,.45)' : 'rgba(56,220,157,.48)');
      gradient.addColorStop(.96, 'rgba(128,255,194,.7)');
      gradient.addColorStop(1, 'rgba(36,151,132,0)');
      c.globalAlpha = (.19 + skyEnergy * .65) * (.7 + .3 * Math.sin(u * 100 + band));
      c.fillStyle = gradient; c.fillRect(x, bottom - length, 7, length + 12);
    }
  }
  if (!reducedMotion.matches) {
    c.lineCap = 'round';
    for (const meteor of meteors) {
      const t = (time - meteor.start) / meteor.duration;
      if (t < 0 || t > 1) continue;
      const x = (meteor.x - t * .42) * w, y = (meteor.y + t * .32) * h;
      const tailX = x + meteor.length * w, tailY = y - meteor.length * .76 * h;
      const trail = c.createLinearGradient(tailX, tailY, x, y);
      trail.addColorStop(0, '#9acaff00'); trail.addColorStop(.75, '#c2e4ff88'); trail.addColorStop(1, '#ffffff');
      c.globalAlpha = Math.sin(t * Math.PI) * .9; c.strokeStyle = trail; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(tailX, tailY); c.lineTo(x, y); c.stroke();
      c.fillStyle = '#f4faff'; c.shadowBlur = 9; c.shadowColor = '#c0e5ff';
      c.beginPath(); c.arc(x, y, 1.7, 0, Math.PI * 2); c.fill(); c.shadowBlur = 0;
    }
  }
  meteors = meteors.filter(meteor => time < meteor.start + meteor.duration);
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
}
