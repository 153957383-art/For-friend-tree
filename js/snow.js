/* =========================================================
   snow.js
   3D 飘雪（WebGL 粒子，跟随相机范围循环）
   ========================================================= */

import * as THREE from "three";

const SNOW_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aOpacity;
  uniform float uDpr;
  varying float vOpacity;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vOpacity = aOpacity;
    gl_PointSize = aSize * uDpr * (52.0 / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;

const SNOW_FRAG = /* glsl */ `
  uniform float uGain;
  varying float vOpacity;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    float a = smoothstep(0.5, 0.05, d);
    a = pow(a, 1.5);
    gl_FragColor = vec4(0.88, 0.94, 1.0, a * vOpacity * uGain);
  }
`;

export function createSnow({ count = 1200 } = {}) {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const opacities = new Float32Array(count);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);
  const drift = new Float32Array(count);

  const X = 30;
  const Y_TOP = 30;
  const Y_BOT = -4;
  const Z_FAR = 16;
  const Z_NEAR = -26;

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() * 2 - 1) * X;
    positions[i * 3 + 1] = Y_BOT + Math.random() * (Y_TOP - Y_BOT);
    positions[i * 3 + 2] = Z_NEAR + Math.random() * (Z_FAR - Z_NEAR);

    sizes[i] = 0.8 + Math.pow(Math.random(), 2.0) * 2.0;
    opacities[i] = 0.2 + Math.random() * 0.55;
    speeds[i] = 0.6 + Math.random() * 1.8;
    phases[i] = Math.random() * Math.PI * 2;
    drift[i] = 0.2 + Math.random() * 0.5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aOpacity", new THREE.BufferAttribute(opacities, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uGain: { value: 0.4 },
    },
    vertexShader: SNOW_VERT,
    fragmentShader: SNOW_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  const attr = geo.getAttribute("position");

  /* 主题联动：落雪夜里雪最密，极光夜一点氛围雪，银河夜几乎没有 */
  const SNOW_GAIN = { aurora: 0.4, galaxy: 0.12, snow: 1.0 };

  return {
    object3D: points,
    setMode(mode) {
      mat.uniforms.uGain.value = SNOW_GAIN[mode] ?? 0.4;
    },
    update(dt, t) {
      const arr = attr.array;
      for (let i = 0; i < count; i++) {
        const iy = i * 3 + 1;
        arr[iy] -= speeds[i] * dt;
        arr[i * 3] += Math.sin(t * 0.5 + phases[i]) * drift[i] * dt;
        arr[i * 3 + 2] += Math.cos(t * 0.42 + phases[i]) * drift[i] * 0.6 * dt;

        if (arr[iy] < Y_BOT) {
          arr[iy] = Y_TOP;
          arr[i * 3] = (Math.random() * 2 - 1) * X;
          arr[i * 3 + 2] = Z_NEAR + Math.random() * (Z_FAR - Z_NEAR);
        }
        if (arr[i * 3] > X) arr[i * 3] = -X;
        if (arr[i * 3] < -X) arr[i * 3] = X;
      }
      attr.needsUpdate = true;
    },
  };
}