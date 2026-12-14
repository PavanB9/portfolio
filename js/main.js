/* ============================================================
   Pavan Bandla, Portfolio (experiment: bento grid)
   Vanilla JS · no dependencies
   ============================================================ */
(function () {
  "use strict";

  var TZ = "America/New_York";

  /* ---------- Footer year ---------- */
  var yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- New Jersey clock + offset from the visitor ---------- */
  var timeEl = document.getElementById("clockTime");
  var diffEl = document.getElementById("clockDiff");

  // minutes east of UTC for a zone at a given instant
  function zoneOffset(date, zone) {
    date = new Date(Math.floor(date.getTime() / 60000) * 60000); // whole minute, so seconds never skew the result
    var parts = {};
    new Intl.DateTimeFormat("en-US", {
      timeZone: zone, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
    }).formatToParts(date).forEach(function (p) { parts[p.type] = p.value; });
    var asUTC = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
    return Math.round((asUTC - date.getTime()) / 60000);
  }

  function describe(mins) {
    if (mins === 0) return "Same time zone as you";
    var a = Math.abs(mins), h = Math.floor(a / 60), m = a % 60;
    var span = (h ? h + "h" : "") + (h && m ? " " : "") + (m ? m + "m" : "");
    return span + (mins > 0 ? " ahead of you" : " behind you");
  }

  function tick() {
    var now = new Date();
    if (timeEl) {
      timeEl.textContent = new Intl.DateTimeFormat("en-US", {
        timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
      }).format(now);
    }
    if (diffEl) {
      // visitor offset in minutes east of UTC (getTimezoneOffset is west-positive)
      var mine = -now.getTimezoneOffset();
      diffEl.textContent = describe(zoneOffset(now, TZ) - mine);
    }
  }
  if (timeEl) {
    tick();
    // align to the next minute boundary, then tick every minute
    setTimeout(function () { tick(); setInterval(tick, 60000); }, 60000 - (Date.now() % 60000));
  }

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var root = document.documentElement;

  /* ---------- Smooth scroll (mouse wheel / trackpad) ----------
     Wheel input only moves a target; a rAF loop eases the page toward it
     and stops when settled. Touch, keyboard, scrollbar and reduced motion
     all keep native scrolling. */
  var parallax = function () {};
  var smoothOn = window.matchMedia("(pointer: fine)").matches && !reduceMotion.matches;
  var maxScroll = function () { return root.scrollHeight - window.innerHeight; };
  var clamp = function (v) { return Math.max(0, Math.min(maxScroll(), v)); };
  var glideTo = null; // set below when smooth scrolling is on

  if (smoothOn) {
    root.style.scrollBehavior = "auto";
    var target = window.scrollY, current = window.scrollY, raf = 0, last = 0, onSettle = null;

    var step = function (now) {
      var dt = Math.min(64, now - last); last = now;
      current += (target - current) * (1 - Math.exp(-dt / 120));
      if (Math.abs(target - current) < 0.5) current = target;
      window.scrollTo(0, current);
      parallax();
      if (current !== target) { raf = requestAnimationFrame(step); return; }
      raf = 0;
      if (onSettle) { var cb = onSettle; onSettle = null; cb(); }
    };
    var start = function () {
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
    };
    var stop = function () {
      if (raf) cancelAnimationFrame(raf);
      raf = 0; onSettle = null; target = current = window.scrollY;
    };
    glideTo = function (y, cb) {
      current = window.scrollY; target = clamp(y); onSettle = cb || null; start();
    };

    window.addEventListener("wheel", function (e) {
      if (e.ctrlKey || e.defaultPrevented) return; // pinch-zoom
      var unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      var dy = e.deltaY * unit;
      if (!dy || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      if (!raf) current = target = window.scrollY; // resync after any native scroll
      onSettle = null;                              // the user took over: no highlight
      target = clamp(target + dy);
      start();
    }, { passive: false });

    // anything else that scrolls (keys, scrollbar drag, find-in-page) wins
    window.addEventListener("keydown", stop);
    window.addEventListener("mousedown", function (e) { if (e.clientX >= root.clientWidth) stop(); });
    window.addEventListener("scroll", function () { if (!raf) target = current = window.scrollY; }, { passive: true });
  }

  /* ---------- In-page links: land near the top, then highlight ----------
     Targets stop a little below the top edge (not flush), then the card
     glows and pulses once so it is obvious which one you jumped to. */
  var landOffset = function () { return Math.round(Math.min(140, window.innerHeight * 0.14)); };

  // a section jump highlights its header card; anything else highlights itself
  var flashTarget = function (el) {
    if (el.classList.contains("tile")) return el;
    return el.querySelector(".tile") || el;
  };
  var flash = function (el) {
    var t = flashTarget(el);
    t.classList.add("in");          // make sure a not-yet-revealed card is visible
    t.classList.remove("flash");
    void t.offsetWidth;             // restart the animation on repeat clicks
    t.classList.add("flash");
    t.addEventListener("animationend", function done() { t.classList.remove("flash"); t.removeEventListener("animationend", done); });
  };

  // native fallback (touch, reduced motion): smooth scroll, flash when it stops
  var nativeTo = function (y, cb) {
    var to = clamp(y);
    if (Math.abs(window.scrollY - to) < 2) { cb(); return; }
    window.scrollTo({ top: to, behavior: reduceMotion.matches ? "auto" : "smooth" });
    var fired = false, timer;
    var finish = function () {
      if (fired) return; fired = true; clearTimeout(timer);
      window.removeEventListener("scrollend", finish); cb();
    };
    window.addEventListener("scrollend", finish);
    // browsers without scrollend: settle check
    var lastY = -1;
    timer = setTimeout(function poll() {
      if (Math.abs(window.scrollY - lastY) < 1) finish();
      else { lastY = window.scrollY; timer = setTimeout(poll, 120); }
    }, 300);
  };

  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || a.classList.contains("skip") || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var id = a.getAttribute("href").slice(1);
    var el = id ? document.getElementById(id) : null;
    if (!el) return;
    e.preventDefault();
    // layout position (offsetTop chain), so a card still mid reveal-transform is measured where it will rest
    var y = 0;
    for (var n = el; n; n = n.offsetParent) y += n.offsetTop;
    var top = id === "main" ? 0 : y - landOffset();
    var after = id === "main" ? function () {} : function () { flash(el); };
    (glideTo || nativeTo)(top, after);
    if (history.replaceState) history.replaceState(null, "", "#" + id);
  });

  /* ---------- Reveal on scroll ----------
     Blocks below the first screen rise in once; siblings in the same row
     are staggered by their position. */
  var reveals = document.querySelectorAll(".reveal");
  if (reduceMotion.matches || !("IntersectionObserver" in window)) {
    reveals.forEach(function (el) { el.classList.add("in"); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        var prev = el.previousElementSibling, col = 0;
        // count earlier siblings sharing this row (same top), for a left-to-right stagger
        while (prev && Math.abs(prev.getBoundingClientRect().top - entry.boundingClientRect.top) < 4) { col++; prev = prev.previousElementSibling; }
        el.style.setProperty("--d", col * 90 + "ms");
        el.classList.add("in");
        io.unobserve(el);
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    reveals.forEach(function (el) { io.observe(el); });
  }

  /* ---------- Parallax on project art ----------
     Each scene drifts a few px against the scroll; only cards on screen
     are touched, and only while the page is moving. */
  if (!reduceMotion.matches) {
    var arts = Array.prototype.slice.call(document.querySelectorAll(".pcard__art .scene"));
    var ticking = false;
    parallax = function () {
      var vh = window.innerHeight;
      for (var i = 0; i < arts.length; i++) {
        var r = arts[i].parentNode.parentNode.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) continue;
        var p = (r.top + r.height / 2 - vh / 2) / vh; // -0.5..0.5 across the viewport
        arts[i].style.transform = "translate3d(0," + (p * 24).toFixed(1) + "px,0) scale(1.12)";
      }
    };
    window.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () { ticking = false; parallax(); });
    }, { passive: true });
    parallax();
  }

  /* ---------- Copy email ---------- */
  var copyBtn = document.getElementById("copyEmail");
  if (copyBtn) {
    var email = "pavanbandla99@gmail.com";
    copyBtn.addEventListener("click", function () {
      var done = function (msg) {
        copyBtn.textContent = msg;
        setTimeout(function () { copyBtn.textContent = "Copy email"; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(email).then(function () { done("Copied"); }, function () { window.location.href = "mailto:" + email; });
      } else {
        window.location.href = "mailto:" + email;
      }
    });
  }
})();
