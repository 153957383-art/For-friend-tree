/* 小工具：选择器 / toast / 弹层 */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

let toastTimer = null;

export function toast(message, duration = 2800) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  el.classList.remove("out");
  void el.offsetWidth;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add("out");
    setTimeout(() => {
      el.hidden = true;
    }, 320);
  }, duration);
}

export function openModal(id) {
  const el = typeof id === "string" ? document.getElementById(id) : id;
  if (!el) return;
  el.hidden = false;
}

export function closeModal(id) {
  const el = typeof id === "string" ? document.getElementById(id) : id;
  if (!el) return;
  el.hidden = true;
}

export function isAnyModalOpen() {
  return !!document.querySelector(".modal:not([hidden])");
}

export function closeTopModal() {
  const modals = Array.from(document.querySelectorAll(".modal:not([hidden])"));
  if (!modals.length) return false;
  modals[modals.length - 1].hidden = true;
  return true;
}