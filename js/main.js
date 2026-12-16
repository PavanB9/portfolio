/* ============================================================
   Pavan Bandla, Portfolio (experiment: bento grid)
   Vanilla JS, no dependencies. Everything here is an enhancement:
   with JS off the page is fully readable, links work, and the
   system cursor and native scrolling are used.
   ============================================================ */
(function () {
  "use strict";

  var TZ = "America/New_York";
  var EMAIL = "pavanbandla99@gmail.com";
  var root = document.documentElement;
  var mq = function (q) { return window.matchMedia(q); };
  var onMedia = function (m, fn) { if (m.addEventListener) m.addEventListener("change", fn); else m.addListener(fn); };
  var reduceMotion = mq("(prefers-reduced-motion: reduce)");
  var finePointer = mq("(hover: hover) and (pointer: fine)");
  var forcedColors = mq("(forced-colors: active)");
  var phone = mq("(max-width: 640px)");
  var motionOK = function () { return !reduceMotion.matches; };

  /* ---------- Footer year ---------- */
  var yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- New Jersey clock + offset from the visitor ---------- */
  var timeEl = document.getElementById("clockTime");
  var diffEl = document.getElementById("clockDiff");

  // minutes east of UTC for a zone at a given instant
  function zoneOffset(date, zone) {
    date = new Date(Math.floor(date.getTime() / 60000) * 60000); // whole minute, so seconds never skew it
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
      new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true })
        .formatToParts(now).forEach(function (p) { parts[p.type] = p.value; });
      timeEl.innerHTML = parts.hour + '<span class="colon">:</span>' + parts.minute +
        '<span class="ampm">' + (parts.dayPeriod || "").toUpperCase() + "</span>";
    }
    if (diffEl) diffEl.textContent = describe(zoneOffset(now, TZ) + now.getTimezoneOffset());
  }
  if (timeEl) {
    tick();
    setTimeout(function () { tick(); setInterval(tick, 60000); }, 60000 - (Date.now() % 60000));
    document.addEventListener("visibilitychange", function () { if (!document.hidden) tick(); });
  }

  /* ---------- Layout helpers ---------- */
  var maxScroll = function () { return root.scrollHeight - window.innerHeight; };
  var clamp = function (v) { return Math.max(0, Math.min(maxScroll(), v)); };
  // layout position (offsetTop chain): ignores transforms, so a card mid-reveal is measured where it will rest
  var docTop = function (el) { var y = 0; for (var n = el; n; n = n.offsetParent) y += n.offsetTop; return y; };
  var landOffset = function () { return Math.round(Math.min(140, window.innerHeight * 0.14)); };
  // CSS asks for smooth scrolling (keyboard, no-JS anchors); script-driven steps must be instant or they fight it
  var setScroll = function (y) { window.scrollTo({ top: y, left: 0, behavior: "instant" }); };

  /* ---------- Parallax on project art ----------
     Scenes drift a few px against the scroll. Only cards on screen (tracked
     by an IntersectionObserver) are touched, and positions are cached, so a
     frame does no layout reads beyond scrollY. */
  var parallax = (function () {
    var items = Array.prototype.map.call(document.querySelectorAll(".pcard__art"), function (el) {
      return { el: el, scene: el.querySelector(".scene"), top: 0, h: 0, on: false };
    });
    var queued = false;
    function measure() { items.forEach(function (it) { it.top = docTop(it.el); it.h = it.el.offsetHeight; }); }
    function frame() {
      if (!motionOK()) return;
      var sy = window.scrollY, vh = window.innerHeight;
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (!it.on || !it.scene) continue;
        var p = (it.top - sy + it.h / 2 - vh / 2) / vh; // about -0.5..0.5 across the viewport
        it.scene.style.transform = "translate3d(0," + (p * 24).toFixed(1) + "px,0) scale(1.12)";
      }
    }
    function queue() { if (!queued) { queued = true; requestAnimationFrame(function () { queued = false; frame(); }); } }
    function reset() { items.forEach(function (it) { if (it.scene) it.scene.style.transform = ""; }); }
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var it = items.filter(function (x) { return x.el === e.target; })[0];
          it.on = e.isIntersecting;
        });
        queue();
      }, { rootMargin: "10% 0px" });
      items.forEach(function (it) { io.observe(it.el); });
    }
    measure();
    return { measure: measure, frame: frame, queue: queue, reset: reset };
  })();

  /* ---------- Smooth wheel scrolling ----------
     A mouse wheel only moves a target; a rAF loop eases the page toward it
     and stops when settled. Anchor jumps use a timed glide. Touch, keyboard,
     scrollbar drags, find-in-page, nested scroll areas and reduced motion
     all keep native scrolling, and any of them interrupts a glide. */
  var scroller = (function () {
    var target = window.scrollY, current = target, raf = 0, last = 0, lastSet = -1;
    var mode = "follow", tau = 120, onSettle = null;
    var tw = null; // timed glide: { from, to, t0, dur }
    function enabled() { return finePointer.matches && motionOK(); }
    // sine in-out: starts and lands softly, with a peak speed about half that of a cubic curve,
    // so long trips do not strobe on 60 Hz screens
    function easeInOut(t) { return 0.5 - Math.cos(Math.PI * t) / 2; }

    function step(now) {
      var dt = Math.min(64, now - last); last = now;
      // someone else moved the page (focus, find, scrollbar, keyboard): yield to them
      if (lastSet >= 0 && Math.abs(window.scrollY - lastSet) > 3) { cancel(); return; }
      if (mode === "tween") {
        var t = Math.min(1, (now - tw.t0) / tw.dur);
        current = tw.from + (clamp(tw.to) - tw.from) * easeInOut(t);
        if (t >= 1) current = target = clamp(tw.to);
      } else {
        current += (target - current) * (1 - Math.exp(-dt / tau));
        if (Math.abs(target - current) < 0.5) current = target;
      }
      setScroll(current);
      lastSet = window.scrollY;
      parallax.frame();
      if (current !== target) { raf = requestAnimationFrame(step); return; }
      raf = 0; lastSet = -1;
      var cb = onSettle; onSettle = null; if (cb) cb();
    }
    function start() { if (!raf) { last = performance.now(); lastSet = -1; raf = requestAnimationFrame(step); } }
    function cancel() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0; lastSet = -1; onSettle = null; tw = null; mode = "follow";
      target = current = window.scrollY;
    }
    function glideTo(y, cb) {
      cancel();
      var to = clamp(y), dist = Math.abs(to - window.scrollY);
      if (dist < 1) { if (cb) cb(); return; }
      mode = "tween"; target = to; current = window.scrollY;
      // longer trips take a little longer, growing with the square root so far jumps stay brisk
      tw = { from: current, to: to, t0: performance.now(), dur: Math.min(1200, 450 + Math.sqrt(dist) * 9) };
      onSettle = cb || null; start();
    }

    // nested scroll areas (an overflowing profile, a code block...) scroll themselves first
    function canScrollInside(el, dy) {
      for (; el && el !== document.body && el !== root; el = el.parentElement) {
        if (el.scrollHeight > el.clientHeight + 1) {           // cheap check before computing style
          var oy = getComputedStyle(el).overflowY;
          if ((oy === "auto" || oy === "scroll") &&
              (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1)) return true;
        }
      }
      return false;
    }

    window.addEventListener("wheel", function (e) {
      if (!enabled() || e.ctrlKey || e.defaultPrevented) return;   // ctrl + wheel = browser zoom
      var unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      var dy = e.deltaY * unit;
      if (!dy || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (canScrollInside(e.target, dy)) { if (raf) cancel(); return; }
      e.preventDefault();
      jumps.cancel();                                   // the user took over: no spotlight
      if (!raf || mode !== "follow") { cancel(); }      // resync after native scrolling or a glide
      if (target !== current && (dy > 0) !== (target > current)) target = current; // reverse at once
      tau = Math.abs(dy) >= 50 ? 120 : 70;              // notched wheel vs trackpad (already smooth)
      target = clamp(target + dy);
      start();
    }, { passive: false });

    window.addEventListener("keydown", function (e) { if (raf && !/^(Shift|Control|Alt|Meta)$/.test(e.key)) cancel(); });
    window.addEventListener("mousedown", function (e) { if (raf && (e.button === 1 || e.clientX >= root.clientWidth)) cancel(); });
    window.addEventListener("touchstart", function () { if (raf) cancel(); }, { passive: true });
    window.addEventListener("resize", function () { if (raf && mode === "follow") target = clamp(target); });
    window.addEventListener("scroll", function () { if (!raf) { target = current = window.scrollY; parallax.queue(); } }, { passive: true });
    onMedia(reduceMotion, function () { if (!motionOK()) { cancel(); parallax.reset(); } else parallax.queue(); });

    return { enabled: enabled, glideTo: glideTo, cancel: cancel };
  })();

  /* ---------- Scroll reveals ----------
     Content is visible by default; only once the observer is running does
     .reveal-on let CSS hide what is still below the fold. */
  var reveals = Array.prototype.slice.call(document.querySelectorAll(".reveal"));
  var revealAll = function () { reveals.forEach(function (el) { el.classList.add("in"); }); };
  // show everything between here and a destination at once, so nothing fades in mid-glide
  // (all positions are read before any class changes, so this costs one layout, not one per card)
  var preReveal = function (top) {
    var reach = Math.max(top, window.scrollY) + window.innerHeight;
    reveals.filter(function (r) { return !r.classList.contains("in") && docTop(r) < reach; })
      .forEach(function (r) { r.classList.add("in", "instant"); });
  };

  /* ---------- In-page jumps: land near the top, focus, spotlight ---------- */
  var mainEl = document.querySelector(".main");
  var jumps = (function () {
    var token = 0, spotTimer = 0, outTimer = 0, clearTimer = 0, lit = null, pending = null, fx = null;
    function cancel() { token++; if (pending) { pending(); pending = null; } }
    function target(el) { return el.classList.contains("tile") ? el : (el.querySelector(".tile") || el); }
    // the glow and the sweeping beam: one overlay laid over the card, built once and reused
    function overlay(t) {
      if (!fx) {
        fx = document.createElement("div");
        fx.className = "landfx"; fx.setAttribute("aria-hidden", "true");
      }
      var x = 0; for (var n = t; n; n = n.offsetParent) x += n.offsetLeft;
      var w = t.offsetWidth, h = t.offsetHeight, cs = getComputedStyle(t);
      var r = Math.max(0, (parseFloat(cs.borderTopLeftRadius) || 0) - 1);
      fx.style.cssText = "left:" + x + "px;top:" + docTop(t) + "px;width:" + w + "px;height:" + h + "px;" +
        "border-radius:" + cs.borderTopLeftRadius + ";--hl:" + (cs.getPropertyValue("--acc").trim() || "#8ab4ff");
      // the beam path: the card's own rounded outline, 1px in so the 2px stroke sits on the border
      var rect = '<rect x="1" y="1" width="' + (w - 2) + '" height="' + (h - 2) + '" rx="' + r + '" pathLength="100"';
      fx.innerHTML = '<span class="landfx__glow"></span><svg class="landfx__beam" viewBox="0 0 ' + w + " " + h + '">' +
        rect + ' class="b-glow"/>' + rect + ' class="b-tail"/>' + rect + ' class="b-head"/></svg>';
      if (fx.parentNode) fx.parentNode.removeChild(fx);    // re-inserting restarts its animations
      document.body.appendChild(fx);
    }
    function land(el) {
      var t = target(el);
      if (lit && lit !== t) lit.classList.remove("landing");
      t.classList.add("in");
      t.classList.remove("landing");
      overlay(t);
      void t.offsetWidth;                                   // restart on repeat clicks
      t.classList.add("landing"); lit = t;
      if (mainEl) {
        clearTimeout(spotTimer); clearTimeout(outTimer);
        mainEl.classList.remove("spot-out"); mainEl.classList.add("spot");
        spotTimer = setTimeout(function () {                // neighbours fade back up, not snap
          mainEl.classList.add("spot-out"); mainEl.classList.remove("spot");
          outTimer = setTimeout(function () { mainEl.classList.remove("spot-out"); }, 550);
        }, 900);
      }
      clearTimeout(clearTimer);
      clearTimer = setTimeout(function () {
        t.classList.remove("landing");
        if (fx && fx.parentNode) fx.parentNode.removeChild(fx);
      }, 1500);
    }
    // fire cb as the page settles onto y: in the last stretch of the trip, so the
    // spotlight does not start while the page is still moving fast
    function whenNear(y, cb) {
      var to = clamp(y), total = Math.abs(window.scrollY - to), done = false, my = token;
      function cleanup() { done = true; window.removeEventListener("scroll", check); clearTimeout(guard); }
      function fire() { if (done) return; cleanup(); pending = null; if (my === token) cb(); }
      function check() { if (Math.abs(window.scrollY - to) <= Math.min(Math.max(60, total * 0.08), 160)) fire(); }
      var guard = setTimeout(fire, 1500);
      window.addEventListener("scroll", check, { passive: true });
      pending = cleanup;
      check();
    }
    function focus(el) {
      if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
      try { el.focus({ preventScroll: true }); } catch (e) { /* very old browsers */ }
    }
    function go(el, opts) {
      opts = opts || {};
      cancel();
      var top = el.id === "main" ? 0 : docTop(el) - landOffset();
      preReveal(top);
      focus(el);                                            // the next Tab continues inside the destination
      var spotlight = el.id !== "main" && opts.spotlight !== false;
      if (opts.instant) { setScroll(clamp(top)); scroller.cancel(); if (spotlight) setTimeout(function () { land(el); }, 120); return; }
      if (spotlight) whenNear(top, function () { land(el); });
      if (scroller.enabled()) scroller.glideTo(top);
      else window.scrollTo({ top: clamp(top), behavior: motionOK() ? "smooth" : "auto" });
    }
    return { go: go, cancel: cancel, focus: focus };
  })();

  /* ---------- History: Back returns to where you were ---------- */
  var canHistory = !!(window.history && history.pushState);
  if (canHistory && "scrollRestoration" in history) history.scrollRestoration = "manual";
  var saveTimer = 0;
  var saveScroll = function () {
    if (!canHistory) return;
    try { history.replaceState({ y: Math.round(window.scrollY) }, "", location.href); } catch (e) { /* rate limited */ }
  };
  window.addEventListener("scroll", function () { clearTimeout(saveTimer); saveTimer = setTimeout(saveScroll, 250); }, { passive: true });

  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = decodeURIComponent(a.getAttribute("href").slice(1));
    var el = id && document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    if (canHistory) {
      clearTimeout(saveTimer); saveScroll();                // remember the spot we are leaving
      if (location.hash !== "#" + id) history.pushState({ y: null }, "", "#" + id);
    }
    jumps.go(el);
  });

  window.addEventListener("popstate", function (e) {
    var st = e.state || {};
    var id = decodeURIComponent(location.hash.slice(1));
    var el = id && document.getElementById(id);
    jumps.cancel();
    if (typeof st.y === "number") {                          // back/forward to a remembered position
      preReveal(st.y);
      if (el) jumps.focus(el);
      if (scroller.enabled()) scroller.glideTo(st.y);
      else window.scrollTo({ top: clamp(st.y), behavior: motionOK() ? "smooth" : "auto" });
    } else if (el) {
      jumps.go(el);
    } else {
      if (scroller.enabled()) scroller.glideTo(0); else window.scrollTo({ top: 0, behavior: motionOK() ? "smooth" : "auto" });
    }
  });

  // first load: a reload returns to its spot; a shared link (#p-trialo) lands with the spotlight
  var initialY = null;
  (function initialPosition() {
    var st = history.state, id = decodeURIComponent(location.hash.slice(1));
    var el = id && document.getElementById(id);
    if (st && typeof st.y === "number") { initialY = st.y; preReveal(st.y); setScroll(clamp(st.y)); }
    else if (el && id !== "main") { jumps.go(el, { instant: true }); initialY = window.scrollY; }
  })();
  if (document.fonts && document.fonts.ready && initialY !== null) {
    // fonts can shift layout a little; settle on the intended spot if the visitor has not moved yet
    var setAt = window.scrollY;
    document.fonts.ready.then(function () {
      parallax.measure();
      if (Math.abs(window.scrollY - setAt) > 2) return;
      var id = location.hash.slice(1), el = id && document.getElementById(id);
      var y = history.state && typeof history.state.y === "number" ? history.state.y : (el ? docTop(el) - landOffset() : null);
      if (y !== null) setScroll(clamp(y));
    });
  } else if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(parallax.measure);
  }

  /* reveal observer starts after the initial position is known */
  if (!motionOK() || !("IntersectionObserver" in window)) {
    revealAll();
  } else {
    var rio = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target, prev = el.previousElementSibling, col = 0;
        // earlier siblings on the same row (same top) give a short left-to-right stagger
        while (prev && Math.abs(prev.getBoundingClientRect().top - entry.boundingClientRect.top) < 4) { col++; prev = prev.previousElementSibling; }
        if (col) {
          el.style.setProperty("--d", Math.min(col, 3) * 70 + "ms");
          setTimeout(function () { el.style.removeProperty("--d"); }, 900); // so later dimming is not delayed
        }
        el.classList.add("in");
        rio.unobserve(el);
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    reveals.forEach(function (el) { if (!el.classList.contains("in")) rio.observe(el); });
    root.classList.add("reveal-on");
  }
  onMedia(reduceMotion, function () { if (!motionOK()) revealAll(); });

  var remeasure = 0;
  window.addEventListener("resize", function () { clearTimeout(remeasure); remeasure = setTimeout(function () { parallax.measure(); parallax.queue(); }, 150); });
  window.addEventListener("load", function () { parallax.measure(); parallax.queue(); });

  /* ---------- Profile fit ----------
     CSS sizes the sidebar to the screen height. If a narrow or zoomed
     window still cannot fit it, the duplicate Latest build card goes first;
     past that the profile scrolls on its own (the wheel handler allows it). */
  var profile = document.querySelector(".profile");
  var latest = profile && profile.querySelector(".latest");
  if (profile && latest && "ResizeObserver" in window) {
    // re-test from scratch each time (class off, measure, class on if needed): same frame, so no flicker
    var fit = function () {
      profile.classList.remove("is-tight");
      if (getComputedStyle(profile).overflowY !== "visible" && profile.scrollHeight > profile.clientHeight + 1) profile.classList.add("is-tight");
    };
    new ResizeObserver(fit).observe(profile.parentElement);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  }

  /* ---------- History timeline: collapsible on phones ---------- */
  var hist = document.querySelector(".history");
  var hBtn = hist && hist.querySelector(".history__toggle");
  if (hBtn) {
    var setHist = function (open) {
      hist.classList.toggle("is-collapsed", !open);
      hBtn.setAttribute("aria-expanded", String(open));
      hBtn.querySelector("span").textContent = open ? "Hide" : "Show";
    };
    var syncHist = function () { hBtn.hidden = !phone.matches; setHist(!phone.matches); };
    hBtn.addEventListener("click", function () { setHist(hist.classList.contains("is-collapsed")); });
    onMedia(phone, syncHist);
    syncHist();
  }

  /* ---------- Skills marquee: pause button, rests when off screen ---------- */
  var skills = document.querySelector(".t-skills");
  var mToggle = skills && skills.querySelector(".marquee__toggle");
  if (mToggle) {
    mToggle.addEventListener("click", function () {
      var paused = skills.classList.toggle("is-paused");
      mToggle.setAttribute("aria-pressed", String(paused));
      mToggle.setAttribute("aria-label", paused ? "Play the scrolling skills" : "Pause the scrolling skills");
    });
  }
  if (skills && "IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      skills.classList.toggle("is-offscreen", !entries[0].isIntersecting);
    }).observe(skills);
  }

  /* ---------- Copy email ---------- */
  var copyBtn = document.getElementById("copyEmail");
  var copyStatus = document.getElementById("copyStatus");
  if (copyBtn) {
    var copyText = copyBtn.querySelector(".copy__text") || copyBtn, copyTimer = 0;
    copyBtn.addEventListener("click", function () {
      var done = function () {
        copyText.textContent = "Copied ✓";
        copyBtn.classList.remove("is-done"); void copyBtn.offsetWidth; copyBtn.classList.add("is-done");
        if (copyStatus) copyStatus.textContent = "Email address copied: " + EMAIL;
        clearTimeout(copyTimer);
        copyTimer = setTimeout(function () {
          copyText.textContent = "Copy email"; copyBtn.classList.remove("is-done");
          if (copyStatus) copyStatus.textContent = "";
        }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(EMAIL).then(done, function () { window.location.href = "mailto:" + EMAIL; });
      } else {
        window.location.href = "mailto:" + EMAIL;
      }
    });
  }

  /* ---------- Glass cursor ----------
     A rounded glass triangle that follows the mouse with a very short lag
     and tilts with horizontal speed. Over links it grows and takes the
     tile's accent; over text it becomes a glass text caret. Fine pointers
     only, never in forced colours, and the system cursor is only hidden
     once the glass one is on screen. Footer button switches to the system
     cursor (remembered). */
  var cursorToggle = document.getElementById("cursorToggle");
  var cursorPref = (function () { try { return localStorage.getItem("cursor") !== "system"; } catch (e) { return true; } })();
  var cursorAllowed = function () { return finePointer.matches && !forcedColors.matches; };
  var glass = null;

  function makeCursor() {
    var SHAPE = "M4.32 3.48Q3 3 3.48 4.32Q7.5 11.8 9.02 19.68Q9.5 21 10.49 20.01Q14.23 14.23 20.01 10.49Q21 9.5 19.68 9.02Q11.8 7.5 4.32 3.48Z";
    var BEAM = "M8.6 4.5c1.6 0 2.7.5 3.4 1.5.7-1 1.8-1.5 3.4-1.5M8.6 19.5c1.6 0 2.7-.5 3.4-1.5.7 1 1.8 1.5 3.4 1.5M12 6v12";
    var el = document.createElement("div");
    el.className = "gcursor";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML =
      '<svg class="gc-arrow" viewBox="0 0 24 24"><defs><linearGradient id="gc-glass" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".55" stop-color="#fff" stop-opacity=".16"/>' +
      '<stop offset="1" stop-color="#fff" stop-opacity=".34"/></linearGradient></defs>' +
      '<path class="gc-fill" d="' + SHAPE + '"/><path class="gc-edge" d="' + SHAPE + '"/>' +
      '<path class="gc-shine" d="M5.6 6.2Q7.6 10.4 8.7 14.6"/></svg>' +
      '<svg class="gc-beam" viewBox="0 0 24 24"><path class="gc-edge" d="' + BEAM + '"/></svg>';
    document.body.appendChild(el);

    // the arrow's tip sits at (3.45, 3.45) in its 24-unit box; the box is 26px
    var TIP = 3.45 * 26 / 24;
    var tx = 0, ty = 0, cx = 0, cy = 0, tilt = 0, tiltT = 0, lastX = 0, raf = 0, last = 0, on = false;

    function paint() { el.style.transform = "translate3d(" + (cx - TIP).toFixed(1) + "px," + (cy - TIP).toFixed(1) + "px,0) rotate(" + tilt.toFixed(2) + "deg)"; }
    function loop(now) {
      var dt = Math.min(48, now - last); last = now;
      var still = !motionOK();
      var k = still ? 1 : 1 - Math.exp(-dt / 16);
      cx += (tx - cx) * k; cy += (ty - cy) * k;
      tiltT *= Math.exp(-dt / 90);                     // speed tilt relaxes back to upright
      tilt = still ? 0 : tilt + (tiltT - tilt) * (1 - Math.exp(-dt / 70));
      paint();
      if (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.1 || Math.abs(tilt) > 0.05) raf = requestAnimationFrame(loop);
      else { cx = tx; cy = ty; tilt = 0; paint(); raf = 0; } // stationary: no frames
    }
    function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }
    function show() { el.classList.add("is-visible"); }
    function hide() { el.classList.remove("is-visible"); }
    function snap() { cx = tx; cy = ty; paint(); }

    function onMove(e) {
      if (!on) return;
      tx = e.clientX; ty = e.clientY;
      if (!root.classList.contains("cursor-on")) { snap(); show(); root.classList.add("cursor-on"); } // drawn first, then hide the system one
      if (motionOK()) tiltT = Math.max(-16, Math.min(16, tiltT + (e.clientX - lastX) * 0.35));
      lastX = e.clientX;
      show(); kick();
    }
    var INTERACTIVE = "a, button, [role='button'], label, summary, select, input, textarea";
    var TEXT = "p, li, h1, h2, h3, time, code, small, dd, blockquote";
    function onOver(e) {
      if (!on) return;
      var t = e.target.closest ? e.target : e.target.parentElement;
      var hit = t && t.closest(INTERACTIVE);
      var text = !hit && t && t.closest(TEXT);
      el.classList.toggle("is-link", !!hit);
      el.classList.toggle("is-text", !!text);
      var tile = hit && hit.closest("[style*='--acc']");
      var acc = tile ? getComputedStyle(tile).getPropertyValue("--acc").trim() : "";
      if (acc) el.style.setProperty("--cur", acc); else el.style.removeProperty("--cur");
    }
    window.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("mouseover", onOver, { passive: true });
    document.addEventListener("mouseout", function (e) { if (!e.relatedTarget) hide(); });
    window.addEventListener("blur", hide);
    window.addEventListener("mousedown", function () { snap(); el.classList.add("is-down"); }); // click lands exactly on the tip
    window.addEventListener("mouseup", function () { el.classList.remove("is-down"); });

    return {
      enable: function () { on = true; },
      disable: function () { on = false; hide(); root.classList.remove("cursor-on"); if (raf) cancelAnimationFrame(raf); raf = 0; }
    };
  }

  function syncCursor() {
    var want = cursorAllowed() && cursorPref;
    if (want && !glass) glass = makeCursor();
    if (glass) { if (want) glass.enable(); else glass.disable(); }
    if (cursorToggle) {
      cursorToggle.hidden = !cursorAllowed();
      cursorToggle.textContent = cursorPref ? "Use standard cursor" : "Use glass cursor";
    }
  }
  if (cursorToggle) {
    cursorToggle.addEventListener("click", function () {
      cursorPref = !cursorPref;
      try { localStorage.setItem("cursor", cursorPref ? "glass" : "system"); } catch (e) { /* private mode */ }
      syncCursor();
    });
  }
  onMedia(finePointer, syncCursor);
  onMedia(forcedColors, syncCursor);
  syncCursor();
})();
