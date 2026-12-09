/* =========================================================
   tree.js（无 Firebase 版）
   回忆数据 = 站长预设（config.json 的 memories，所有人可见）
            + 访客自己上传（本机 IndexedDB，只在这台设备上可见）
   全部汇入 window.memoryObjects 给 3D 世界用。
   ========================================================= */

import { settings, settingsReady, onSettingsChange } from "./settings.js";

const DB_NAME = "aurora-memories";
const DB_STORE = "memories";

window.memoryObjects = [];

/* ---------------- IndexedDB（访客本机回忆） ---------------- */

function openDB() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("no indexedDB"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DB_STORE)) {
        db.createObjectStore(DB_STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbAll() {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const req = db.transaction(DB_STORE, "readonly").objectStore(DB_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      })
  );
}

export function idbPutMem(record) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, "readwrite");
        tx.objectStore(DB_STORE).put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      })
  );
}

export function idbDeleteMem(id) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, "readwrite");
        tx.objectStore(DB_STORE).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      })
  );
}

/* ---------------- 数据装配 ---------------- */

const localRecords = [];   // { id, title, message, decorationType, blob, createdAt }
const localUrls = new Map(); // id -> objectURL（换设备/刷新重建）

/** 把 IndexedDB 里的 blob 变成可用的 object URL 记录 */
function toMemoryObject(rec) {
  let url = localUrls.get(rec.id);
  if (!url && rec.blob) {
    url = URL.createObjectURL(rec.blob);
    localUrls.set(rec.id, url);
  }
  return {
    id: rec.id,
    title: rec.title || "Untitled",
    message: rec.message || "",
    decorationType: rec.decorationType || "heart",
    imageUrl: url,
    createdAt: rec.createdAt || Date.now(),
    local: true,
  };
}

/** 站长预设回忆：config.json → 对象列表（照片走站点相对路径，所有人可见） */
function presetMemories() {
  const list = Array.isArray(settings.memories) ? settings.memories : [];
  return list
    .filter((m) => m && (m.file || m.imageUrl))
    .map((m, i) => ({
      id: `preset-${i}`,
      title: m.title || "Untitled",
      message: m.message || "",
      decorationType: m.decorationType || m.decoration || "heart",
      imageUrl: m.imageUrl || m.file,
      createdAt: m.createdAt || m.date || "",
      local: false,
    }));
}

function rebuild() {
  window.memoryObjects = [...presetMemories(), ...localRecords.map(toMemoryObject)];
}

/* 访客上传成功后调用 */
export function addLocalMemory(rec) {
  localRecords.push(rec);
  rebuild();
}

/* 访客删除自己的照片 */
export async function removeLocalMemory(id) {
  const at = localRecords.findIndex((r) => r.id === id);
  if (at >= 0) localRecords.splice(at, 1);
  const url = localUrls.get(id);
  if (url) {
    try {
      URL.revokeObjectURL(url);
    } catch (e) {
      /* 忽略 */
    }
    localUrls.delete(id);
  }
  try {
    await idbDeleteMem(id);
  } catch (e) {
    console.warn("[tree] 本地照片删除失败：", e);
  }
  rebuild();
}

/* ---------------- 启动 ---------------- */

async function boot() {
  await settingsReady; // 先等 config.json 就位
  try {
    const rows = await idbAll();
    rows
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
      .forEach((rec) => {
        if (rec && rec.blob) localRecords.push(rec);
      });
  } catch (e) {
    console.warn("[tree] 读取本机照片失败：", e);
  }
  rebuild();
  console.info("[tree] memories ready:", window.memoryObjects.length);
}

boot();

/* config 变化（站长推了新配置后由外部触发）重新装配预设部分 */
onSettingsChange(() => {
  rebuild();
});
