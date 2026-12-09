/* =========================================================
   settings.js
   站点设置全部来自仓库根目录的 config.json（站长在 GitHub 上改完推送，
   全站自动更新——这是「只有站长能改」的实现方式）。
   页面加载时会 fetch config.json，读不到就用内置默认值。
   ========================================================= */

export const DEFAULT_SETTINGS = {
  her: "",
  sub: "Merry Christmas, my love",
  treeColor: "green",
  theme: "aurora",

  letterTo: "To my love",
  letter: `这一年，我们把很多普通的日子过成了想反复回看的片段。

第一次一起看雪，你把冰凉的手塞进我口袋；
夏天海边的风很大，你笑得比落日还亮。

这棵树上的每一张照片，都是我想留住的一秒。

Merry Christmas, my love.`,
  letterSign: "— yours, always",

  giftLetterTitle: "For You",
  giftLetterTo: "To my love",
  giftLetterBody: `圣诞快乐 ✦

这棵树下的每一颗星光，都是我想对你说的悄悄话。
拆开这封信的时候，就把今天当作我们共同的节日。

Merry Christmas, my dear.`,
  giftLetterSign: "— yours, always",

  tracks: [
    { title: "Winter Light", src: "assets/music/winter-light.mp3" },
    { title: "Snowfall", src: "assets/music/snowfall.mp3" },
    { title: "Christmas Waltz", src: "assets/music/christmas-waltz.mp3" },
  ],

  /* 站长预设回忆：照片文件放 assets/memories/ 里，这里写相对路径 */
  memories: [],
};

export const settings = Object.assign({}, DEFAULT_SETTINGS);

const listeners = new Set();

export function onSettingsChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function emit() {
  listeners.forEach((cb) => {
    try {
      cb(settings);
    } catch (e) {
      console.error(e);
    }
  });
}

/** 运行时更新（只改内存，不写盘——访客界面没有任何修改入口） */
export function updateSettings(patch) {
  Object.assign(settings, patch);
  emit();
}

/* ---------- 加载 config.json ---------- */

export const settingsReady = (async () => {
  try {
    const res = await fetch("config.json", { cache: "no-store" });
    if (!res.ok) throw new Error("config.json " + res.status);
    const data = await res.json();
    Object.assign(settings, data);
    console.info("[settings] config.json 已加载 ✓");
  } catch (e) {
    console.warn("[settings] config.json 读取失败，使用默认设置：", e && e.message);
  }
  emit();
  return settings;
})();
