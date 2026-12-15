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
      var parts = {};
      new Intl.DateTimeFormat("en-US", {
        timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true
      }).formatToParts(now).forEach(function (p) { parts[p.type] = p.value; });
      timeEl.innerHTML = parts.hour + '<span class="colon">:</span>' + parts.minute +
        '<span class="ampm">' + (parts.dayPeriod || "").toUpperCase() + '</span>';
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

  /* ---------- In-page links: land near the top, then spotlight ----------
     Targets stop a little below the top edge (not flush). As the card
     arrives (before the scroll has fully settled) a beam sweeps around its
     border, it lifts and settles, and the cards around it dim for a beat. */
  var landOffset = function () { return Math.round(Math.min(140, window.innerHeight * 0.14)); };
  var mainEl = document.querySelector(".main");

  // a section jump spotlights its header card; anything else spotlights itself
  var landTarget = function (el) {
    if (el.classList.contains("tile")) return el;
    return el.querySelector(".tile") || el;
  };
  var spotTimer = 0;
  var land = function (el) {
    var t = landTarget(el);
    t.classList.add("in");                 // a not-yet-revealed card is shown at once
    t.classList.remove("landing");
    void t.offsetWidth;                    // restart on repeat clicks
    t.classList.add("landing");
    if (mainEl) {
      mainEl.classList.add("spot");
      clearTimeout(spotTimer);
      spotTimer = setTimeout(function () { mainEl.classList.remove("spot"); }, 900);
    }
    setTimeout(function () { t.classList.remove("landing"); }, 1700);
  };

  // fire cb as the page closes in on y: within ~a fifth of the trip, or 140px
  var whenNear = function (y, cb) {
    var to = clamp(y), total = Math.abs(window.scrollY - to), done = false;
    var fire = function () {
      if (done) return; done = true;
      window.removeEventListener("scroll", check); clearTimeout(guard); cb();
    };
    var check = function () {
      // close in, but never so early that the card is still below the screen
      if (Math.abs(window.scrollY - to) <= Math.min(Math.max(140, total * 0.22), window.innerHeight * 0.4)) fire();
    };
    var guard = setTimeout(fire, 1500);    // never wait forever (interrupted scroll)
    window.addEventListener("scroll", check, { passive: true });
    check();
  };

  var nativeTo = function (y) {
    window.scrollTo({ top: clamp(y), behavior: reduceMotion.matches ? "auto" : "smooth" });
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
    // reveal everything along the way up front, so nothing fades in at the screen edge mid-glide
    var reach = top + window.innerHeight;
    document.querySelectorAll(".reveal:not(.in)").forEach(function (r) {
      var ry = 0;
      for (var m = r; m; m = m.offsetParent) ry += m.offsetTop;
      if (ry < reach) r.classList.add("in", "instant");
    });
    (glideTo || nativeTo)(top);
    if (id !== "main") whenNear(top, function () { land(el); });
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

  /* ---------- Glass cursor ----------
     A rounded glass triangle that follows the mouse with a short, smooth
     lag and tilts with horizontal speed. Grows and takes the tile's accent
     over anything clickable. Fine pointers only; touch keeps the system UI. */
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    var SHAPE = "M4.32 3.48Q3 3 3.48 4.32Q7.5 11.8 9.02 19.68Q9.5 21 10.49 20.01Q14.23 14.23 20.01 10.49Q21 9.5 19.68 9.02Q11.8 7.5 4.32 3.48Z";
    var cur = document.createElement("div");
    cur.className = "gcursor";
    cur.setAttribute("aria-hidden", "true");
    cur.innerHTML =
      '<svg viewBox="0 0 24 24"><defs><linearGradient id="gc-glass" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".55" stop-color="#fff" stop-opacity=".16"/>' +
      '<stop offset="1" stop-color="#fff" stop-opacity=".34"/></linearGradient></defs>' +
      '<path class="gc-fill" d="' + SHAPE + '"/><path class="gc-edge" d="' + SHAPE + '"/>' +
      '<path class="gc-shine" d="M5.6 6.2Q7.6 10.4 8.7 14.6"/></svg>';
    document.body.appendChild(cur);

    var TIP = 3.5;                    // the tip's offset inside the 28px box
    var tx = 0, ty = 0, cx = 0, cy = 0, tilt = 0, tiltT = 0, lastX = 0, cRaf = 0, cLast = 0, started = false;

    var paint = function () {
      cur.style.transform = "translate3d(" + (cx - TIP).toFixed(1) + "px," + (cy - TIP).toFixed(1) + "px,0) rotate(" + tilt.toFixed(2) + "deg)";
    };
    var loop = function (now) {
      var dt = Math.min(48, now - cLast); cLast = now;
      var k = reduceMotion.matches ? 1 : 1 - Math.exp(-dt / 26);
      cx += (tx - cx) * k; cy += (ty - cy) * k;
      tiltT *= Math.exp(-dt / 90);    // horizontal-speed tilt relaxes back to upright
      tilt += (tiltT - tilt) * (reduceMotion.matches ? 1 : 1 - Math.exp(-dt / 70));
      paint();
      if (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.1 || Math.abs(tilt) > 0.05) cRaf = requestAnimationFrame(loop);
      else { cx = tx; cy = ty; tilt = 0; paint(); cRaf = 0; }
    };

    window.addEventListener("mousemove", function (e) {
      tx = e.clientX; ty = e.clientY;
      if (!started) { started = true; cx = tx; cy = ty; root.classList.add("cursor-on"); }
      if (!reduceMotion.matches) tiltT = Math.max(-16, Math.min(16, tiltT + (e.clientX - lastX) * 0.35));
      lastX = e.clientX;
      cur.classList.add("is-visible");
      if (!cRaf) { cLast = performance.now(); cRaf = requestAnimationFrame(loop); }
    }, { passive: true });

    document.addEventListener("mouseover", function (e) {
      var hit = e.target.closest && e.target.closest("a, button, [role='button'], label, summary");
      cur.classList.toggle("is-link", !!hit);
      var tileEl = hit && hit.closest("[style*='--acc']");
      var acc = tileEl ? getComputedStyle(tileEl).getPropertyValue("--acc").trim() : "";
      if (acc) cur.style.setProperty("--cur", acc); else cur.style.removeProperty("--cur");
    });
    document.addEventListener("mouseout", function (e) { if (!e.relatedTarget) cur.classList.remove("is-visible"); });
    window.addEventListener("mousedown", function () { cur.classList.add("is-down"); });
    window.addEventListener("mouseup", function () { cur.classList.remove("is-down"); });
  }
})();
