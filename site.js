// Enhanced Launcher website: small behaviours shared by index.html and download.html.
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };

  // Announcement bar: closing it hides it in this browser until the message changes.
  const bar = $(".announce");
  if (bar) {
    const id = bar.dataset.id;
    if (store.get("el-announce") === id) bar.hidden = true;
    $("button", bar).addEventListener("click", () => { bar.hidden = true; store.set("el-announce", id); });
  }

  // Split download button menus.
  for (const split of $$(".split")) {
    const btn = $("button", split);
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = split.classList.toggle("open");
      btn.setAttribute("aria-expanded", String(open));
    });
  }
  const closeMenus = () => $$(".split.open").forEach((s) => { s.classList.remove("open"); $("button", s).setAttribute("aria-expanded", "false"); });
  document.addEventListener("click", (e) => { if (!e.target.closest(".split-menu")) closeMenus(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenus(); });

  // Mobile menu.
  const nav = $(".nav"), menu = $(".menu-btn");
  if (menu) {
    menu.addEventListener("click", () => { const open = nav.classList.toggle("open"); menu.setAttribute("aria-expanded", String(open)); });
    $$(".links a", nav).forEach((a) => a.addEventListener("click", () => nav.classList.remove("open")));
  }

  // Highlight the visitor's platform on the download page (Windows if unsure).
  const ua = navigator.userAgent;
  const os = /Mac/.test(ua) && !/iPhone|iPad/.test(ua) ? "mac" : /Linux|X11/.test(ua) && !/Android/.test(ua) ? "linux" : "windows";
  // Only cards with a real download get highlighted; otherwise Windows stays highlighted.
  const card = $(`.platforms [data-os="${os}"]`);
  if (card && card.querySelector("a.dlbtn")) { $$(".platforms .card").forEach((c) => c.classList.remove("current")); card.classList.add("current"); }

  // Hero: a fanned stack of screenshots. The front one changes every few seconds,
  // or when a screenshot or its tab is clicked. Pauses while the pointer is over it.
  const fan = $(".fan");
  if (fan) {
    const shots = $$(".shot", fan), tabs = $$(".fan-tabs button");
    let front = 0, paused = false;
    const show = (i) => {
      front = (i + shots.length) % shots.length;
      shots.forEach((s, k) => s.dataset.pos = String((k - front + shots.length) % shots.length));
      tabs.forEach((t, k) => t.setAttribute("aria-pressed", String(k === front)));
    };
    shots.forEach((s, k) => {
      s.addEventListener("click", () => show(k));
      s.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(k); } });
    });
    tabs.forEach((t, k) => t.addEventListener("click", () => { show(k); paused = true; }));
    fan.addEventListener("pointerenter", () => (paused = true));
    fan.addEventListener("pointerleave", () => (paused = false));
    show(0);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setInterval(() => { if (!paused && !document.hidden) show(front + 1); }, 5000);
    }
  }

  // Fade sections in as they appear; the memory bars grow when their panel appears.
  const items = $$(".reveal, .panel");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    items.forEach((el) => io.observe(el));
  } else items.forEach((el) => el.classList.add("in"));

  // The fixed licence note steps aside once the footer (which repeats it) is on screen.
  const foot = $(".site-footer");
  if (foot && "IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => document.body.classList.toggle("at-end", e.isIntersecting)).observe(foot);
  }

  $$(".year").forEach((el) => (el.textContent = new Date().getFullYear()));
})();
