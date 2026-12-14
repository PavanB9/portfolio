/* ============================================================
   Pavan Bandla, Portfolio interactions
   Vanilla JS · no dependencies
   ============================================================ */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- Footer year ---------- */
  var yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- Theme toggle (persisted) ---------- */
  var root = document.documentElement;
  var saved = null;
  try { saved = localStorage.getItem("theme"); } catch (e) {}
  if (saved) root.setAttribute("data-theme", saved);

  var themeToggle = document.getElementById("themeToggle");
  if (themeToggle) {
    themeToggle.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("theme", next); } catch (e) {}
    });
  }

  /* ---------- Nav hairline once scrolled ---------- */
  var nav = document.getElementById("nav");
  var onNavScroll = function () {
    if (nav) nav.classList.toggle("is-scrolled", window.scrollY > 8);
  };
  onNavScroll();
  window.addEventListener("scroll", onNavScroll, { passive: true });

  /* ---------- Mobile menu ---------- */
  var burger = document.getElementById("navBurger");
  var navLinks = document.getElementById("navLinks");
  if (burger && navLinks) {
    var closeMenu = function () {
      navLinks.classList.remove("open");
      burger.classList.remove("open");
      burger.setAttribute("aria-expanded", "false");
    };
    burger.addEventListener("click", function () {
      var open = navLinks.classList.toggle("open");
      burger.classList.toggle("open", open);
      burger.setAttribute("aria-expanded", String(open));
    });
    navLinks.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", closeMenu);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && navLinks.classList.contains("open")) { closeMenu(); burger.focus(); }
    });
  }

  /* ---------- Active nav link via section observer ---------- */
  var linkMap = {};
  document.querySelectorAll(".nav__links a").forEach(function (a) {
    linkMap[a.getAttribute("href").slice(1)] = a;
  });
  if ("IntersectionObserver" in window) {
    var spyObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          Object.keys(linkMap).forEach(function (id) {
            linkMap[id].classList.toggle("active", id === entry.target.id);
          });
        }
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    document.querySelectorAll("main section[id]").forEach(function (s) { spyObserver.observe(s); });
  }

  /* ---------- Route: car as scroll-progress indicator ----------
     progress = scrollY / (scrollHeight - innerHeight), 0 at top, 1 at bottom.
     The scroll handler only records the target; a rAF loop eases the car
     toward it and stops itself once settled, so nothing runs while idle.
     Layout (track width, checkpoint offsets) is measured only on resize.
     Reduced motion: the car jumps straight to the target, no easing. */
  var track = document.getElementById("routeTrack");
  var car = document.getElementById("car");
  var fill = document.getElementById("routeFill");
  if (track && car && fill) {
    var cps = Array.prototype.map.call(track.querySelectorAll(".cp"), function (el) {
      return { el: el, section: document.getElementById(el.getAttribute("data-target")), p: 0 };
    });
    var trackW = 0, maxScroll = 1;
    var target = 0, current = 0, rafId = 0;

    var progress = function () {
      return Math.min(1, Math.max(0, window.scrollY / maxScroll));
    };

    var measure = function () {
      trackW = track.clientWidth;
      maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      // a section's checkpoint is the progress value at which an anchor jump
      // to it would land (its top minus the scroll padding), so the car
      // reaches each dot exactly as that section arrives
      var pad = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
      cps.forEach(function (cp) {
        if (!cp.section) return;
        var top = cp.section.getBoundingClientRect().top + window.scrollY - pad;
        cp.p = Math.min(1, Math.max(0, top / maxScroll));
        cp.el.style.setProperty("--p", cp.p.toFixed(4));
      });
      target = progress();
      render(reduceMotion.matches ? (current = target) : current);
    };

    var render = function (p) {
      car.style.transform = "translate3d(" + (p * trackW).toFixed(1) + "px,0,0)";
      fill.style.transform = "scaleX(" + p.toFixed(4) + ")";
      var last = -1;
      for (var i = 0; i < cps.length; i++) {
        var passed = p >= cps[i].p - 0.002;
        cps[i].el.classList.toggle("passed", passed);
        if (passed) last = i;
      }
      for (var j = 0; j < cps.length; j++) cps[j].el.classList.toggle("current", j === last);
    };

    var step = function () {
      var d = target - current;
      if (Math.abs(d) < 0.0004) { current = target; render(current); rafId = 0; return; }
      current += d * 0.16;
      render(current);
      rafId = requestAnimationFrame(step);
    };

    var onScroll = function () {
      target = progress();
      if (reduceMotion.matches) { current = target; render(current); return; }
      if (!rafId) rafId = requestAnimationFrame(step);
    };

    // checkpoint clicks: Home goes to the very top
    cps.forEach(function (cp) {
      cp.el.addEventListener("click", function (e) {
        if (cp.el.getAttribute("data-target") === "home") {
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: reduceMotion.matches ? "auto" : "smooth" });
        }
      });
    });

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure);
    window.addEventListener("load", measure);
    if ("ResizeObserver" in window) new ResizeObserver(measure).observe(document.body);
    measure();
    current = target;
    render(current);
  }
})();
