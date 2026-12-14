(function () {
  "use strict";
  /* Delivery settings live on the form element (data-provider, data-endpoint).
     The recipient address is configured on the receiving service, never in this page.
     An empty endpoint means preview mode: nothing is sent. */
  var form = document.getElementById("rr-form");
  var toggle = document.querySelector(".rr-toggle");
  var panel = document.getElementById("rr-panel");
  var statusBox = document.getElementById("rr-status");
  var success = document.getElementById("rr-success");
  if (!form || !toggle || !panel) return;
  var submit = form.querySelector(".rr-submit");
  var SUBMIT_LABEL = submit.textContent;
  var PROVIDER = form.getAttribute("data-provider") || "";
  var ENDPOINT = form.getAttribute("data-endpoint") || "";
  var CF7_PAGE_ID = form.getAttribute("data-cf7-page-id") || "0";
  var ACCESS_KEY = form.getAttribute("data-access-key") || "";
  var TIMEOUT_MS = 15000;

  document.documentElement.classList.add("rr-js");
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function setOpen(open) {
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    panel.classList.toggle("is-open", open);
    if (open) {
      window.setTimeout(function () {
        var first = form.hidden ? success : form.querySelector("#rr-name");
        if (first) first.focus({ preventScroll: true });
        panel.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
      }, reduceMotion ? 0 : 200);
    }
  }
  toggle.addEventListener("click", function () { setOpen(toggle.getAttribute("aria-expanded") !== "true"); });
  panel.addEventListener("keydown", function (e) { if (e.key === "Escape") { setOpen(false); toggle.focus(); } });

  /* ---------- validation ---------- */
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var rules = {
    name: function (v) { return v ? "" : "Enter your name."; },
    email: function (v) {
      if (!v) return "Enter your email address.";
      return EMAIL_RE.test(v) ? "" : "Enter a valid email address.";
    },
    phone: function (v) {
      if (!v) return "";
      var digits = v.replace(/\D/g, "");
      return (/^[0-9+().\-\s]+$/.test(v) && digits.length >= 7 && digits.length <= 15) ? "" : "Enter a phone number with at least 7 digits, or leave it blank.";
    },
    message: function (v) { return v ? "" : "Tell us a little about what you need."; }
  };
  function field(n) { return form.elements[n]; }
  function showError(n, msg) {
    var el = field(n); if (!el) return;
    var err = document.getElementById(el.id + "-err");
    if (msg) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid");
    if (err) err.textContent = msg || "";
  }
  function validateField(n) {
    var el = field(n); if (!el || !rules[n]) return true;
    var msg = rules[n](el.value.trim());
    showError(n, msg);
    return !msg;
  }
  Object.keys(rules).forEach(function (n) {
    var el = field(n);
    el.addEventListener("blur", function () { if (el.value.trim() || el.hasAttribute("aria-invalid")) validateField(n); });
    el.addEventListener("input", function () { if (el.hasAttribute("aria-invalid")) validateField(n); });
  });
  function setStatus(msg, kind) {
    statusBox.className = "rr-status" + (kind ? " is-" + kind : "");
    if (msg) { statusBox.textContent = msg; statusBox.hidden = false; }
    else { statusBox.textContent = ""; statusBox.hidden = true; }
  }
  function values() {
    return { name: field("name").value.trim(), email: field("email").value.trim(), phone: field("phone").value.trim(), message: field("message").value.trim() };
  }

  /* ---------- delivery adapters ---------- */
  var CF7_FIELDS = { name: "your-name", email: "your-email", phone: "your-phone", message: "your-message" };
  var adapters = {
    cf7: {
      request: function (v) {
        var fd = new FormData();
        var m = /contact-forms\/(\d+)\//.exec(ENDPOINT);
        var id = m ? m[1] : "0";
        fd.append("_wpcf7", id);
        fd.append("_wpcf7_unit_tag", "wpcf7-f" + id + "-p" + CF7_PAGE_ID + "-o1");
        fd.append("_wpcf7_container_post", CF7_PAGE_ID);
        fd.append("_wpcf7_locale", "en_US");
        Object.keys(CF7_FIELDS).forEach(function (k) { fd.append(CF7_FIELDS[k], v[k]); });
        return { method: "POST", body: fd, headers: { Accept: "application/json" } };
      },
      parse: function (res, data) {
        if (data && data.status === "mail_sent") return { ok: true };
        if (data && data.status === "validation_failed" && data.invalid_fields) {
          var errs = {};
          data.invalid_fields.forEach(function (f) {
            Object.keys(CF7_FIELDS).forEach(function (k) { if (CF7_FIELDS[k] === f.field) errs[k] = f.message; });
          });
          return { ok: false, fieldErrors: errs };
        }
        return { ok: false };
      }
    },
    web3forms: {
      request: function (v) {
        var body = { access_key: ACCESS_KEY, subject: "River Ranch website message", from_name: "River Ranch website" };
        Object.keys(v).forEach(function (k) { body[k] = v[k]; });
        return { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json", Accept: "application/json" } };
      },
      parse: function (res, data) { return { ok: !!(res.ok && data && data.success) }; }
    },
    formspree: {
      request: function (v) {
        var fd = new FormData();
        Object.keys(v).forEach(function (k) { fd.append(k, v[k]); });
        fd.append("_subject", "River Ranch website message");
        return { method: "POST", body: fd, headers: { Accept: "application/json" } };
      },
      parse: function (res) { return { ok: res.ok }; }
    }
  };
  function send(v) {
    var adapter = adapters[PROVIDER];
    var opts = adapter.request(v);
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = ctrl ? window.setTimeout(function () { ctrl.abort(); }, TIMEOUT_MS) : null;
    if (ctrl) opts.signal = ctrl.signal;
    opts.credentials = "same-origin";
    return fetch(ENDPOINT, opts).then(function (res) {
      return res.text().then(function (t) {
        var data = null; try { data = JSON.parse(t); } catch (e) { data = null; }
        return adapter.parse(res, data);
      });
    }).finally(function () { if (timer) window.clearTimeout(timer); });
  }

  var sending = false;
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (sending) return;
    setStatus("");
    var firstBad = null;
    Object.keys(rules).forEach(function (n) { if (!validateField(n) && !firstBad) firstBad = field(n); });
    if (firstBad) { setStatus("Please fix the highlighted fields.", "error"); firstBad.focus(); return; }
    if (field("website").value) { showSuccess(); return; } /* spam trap */
    if (!ENDPOINT || !adapters[PROVIDER]) {
      setStatus("Preview only \u2014 form not connected yet. Nothing was sent, and your entries are still here.", "info");
      return;
    }
    var v = values();
    sending = true;
    submit.disabled = true;
    submit.setAttribute("aria-busy", "true");
    submit.textContent = "Sending\u2026";
    send(v).then(function (r) {
      if (r.ok) { showSuccess(); return; }
      if (r.fieldErrors && Object.keys(r.fieldErrors).length) {
        Object.keys(r.fieldErrors).forEach(function (k) { showError(k, r.fieldErrors[k]); });
        setStatus("Please fix the highlighted fields.", "error");
        var f = field(Object.keys(r.fieldErrors)[0]); if (f) f.focus();
        return;
      }
      failed();
    }).catch(failed).finally(function () {
      sending = false;
      submit.disabled = false;
      submit.removeAttribute("aria-busy");
      submit.textContent = SUBMIT_LABEL;
    });
  });
  function failed() {
    setStatus("Your message didn\u2019t go through. Please check your connection and try again. Your entries are still here.", "error");
  }
  function showSuccess() {
    form.reset();
    form.hidden = true;
    success.hidden = false;
    success.focus();
  }
})();
