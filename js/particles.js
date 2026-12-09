/* =========================================================
   particles.js
   树周围的暖金色浮尘 / 萤火
   ========================================================= */

import * as THREE from "three";

function dustTexture() {
  const size = 64;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.3, "rgba(255,240,205,0.75)");
  g.addColorStop(1, "rgba(255,220,160,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDust({ count = 320 } = {}) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);
  const radius = new Float32Array(count);
  const angles = new Float32Array(count);

  const gold = new THREE.Color("#ffd9a0");
  const teal = new THREE.Color("#8ff2d8");
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const r = 0.6 + Math.random() * 4.2;
    const a = Math.random() * Math.PI * 2;
    const y = Math.random() * 8.2;

    radius[i] = r;
    angles[i] = a;
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(a) * r;

    speeds[i] = 0.12 + Math.random() * 0.35;
    phases[i] = Math.random() * Math.PI * 2;

    tmp.copy(Math.random() < 0.7 ? gold : teal);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.085,
    map: dustTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  const attr = geo.getAttribute("position");

  return {
    object3D: points,
    update(dt, t) {
      const arr = attr.array;
      for (let i = 0; i < count; i++) {
        const iy = i * 3 + 1;
        arr[iy] += speeds[i] * dt;
        if (arr[iy] > 8.6) {
          arr[iy] = 0.1;
          radius[i] = 0.6 + Math.random() * 4.2;
          angles[i] = Math.random() * Math.PI * 2;
        }
        angles[i] += dt * 0.12 * (0.5 + Math.sin(t * 0.4 + phases[i]) * 0.5);
        const r = radius[i] * (1 - (arr[iy] / 8.6) * 0.35);
        arr[i * 3] = Math.cos(angles[i]) * r;
        arr[i * 3 + 2] = Math.sin(angles[i]) * r;
      }
      attr.needsUpdate = true;
    },
  };
}