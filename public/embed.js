/*! Formwork embed: put forms on any site.
 *
 *   Inline (auto-resizes):
 *     <div data-formwork="SLUG" data-height="600"></div>
 *   Popup (centered modal):
 *     <button data-formwork-popup="SLUG">Open the form</button>
 *   Slider (slides in from the right):
 *     <button data-formwork-slider="SLUG">Give feedback</button>
 *
 *   <script src="https://YOUR-INSTANCE/embed.js" async></script>
 *
 * The page's own query string is passed to the form, so ?email=… prefills it. Add
 * data-params="ref=newsletter&utm=x" to pass more. Safe to include more than once.
 */
(function () {
  "use strict";
  var script = document.currentScript;
  var origin = (function () {
    try {
      return new URL(script && script.src ? script.src : "/", window.location.href).origin;
    } catch (e) {
      return window.location.origin;
    }
  })();

  var g = (window.__formwork = window.__formwork || { origins: {}, frames: [], listening: false, styled: false });
  if (g.origins[origin]) {
    g.scan && g.scan();
    return;
  }
  g.origins[origin] = true;

  function src(slug, extra) {
    var params = new URLSearchParams(window.location.search);
    if (extra) {
      new URLSearchParams(extra).forEach(function (v, k) {
        params.set(k, v);
      });
    }
    params.set("embed", "1");
    return origin + "/embed/" + encodeURIComponent(slug) + "?" + params.toString();
  }

  function makeFrame(slug, extra, height) {
    var f = document.createElement("iframe");
    f.src = src(slug, extra);
    f.title = "Form";
    f.setAttribute("loading", "lazy");
    f.setAttribute("allow", "clipboard-write; camera; microphone; geolocation");
    f.style.cssText = "width:100%;border:0;display:block;background:transparent;color-scheme:normal;height:" + (height || 600) + "px";
    f.setAttribute("data-formwork-frame", slug);
    g.frames.push({ el: f, origin: origin, slug: slug, auto: true });
    return f;
  }

  function style() {
    if (g.styled) return;
    g.styled = true;
    var s = document.createElement("style");
    s.textContent =
      ".fw-embed-overlay{position:fixed;inset:0;z-index:2147483000;background:rgba(15,15,20,.55);display:flex;align-items:center;justify-content:center;padding:16px;opacity:0;transition:opacity .2s}" +
      ".fw-embed-overlay.fw-open{opacity:1}" +
      ".fw-embed-modal{position:relative;width:min(720px,100%);height:min(86vh,820px);background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 30px 80px -20px rgba(0,0,0,.5);transform:translateY(12px) scale(.98);transition:transform .25s cubic-bezier(.2,.9,.3,1.1)}" +
      ".fw-embed-overlay.fw-open .fw-embed-modal{transform:none}" +
      ".fw-embed-overlay.fw-slider{justify-content:flex-end;padding:0;background:rgba(15,15,20,.35)}" +
      ".fw-embed-overlay.fw-slider .fw-embed-modal{width:min(480px,100%);height:100%;border-radius:0;transform:translateX(100%)}" +
      ".fw-embed-overlay.fw-slider.fw-open .fw-embed-modal{transform:none}" +
      ".fw-embed-modal iframe{width:100%!important;height:100%!important}" +
      ".fw-embed-close{position:absolute;top:10px;right:10px;z-index:2;width:32px;height:32px;border-radius:50%;border:0;background:rgba(0,0,0,.6);color:#fff;font:16px/32px system-ui;cursor:pointer}" +
      ".fw-embed-close:hover{background:rgba(0,0,0,.8)}";
    document.head.appendChild(s);
  }

  function openOverlay(slug, extra, kind) {
    style();
    var overlay = document.createElement("div");
    overlay.className = "fw-embed-overlay" + (kind === "slider" ? " fw-slider" : "");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    var box = document.createElement("div");
    box.className = "fw-embed-modal";
    var close = document.createElement("button");
    close.className = "fw-embed-close";
    close.setAttribute("aria-label", "Close");
    close.textContent = "\u00d7";
    var frame = makeFrame(slug, extra, 600);
    g.frames[g.frames.length - 1].auto = false;
    box.appendChild(close);
    box.appendChild(frame);
    overlay.appendChild(box);
    var prevOverflow = document.documentElement.style.overflow;
    var opener = document.activeElement;
    function done() {
      overlay.classList.remove("fw-open");
      document.removeEventListener("keydown", onKey, true);
      document.documentElement.style.overflow = prevOverflow;
      g.frames = g.frames.filter(function (x) {
        return x.el !== frame;
      });
      setTimeout(function () {
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        if (opener && opener.focus) opener.focus();
      }, 250);
    }
    function onKey(e) {
      if (e.key === "Escape") {
        e.stopPropagation();
        done();
      }
    }
    overlay.addEventListener("mousedown", function (e) {
      if (e.target === overlay) done();
    });
    close.addEventListener("click", done);
    document.addEventListener("keydown", onKey, true);
    document.documentElement.style.overflow = "hidden";
    document.body.appendChild(overlay);
    requestAnimationFrame(function () {
      overlay.classList.add("fw-open");
      close.focus();
    });
  }

  function scan() {
    var inline = document.querySelectorAll("[data-formwork]:not([data-formwork-ready])");
    for (var i = 0; i < inline.length; i++) {
      var el = inline[i];
      var host = el.getAttribute("data-host");
      if (host && host.replace(/\/$/, "") !== origin) continue;
      el.setAttribute("data-formwork-ready", "1");
      var h = parseInt(el.getAttribute("data-height") || "600", 10);
      el.appendChild(makeFrame(el.getAttribute("data-formwork"), el.getAttribute("data-params"), isNaN(h) ? 600 : h));
    }
    ["popup", "slider"].forEach(function (kind) {
      var btns = document.querySelectorAll("[data-formwork-" + kind + "]:not([data-formwork-ready])");
      for (var j = 0; j < btns.length; j++) {
        (function (b) {
          var host = b.getAttribute("data-host");
          if (host && host.replace(/\/$/, "") !== origin) return;
          b.setAttribute("data-formwork-ready", "1");
          b.addEventListener("click", function (e) {
            e.preventDefault();
            openOverlay(b.getAttribute("data-formwork-" + kind), b.getAttribute("data-params"), kind);
          });
        })(btns[j]);
      }
    });
  }

  if (!g.listening) {
    g.listening = true;
    window.addEventListener("message", function (e) {
      var d = e.data;
      if (d && typeof d === "object" && d.type === "formwork:redirect" && typeof d.url === "string" && /^https?:\/\//.test(d.url)) {
        // An ending with a redirect: take the whole page there, but only for frames we made.
        for (var r = 0; r < g.frames.length; r++) {
          if (g.frames[r].origin === e.origin && g.frames[r].el.contentWindow === e.source) {
            window.location.href = d.url;
            return;
          }
        }
        return;
      }
      if (!d || typeof d !== "object" || d.type !== "formwork:height" || typeof d.height !== "number") return;
      for (var k = 0; k < g.frames.length; k++) {
        var fr = g.frames[k];
        if (fr.auto && fr.origin === e.origin && fr.el.contentWindow === e.source) {
          fr.el.style.height = Math.max(120, Math.min(20000, Math.ceil(d.height))) + "px";
        }
      }
    });
  }

  var prevScan = g.scan;
  g.scan = function () {
    if (prevScan) prevScan();
    scan();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", scan);
  else scan();
})();
