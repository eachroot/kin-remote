"use strict";

const byId = (id) => document.getElementById(id);
const zh = document.documentElement.lang === "zh-CN";
const menu = byId("menu");
const closeNav = () => menu.setAttribute("aria-expanded", "false");
const narrow = window.matchMedia("(max-width: 800px)");

function adaptNav() {
  closeNav();
  menu.hidden = !narrow.matches;
}
adaptNav();
narrow.addEventListener("change", adaptNav);
menu.addEventListener("click", () => {
  menu.setAttribute("aria-expanded", String(menu.getAttribute("aria-expanded") !== "true"));
});
document.addEventListener("click", (event) => {
  if (!menu.contains(event.target)) closeNav();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    closeNav();
    menu.focus();
  }
});

const language = byId("language");
function syncLocation() {
  const fragment = location.hash.slice(1);
  language.hash = ["guide", "how", "faq"].includes(fragment) ? fragment : "";
}
window.addEventListener("hashchange", syncLocation);
syncLocation();

const copy = byId("copy");
const source = byId("source");
const notice = byId("notice");
copy.hidden = false;
let reset;
copy.addEventListener("click", async () => {
  clearTimeout(reset);
  try {
    await navigator.clipboard.writeText(source.textContent);
    notice.textContent = zh ? "已复制" : "Copied to clipboard";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(source);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    notice.textContent = zh ? "已选中，请手动复制。" : "Text selected. Copy it manually.";
  }
  reset = setTimeout(() => { notice.textContent = ""; }, 4500);
});
