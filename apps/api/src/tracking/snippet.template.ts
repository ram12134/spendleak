/**
 * The JS snippet customers paste on their site. Served from
 * GET /s/:trackingKey.js with the key baked in. Kept dependency-free, <2KB.
 * Sends: page-view event on load, plus a one-time "interacted" beacon on
 * first real human input (mousemove/scroll/touch/keydown) — bots that never
 * interact stand out in scoring.
 */
export const SNIPPET_TEMPLATE = `(function () {
  var K = "__TRACKING_KEY__";
  var A = "__API_ORIGIN__";
  function fp() {
    var s = [navigator.userAgent, navigator.language, screen.width, screen.height,
      screen.colorDepth, new Date().getTimezoneOffset(), navigator.hardwareConcurrency || 0].join("|");
    var h = 0;
    for (var i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) | 0; }
    return (h >>> 0).toString(16);
  }
  function gpu() {
    try {
      var c = document.createElement("canvas");
      var gl = c.getContext("webgl") || c.getContext("experimental-webgl");
      if (!gl) return "";
      var ext = gl.getExtension("WEBGL_debug_renderer_info");
      return ext ? (gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || "") : "";
    } catch (e) { return ""; }
  }
  var payload = {
    k: K,
    u: location.href,
    r: document.referrer || undefined,
    fp: fp(),
    tz: (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone,
    lang: navigator.languages ? navigator.languages.join(",") : navigator.language,
    sw: screen.width, sh: screen.height,
    wd: !!navigator.webdriver,
    pl: (navigator.plugins || []).length,
    hc: navigator.hardwareConcurrency || 0,
    tt: "ontouchstart" in window,
    gpu: gpu()
  };
  var eventId = null;
  fetch(A + "/v1/collect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    keepalive: true
  }).then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { if (d) eventId = d.id; })
    .catch(function () {});

  var sent = false;
  function human() {
    if (sent) return;
    sent = true;
    ["mousemove", "scroll", "touchstart", "keydown"].forEach(function (e) {
      window.removeEventListener(e, human, true);
    });
    var body = JSON.stringify({ k: K, id: eventId, fp: payload.fp });
    if (navigator.sendBeacon) navigator.sendBeacon(A + "/v1/interact", body);
    else fetch(A + "/v1/interact", { method: "POST", headers: { "Content-Type": "application/json" }, body: body, keepalive: true }).catch(function () {});
  }
  ["mousemove", "scroll", "touchstart", "keydown"].forEach(function (e) {
    window.addEventListener(e, human, true);
  });
})();`;
