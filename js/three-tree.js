/* =========================================================
   three-tree.js
   整个 3D 世界：极光天空 / 粒子圣诞树 / 照片相框 / Gallery 模式
   数据来自 tree.js 的 window.memoryObjects（结构不变）
   ========================================================= */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

import { createSky } from "./aurora.js";
import { createSnow } from "./snow.js";
import { createDust } from "./particles.js";

const TREE_H = 6.4;
const TREE_R = 2.35;

/* 经典多层雪松：4 层圆锥叠塔，层与层之间留出裙边空隙 */
const TREE_LAYERS = [
  { y0: 0.45, y1: 2.55, rb: 2.65, rt: 0.85 },
  { y0: 2.05, y1: 3.95, rb: 2.25, rt: 0.70 },
  { y0: 3.45, y1: 5.20, rb: 1.80, rt: 0.50 },
  { y0: 4.85, y1: 6.35, rb: 1.30, rt: 0.10 },
];

/** 在一层圆锥内取一个点：shrink<1 内缩成体积感；edge>0 往外浮 */
function layerPoint(layer, shrink, edge = 0) {
  const t = Math.random();
  const skirt = Math.pow(1 - t, 2.2) * 0.16;   // 底部裙摆外扩
  const droop = Math.pow(1 - t, 3.0) * 0.24;   // 底部自然下垂
  const rBase = layer.rb + (layer.rt - layer.rb) * t;
  const r = Math.max(0.02, rBase * (shrink + skirt) + edge);
  const y = layer.y0 + (layer.y1 - layer.y0) * t - droop;
  const a = Math.random() * Math.PI * 2;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
}

/** 按层体积加权随机挑一层 */
const layerWeights = TREE_LAYERS.map((L) => (L.rb + L.rt) * (L.y1 - L.y0));
const layerWeightSum = layerWeights.reduce((s, w) => s + w, 0);
function pickLayer() {
  let v = Math.random() * layerWeightSum;
  for (let k = 0; k < TREE_LAYERS.length; k++) {
    v -= layerWeights[k];
    if (v <= 0) return TREE_LAYERS[k];
  }
  return TREE_LAYERS[TREE_LAYERS.length - 1];
}

const DECORATION_EMOJI = {
  heart: "❤️",
  gift: "🎁",
  bow: "🎀",
  bell: "🔔",
};

/* ------------------------- 小工具 ------------------------- */

function softDotTexture(size = 64) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.5)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function radialGlowTexture(color = "120,180,255", size = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, `rgba(${color},0.55)`);
  g.addColorStop(0.45, `rgba(${color},0.14)`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function frameTexture() {
  const w = 512;
  const h = 640;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  const pad = 26;
  const r = 22;

  function roundRect(x, y, ww, hh, rr) {
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + ww, y, x + ww, y + hh, rr);
    ctx.arcTo(x + ww, y + hh, x, y + hh, rr);
    ctx.arcTo(x, y + hh, x, y, rr);
    ctx.arcTo(x, y, x + ww, y, rr);
    ctx.closePath();
  }

  // 外框金属金
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#fff0cf");
  grad.addColorStop(0.28, "#d9b378");
  grad.addColorStop(0.5, "#f7e3bb");
  grad.addColorStop(0.72, "#b8894c");
  grad.addColorStop(1, "#ffe9c2");

  ctx.save();
  ctx.shadowColor = "rgba(255, 205, 130, 0.85)";
  ctx.shadowBlur = 26;
  ctx.strokeStyle = grad;
  ctx.lineWidth = 16;
  roundRect(pad, pad, w - pad * 2, h - pad * 2, r);
  ctx.stroke();
  ctx.restore();

  // 内圈细线
  ctx.strokeStyle = "rgba(255, 240, 210, 0.55)";
  ctx.lineWidth = 2;
  roundRect(pad + 18, pad + 18, w - (pad + 18) * 2, h - (pad + 18) * 2, r - 8);
  ctx.stroke();

  // 四角装饰
  const corner = 34;
  ctx.strokeStyle = "rgba(255, 228, 180, 0.8)";
  ctx.lineWidth = 3;
  const corners = [
    [pad + 6, pad + 6, 1, 1],
    [w - pad - 6, pad + 6, -1, 1],
    [pad + 6, h - pad - 6, 1, -1],
    [w - pad - 6, h - pad - 6, -1, -1],
  ];
  corners.forEach(([x, y, sx, sy]) => {
    ctx.beginPath();
    ctx.moveTo(x, y + sy * corner);
    ctx.lineTo(x, y);
    ctx.lineTo(x + sx * corner, y);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function emojiTexture(emoji) {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font =
    '96px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", "EmojiOne Color", sans-serif';
  ctx.fillText(emoji, size / 2, size / 2 + 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function starShape(outer = 0.5, inner = 0.21, spikes = 5) {
  const shape = new THREE.Shape();
  for (let i = 0; i < spikes * 2; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

const easeInOut = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

/* 开场：粒子先散成一片星云，再收拢成树。
   每个粒子记录一个「散落位置」，着色器里用 uGather 从散落位置插值回树的原位。 */
function scatterField(count) {
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    // 球壳内均匀取点（0.3~1），铺满视野但不贴脸
    const r = 0.3 + 0.7 * Math.cbrt(Math.random());
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const sx = Math.sin(phi) * Math.cos(theta);
    const sy = Math.cos(phi);
    const sz = Math.sin(phi) * Math.sin(theta);

    arr[i * 3] = sx * r * 7.6;
    arr[i * 3 + 1] = 4.3 + sy * r * 6.6;
    arr[i * 3 + 2] = sz * r * 7.0;
  }
  return arr;
}

function seeds(count) {
  const arr = new Float32Array(count);
  for (let i = 0; i < count; i++) arr[i] = Math.random();
  return arr;
}

/* ------------------------- 世界 ------------------------- */

export function createWorld(canvas, { onSelect, onGathered, onScattered, onGiftSelect } = {}) {
  const isMobile = window.matchMedia("(max-width: 720px)").matches;

  /* ---------- renderer ---------- */
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isMobile,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.75 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.setClearColor(0x03050d, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    isMobile ? 56 : 46,
    window.innerWidth / window.innerHeight,
    0.1,
    400
  );

  // 开场机位（远一点，看散落的星尘）与最终机位（树前）
  const INTRO_CAM = new THREE.Vector3(0.6, isMobile ? 6.2 : 6.6, isMobile ? 19.5 : 21.0);
  const BASE_CAM = new THREE.Vector3(0.5, isMobile ? 4.7 : 4.9, isMobile ? 13.4 : 14.4);
  const BASE_TARGET = new THREE.Vector3(0, 4.25, 0);
  camera.position.copy(INTRO_CAM);
  camera.lookAt(BASE_TARGET);

  /* ---------- 天空 / 雪 / 浮尘 ---------- */
  const sky = createSky({});
  scene.add(sky.group);

  const snow = createSnow({ count: isMobile ? 700 : 1300 });
  scene.add(snow.object3D);

  const dust = createDust({ count: isMobile ? 190 : 340 });
  scene.add(dust.object3D);

  /* ---------- 灯光 ---------- */
  scene.add(new THREE.AmbientLight(0x4466aa, 0.55));

  const key = new THREE.DirectionalLight(0xbfd8ff, 0.65);
  key.position.set(-6, 12, 8);
  scene.add(key);

  const warm = new THREE.PointLight(0xffb066, 14, 18, 2);
  warm.position.set(0, 4.4, 0);
  scene.add(warm);

  const rim = new THREE.PointLight(0x6ff0d0, 12, 16, 2);
  rim.position.set(4, 2.2, -4);
  scene.add(rim);

  /* ---------- 地面雪丘 + 光晕 ---------- */
  const groundCanvas = document.createElement("canvas");
  groundCanvas.width = groundCanvas.height = 512;
  {
    const ctx = groundCanvas.getContext("2d");
    const g = ctx.createRadialGradient(256, 256, 10, 256, 256, 256);
    // 树根处的雪地：中间偏亮，避免看起来像地上挖了个洞
    g.addColorStop(0, "rgba(52,80,132,0.9)");
    g.addColorStop(0.38, "rgba(24,40,76,0.72)");
    g.addColorStop(0.7, "rgba(9,16,33,0.34)");
    g.addColorStop(1, "rgba(4,8,18,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
  }
  const groundTex = new THREE.CanvasTexture(groundCanvas);
  groundTex.colorSpace = THREE.SRGBColorSpace;

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(19, 72),
    new THREE.MeshBasicMaterial({
      map: groundTex,
      transparent: true,
      depthWrite: false,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);

  const groundGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30),
    new THREE.MeshBasicMaterial({
      map: radialGlowTexture("110,180,255"),
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  groundGlow.rotation.x = -Math.PI / 2;
  groundGlow.position.y = 0.01;
  scene.add(groundGlow);

  /* ---------- 树 ---------- */
  const treeGroup = new THREE.Group();
  scene.add(treeGroup);

  // 树根处的一圈暖光（替代实体树干，粒子树更通透）
  const baseGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: radialGlowTexture("255,190,120"),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  baseGlow.scale.set(4.6, 2.2, 1);
  baseGlow.position.y = 0.5;
  treeGroup.add(baseGlow);
  treeGroup.userData.baseGlow = baseGlow.material;

  // 树体：菲涅尔发光锥
  const coneMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color("#3ad9a8") },
      uTime: { value: 0 },
      uReveal: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        vPos = position;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uReveal;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vPos;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.3);
        float bands = 0.6 + 0.4 * sin(vPos.y * 6.5 - uTime * 0.9);
        vec3 col = uColor * (f * 0.75 + 0.03);
        gl_FragColor = vec4(col, f * 0.28 * bands * uReveal);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  // 树体：4 层圆锥叠塔（经典雪松），共用菲涅尔发光材质
  TREE_LAYERS.forEach((L) => {
    const h = L.y1 - L.y0;
    const geo = new THREE.CylinderGeometry(L.rt, L.rb, h, 64, 1, true);
    const mesh = new THREE.Mesh(geo, coneMat);
    mesh.position.y = (L.y0 + L.y1) / 2;
    treeGroup.add(mesh);
  });


  // 针叶体积云：让树看起来是实心的，而不是空壳
  {
    const count = isMobile ? 4200 : 9000;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const scatter = scatterField(count);
    const seed = seeds(count);
    const cIn = new THREE.Color("#63e0b0");
    const cOut = new THREE.Color("#d9f5e4");
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      // 按体积加权分布到 4 层雪松塔里
      const L = pickLayer();
      const shrink = 0.55 + Math.random() * 0.45; // 表层向内一点，形成体积感
      const [x, y, z] = layerPoint(L, shrink);
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;

      tmp.copy(cIn).lerp(cOut, Math.random() * 0.85);
      col[i * 3] = tmp.r;
      col[i * 3 + 1] = tmp.g;
      col[i * 3 + 2] = tmp.b;

      size[i] = 0.7 + Math.random() * 1.5;
      phase[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    geo.setAttribute("aScatter", new THREE.BufferAttribute(scatter, 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uGather: { value: 0 },
        uMap: { value: softDotTexture(64) },
        uTint: { value: new THREE.Color(1, 1, 1) },
        uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 aScatter;
        attribute float aSeed;
        uniform float uTime;
        uniform float uDpr;
        uniform float uGather;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          // 散开状态：整体缓慢自转 + 上下浮动，像一片悬停的星尘
          float ang = uTime * 0.07 + aSeed * 0.4;
          float ca = cos(ang);
          float sa = sin(ang);
          vec3 sp = vec3(
            aScatter.x * ca - aScatter.z * sa,
            aScatter.y + sin(uTime * 0.5 + aSeed * 6.2831) * 0.6,
            aScatter.x * sa + aScatter.z * ca
          );

          // 错峰汇聚：每个粒子按 aSeed 先后归位
          float g = clamp((uGather - aSeed * 0.30) / 0.70, 0.0, 1.0);
          g = g * g * (3.0 - 2.0 * g);

          vec3 p = mix(sp, position, g);
          // 收拢途中走一点弧线，不是干巴巴的直线插值
          float arc = sin(g * 3.14159) * (0.4 + aSeed * 1.5);
          p.x += cos(aSeed * 31.4 + uTime * 0.6) * arc;
          p.z += sin(aSeed * 27.9 + uTime * 0.6) * arc;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float tw = 0.75 + 0.25 * sin(uTime * 0.9 + aPhase * 6.0);
          vColor = color;
          // 散着的时候暗一些，归位后逐渐点亮
          vAlpha = 0.34 * tw * (0.6 + 0.4 * g);
          gl_PointSize = aSize * uDpr * (24.0 / max(1.0, -mv.z))
                       * (0.85 + 0.3 * tw) * (0.85 + 0.35 * g);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uTint;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vColor * uTint, tex.a * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
    });

    const points = new THREE.Points(geo, mat);
    points.name = "needles";
    treeGroup.add(points);
    treeGroup.userData.needleMat = mat;
  }

  // 螺旋粒子
  const spiralCount = isMobile ? 1500 : 4000;
  {
    const pos = new Float32Array(spiralCount * 3);
    const col = new Float32Array(spiralCount * 3);
    const size = new Float32Array(spiralCount);
    const phase = new Float32Array(spiralCount);
    const scatter = scatterField(spiralCount);
    const seed = seeds(spiralCount);
    const cA = new THREE.Color("#7ef0c9");
    const cB = new THREE.Color("#ffd89b");
    const tmp = new THREE.Color();

    for (let i = 0; i < spiralCount; i++) {
      // 亮粒子沿每层表面螺旋铺开（每层内部用黄金角均匀覆盖）
      const L = pickLayer();
      const t = Math.pow(Math.random(), 0.6);
      const skirt = Math.pow(1 - t, 2.0) * 0.12;
      const droop = Math.pow(1 - t, 3.0) * 0.2;
      const rBase = L.rb + (L.rt - L.rb) * t;
      const r = Math.max(0.03, rBase * (0.93 + Math.random() * 0.07 + skirt));
      const y = L.y0 + (L.y1 - L.y0) * t - droop;
      const angle = (i * 2.39996 + Math.random() * 0.6) % (Math.PI * 2);

      pos[i * 3] = Math.cos(angle) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(angle) * r;

      tmp.copy(cA).lerp(cB, Math.pow(Math.random(), 1.6) * 0.85 + t * 0.1);
      col[i * 3] = tmp.r;
      col[i * 3 + 1] = tmp.g;
      col[i * 3 + 2] = tmp.b;

      size[i] = 1.2 + Math.random() * 1.9;
      phase[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    geo.setAttribute("aScatter", new THREE.BufferAttribute(scatter, 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uGather: { value: 0 },
        uMap: { value: softDotTexture(64) },
        uTint: { value: new THREE.Color(1, 1, 1) },
        uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 aScatter;
        attribute float aSeed;
        uniform float uTime;
        uniform float uDpr;
        uniform float uGather;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float ang = uTime * 0.09 + aSeed * 0.5;
          float ca = cos(ang);
          float sa = sin(ang);
          vec3 sp = vec3(
            aScatter.x * ca - aScatter.z * sa,
            aScatter.y + sin(uTime * 0.45 + aSeed * 6.2831) * 0.7,
            aScatter.x * sa + aScatter.z * ca
          );

          float g = clamp((uGather - aSeed * 0.30) / 0.70, 0.0, 1.0);
          g = g * g * (3.0 - 2.0 * g);

          vec3 p = mix(sp, position, g);
          float arc = sin(g * 3.14159) * (0.5 + aSeed * 1.8);
          p.x += cos(aSeed * 31.4 + uTime * 0.8) * arc;
          p.z += sin(aSeed * 27.9 + uTime * 0.8) * arc;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float tw = 0.6 + 0.4 * sin(uTime * 1.8 + aPhase * 4.0);
          vColor = color;
          vAlpha = (0.45 + 0.55 * tw) * (0.55 + 0.45 * g);
          gl_PointSize = aSize * uDpr * (26.0 / max(1.0, -mv.z))
                       * (0.8 + 0.35 * tw) * (0.85 + 0.35 * g);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uTint;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vColor * uTint, tex.a * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
    });

    const points = new THREE.Points(geo, mat);
    points.name = "spiral";
    treeGroup.add(points);
    treeGroup.userData.spiralMat = mat;
  }

  // 彩灯（更亮的大点）
  {
    const count = 180;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const scatter = scatterField(count);
    const seed = seeds(count);
    const palette = [
      new THREE.Color("#ffe9b8"),
      new THREE.Color("#ffcf8a"),
      new THREE.Color("#a9f7de"),
      new THREE.Color("#ffb3c8"),
    ];

    for (let i = 0; i < count; i++) {
      // 彩灯挂在每层的裙边外沿（经典圣诞树：灯串沿层边一圈）
      const k = i % TREE_LAYERS.length;
      const L = TREE_LAYERS[k];
      const t = 0.03 + Math.random() * 0.14;
      const rBase = L.rb + (L.rt - L.rb) * t;
      const r = rBase * 1.02;
      const y = L.y0 + (L.y1 - L.y0) * t - Math.pow(1 - t, 3.0) * 0.22;
      const angle = (i / TREE_LAYERS.length) * 2.39996 + k * 1.3;
      pos[i * 3] = Math.cos(angle) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(angle) * r;

      const c = palette[i % palette.length];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;

      size[i] = 2.4 + Math.random() * 2.6;
      phase[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    geo.setAttribute("aScatter", new THREE.BufferAttribute(scatter, 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uGather: { value: 0 },
        uMap: { value: softDotTexture(64) },
        uTint: { value: new THREE.Color(1, 1, 1) },
        uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 aScatter;
        attribute float aSeed;
        uniform float uTime;
        uniform float uDpr;
        uniform float uGather;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float ang = uTime * 0.05 + aSeed * 0.3;
          float ca = cos(ang);
          float sa = sin(ang);
          vec3 sp = vec3(
            aScatter.x * ca - aScatter.z * sa,
            aScatter.y + sin(uTime * 0.6 + aSeed * 6.2831) * 0.5,
            aScatter.x * sa + aScatter.z * ca
          );

          float g = clamp((uGather - aSeed * 0.22) / 0.78, 0.0, 1.0);
          g = g * g * (3.0 - 2.0 * g);

          vec3 p = mix(sp, position, g);
          float arc = sin(g * 3.14159) * (0.3 + aSeed * 1.2);
          p.x += cos(aSeed * 31.4 + uTime * 0.9) * arc;
          p.z += sin(aSeed * 27.9 + uTime * 0.9) * arc;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float tw = 0.35 + 0.65 * abs(sin(uTime * 1.1 + aPhase));
          vColor = color;
          vAlpha = (0.25 + 0.75 * tw) * (0.3 + 0.7 * g);
          gl_PointSize = aSize * uDpr * (26.0 / max(1.0, -mv.z))
                       * (0.7 + 0.6 * tw) * (0.6 + 0.5 * g);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uTint;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float a = smoothstep(0.0, 0.5, tex.a) * vAlpha;
          gl_FragColor = vec4(vColor * uTint, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
    });

    const lights = new THREE.Points(geo, mat);
    treeGroup.add(lights);
    treeGroup.userData.lightsMat = mat;
  }

  // 树顶星
  const starGroup = new THREE.Group();
  starGroup.position.y = TREE_H + 0.3;
  {
    const starGeo = new THREE.ExtrudeGeometry(starShape(0.44, 0.18), {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    starGeo.center();

    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfff6e0,
      emissive: 0xffd48f,
      emissiveIntensity: 1.9,
      metalness: 0.9,
      roughness: 0.25,
    });
    starGroup.add(new THREE.Mesh(starGeo, starMat));
    treeGroup.userData.starMat = starMat;

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: radialGlowTexture("255,215,150"),
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    halo.scale.setScalar(2.2);
    starGroup.add(halo);
  }
  treeGroup.add(starGroup);
  starGroup.scale.setScalar(0.001); // 开场先藏起来，随聚拢一起浮现

  /* ---------- 相框 ---------- */
  const framesGroup = new THREE.Group();
  scene.add(framesGroup);

  const frames = [];
  let pickables = [];
  const texCache = new Map();
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin("anonymous");

  const frameBorderTex = frameTexture();
  const emojiTexCache = new Map();

  function getEmojiTex(deco) {
    if (!emojiTexCache.has(deco)) emojiTexCache.set(deco, emojiTexture(DECORATION_EMOJI[deco] || "❤️"));
    return emojiTexCache.get(deco);
  }

  /* 照片加载失败时的自检：给控制台一句能直接行动的结论，而不是干瞪眼 */
  const diagnosedPhotos = new Set();
  let photoFailCount = 0;

  function diagnosePhoto(url) {
    photoFailCount++;
    if (diagnosedPhotos.has(url)) return;
    diagnosedPhotos.add(url);

    fetch(url, { mode: "cors", cache: "no-store" })
      .then((res) => {
        if (res.ok) {
          console.warn("[照片] 图能下载但 WebGL 用不了（可能太大或解码失败）：\n" + url);
        } else {
          console.error(
            `[照片] 服务器返回 ${res.status}，是 Storage 读权限问题。` +
              "Firebase 控制台 → Storage → Rules 里要有 allow read: if true;\n" + url
          );
        }
      })
      .catch(() => {
        console.error(
          "[照片] 被 CORS 拦住了：Storage 桶没允许跨域取图，所以贴不到相框上。" +
            "见 README 第 3 节「让相框显示照片」，Cloud Shell 两条命令就能修好。\n" + url
        );
      });
  }

  /** 图片比例和相框不同时按 cover 裁剪，避免把照片拉扁 */
  function fitCover(tex, planeW, planeH) {
    const img = tex.image;
    if (!img || !img.width || !img.height) return;
    const imgAspect = img.width / img.height;
    const planeAspect = planeW / planeH;
    tex.center.set(0.5, 0.5);
    if (imgAspect > planeAspect) {
      tex.repeat.set(planeAspect / imgAspect, 1);
    } else {
      tex.repeat.set(1, imgAspect / planeAspect);
    }
    tex.offset.set((1 - tex.repeat.x) / 2, (1 - tex.repeat.y) / 2);
    tex.needsUpdate = true;
  }

  function loadTexture(url) {
    if (!url) return null;
    if (texCache.has(url)) return texCache.get(url);
    const tex = loader.load(
      url,
      (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
      },
      undefined,
      () => {
        diagnosePhoto(url);
      }
    );
    texCache.set(url, tex);
    return tex;
  }

  function treeHome(i, n) {
    const t = n <= 1 ? 0.4 : i / (n - 1);
    const angle = i * 2.39996 + 0.9;
    const y = 1.5 + t * 4.0;
    // 相框浮在雪松层外（底层外径 2.65，相框在最宽处 3.1 左右，向上略收）
    const r = 3.1 - t * 0.55;
    return new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
  }

  function galleryHome(i, n) {
    const y = n <= 1 ? 0 : 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = i * 2.39996;
    return new THREE.Vector3(
      Math.cos(theta) * r * 5.3,
      y * 3.1 + 3.9,
      Math.sin(theta) * r * 5.3
    );
  }

  const dummy = new THREE.Object3D();
  const camDir = new THREE.Vector3();

  function buildFrames(list) {
    // 清理旧的
    frames.forEach((f) => {
      f.group.parent && f.group.parent.remove(f.group);
      f.photoMesh.geometry.dispose();
      f.photoMesh.material.dispose();
      f.frameMesh.geometry.dispose();
      f.frameMesh.material.dispose();
      f.charm && f.charm.material.dispose();
      f.halo && f.halo.material.dispose();
    });
    frames.length = 0;
    pickables = [];

    const W = 0.86;
    const H = 1.08;

    list.forEach((mem, i) => {
      const group = new THREE.Group();

      // 光晕
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: radialGlowTexture("255,210,150"),
          transparent: true,
          opacity: 0.1,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      halo.scale.setScalar(2.05);
      halo.position.z = -0.02;
      group.add(halo);

      // 照片
      const photoGeo = new THREE.PlaneGeometry(W, H);
      const photoMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 });
      const photoMesh = new THREE.Mesh(photoGeo, photoMat);
      photoMesh.position.z = 0.002;
      photoMesh.name = 'photo';
      photoMesh.visible = false;
      group.add(photoMesh);

      // 占位：没照片、或照片没加载出来时才露出来，避免出现「空相框」
      const placeholder = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: getEmojiTex(mem.decoration || mem.decorationType),
          transparent: true,
          depthWrite: false,
        })
      );
      placeholder.scale.setScalar(0.7);
      placeholder.position.z = 0.01;
      placeholder.visible = true;
      group.add(placeholder);

      const tex = loadTexture(mem.imageUrl);
      if (tex) {
        const reveal = () => {
          fitCover(tex, W, H);
          photoMat.map = tex;
          photoMat.color.set(0xffffff);
          photoMat.needsUpdate = true;
          photoMesh.visible = true;
          placeholder.visible = false;
        };
        if (tex.image && tex.image.width) {
          reveal();
        } else {
          let tries = 0;
          const waitImage = () => {
            if (tex.image && tex.image.width) return reveal();
            if (tex.image === undefined && tries > 100) return; // 已明确失败，保留占位
            if (tries++ > 420) return; // 约 50 秒还没来就放弃，别无限轮询
            setTimeout(waitImage, 120);
          };
          waitImage();
        }
      }

      // 金色边框
      const frameGeo = new THREE.PlaneGeometry(W * 1.26, H * 1.22);
      const frameMat = new THREE.MeshBasicMaterial({
        map: frameBorderTex,
        transparent: true,
        opacity: 1,
        depthWrite: false,
      });
      const frameMesh = new THREE.Mesh(frameGeo, frameMat);
      frameMesh.position.z = 0.006;
      frameMesh.name = 'frame';
      group.add(frameMesh);

      // 装饰小挂件
      const charm = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: getEmojiTex(mem.decoration || mem.decorationType),
          transparent: true,
          depthWrite: false,
        })
      );
      charm.scale.setScalar(0.36);
      charm.position.set(W * 0.44, -H * 0.56, 0.02);
      group.add(charm);

      // 隐形点击热区：比相框大一圈，不渲染但可被射线命中，
      // 手机上相框小、手指粗也能轻松点开
      const hitMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(W * 1.75, H * 1.75),
        new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
      );
      hitMesh.position.z = 0.004;
      hitMesh.name = 'hit';
      group.add(hitMesh);

      photoMesh.userData.frameIndex = i;
      frameMesh.userData.frameIndex = i;
      hitMesh.userData.frameIndex = i;

      const home = treeHome(i, list.length);
      group.position.copy(home);

      const outward = new THREE.Vector3(home.x, 0, home.z).normalize();

      dummy.position.copy(home);
      dummy.lookAt(home.x * 3, home.y, home.z * 3);
      const homeQuat = dummy.quaternion.clone();

      group.quaternion.copy(homeQuat);

      framesGroup.add(group);

      frames.push({
        group,
        photoMesh,
        frameMesh,
        charm,
        placeholder,
        halo,
        mem,
        index: i,
        home,
        homeQuat,
        targetPos: home.clone(),
        targetQuat: homeQuat.clone(),
        bobPhase: Math.random() * Math.PI * 2,
        appear: 0,
        outward,
      });

      pickables.push(photoMesh, frameMesh, hitMesh);
    });

    if (galleryMode) applyGalleryTargets();
  }

  function applyGalleryTargets() {
    const n = frames.length;
    frames.forEach((f, i) => {
      const p = galleryHome(i, n);
      f.targetPos.copy(p);
    });
  }

  function applyTreeTargets() {
    frames.forEach((f) => {
      f.targetPos.copy(f.home);
      f.targetQuat.copy(f.homeQuat);
    });
  }

  /* ---------- 交互：拾取 ---------- */
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function pick(clientX, clientY) {
    if (!gathered || !frames.length) return null;
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(pickables, false);
    if (!hits.length) return null;
    const idx = hits[0].object.userData.frameIndex;
    return typeof idx === "number" ? frames[idx] : null;
  }

  /* ---------- 树底礼物盒 ---------- */

  const giftsGroup = new THREE.Group();
  scene.add(giftsGroup);
  const gifts = [];
  const giftHitMeshes = [];

  function giftPick(clientX, clientY) {
    if (!gathered || !giftHitMeshes.length) return null;
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(giftHitMeshes, false);
    if (!hits.length) return null;
    return hits[0].object.userData.giftIndex !== undefined ? gifts[hits[0].object.userData.giftIndex] : null;
  }

  function makeGiftBox(opts) {
    const g = new THREE.Group();
    const { baseColor, ribbonColor, stickerUrl, giftType } = opts;

    const baseMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.55, metalness: 0.12 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.95), baseMat);
    base.position.y = 0.31;
    g.add(base);

    const lidMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.5, metalness: 0.16 });
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.16, 1.0), lidMat);
    lid.position.y = 0.7;
    g.add(lid);

    // 丝带：前面竖条 + 顶面横条
    const ribMat = new THREE.MeshStandardMaterial({ color: ribbonColor, roughness: 0.4, metalness: 0.35 });
    const ribV = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.63, 0.03), ribMat);
    ribV.position.set(0, 0.31, 0.485);
    g.add(ribV);
    const ribTop = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.03, 0.97), ribMat);
    ribTop.position.set(0, 0.63, 0);
    g.add(ribTop);
    const ribLid = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.04, 0.15), ribMat);
    ribLid.position.set(0, 0.79, 0);
    g.add(ribLid);

    // 蝴蝶结（盖顶）：小球 + 两片斜片
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), ribMat);
    knot.position.set(0, 0.86, 0);
    g.add(knot);
    const loopGeo = new THREE.BoxGeometry(0.2, 0.08, 0.03);
    const loopL = new THREE.Mesh(loopGeo, ribMat);
    loopL.position.set(-0.13, 0.86, 0);
    loopL.rotation.z = 0.55;
    g.add(loopL);
    const loopR = new THREE.Mesh(loopGeo, ribMat);
    loopR.position.set(0.13, 0.86, 0);
    loopR.rotation.z = -0.55;
    g.add(loopR);

    // 贴纸：贴在盒子正面，丝带旁边
    const sticker = new THREE.Mesh(
      new THREE.PlaneGeometry(0.4, 0.4),
      new THREE.MeshBasicMaterial({ map: new THREE.TextureLoader().load(stickerUrl), transparent: true })
    );
    sticker.position.set(-0.22, 0.42, 0.49);
    g.add(sticker);

    // 信使盒：顶上悬浮一颗小爱心
    if (giftType === "letter") {
      const heart = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: getEmojiTex("❤️"), transparent: true, depthWrite: false })
      );
      heart.scale.setScalar(0.42);
      heart.position.set(0, 1.12, 0);
      g.add(heart);
      g.userData.hasHeart = true;
    }

    g.userData.giftType = giftType;
    g.userData.lidT = 0;
    g.userData.lid = lid;
    g.userData.base = base;
    return g;
  }

  {
    const giftSpecs = [
      { baseColor: 0xc0404f, ribbonColor: 0xffe9c0, stickerUrl: "assets/gifts/puppy.png", giftType: "toy", pos: [-1.95, 0, 1.5], rotY: 0.5 },
      { baseColor: 0x2e8f6b, ribbonColor: 0xffd9e2, stickerUrl: "assets/gifts/kuromi.png", giftType: "toy", pos: [2.05, 0, 1.1], rotY: -0.45 },
      { baseColor: 0xc9963f, ribbonColor: 0x8a2f3a, stickerUrl: "assets/gifts/kitty.png", giftType: "letter", pos: [0.25, 0, 2.25], rotY: 0.12 },
    ];
    giftSpecs.forEach((spec, i) => {
      const g = makeGiftBox(spec);
      g.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      g.rotation.y = spec.rotY;
      g.scale.setScalar(0.001);
      g.visible = false;
      giftsGroup.add(g);
      gifts.push(g);
      // 隐形热区：比盒子大一圈，手机上也好点
      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 1.5, 1.7),
        new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
      );
      hit.position.copy(g.position);
      hit.position.y = 0.6;
      hit.userData.giftIndex = i;
      hit.visible = false;
      giftsGroup.add(hit);
      giftHitMeshes.push(hit);
    });
  }

  /** 点礼物盒：信使盒在 main 里开信封；普通盒在 3D 里开盖弹跳 */
  function openGift(g) {
    if (!g || g.userData.lidT > 0) return false;
    g.userData.lidT = 0.001;
    g.userData.lidStart = performance.now();
    return true;
  }

  /* ---------- OrbitControls ---------- */
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(BASE_TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.enablePan = false;
  controls.minDistance = isMobile ? 8 : 7.5;
  controls.maxDistance = isMobile ? 20 : 22;
  controls.minPolarAngle = 0.62;
  controls.maxPolarAngle = 1.62;
  controls.autoRotate = false;   // 等树聚拢后再开始自转
  controls.enabled = false;      // 开场由动画接管相机，聚拢完成后再交给用户
  controls.autoRotateSpeed = 1.2;
  controls.rotateSpeed = isMobile ? 0.5 : 0.62;
  controls.zoomSpeed = 0.7;
  controls.update();

  /* ---------- 星尘散开 ↔ 成树：双向可切换 ---------- */
  let gatherT = 0;            // 0 散开，1 成树
  let gatherTarget = 0;       // 动画目标：0 = 散开，1 = 成树
  let gathering = false;
  let gathered = false;
  let scattered = true;       // 已完成散开状态
  let gatherStartedAt = 0;    // 按真实时间推进，低帧率机器上也不会拖成十几秒
  const GATHER_MS = 3200;
  let autoRotateResumeAt = 0;  // pauseAutoRotate 用
  document.body.classList.add("intro");

  function startGather() {
    if (gathering || gathered) return false;
    gatherTarget = 1;
    gathering = true;
    scattered = false;
    gatherStartedAt = performance.now() - gatherT * GATHER_MS; // 保持连续性
    document.body.classList.add("gathering");
    document.body.classList.remove("intro", "scattered");
    return true;
  }

  function startScatter() {
    if (gathering || !gathered) return false;
    gatherTarget = 0;
    gathering = true;
    gathered = false;                                        // 先降级，动画中不可拾取相框
    gatherStartedAt = performance.now() - (1 - gatherT) * GATHER_MS;
    document.body.classList.add("gathering");
    document.body.classList.remove("gathered");
    controls.enabled = false;                                // 与开场一致：散开过程中锁相机防跳变
    return true;
  }

  function setGatherUniforms(v) {
    const sMat = treeGroup.userData.spiralMat;
    const nMat = treeGroup.userData.needleMat;
    const lMat = treeGroup.userData.lightsMat;
    if (sMat) sMat.uniforms.uGather.value = v;
    if (nMat) nMat.uniforms.uGather.value = v;
    if (lMat) lMat.uniforms.uGather.value = v;
    coneMat.uniforms.uReveal.value = Math.max(0, (v - 0.55) / 0.45);
    baseGlow.material.opacity = 0.2 * Math.max(0, (v - 0.4) / 0.6);
    const s = Math.max(0.001, Math.pow(Math.max(0, (v - 0.7) / 0.3), 1.4));
    starGroup.scale.setScalar(s);
  }

  /* ---------- Gallery 模式 ---------- */
  let galleryMode = false;
  let blend = 1;
  let orbitAngle = 0;
  const GALLERY_RADIUS = isMobile ? 17 : 15.6;

  const savedCamPos = camera.position.clone();
  const savedTarget = controls.target.clone();
  const exitFromPos = new THREE.Vector3();
  const exitFromTarget = new THREE.Vector3();
  const galleryPos = new THREE.Vector3();
  const galleryTarget = new THREE.Vector3(0, 4.0, 0);

  /* 树色 & 背景主题（设置面板用）
     每个色板不只调亮度：针叶/螺旋的染色、菲涅尔光锥、彩灯、树顶星、树根光晕一起变，
     这样绿色和蓝色一眼就能看出区别 */
  const PALETTES = {
    green:  { tint: [1.0, 1.0, 1.0],    cone: "#2fd99f", star: "#ffd48f", starEm: "#ffe9c0", glow: "255,190,120", lights: [1.0, 1.0, 1.0] },
    blue:   { tint: [0.50, 0.86, 1.12], cone: "#3fc6f2", star: "#9fdcff", starEm: "#d9f2ff", glow: "150,200,255", lights: [0.78, 0.95, 1.12] },
    pink:   { tint: [1.0, 0.76, 0.94],  cone: "#ff8fca", star: "#ffc2df", starEm: "#ffe4f1", glow: "255,160,190", lights: [1.06, 0.9, 1.0] },
    purple: { tint: [0.84, 0.74, 1.10], cone: "#a98cff", star: "#d6c6ff", starEm: "#efe9ff", glow: "205,175,255", lights: [0.96, 0.86, 1.14] },
    gold:   { tint: [1.05, 0.82, 0.52], cone: "#ffc75e", star: "#ffe0a0", starEm: "#fff1cc", glow: "255,214,140", lights: [1.1, 1.0, 0.72] },
  };

  let currentPalette = "green";

  function setPalette(name) {
    const p = PALETTES[name] || PALETTES.green;
    currentPalette = name;
    const c = new THREE.Color(p.tint[0], p.tint[1], p.tint[2]);
    const lc = new THREE.Color(p.lights[0], p.lights[1], p.lights[2]);

    const sMat = treeGroup.userData.spiralMat;
    const nMat = treeGroup.userData.needleMat;
    const lMat = treeGroup.userData.lightsMat;
    if (sMat) sMat.uniforms.uTint.value.copy(c);
    if (nMat) nMat.uniforms.uTint.value.copy(c);
    if (lMat) lMat.uniforms.uTint.value.copy(lc);

    // 菲涅尔光锥：树身内层的辉光颜色跟着树色走
    coneMat.uniforms.uColor.value.set(p.cone);

    // 树顶星：颜色 + 自发光
    const starMat = treeGroup.userData.starMat;
    if (starMat) {
      starMat.color.set(p.star);
      starMat.emissive.set(p.starEm);
    }

    // 树根光晕：换一张对应颜色的径向渐变贴图
    if (treeGroup.userData.baseGlow && p.glow) {
      const old = treeGroup.userData.baseGlow.map;
      treeGroup.userData.baseGlow.map = radialGlowTexture(p.glow);
      if (old) old.dispose();
      treeGroup.userData.baseGlow.needsUpdate = true;
    }
  }

  let currentTheme = "aurora";

  function setTheme(mode) {
    currentTheme = mode;
    if (sky && sky.setMode) sky.setMode(mode);
    if (snow && snow.setMode) snow.setMode(mode);
  }

  function setGallery(on) {
    on = !!on;
    if (on === galleryMode) return;

    exitFromPos.copy(camera.position);
    exitFromTarget.copy(controls.target);

    galleryMode = on;
    blend = 0;

    if (on) {
      savedCamPos.copy(camera.position);
      savedTarget.copy(controls.target);
      orbitAngle = Math.atan2(camera.position.x, camera.position.z);
      controls.enabled = false;
      controls.autoRotate = false;
      applyGalleryTargets();
    } else {
      controls.enabled = false;
      applyTreeTargets();
    }

    document.body.classList.toggle("gallery-mode", on);
  }

  /* ---------- 动画循环 ---------- */
  const clock = new THREE.Clock();
  let time = 0;
  let running = true;
  let hoveredIndex = -1;

  function animate() {
    if (!running) return;
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;

    /* ---- 散开/汇聚进度（双向） ---- */
    if (gathering) {
      const t = (performance.now() - gatherStartedAt) / GATHER_MS;
      gatherT = gatherTarget === 1
        ? Math.min(1, t)
        : Math.max(0, 1 - t);

      if (gatherTarget === 1 && gatherT >= 1 && !gathered) {
        gathered = true;
        scattered = false;
        gathering = false;
        document.body.classList.remove("gathering");
        document.body.classList.add("gathered");
        controls.enabled = true;
        controls.target.copy(BASE_TARGET);
        camera.position.copy(BASE_CAM);
        controls.update();
        controls.autoRotate = true;
        autoRotateResumeAt = 0;
        if (typeof onGathered === "function") {
          try {
            onGathered();
          } catch (e) {
            /* 回调出错不影响渲染 */
          }
        }
      } else if (gatherTarget === 0 && gatherT <= 0) {
        gathered = false;
        scattered = true;
        gathering = false;
        document.body.classList.remove("gathering");
        document.body.classList.add("scattered");
        controls.enabled = false;
        controls.autoRotate = false;
        camera.position.copy(INTRO_CAM);
        camera.lookAt(BASE_TARGET);
        controls.update();
        if (typeof onScattered === "function") {
          try {
            onScattered();
          } catch (e) {
            /* 回调出错不影响渲染 */
          }
        }
      }
    }
    setGatherUniforms(gatherT);

    sky.update(time, dt);
    snow.update(dt, time);
    dust.update(dt, time);

    if (treeGroup.userData.spiralMat) treeGroup.userData.spiralMat.uniforms.uTime.value = time;
    if (treeGroup.userData.lightsMat) treeGroup.userData.lightsMat.uniforms.uTime.value = time;
    if (treeGroup.userData.needleMat) treeGroup.userData.needleMat.uniforms.uTime.value = time;
    coneMat.uniforms.uTime.value = time;
    starGroup.rotation.z += dt * (0.25 + gatherT * 0.35);

    // Gallery 相机
    if (!gathered) {
      /* 开场：镜头缓缓推进，星尘在画面里缓慢旋转 */
      const e = easeInOut(Math.min(1, gatherT));
      camera.position.lerpVectors(INTRO_CAM, BASE_CAM, e);
      camera.lookAt(BASE_TARGET);
    } else if (galleryMode) {
      blend = Math.min(1, blend + dt * 1.5);
      const e = easeInOut(blend);
      orbitAngle += dt * 0.09;
      galleryPos.set(
        Math.sin(orbitAngle) * GALLERY_RADIUS,
        3.95 + Math.sin(time * 0.25) * 0.25,
        Math.cos(orbitAngle) * GALLERY_RADIUS
      );
      camera.position.lerpVectors(exitFromPos, galleryPos, e);
      controls.target.lerpVectors(exitFromTarget, galleryTarget, e);
      camera.lookAt(controls.target);
    } else if (blend < 1) {
      blend = Math.min(1, blend + dt * 1.5);
      const e = easeInOut(blend);
      camera.position.lerpVectors(exitFromPos, savedCamPos, e);
      controls.target.lerpVectors(exitFromTarget, savedTarget, e);
      camera.lookAt(controls.target);
      if (blend >= 1) {
        controls.enabled = true;
        controls.autoRotate = true;
        controls.target.copy(savedTarget);
        camera.position.copy(savedCamPos);
        controls.update();
      }
    } else {
      // 传 dt：自转速度按真实时间算，掉帧的机器上也不会变慢
      controls.update(dt);
    }

    // 相框过渡
    const damp = 1 - Math.exp(-dt * 4.2);
    // 树成形之后相框才慢慢浮出来
    const frameReveal = Math.max(0, Math.min(1, (gatherT - 0.6) / 0.4));

    // 礼物盒：树成形后从地面弹出来；开盖动画 + 弹跳
    const giftReveal = Math.max(0, Math.min(1, (gatherT - 0.55) / 0.45));
    gifts.forEach((g) => {
      g.visible = gatherT > 0.05;
      const s = 1 - Math.pow(1 - giftReveal, 3);
      g.scale.setScalar(Math.max(0.001, s));

      if (g.userData.lidT > 0) {
        // 墙钟驱动：低帧率机器上开盖动画也不会拖慢
        const lidT = (performance.now() - g.userData.lidStart) / 950; // 0→1 打开，1→2 停顿
        g.userData.lidT = lidT >= 2.2 ? 0 : lidT;
        const ph = Math.min(1, g.userData.lidT);
        const smooth = Math.sin(ph * Math.PI * 0.5);
        const lid = g.userData.lid;
        if (lid) {
          lid.rotation.x = -smooth * 1.9;
          lid.position.y = 0.7 + smooth * 0.55;
          lid.position.z = -smooth * 0.3;
        }
        const base = g.userData.base;
        if (base) {
          base.position.y = 0.31 + Math.sin(ph * Math.PI) * 0.1;
        }
      }
    });

    frames.forEach((f) => {
      f.appear = Math.min(1, f.appear + dt * 1.8);

      let bobY = 0;
      let bobX = 0;
      if (!galleryMode) {
        bobY = Math.sin(time * 0.9 + f.bobPhase) * 0.035;
        bobX = Math.cos(time * 0.7 + f.bobPhase) * 0.02;
      }

      const tx = f.targetPos.x + bobX;
      const ty = f.targetPos.y + bobY;
      const tz = f.targetPos.z;

      f.group.position.x += (tx - f.group.position.x) * damp;
      f.group.position.y += (ty - f.group.position.y) * damp;
      f.group.position.z += (tz - f.group.position.z) * damp;

      // 朝向：树模式以「朝树外」为主，再混一点「面向相机」保证照片可读
      if (galleryMode && blend > 0.6) {
        dummy.position.copy(f.group.position);
        dummy.lookAt(camera.position);
        f.group.quaternion.slerp(dummy.quaternion, damp * 1.2);
      } else {
        dummy.position.copy(f.group.position);
        dummy.lookAt(camera.position);
        const toCam = dummy.quaternion.clone();
        const blended = f.targetQuat.clone().slerp(toCam, 0.6);
        f.group.quaternion.slerp(blended, damp);
      }

      const hoverBoost = hoveredIndex === f.index ? 1.08 : 1;
      const galleryBoost = 1 + 0.28 * (galleryMode ? Math.min(1, blend * 1.6) : 0);
      const baseScale = isMobile ? 0.8 : 1;
      const s = baseScale * hoverBoost * galleryBoost * (0.2 + 0.8 * easeInOut(f.appear)) * frameReveal;
      f.group.scale.setScalar(Math.max(0.001, s));

      // 背对相机的相框淡出，避免出现「薄片」
      let vis = 1;
      if (!galleryMode) {
        const outward = f.outward;
        camDir.copy(camera.position).sub(f.group.position).normalize();
        const facing = outward.dot(camDir);
        vis = Math.min(1, Math.max(0, (facing + 0.42) / 0.78));
        vis = vis * vis * (3 - 2 * vis);
      }
      vis *= frameReveal;
      f.photoMesh.material.opacity = vis;
      f.frameMesh.material.opacity = vis;
      f.charm.material.opacity = vis;
      if (f.placeholder) f.placeholder.material.opacity = vis;

      f.halo.material.opacity = (0.05 + 0.08 * Math.abs(Math.sin(time * 1.3 + f.bobPhase))) * vis;
    });

    // 自动旋转：被临时暂停后自动恢复
    if (
      gathered &&
      !galleryMode &&
      !controls.autoRotate &&
      autoRotateResumeAt &&
      performance.now() > autoRotateResumeAt
    ) {
      controls.autoRotate = true;
      autoRotateResumeAt = 0;
    }

    /* ---- 真正出画面：没有这一句，画布永远是空的 ---- */
    if (composer) composer.render();
  }

  /* ---------- 后处理 ---------- */
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(window.innerWidth, window.innerHeight);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    isMobile ? 0.3 : 0.36,
    0.45,
    0.84
  );
  composer.addPass(bloom);

  composer.addPass(new OutputPass());

  /* ---------- 尺寸 ---------- */
  function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.75 : 2));
    renderer.setSize(w, h, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    bloom.setSize(w, h);
  }

  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);

  /* ---------- 指针：点击 / 悬停 ---------- */
  let downX = 0;
  let downY = 0;
  let downTime = 0;

  function onPointerDown(e) {
    downX = e.clientX;
    downY = e.clientY;
    downTime = performance.now();

    // 手指落在相框 / 礼物盒附近就先把自动旋转停一下，给点按留出瞄准时间
    if (pick(e.clientX, e.clientY) || giftPick(e.clientX, e.clientY)) pauseAutoRotate(1600);
  }

  function onPointerUp(e) {
    const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    const elapsed = performance.now() - downTime;
    if (moved > 8 || elapsed > 700) return;
    if (e.target !== canvas) return;

    const hit = pick(e.clientX, e.clientY);
    if (hit && typeof onSelect === "function") {
      onSelect(hit.mem, hit.index);
      return;
    }

    const giftHit = giftPick(e.clientX, e.clientY);
    if (giftHit) {
      openGift(giftHit);
      if (typeof onGiftSelect === "function") {
        onGiftSelect(giftHit.userData.giftType);
      }
    }
  }

  let hoverRaf = 0;
  function onPointerMove(e) {
    if (e.pointerType === "touch") return;
    if (hoverRaf) return;
    hoverRaf = requestAnimationFrame(() => {
      hoverRaf = 0;
      const hit = pick(e.clientX, e.clientY);
      const idx = hit ? hit.index : -1;
      if (idx === hoveredIndex) return;
      hoveredIndex = idx;
      document.body.classList.toggle("is-hovering", idx >= 0);
    });
  }

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerleave", () => {
    hoveredIndex = -1;
    document.body.classList.remove("is-hovering");
  });

  /* ---------- 对外 API ---------- */
  function setMemories(list) {
    buildFrames(list || []);
    // 建完帧立刻补一次渲染：相框不会等到下一帧才出现
    try {
      composer.render();
    } catch (e) {
      /* 忽略 */
    }
  }

  /**
   * 暂停自动旋转。
   * @param {number|boolean} ms 暂停时长（毫秒）；传 true 表示一直暂停
   */
  function pauseAutoRotate(ms = 6000) {
    if (galleryMode) return;
    controls.autoRotate = false;
    autoRotateResumeAt = ms === true ? Infinity : performance.now() + Math.max(0, ms);
  }

  function resumeAutoRotate() {
    if (galleryMode) return;
    autoRotateResumeAt = 0;
    controls.autoRotate = true;
  }

  function dispose() {
    running = false;
    window.removeEventListener("resize", onResize);
    window.removeEventListener("orientationchange", onResize);
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("pointermove", onPointerMove);
    controls.dispose();
    renderer.dispose();
  }

  // 先跑起来
  animate();

  return {
    scene,
    camera,
    renderer,
    controls,
    setMemories,
    setGallery,
    setPalette,
    setTheme,
    galleryMode: () => galleryMode,
    pick,
    pauseAutoRotate,
    resumeAutoRotate,
    /** 触发「星尘汇聚成树」 */
    startGather,
    /** 触发「树散开回满屏星尘」 */
    startScatter,
    isGathered: () => gathered,
    isScattered: () => scattered,
    gatherProgress: () => gatherT,
    /** 礼物盒列表（调试用）：gifts[0..2]，userData.giftType = toy/letter */
    gifts,
    /** 第 i 个礼物盒在屏幕上的坐标（调试/测试用） */
    giftScreenPos: (i) => {
      const g = gifts[i];
      if (!g) return null;
      const v = new THREE.Vector3().copy(g.position);
      v.y += 0.5;
      v.project(camera);
      return {
        x: Math.round((v.x * 0.5 + 0.5) * window.innerWidth),
        y: Math.round((-v.y * 0.5 + 0.5) * window.innerHeight),
        visible: v.z < 1,
      };
    },
    giftPick,
    /** 相框与照片的自检快照：在控制台跑 aurora.photoReport() 就能看出照片有没有贴上 */
    frames,
    photoReport: () =>
      frames.map((f) => ({
        title: f.mem && f.mem.title,
        url: f.mem && f.mem.imageUrl,
        hasTexture: !!(f.photoMesh.material.map && f.photoMesh.material.map.image),
        photoShown: f.photoMesh.visible,
        placeholderShown: !!(f.placeholder && f.placeholder.visible),
      })),
    photoFailCount: () => photoFailCount,
    /** 当前树色 / 背景主题名（调试用） */
    paletteName: () => currentPalette,
    themeName: () => currentTheme,
    /** 第 i 个相框在屏幕上的坐标（调试/测试用），背对相机时 visible=false */
    frameScreenPos: (i) => {
      const f = frames[i];
      if (!f) return null;
      const v = new THREE.Vector3().copy(f.group.position);
      v.project(camera);
      return {
        x: Math.round((v.x * 0.5 + 0.5) * window.innerWidth),
        y: Math.round((-v.y * 0.5 + 0.5) * window.innerHeight),
        visible: v.z < 1,
      };
    },
    dispose,
  };
}