/* =========================================================
   main.js
   唯一入口（无 Firebase 版）：
   3D 世界 + 回忆数据（config.json 预设 + 本机上传）
   + 音乐 + 倒计时 + 情书 + 礼物盒信封 + 烟花
   ========================================================= */

/* ---- 数据与上传 ---- */
import "./tree.js";            // 预设回忆 + 本机回忆 -> window.memoryObjects
import "./upload.js";         // 底部「传照片」按钮打开上传面板
import "./upload-memory.js";  // 上传照片（存本机 IndexedDB）

/* ---- 新增模块 ---- */
import { createWorld } from "./three-tree.js";
import { initMusic } from "./music.js";
import { initCountdown } from "./countdown.js";
import { initLetter } from "./letter.js";
import { initGiftLetter, openGiftLetterModal } from "./gift-letter.js";
import { settings, onSettingsChange } from "./settings.js";
import { initFireworks } from "./fireworks.js";
import { setCurrentMemory } from "./memory-delete.js";

const $ = (sel) => document.querySelector(sel);
const byId = (id) => document.getElementById(id);

/* =========================================================
   1. 3D 世界
   ========================================================= */

const canvas = byId("treeCanvas");

let world = null;
let currentIndex = 0;

function openMemory(mem, index) {
  if (!mem) return;
  const list = window.memoryObjects || [];
  currentIndex = typeof index === "number" && index >= 0 ? index : 0;

  renderMemory(list[currentIndex] || mem);
  byId("memoryModal").style.display = "flex";
  world && world.pauseAutoRotate(6000);
}function fmtDate(ts) {
  if (!ts) return "";
  if (typeof ts === "string" && ts.trim()) return ts; // 预设照片可直接写日期文字
  let d = null;
  if (typeof ts.toDate === "function") d = ts.toDate();
  else if (typeof ts === "number") d = new Date(ts);
  else if (typeof ts.seconds === "number") d = new Date(ts.seconds * 1000);
  else if (ts instanceof Date) d = ts;
  if (!d || isNaN(d.getTime())) return "";
  return d.toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric" });
}

const DECO_EMOJI = { heart: "❤️", gift: "🎁", bow: "🎀", bell: "🔔" };

function renderMemory(mem) {
  const box = byId("memoryContent");
  if (!box) return;

  const img = mem.imageUrl || mem.url || mem.image || "";
  const title = mem.title || mem.name || "Untitled";
  const text = mem.message || mem.text || "";
  const date = fmtDate(mem.createdAt);
  const deco = DECO_EMOJI[mem.decoration || mem.decorationType] || "❤️";

  box.innerHTML = "";

  /* 拍立得：白边相纸 + 随机小倾角 + 甩出来的动画 */
  const card = document.createElement("div");
  card.className = "memory-card polaroid";
  card.style.setProperty("--tilt", `${(Math.random() * 7 - 3.5).toFixed(1)}deg`);
  card.style.setProperty("--tape-rot", `${(Math.random() * 20 - 10).toFixed(0)}deg`);

  if (img) {
    const el = document.createElement("img");
    el.className = "memory-photo";
    el.src = img;
    el.alt = title;
    el.loading = "eager";
    card.appendChild(el);
  }

  const meta = document.createElement("div");
  meta.className = "memory-meta";

  if (date) {
    const d = document.createElement("span");
    d.className = "memory-date";
    d.textContent = date;
    meta.appendChild(d);
  }

  const h = document.createElement("h3");
  h.className = "memory-title";
  h.textContent = title;
  meta.appendChild(h);

  if (text) {
    const p = document.createElement("p");
    p.className = "memory-text";
    p.textContent = text;
    meta.appendChild(p);
  }

  const stamp = document.createElement("span");
  stamp.className = "memory-stamp";
  stamp.textContent = deco;
  card.appendChild(stamp);

  card.appendChild(meta);
  box.appendChild(card);

  // 每次都重新「甩」一次：先卸下动画 class，回流后再挂上
  void card.offsetWidth;
  card.classList.add("pop");

  // 同步给删除按钮（memory-delete.js），登录后弹窗右下角出现「删除」
  setCurrentMemory(mem);
}

function stepMemory(dir) {
  const list = window.memoryObjects || [];
  if (list.length < 2) return;
  currentIndex = (currentIndex + dir + list.length) % list.length;
  renderMemory(list[currentIndex]);
}

const introTip = byId("introTip");
const hintEl = byId("hint");

try {
  world = createWorld(canvas, {
    onSelect: (mem, index) => openMemory(mem, index),
    onGathered: () => onWorldGathered(),
    onScattered: () => onWorldScattered(),
    onGiftSelect: (giftType) => {
      // 信使礼物盒 → 信封；普通礼物盒只有 3D 开盖动画
      if (giftType === "letter") openGiftLetterModal();
    },
  });
} catch (err) {
  console.error("[three] 3D 初始化失败：", err);
  introTip && introTip.classList.add("gone");
  hintEl && (hintEl.style.display = "none");
}

/* 方便调试：控制台里可以直接拿到 3D 世界（world.controls / world.startGather …） */
window.aurora = { get world() { return world; } };

/* =========================================================
   1.5 开场：粒子散开，等用户点击 / 敲键才汇聚成树
   ========================================================= */

let hintTimer = 0;

function showHint(text, keepMs = 8000) {
  if (!hintEl) return;
  hintEl.textContent = text;
  hintEl.classList.remove("fade");
  clearTimeout(hintTimer);
  if (keepMs > 0) {
    hintTimer = setTimeout(() => hintEl.classList.add("fade"), keepMs);
  }
}

function onWorldGathered() {
  introTip && introTip.classList.add("gone");
  updateScatterBtn();
  showHint("拖动旋转 · 点击相框查看回忆", 9000);
}

function onWorldScattered() {
  updateScatterBtn();
  introTip && introTip.classList.remove("gone");
  introTip && (introTip.textContent = "轻触任意处，汇聚成圣诞树");
  showHint("星尘散开了 · 点击屏幕或按钮重新汇聚", 5000);
}

/* 底部按钮：树 ⇄ 满屏星尘 */
function updateScatterBtn() {
  const ico = byId("scatterIco");
  const lbl = byId("scatterLbl");
  if (!ico || !lbl) return;
  const scatteredNow = world && typeof world.isScattered === "function" && world.isScattered();
  if (scatteredNow) {
    ico.textContent = "🎄";
    lbl.textContent = "汇聚";
  } else {
    ico.textContent = "✨";
    lbl.textContent = "散开";
  }
}

function onScatterBtn() {
  if (!world) return;
  if (world.galleryMode()) {
    setGallery(false);       // 相册模式先回到树，再按一次才散开
    return;
  }
  if (world.isScattered()) {
    world.startGather();
    introTip && introTip.classList.add("gone");
  } else if (world.isGathered()) {
    world.startScatter();
  }
}

byId("scatterBtn")?.addEventListener("click", onScatterBtn);

function beginGather() {
  if (document.body.classList.contains("loading")) return;
  if (!world || typeof world.startGather !== "function") return;
  if (!world.startGather()) return;
  introTip && introTip.classList.add("gone");
  showHint("星尘正在聚拢…", 3600);
}

window.addEventListener("pointerdown", beginGather, { passive: true });
window.addEventListener("keydown", beginGather);

/* =========================================================
   2. 数据同步：tree.js 每次 onSnapshot 会换一个新数组
   ========================================================= */

let lastRef = null;

function syncMemories() {
  const list = window.memoryObjects;
  if (!Array.isArray(list)) return;
  if (list === lastRef) return;
  lastRef = list;
  world && world.setMemories(list);
}

syncMemories();
setInterval(syncMemories, 400);

/* =========================================================
   3. 记忆弹窗
   ========================================================= */

function closeMemoryModal() {
  byId("memoryModal").style.display = "none";
  setCurrentMemory(null);
}

byId("closeMemory")?.addEventListener("click", closeMemoryModal);

byId("memoryModal")?.querySelectorAll("[data-close]").forEach((el) =>
  el.addEventListener("click", closeMemoryModal)
);

byId("modalPrev")?.addEventListener("click", () => stepMemory(-1));
byId("modalNext")?.addEventListener("click", () => stepMemory(1));

/* =========================================================
   4. 相册模式 / 回到树
   ========================================================= */

const galleryBtn = byId("galleryBtn");
const treeBtn = byId("treeViewBtn");

function setGallery(on) {
  if (!world) return;
  // 散开状态下先聚成树，再进相册，避免相框悬在星尘里
  if (on && world.isScattered && world.isScattered()) {
    world.startGather();
    introTip && introTip.classList.add("gone");
  }
  world.setGallery(on);
  galleryBtn?.classList.toggle("is-active", on);
  treeBtn?.classList.toggle("is-active", !on);
}

galleryBtn?.addEventListener("click", () => setGallery(true));
treeBtn?.addEventListener("click", () => setGallery(false));

/* =========================================================
   5. 音乐 / 倒计时 / 情书 / 设置 / 烟花
   ========================================================= */

initMusic();
initCountdown("#countdown");
initFireworks();

initLetter({
  onOpen: () => world && world.pauseAutoRotate(9000),
});

initGiftLetter();

/* =========================================================
   6. 头部文案 & 设置联动
   ========================================================= */

const headEl = byId("coupleNames");
const subEl = byId("subLine");

function applyCopy() {
  const her = (settings.her || "").trim();
  if (headEl) headEl.innerHTML = her ? `For&nbsp;${her}` : "For&nbsp;You";
  if (subEl) subEl.textContent = settings.sub || "Merry Christmas, my love";
}

function applyLook() {
  if (!world) return;
  world.setPalette(settings.treeColor || "green");
  world.setTheme(settings.theme || "aurora");
}

function applyAll() {
  applyCopy();
  applyLook();
  byId("letterTo") && (byId("letterTo").textContent = settings.letterTo || "To my love");
}

onSettingsChange(applyAll);

applyAll();

/* =========================================================
   8. 键盘 / 关闭
   ========================================================= */

document.addEventListener("keydown", (e) => {
  const memoryOpen = byId("memoryModal")?.style.display === "flex";

  if (e.key === "Escape") {
    if (memoryOpen) closeMemoryModal();
  }

  if (!memoryOpen) return;
  if (e.key === "ArrowLeft") stepMemory(-1);
  if (e.key === "ArrowRight") stepMemory(1);
});

/* =========================================================
   9. 收尾：loader / hint / toast
   ========================================================= */

function hideLoader() {
  const loader = byId("loader");
  if (!loader) return;
  document.body.classList.remove("loading");
  loader.classList.add("done");
  setTimeout(() => {
    loader.style.display = "none";
  }, 900);
}

window.addEventListener("load", () => setTimeout(hideLoader, 350));

console.info("[aurora] ready ✦");

