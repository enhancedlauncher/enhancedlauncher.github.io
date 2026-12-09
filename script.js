const DOWNLOAD_URL = "";

const notice = document.getElementById("download-notice");

function showDownloadNotice(message) {
  if (!notice) return;
  notice.textContent = message;
  notice.classList.add("visible");
  window.clearTimeout(showDownloadNotice.timer);
  showDownloadNotice.timer = window.setTimeout(() => {
    notice.classList.remove("visible");
  }, 4500);
}

document.querySelectorAll(".download-link").forEach((link) => {
  if (DOWNLOAD_URL.trim()) {
    link.href = DOWNLOAD_URL;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  } else {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      showDownloadNotice("The download URL has not been added yet. Set DOWNLOAD_URL in script.js.");
    });
  }
});
