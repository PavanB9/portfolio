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
