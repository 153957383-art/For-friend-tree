console.log("upload.js loaded ✅");

/* 底部 dock 的「🖼️ 传照片」按钮 → 打开上传面板 */
window.addEventListener("load", () => {
    const uploadBtn = document.getElementById("addMemoryBtn");
    const uploadModal = document.getElementById("uploadModal");
    const closeUpload = document.getElementById("closeUpload");

    uploadBtn?.addEventListener("click", () => {
        if (uploadModal) uploadModal.style.display = "flex";
    });

    closeUpload?.addEventListener("click", () => {
        if (uploadModal) uploadModal.style.display = "none";
    });
});
