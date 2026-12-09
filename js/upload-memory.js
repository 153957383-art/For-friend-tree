/* =========================================================
   upload-memory.js（无 Firebase 版）
   访客上传照片：压缩 → 存本机 IndexedDB → 挂到树上（无需登录）
   注意：照片只保存在这台设备的浏览器里，换设备/清浏览器数据会消失；
   想给所有人看固定照片，请放进 assets/memories/ 并写到 config.json
   ========================================================= */

import { addLocalMemory, idbPutMem } from "./tree.js";

const fileInput = document.getElementById("memoryImage");
const submitBtn = document.getElementById("submitMemory");
const preview = document.getElementById("preview");
const dzInner = document.getElementById("dzInner");
const modal = document.getElementById("uploadModal");

let pickedFile = null;
let busy = false;

/* ---------- 提示 ---------- */

function toast(msg, ms = 2600) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  el.classList.remove("out");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    el.classList.add("out");
    setTimeout(() => (el.hidden = true), 320);
  }, ms);
}

/* ---------- 压缩：最长边 1600，jpeg 0.86 ---------- */

function compressImage(file, maxSide = 1600, quality = 0.86) {
  return new Promise((resolve) => {
    if (!file.type.startsWith("image/")) return resolve(file);

    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(url);

      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d").drawImage(img, 0, 0, w, h);

      canvas.toBlob(
        (blob) => resolve(blob || file),
        "image/jpeg",
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };

    img.src = url;
  });
}

/* ---------- 预览 ---------- */

fileInput?.addEventListener("change", () => {
  const file = fileInput.files && fileInput.files[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    toast("只能上传图片哦");
    fileInput.value = "";
    return;
  }

  pickedFile = file;

  if (preview) {
    preview.src = URL.createObjectURL(file);
    preview.hidden = false;
  }
  if (dzInner) dzInner.style.display = "none";
});

/* ---------- 关闭时重置 ---------- */

function resetForm() {
  pickedFile = null;
  busy = false;
  if (fileInput) fileInput.value = "";
  if (preview) {
    preview.hidden = true;
    preview.removeAttribute("src");
  }
  if (dzInner) dzInner.style.display = "";
  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.textContent = "挂到树上";
  }
}

document.getElementById("closeUpload")?.addEventListener("click", resetForm);
document.getElementById("closeUploadBtn")?.addEventListener("click", resetForm);

modal?.querySelectorAll("[data-close]").forEach((el) =>
  el.addEventListener("click", resetForm)
);

/* ---------- 提交 ---------- */

submitBtn?.addEventListener("click", async () => {
  if (busy) return;

  const file = pickedFile || (fileInput?.files && fileInput.files[0]);

  const title = document.getElementById("memoryTitle")?.value.trim() || "";
  const message = document.getElementById("memoryMessage")?.value.trim() || "";
  const type = document.getElementById("memoryType")?.value || "heart";

  if (!file) {
    toast("请先选一张照片");
    return;
  }

  busy = true;
  submitBtn.disabled = true;
  submitBtn.textContent = "保存中…";

  try {
    // 1. 压缩
    const blob = await compressImage(file);

    // 2. 存本机 IndexedDB
    const rec = {
      id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      message,
      decorationType: type,
      blob,
      createdAt: Date.now(),
    };
    await idbPutMem(rec);

    // 3. 挂到树上（本机立即可见）
    addLocalMemory(rec);

    toast("已挂到树上 ✦");
    modal.style.display = "none";
    resetForm();
  } catch (error) {
    console.error(error);
    toast("保存失败，再试一次", 4000);
    busy = false;
    submitBtn.disabled = false;
    submitBtn.textContent = "挂到树上";
  }
});
