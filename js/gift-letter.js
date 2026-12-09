/* =========================================================
   gift-letter.js（无 Firebase 版）
   树底信使礼物盒 → 信封 → 展开信纸（纯观看）
   标题与内容由站长在 config.json 里改（giftLetterTitle / giftLetterBody），
   推送仓库后全站更新——只有站长能改。
   ========================================================= */

import { settings, onSettingsChange } from "./settings.js";

let modal, envelope, envelopeFace, letterCard, titleEl, toEl, bodyEl, signEl;
let openedAt = 0;

const $ = (sel) => document.querySelector(sel);

export function initGiftLetter() {
  modal = $("#giftLetterModal");
  envelope = $("#giftEnvelope");
  envelopeFace = $("#giftEnvFace");
  letterCard = $("#giftLetterCard");
  titleEl = $("#giftEnvTitle");
  toEl = $("#giftLetterTo");
  bodyEl = $("#giftLetterText");
  signEl = $("#giftLetterSign");

  if (!modal) return;

  /* 打开瞬间手机 tap 会补发一个合成 click，
     落在 backdrop 上会把刚打开的信封又关掉 → 加时间锁 */
  $("#closeGiftEnvelope")?.addEventListener("click", closeAll);
  $("#closeGiftLetter")?.addEventListener("click", closeAll);
  modal.querySelectorAll(".modal-backdrop").forEach((el) =>
    el.addEventListener("click", (e) => {
      if (performance.now() - openedAt < 350) return;
      if (e.target === el) closeAll();
    })
  );

  // 点信封 → 展开信纸
  envelopeFace?.addEventListener("click", openLetterCard);

  onSettingsChange(() => {
    if (modal.style.display === "flex") renderLetter();
  });
}

function closeAll() {
  if (!modal) return;
  modal.style.display = "none";
  envelope.style.display = "flex";
  letterCard.style.display = "none";
}

function renderLetter() {
  const title = (settings.giftLetterTitle || "For You").trim();
  const to = (settings.giftLetterTo || "To my love").trim();
  const body = settings.giftLetterBody || "";
  const sign = (settings.giftLetterSign || "— yours, always").trim();

  if (titleEl) titleEl.textContent = title || "For You";
  if (toEl) toEl.textContent = to || "To my love";
  if (bodyEl) {
    bodyEl.innerHTML = "";
    body.split(/\n{2,}/).forEach((para) => {
      const p = document.createElement("p");
      p.textContent = para.trim();
      bodyEl.appendChild(p);
    });
  }
  if (signEl) signEl.textContent = sign;
}

/** 从树底礼物盒打开（main.js 的 onGiftSelect 调用） */
export function openGiftLetterModal() {
  if (!modal) return;
  renderLetter();
  // 每次打开都从信封开始
  envelope.classList.remove("opened");
  envelope.style.display = "flex";
  letterCard.style.display = "none";
  modal.style.display = "flex";
  openedAt = performance.now();
}

function openLetterCard() {
  if (!letterCard) return;
  envelope.classList.add("opened");
  // 翻盖动画结束后切换到信纸
  setTimeout(() => {
    envelope.style.display = "none";
    letterCard.style.display = "flex";
  }, 380);
}

/* 方便调试/测试 */
window.openGiftLetter = openGiftLetterModal;
