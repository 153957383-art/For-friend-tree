/* =========================================================
   letter.js
   💌 Love Letter —— 从设置里读取正文，渲染成信纸
   ========================================================= */

import { settings, onSettingsChange } from "./settings.js";

export function initLetter({ onOpen, onClose } = {}) {
  const modal = document.getElementById("letterModal");
  const btn = document.getElementById("letterBtn");
  if (!modal || !btn) return;

  const toEl = document.getElementById("letterTo");
  const bodyEl = document.getElementById("letterText");
  const signEl = document.getElementById("letterSign");

  function render() {
    const her = (settings.her || "").trim();
    const you = (settings.you || "").trim();

    if (toEl) toEl.textContent = settings.letterTo || (her ? `To ${her}` : "To my love");

    if (bodyEl) {
      const text = (settings.letter || "").trim();
      const paras = text.split(/\n{2,}/).filter(Boolean);
      bodyEl.innerHTML = "";
      paras.forEach((p, i) => {
        const el = document.createElement("p");
        el.style.margin = "0 0 1em";
        el.style.animation = `letterIn 0.9s ease ${0.1 + i * 0.12}s both`;
        el.textContent = p;
        bodyEl.appendChild(el);
      });
    }

    if (signEl) {
      signEl.textContent =
        settings.letterSign || (you ? `— ${you}` : "— yours, always");
    }
  }

  function open() {
    render();
    modal.style.display = "flex";
    if (typeof onOpen === "function") onOpen();
  }

  function close() {
    modal.style.display = "none";
    if (typeof onClose === "function") onClose();
  }

  btn.addEventListener("click", open);
  document.getElementById("closeLetter")?.addEventListener("click", close);
  modal.querySelectorAll("[data-close]").forEach((el) => el.addEventListener("click", close));

  onSettingsChange(() => {
    if (modal.style.display === "flex") render();
  });

  return { open, close };
}