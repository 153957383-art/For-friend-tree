/* =========================================================
   countdown.js
   顶部倒计时：距离下一个圣诞节 00:00
   ========================================================= */

import { $ } from "./ui.js";

let timer = null;

function nextChristmas(now) {
  const year = now.getFullYear();
  const thisYear = new Date(year, 11, 25, 0, 0, 0, 0);
  if (now < thisYear) return thisYear;
  const isChristmasDay =
    now.getMonth() === 11 && now.getDate() === 25;
  if (isChristmasDay) return thisYear;
  return new Date(year + 1, 11, 25, 0, 0, 0, 0);
}

function pad(n) {
  return n < 10 ? "0" + n : String(n);
}

export function initCountdown(root = "#countdown") {
  const el = $(root);
  if (!el) return;

  const days = $("#cdDays");
  const hours = $("#cdHours");
  const mins = $("#cdMins");
  const secs = $("#cdSecs");
  const label = el.querySelector(".cd-label");

  function tick() {
    const now = new Date();
    const target = nextChristmas(now);
    let diff = target - now;

    const isChristmasNow =
      now.getMonth() === 11 && now.getDate() === 25;

    if (isChristmasNow) {
      if (label) label.textContent = "圣诞快乐";
      diff = 0;
    } else if (label) {
      label.textContent = "距离圣诞节";
    }

    if (diff < 0) diff = 0;

    const totalSec = Math.floor(diff / 1000);
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;

    if (days) days.textContent = isChristmasNow ? "🎄" : pad(d);
    if (hours) hours.textContent = isChristmasNow ? "—" : pad(h);
    if (mins) mins.textContent = isChristmasNow ? "—" : pad(m);
    if (secs) secs.textContent = isChristmasNow ? "—" : pad(s);
  }

  tick();
  clearInterval(timer);
  timer = setInterval(tick, 1000);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) tick();
  });
}

export function stopCountdown() {
  clearInterval(timer);
  timer = null;
}