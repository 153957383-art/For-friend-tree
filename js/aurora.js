/* =========================================================
   aurora.js
   Aurora Noël 风格天空：
   极光穹顶（自定义 shader）+ 星空/银河带 + 流星 + 冷月
   ========================================================= */

import * as THREE from "three";

const AURORA_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AURORA_FRAG = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform float uAurora;
  uniform vec3 uCol1;
  uniform vec3 uCol2;
  uniform vec3 uCol3;
  uniform vec3 uCol4;
  uniform vec3 uHorizon;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 5; i++) {
      v += amp * vnoise(p);
      p = p * 2.03 + 17.3;
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    float t = uTime * 0.05;
    vec2 uv = vUv;
    float y = uv.y;

    // 圆环域采样，保证球面 u 接缝连续
    float ang = uv.x * 6.2831853;
    vec2 ring = vec2(cos(ang), sin(ang));

    // 深空底色
    vec3 col = mix(vec3(0.006, 0.011, 0.034), vec3(0.020, 0.034, 0.086), smoothstep(0.0, 0.86, y));
    col += uHorizon * exp(-pow((y - 0.20) / 0.17, 2.0)) * 0.2;

    // 低频扰动：决定幕帘高度与厚度
    float wob = fbm(ring * 1.15 + vec2(0.0, y * 1.05) + vec2(t * 0.9, 0.0));
    float wob2 = fbm(ring * 2.4 + vec2(7.3, y * 2.1) - vec2(t * 0.7, t * 0.25));

    // ---- 主幕帘：底部青绿，上缘泛紫
    float base1 = 0.545 + 0.055 * (wob - 0.5);
    float w1 = 0.048 + 0.032 * wob2;
    float band1 = exp(-pow((y - base1) / w1, 2.0) * 1.2);

    // 竖向光柱（极光的「帘褶」）
    float rays = fbm(vec2(ang * 18.0 + wob * 3.0, y * 2.0 - t * 0.8));
    band1 *= 0.3 + 1.25 * smoothstep(0.28, 0.86, rays);

    vec3 c1 = mix(uCol1, uCol2, smoothstep(base1 - 0.04, base1 + 0.04, y));
    c1 = mix(c1, uCol3, smoothstep(base1 + 0.02, base1 + 0.10, y));

    vec3 aurora = c1 * band1 * 0.85;

    // ---- 第二层：稍高的紫色薄幕
    float base2 = 0.605 + 0.045 * (wob2 - 0.5);
    float band2 = exp(-pow((y - base2) / 0.05, 2.0) * 1.2);
    band2 *= 0.35 + 1.15 * smoothstep(0.3, 0.86, fbm(vec2(ang * 12.0 - 4.0, y * 2.5 + t * 0.6)));
    aurora += uCol3 * band2 * 0.42 + uCol4 * band2 * 0.16;

    // ---- 第三层：最上方淡粉
    float base3 = 0.652 + 0.05 * (wob - 0.5);
    float band3 = exp(-pow((y - base3) / 0.055, 2.0)) * 0.3;
    aurora += uCol4 * band3 * 0.45;

    // 横向补丁：某些方向更亮
    float pmask = fbm(ring * 0.85 + vec2(11.0, y * 0.45) + vec2(t * 0.22, 0.0));
    pmask = 0.1 + 1.15 * smoothstep(0.32, 0.86, pmask);

    // 地平线附近的整体辉光
    aurora += uCol2 * exp(-pow((y - 0.52) / 0.06, 2.0)) * 0.05;

    aurora *= pmask * smoothstep(0.40, 0.55, y) * (1.0 - smoothstep(0.70, 0.86, y));
    col += aurora * 0.62 * uAurora;

    // 星云
    col += vec3(0.024, 0.04, 0.085) * fbm(ring * 1.9 + vec2(11.0, y * 3.6)) * 0.75;

    // 抖动去色带
    col += (hash21(gl_FragCoord.xy) - 0.5) * 0.006;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const STAR_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uDpr;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float tw = 0.5 + 0.5 * sin(uTime * 1.25 + aPhase * 6.28318);
    vColor = aColor;
    vAlpha = 0.35 + 0.65 * tw;
    gl_PointSize = aSize * uDpr * (120.0 / max(1.0, -mv.z)) * (0.75 + 0.45 * tw);
    gl_Position = projectionMatrix * mv;
  }
`;

const STAR_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  uniform float uGain;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    float a = smoothstep(0.5, 0.04, d);
    a = pow(a, 1.7);
    gl_FragColor = vec4(vColor, a * vAlpha * uGain);
  }
`;

function makeGlowTexture(inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)") {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, "rgba(255,255,255,0.35)");
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStreakTexture() {
  const w = 256;
  const h = 16;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.72, "rgba(190,225,255,0.35)");
  g.addColorStop(0.96, "rgba(255,255,255,0.95)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStars(count) {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  const color = new THREE.Color();
  const v = new THREE.Vector3();
  const tilt = -0.38;

  for (let i = 0; i < count; i++) {
    // 球面均匀采样
    const u = Math.random() * 2 - 1;
    const theta = Math.random() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    v.set(s * Math.cos(theta), u, s * Math.sin(theta));

    // 45% 的星星压到一条「银河带」上
    if (Math.random() < 0.45) {
      const y2 = v.y * 0.14;
      const r = Math.sqrt(Math.max(0.001, 1 - y2 * y2));
      const a2 = Math.atan2(v.z, v.x) + Math.random() * 0.06;
      v.set(r * Math.cos(a2), y2, r * Math.sin(a2));
    }

    // 倾斜银河带
    const yy = v.y * Math.cos(tilt) - v.z * Math.sin(tilt);
    const zz = v.y * Math.sin(tilt) + v.z * Math.cos(tilt);
    v.y = yy;
    v.z = zz;

    const radius = 62 + Math.random() * 22;
    positions[i * 3] = v.x * radius;
    positions[i * 3 + 1] = v.y * radius + 6;
    positions[i * 3 + 2] = v.z * radius;

    sizes[i] = 0.7 + Math.pow(Math.random(), 2.2) * 2.6;
    phases[i] = Math.random();

    const r = Math.random();
    if (r < 0.62) color.setRGB(0.86, 0.92, 1.0);
    else if (r < 0.86) color.setRGB(1.0, 0.95, 0.87);
    else if (r < 0.96) color.setRGB(0.78, 0.88, 1.0);
    else color.setRGB(1.0, 0.84, 0.78);

    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uGain: { value: 1.0 },
    },
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  return new THREE.Points(geo, mat);
}

function createMeteors(count) {
  const tex = makeStreakTexture();
  const list = [];

  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);

    const meteor = {
      mesh,
      dir: new THREE.Vector2(1, 0),
      speed: 0,
      age: 0,
      life: 1,
      delay: 0,
      len: 0,
    };
    resetMeteor(meteor, true);
    list.push(meteor);
  }

  function resetMeteor(m, initial) {
    const z = -58 - Math.random() * 26;
    m.mesh.position.set(
      -30 + Math.random() * 60,
      8 + Math.random() * 26,
      z
    );
    const ang = -Math.PI * (0.15 + Math.random() * 0.22);
    m.dir.set(Math.cos(ang), Math.sin(ang));
    m.mesh.rotation.z = ang;
    m.len = 6 + Math.random() * 10;
    m.mesh.scale.set(m.len, 0.22 + Math.random() * 0.2, 1);
    m.speed = 16 + Math.random() * 20;
    m.age = 0;
    m.life = 0.7 + Math.random() * 0.7;
    m.delay = initial ? Math.random() * 6 : 3 + Math.random() * 9;
    m.mesh.material.opacity = 0;
  }

  return {
    group: (() => {
      const g = new THREE.Group();
      list.forEach((m) => g.add(m.mesh));
      return g;
    })(),
    update(dt) {
      list.forEach((m) => {
        if (m.delay > 0) {
          m.delay -= dt;
          return;
        }
        m.age += dt;
        if (m.age > m.life) {
          resetMeteor(m, false);
          return;
        }
        const p = m.age / m.life;
        // 头尾渐隐
        m.mesh.material.opacity = Math.sin(Math.min(1, p) * Math.PI) * 0.45;
        m.mesh.position.x += m.dir.x * m.speed * dt;
        m.mesh.position.y += m.dir.y * m.speed * dt;
      });
    },
  };
}

/**
 * 极光天空
 * @returns {{group: THREE.Group, update: (t:number, dt:number)=>void}}
 */
export function createSky({ starCount } = {}) {
  const group = new THREE.Group();
  group.name = "sky";

  const isMobile = window.matchMedia("(max-width: 720px)").matches;
  const count = starCount || (isMobile ? 1300 : 2600);

  /* ---------- 极光穹顶 ---------- */
  const uniforms = {
    uTime: { value: 0 },
    uCol1: { value: new THREE.Color("#2ef0a8") },
    uCol2: { value: new THREE.Color("#2ad2e8") },
    uCol3: { value: new THREE.Color("#7b6bff") },
    uCol4: { value: new THREE.Color("#ff6fb5") },
    uAurora: { value: 1 },
    uHorizon: { value: new THREE.Color("#1a3560") },
  };

  const domeMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: AURORA_VERT,
    fragmentShader: AURORA_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(95, 64, 48), domeMat);
  dome.frustumCulled = false;
  dome.position.y = 8;
  group.add(dome);

  /* ---------- 星空 ---------- */
  const stars = createStars(count);
  stars.frustumCulled = false;
  group.add(stars);

  /* ---------- 冷月 ---------- */
  const moonTex = makeGlowTexture("rgba(226,240,255,1)");
  const moon = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: moonTex,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  moon.scale.setScalar(16);
  moon.position.set(-46, 40, -58);
  group.add(moon);

  /* ---------- 流星 ---------- */
  const meteors = createMeteors(isMobile ? 2 : 4);
  group.add(meteors.group);

  let elapsed = 0;

  /* 三个背景主题的差异参数：极光 / 银河 / 落雪夜 */
  const THEMES = {
    aurora: { aurora: 1.0,  moon: 0.50, starGain: 1.0,  c1: "#2ef0a8", c2: "#2ad2e8", c3: "#7b6bff", c4: "#ff6fb5", horizon: "#1a3560" },
    galaxy: { aurora: 0.10, moon: 0.78, starGain: 1.7,  c1: "#7a5cff", c2: "#4a86ff", c3: "#b26bff", c4: "#ff7bc8", horizon: "#0d1636" },
    snow:   { aurora: 0.30, moon: 0.42, starGain: 0.8,  c1: "#8fd8ff", c2: "#b8c8ff", c3: "#c9d4ff", c4: "#e8ecff", horizon: "#2a3a55" },
  };

  return {
    group,
    setMode(mode) {
      // aurora 极光 / galaxy 银河 / snow 落雪夜
      const th = THEMES[mode] || THEMES.aurora;
      uniforms.uAurora.value = th.aurora;
      uniforms.uCol1.value.set(th.c1);
      uniforms.uCol2.value.set(th.c2);
      uniforms.uCol3.value.set(th.c3);
      uniforms.uCol4.value.set(th.c4);
      uniforms.uHorizon.value.set(th.horizon);
      moon.material.opacity = th.moon;
      stars.material.uniforms.uGain.value = th.starGain;
    },
    update(t, dt) {
      elapsed += dt;
      uniforms.uTime.value = t;
      stars.material.uniforms.uTime.value = t;
      stars.rotation.y = elapsed * 0.004;
      meteors.update(dt);
    },
  };
}