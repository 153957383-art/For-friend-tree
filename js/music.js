/* =========================================================
   music.js（无 Firebase 版）
   音乐播放器：播放 / 暂停 / 上下首 / 音量 / 进度 / 歌单 / 循环
   歌单来源：
     1. 站点自带的 settings.tracks（站长在 config.json 里配置）
     2. 访客自己上传的歌曲：存本机 IndexedDB，只在这台设备上可见
   ========================================================= */

import { settings, onSettingsChange } from "./settings.js";
import { $, toast } from "./ui.js";

const VOL_KEY = "aurora:volume";
const DB_NAME = "aurora-music";
const DB_STORE = "tracks";
const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|flac|webm|opus)$/i;

/* ---------------- IndexedDB（本地歌曲仓库） ---------------- */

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

function idbPut(record) {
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

function idbDelete(id) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, "readwrite");
        tx.objectStore(DB_STORE).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      })
  );
}

/* ---------------- 播放器 ---------------- */

export function initMusic() {
  const player = $("#musicPlayer");
  const btnMusic = $("#musicOpenBtn");
  const disc = $("#disc");
  const titleEl = $("#songName");
  const subEl = $("#trackSub");
  const playBtn = $("#musicToggle");
  const prevBtn = $("#prevBtn");
  const nextBtn = $("#nextBtn");
  const vol = $("#volumeSlider");
  const progress = $("#progress");
  const progressFill = $("#progressFill");
  const playlistEl = $("#playlist");
  const playerClose = $("#playerCloseBtn");
  const trackMeta = player?.querySelector(".track-meta");
  const uploadInput = $("#musicUpload");
  const uploadLabel = $("#musicAddLabel");
  const noteEl = $("#musicNote");

  if (!player || !btnMusic) return;

  // 用页面上已经存在的 <audio id="bgMusic">，避免多出一个隐形播放器
  const audio = document.getElementById("bgMusic") || new Audio();
  audio.preload = "metadata";
  audio.loop = false;

  /** 用户上传的歌：{ id, title, blob, url, user: true } */
  let localTracks = [];
  /** 站点自带音轨 */
  let bundledTracks = normalizeBundled();
  let tracks = [];
  let index = 0;
  let failed = new Set();
  let wantPlay = false;
  let errorToastShown = false;

  const savedVol = Number(localStorage.getItem(VOL_KEY));
  audio.volume = Number.isFinite(savedVol) && savedVol > 0 ? Math.min(1, savedVol) : 0.55;
  if (vol) vol.value = String(audio.volume);

  /* ---------- 歌单数据 ---------- */

  function normalizeBundled() {
    const list = Array.isArray(settings.tracks) ? settings.tracks : [];
    return list
      .filter((t) => t && t.src)
      .map((t) => ({
        title: t.title || decodeURIComponent(String(t.src).split("/").pop() || "Untitled"),
        src: t.src,
        user: false,
      }));
  }

  function formatSize(bytes) {
    if (!bytes) return "";
    const mb = bytes / (1024 * 1024);
    if (mb >= 1) return `${mb.toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  /** 用户上传的歌放前面：导入后点播放就能听到自己的歌 */
  function rebuildTracks(keepSrc) {
    tracks = [...localTracks, ...bundledTracks];
    failed = new Set();
    if (keepSrc) {
      const at = tracks.findIndex((t) => (t.src || t.url) === keepSrc);
      index = at >= 0 ? at : 0;
    } else if (index >= tracks.length) {
      index = 0;
    }
  }

  function renderPlaylist() {
    if (!playlistEl) return;
    playlistEl.innerHTML = "";

    if (!tracks.length) {
      const li = document.createElement("li");
      li.className = "empty";
      li.textContent = "还没有歌，点下面的「导入本地音乐」选一首吧";
      playlistEl.appendChild(li);
      return;
    }

    tracks.forEach((t, i) => {
      const li = document.createElement("li");
      li.className = i === index ? "now" : "";

      const idx = document.createElement("span");
      idx.className = "idx";
      idx.textContent = String(i + 1).padStart(2, "0");
      li.appendChild(idx);

      const nm = document.createElement("span");
      nm.className = "nm";
      nm.textContent = t.title;
      li.appendChild(nm);

      if (t.user) {
        const tag = document.createElement("span");
        tag.className = "mine";
        tag.textContent = "本地";
        li.appendChild(tag);

        const del = document.createElement("button");
        del.type = "button";
        del.className = "rm";
        del.title = "从歌单里删除";
        del.setAttribute("aria-label", "删除这首歌");
        del.textContent = "×";
        del.addEventListener("click", (e) => {
          e.stopPropagation();
          removeLocal(i);
        });
        li.appendChild(del);
      }

      li.addEventListener("click", () => load(i, true));
      playlistEl.appendChild(li);
    });
  }

  function updateNowUI() {
    const t = tracks[index];
    if (titleEl) titleEl.textContent = t ? t.title : "还没有音乐";
    if (subEl) {
      subEl.textContent = t
        ? `${t.user ? "本地上传" : "内置曲目"} · ${index + 1}/${tracks.length}`
        : "点「导入本地音乐」上传你的歌";
    }
    if (noteEl) {
      noteEl.textContent = localTracks.length
        ? `已导入 ${localTracks.length} 首 · 保存在这台设备上`
        : "支持 mp3 / m4a / wav，可多选，也可以直接把文件拖进来";
    }
    renderPlaylist();
  }

  function setPlayingUI(playing) {
    if (playBtn) playBtn.textContent = playing ? "❚❚" : "▶";
    if (disc) disc.classList.toggle("spin", playing);
  }

  /* ---------- 播放控制 ---------- */

  function srcOf(t) {
    if (!t) return "";
    return t.user ? t.url : t.src;
  }

  /** 保证 <audio> 指向当前曲目：切歌、导入后都要靠它把 src 换过来 */
  function ensureSrc() {
    const want = srcOf(tracks[index]);
    if (!want) return false;
    let abs = want;
    try {
      abs = new URL(want, document.baseURI).href;
    } catch (e) {
      /* blob: 之类直接用原值 */
    }
    if (audio.src !== abs) audio.src = want;
    return true;
  }

  function load(i, autoplay) {
    if (!tracks.length) {
      toast("还没有歌，先导入一首本地音乐吧");
      return;
    }
    index = (i + tracks.length) % tracks.length;
    ensureSrc();
    if (progressFill) progressFill.style.width = "0%";
    updateNowUI();
    if (autoplay) play();
  }

  async function play(opts = {}) {
    if (!tracks.length) {
      if (!opts.silent) toast("还没有歌，先导入一首本地音乐吧");
      return;
    }
    if (!ensureSrc()) return;
    wantPlay = true;
    try {
      await audio.play();
      setPlayingUI(true);
    } catch (err) {
      setPlayingUI(false);
      if (err && err.name === "NotAllowedError") {
        // 浏览器要求先有用户操作：保持播放意图，等第一次点击/敲键补播
        if (!opts.silent) toast("浏览器需要你再点一次播放");
        armAutoplayFallback();
      } else {
        wantPlay = false;
        if (!opts.silent) toast("这首播放失败，换一首试试");
      }
    }
  }

  function pause() {
    wantPlay = false;
    audio.pause();
    setPlayingUI(false);
  }

  /* ---------- 进入页面自动播放（浏览器拦了就等第一次交互） ---------- */

  let fallbackArmed = false;

  function armAutoplayFallback() {
    if (fallbackArmed) return;
    fallbackArmed = true;
    const kick = () => {
      // 用户点过暂停就不强行播了；正在播也不需要补
      if (!wantPlay || !audio.paused) return;
      play({ silent: true });
    };
    window.addEventListener("pointerdown", kick, { once: true, capture: true });
    window.addEventListener("keydown", kick, { once: true, capture: true });
  }

  function tryAutoplay() {
    if (!tracks.length) return;
    load(0, false);
    play({ silent: true });
  }

  function next(auto = false) {
    if (!tracks.length) return;
    if (failed.size >= tracks.length) {
      setPlayingUI(false);
      if (!errorToastShown) {
        errorToastShown = true;
        toast("这些音轨都放不出来，导入一首本地 mp3 吧", 4200);
      }
      return;
    }
    let i = index;
    for (let step = 0; step < tracks.length; step++) {
      i = (i + 1) % tracks.length;
      if (!failed.has(i)) break;
    }
    load(i, auto ? wantPlay : true);
  }

  function prev() {
    if (!tracks.length) return;
    let i = index;
    for (let step = 0; step < tracks.length; step++) {
      i = (i - 1 + tracks.length) % tracks.length;
      if (!failed.has(i)) break;
    }
    load(i, true);
  }

  /* ---------- 导入本地歌曲 ---------- */

  function looksLikeAudio(file) {
    if (!file) return false;
    const type = (file.type || "").toLowerCase();
    if (type.startsWith("audio/")) return true;
    return AUDIO_EXT.test(file.name || "");
  }

  function prettyTitle(name) {
    return String(name || "Untitled")
      .replace(AUDIO_EXT, "")
      .replace(/_+/g, " ")
      .trim()
      .slice(0, 60);
  }

  async function importFiles(fileList) {
    const all = Array.from(fileList || []);
    const files = all.filter(looksLikeAudio);
    const ncm = all.filter((f) => /\.(ncm|uc!)$/i.test(f.name || ""));

    if (!files.length) {
      if (ncm.length) {
        toast("这是网易云的加密格式，先转成 mp3 再导入（README 里有转换方法）", 5200);
      } else {
        toast("这些文件不是音频，选 mp3 / m4a / wav 试试");
      }
      return;
    }
    if (ncm.length) {
      toast(`已导入 ${files.length} 首；${ncm.length} 个网易云加密文件被跳过（需先转 mp3）`, 5200);
    }

    const added = [];
    for (const file of files) {
      const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const rec = {
        id,
        title: prettyTitle(file.name),
        type: file.type || "audio/mpeg",
        size: file.size,
        addedAt: Date.now(),
        blob: file,
      };

      // 先落盘，失败也能在本轮播放
      try {
        await idbPut(rec);
      } catch (err) {
        console.warn("[music] 本地缓存失败，本次会话内仍可播放：", err);
      }

      const track = {
        id,
        title: rec.title,
        type: rec.type,
        size: rec.size,
        addedAt: rec.addedAt,
        blob: file,
        url: URL.createObjectURL(file),
        user: true,
      };
      localTracks.push(track);
      added.push(track);
    }

    const currentSrc = tracks[index] ? tracks[index].src || tracks[index].url : null;
    rebuildTracks(currentSrc);

    if (added.length) {
      // 跳到刚导入的第一首并开始播放
      const at = tracks.indexOf(added[0]);
      load(at >= 0 ? at : 0, true);
      toast(added.length > 1 ? `已导入 ${added.length} 首歌 ✦` : `已导入「${added[0].title}」✦`);
    }
  }

  async function removeLocal(at) {
    const t = tracks[at];
    if (!t || !t.user) return;

    const wasCurrent = at === index;
    if (wasCurrent) {
      wantPlay = false;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      setPlayingUI(false);
    }

    localTracks = localTracks.filter((x) => x.id !== t.id);
    try {
      await idbDelete(t.id);
    } catch (err) {
      console.warn("[music] 删除失败：", err);
    }
    if (t.url) URL.revokeObjectURL(t.url);

    const keep = wasCurrent ? null : tracks[index] && (tracks[index].src || tracks[index].url);
    rebuildTracks(keep);
    updateNowUI();
    renderSettingsPlaylist();
    toast("已从歌单移除");
  }

  /* ---------- 设置面板里的「我的音乐」管理 ---------- */

  function renderSettingsPlaylist() {
    const el = document.getElementById("settingsPlaylist");
    if (!el) return;
    el.innerHTML = "";

    if (!localTracks.length) {
      const li = document.createElement("li");
      li.className = "empty";
      li.textContent = "还没有上传过音乐";
      el.appendChild(li);
      return;
    }

    localTracks.forEach((t) => {
      const li = document.createElement("li");
      const nm = document.createElement("span");
      nm.className = "nm";
      nm.textContent = t.title;
      li.appendChild(nm);

      if (t.size) {
        const sz = document.createElement("span");
        sz.className = "sz";
        sz.textContent = formatSize(t.size);
        li.appendChild(sz);
      }

      const del = document.createElement("button");
      del.type = "button";
      del.className = "del";
      del.textContent = "删除";
      del.addEventListener("click", () => {
        const at = tracks.indexOf(t);
        if (at >= 0) removeLocal(at);
      });
      li.appendChild(del);

      el.appendChild(li);
    });
  }

  document.addEventListener("aurora:settings-open", renderSettingsPlaylist);

  async function restoreLocalTracks() {
    try {
      const rows = await idbAll();
      if (!rows.length) {
        updateNowUI();
        return;
      }
      rows
        .sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0))
        .forEach((row) => {
          if (!row || !row.blob) return;
          localTracks.push({
            id: row.id,
            title: row.title || "未命名",
            type: row.type,
            size: row.size,
            addedAt: row.addedAt || 0,
            blob: row.blob,
            url: URL.createObjectURL(row.blob),
            user: true,
            cloud: !!row.cloudId,
            cloudId: row.cloudId,
            cloudUrl: row.cloudUrl,
          });
        });
      rebuildTracks(null);
      updateNowUI();
    } catch (err) {
      console.warn("[music] 读取本地歌曲失败：", err);
      updateNowUI();
    }
  }

  /* ---------- 事件 ---------- */

  audio.addEventListener("timeupdate", () => {
    if (!progressFill || !audio.duration) return;
    progressFill.style.width = `${Math.min(100, (audio.currentTime / audio.duration) * 100)}%`;
  });

  audio.addEventListener("play", () => setPlayingUI(true));
  audio.addEventListener("pause", () => setPlayingUI(false));
  audio.addEventListener("ended", () => next(true));

  audio.addEventListener("error", () => {
    if (!audio.src) return;
    failed.add(index);
    console.warn("[music] 加载失败:", audio.src);
    if (subEl) subEl.textContent = "这个音频放不出来";
    if (wantPlay) {
      // 自动跳过坏文件
      setTimeout(() => next(true), 260);
    }
  });

  playBtn?.addEventListener("click", () => {
    if (audio.paused) play();
    else pause();
  });
  nextBtn?.addEventListener("click", () => next(false));
  prevBtn?.addEventListener("click", prev);

  vol?.addEventListener("input", () => {
    const v = Math.min(1, Math.max(0, Number(vol.value)));
    audio.volume = v;
    localStorage.setItem(VOL_KEY, String(v));
  });

  progress?.addEventListener("click", (e) => {
    if (!audio.duration) return;
    const rect = progress.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * audio.duration;
  });

  playerClose?.addEventListener("click", () => {
    player.style.display = "none";
    btnMusic.classList.remove("is-active");
  });

  trackMeta?.addEventListener("click", () => player.classList.toggle("expanded"));

  btnMusic.addEventListener("click", () => {
    if (!player.style.display || player.style.display === "none") {
      player.style.display = "block";
      btnMusic.classList.add("is-active");
      player.classList.add("expanded");
      if (!tracks.length) {
        updateNowUI(); // 没有歌就只显示空歌单，不弹一排错误
        return;
      }
      if (!audio.src) load(index, false);
      if (audio.paused) play();
    } else if (audio.paused) {
      play();
    } else {
      pause();
    }
  });

  /* ---------- 上传入口：点选 / 拖拽 ---------- */

  uploadInput?.addEventListener("change", (e) => {
    importFiles(e.target.files);
    e.target.value = ""; // 允许重复选同一个文件
  });

  // label 包着 hidden input，部分浏览器不会自己触发，补一次点击
  uploadLabel?.addEventListener("click", (e) => {
    if (e.target === uploadInput) return;
    e.preventDefault();
    uploadInput?.click();
  });

  ["dragenter", "dragover"].forEach((ev) =>
    player.addEventListener(ev, (e) => {
      if (!e.dataTransfer) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      player.classList.add("drop-hot");
    })
  );

  ["dragleave", "dragend"].forEach((ev) =>
    player.addEventListener(ev, () => player.classList.remove("drop-hot"))
  );

  player.addEventListener("drop", (e) => {
    if (!e.dataTransfer) return;
    e.preventDefault();
    player.classList.remove("drop-hot");
    importFiles(e.dataTransfer.files);
  });

  // 设置变化时刷新自带歌单
  onSettingsChange(() => {
    const nextBundled = normalizeBundled();
    const same =
      nextBundled.length === bundledTracks.length &&
      nextBundled.every((t, i) => t.src === bundledTracks[i].src);
    if (same) return;
    const currentSrc = tracks[index] ? tracks[index].src || tracks[index].url : null;
    bundledTracks = nextBundled;
    rebuildTracks(currentSrc);
    updateNowUI();
  });

  /* ---------- 启动 ---------- */
  /** 内置曲目先探一下在不在：assets/music 没放文件时，歌单就是干净的，不用先听三声 404 */
  async function pruneBundled() {
    if (!bundledTracks.length) return;
    const alive = await Promise.all(
      bundledTracks.map(async (t) => {
        try {
          const res = await fetch(t.src, { method: "HEAD", cache: "no-store" });
          if (res.status === 404 || res.status === 410) return false;
          return true; // 200 / 405 / 其它都先保留
        } catch (e) {
          return true; // 网络异常不当作缺失
        }
      })
    );
    const kept = bundledTracks.filter((_, i) => alive[i]);
    if (kept.length === bundledTracks.length) return;
    const currentSrc = tracks[index] ? tracks[index].src || tracks[index].url : null;
    bundledTracks = kept;
    rebuildTracks(currentSrc);
    updateNowUI();
  }

  // 先用内置歌单保证界面有内容，再异步读回访客上传过的歌（仅本机）
  rebuildTracks(null);
  updateNowUI();
  restoreLocalTracks().then(() => {
    renderSettingsPlaylist();
    pruneBundled().then(tryAutoplay);
  });

  return { audio, play, pause, next, prev, importFiles, load };
}