/* =========================================================
   memory-delete.js（无 Firebase 版）
   访客只能删「自己这台设备上传的」照片（local 标记）；
   站长预设的照片（config.json）只在 GitHub 仓库里改，页面不给删。
   ========================================================= */

import { removeLocalMemory } from "./tree.js";
import { toast } from "./ui.js";

let currentMem = null;
let busy = false;

/* 当前打开的照片：由 main.js 每次 renderMemory 时更新 */
export function setCurrentMemory(mem) {
  currentMem = mem || null;
  syncButton();
}

function ensureButton() {
  let btn = document.getElementById("deleteMemory");
  if (btn) return btn;

  const card = document.querySelector("#memoryModal .photo-card");
  if (!card) return null;

  btn = document.createElement("button");
  btn.id = "deleteMemory";
  btn.type = "button";
  btn.className = "photo-delete";
  btn.textContent = "🗑 删除这张照片";
  btn.setAttribute("aria-label", "删除这张照片");
  card.appendChild(btn);

  btn.addEventListener("click", () => {
    if (!currentMem || busy) return;
    const ok = window.confirm(
      `确定删除「${currentMem.title || "这张照片"}」吗？\n树上的相框会一起消失，这个操作不能撤销。`
    );
    if (ok) doDelete(currentMem);
  });

  return btn;
}

function syncButton() {
  const btn = ensureButton();
  if (!btn) return;
  // 只有自己上传的（local）照片才显示删除按钮
  const show = !!(currentMem && currentMem.local);
  btn.style.display = show ? "flex" : "none";
}

async function doDelete(mem) {
  busy = true;
  const btn = document.getElementById("deleteMemory");
  if (btn) {
    btn.textContent = "删除中…";
    btn.disabled = true;
  }

  try {
    await removeLocalMemory(mem.id);
    toast("已删除 ✦");
    document.getElementById("memoryModal").style.display = "none";
  } catch (err) {
    console.error("[memory-delete] 删除失败：", err);
    toast("删除失败，再试一次");
  } finally {
    busy = false;
    if (btn) {
      btn.textContent = "🗑 删除这张照片";
      btn.disabled = false;
    }
  }
}
