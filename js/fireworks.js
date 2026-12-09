/* =========================================================
   fireworks.js
   背景烟花：独立 2D canvas，铺在 3D 画布之上、UI 之下
   - 随机间隔在天空上半部绽放，圣诞色系
   - 粒子带拖尾，重力下坠，渐隐消失
   - 页面切到后台自动暂停，回到前台继续
   ========================================================= */

const COLORS = [
  "#ffd98a", // 暖金
  "#ff6b6b", // 圣诞红
  "#7ef0c9", // 松绿
  "#fff6e4", // 雪白
  "#9fdcff", // 冰蓝
  "#ffb3c8", // 樱粉
];

const state = {
  running: false,
  particles: [],
  nextBurst: 800,
  lastTime: 0,
};

let canvas = null;
let ctx = null;
let W = 0;
let H = 0;
let DPR = 1;
let rafId = 0;
let isMobile = false;

function resize() {
  if (!canvas) return;
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  isMobile = W <= 720;
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}

function burst(x, y) {
  // 手机上粒子少一点、慢一点，避免和 3D 树抢 GPU
  const n = isMobile ? 22 + Math.floor(Math.random() * 14) : 30 + Math.floor(Math.random() * 22);
  const speedScale = isMobile ? 0.8 : 1;
  const hue = COLORS[Math.floor(Math.random() * COLORS.length)];
  const hue2 = COLORS[Math.floor(Math.random() * COLORS.length)];
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + Math.random() * 0.25;
    const speed = (90 + Math.random() * 210) * speedScale;
    state.particles.push({
      x,
      y,
      px: x,
      py: y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      life: 0,
      max: 0.9 + Math.random() * 0.9,
      size: 1.2 + Math.random() * 1.6,
      color: Math.random() < 0.55 ? hue : hue2,
      gravity: 46 + Math.random() * 40,
    });
  }
}

function scheduleNext() {
  // 手机上间隔拉长一点，安静地放
  state.nextBurst = isMobile ? 3000 + Math.random() * 2600 : 2200 + Math.random() * 2600;
}

function tick() {
  if (!state.running) return;
  rafId = requestAnimationFrame(tick);

  // 用墙钟算时间：低帧率设备上烟花间隔也不会被拉长
  const now = performance.now();
  const dt = Math.min(0.05, state.lastTime ? (now - state.lastTime) / 1000 : 0.016);
  state.lastTime = now;

  ctx.clearRect(0, 0, W, H);

  /* 到点放一发：位置在天空上半部，避开树冠中心太多 */
  state.nextBurst -= dt * 1000;
  if (state.nextBurst <= 0) {
    burst(
      W * (0.12 + Math.random() * 0.76),
      H * (isMobile ? 0.1 + Math.random() * 0.28 : 0.08 + Math.random() * 0.3)
    );
    scheduleNext();
  }

  /* 更新粒子 */
  const arr = state.particles;
  for (let i = arr.length - 1; i >= 0; i--) {
    const p = arr[i];
    p.life += dt;
    if (p.life >= p.max) {
      arr.splice(i, 1);
      continue;
    }
    p.px = p.x;
    p.py = p.y;
    p.vx *= 1 - 0.55 * dt;
    p.vy = p.vy * (1 - 0.3 * dt) + p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  /* 画粒子：拖尾线段 + 头部亮点 */
  const k = 1; // 无闪烁变化，保持柔和的节日感
  ctx.lineCap = "round";
  for (const p of arr) {
    const fade = 1 - p.life / p.max;
    const alpha = fade * fade * k;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = Math.max(0.8, p.size * 0.7);
    ctx.beginPath();
    ctx.moveTo(p.px, p.py);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();

    ctx.globalAlpha = Math.min(1, alpha * 1.35);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function initFireworks() {
  if (state.running) return;
  canvas = document.createElement("canvas");
  canvas.id = "fireworks";
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  ctx = canvas.getContext("2d");
  if (!ctx) return;

  resize();
  window.addEventListener("resize", resize);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      state.running = false;
      cancelAnimationFrame(rafId);
    } else {
      state.lastTime = 0;
      state.running = true;
      rafId = requestAnimationFrame(tick);
    }
  });

  scheduleNext();
  state.running = true;
  rafId = requestAnimationFrame(tick);

  // 调试入口：控制台可 window.__fw.burst(x, y) 手动放一发
  window.__fw = { burst, state };

  return { burst, resize };
}
