// "How it works": each step is a finished little scene in the HTML. This script hides its pieces, then
// lets the agent arrows put them back one by one. Without JavaScript every step is simply shown in order.
//
// Pieces are done in page order; data-after="selector" puts one after another piece instead.
// A piece says who does what:  data-do="coder type"  data-say="writing the fix"
//   show  appears where the arrow lands      type  is written letter by letter
//   draw  is outlined in dots                tick  gets its check mark
//   scan  is read from top to bottom         drop  is crossed out
//   read  is read in a blink                flip  is turned over by hand
//   press is clicked                         "+"   as the agent means it appears by itself
(function () {
  function setup() {
    var root = document.querySelector(".wt");
    if (!root) return;
    var stage = root.querySelector(".wt-steps");
    var steps = [].slice.call(root.querySelectorAll(".wt-step"));
    var nodes = [].slice.call(root.querySelectorAll(".wt-node"));
    var dots = [].slice.call(root.querySelectorAll(".wt-dot"));
    var play = root.querySelector(".wt-play");
    var token = root.querySelector(".wt-token");
    var fill = root.querySelector(".wt-rail-fill");
    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    var canvas = document.createElement("canvas");
    var ctx = canvas.getContext("2d");
    canvas.className = "wt-canvas";
    canvas.setAttribute("aria-hidden", "true");
    root.querySelector(".wt-stage").appendChild(canvas);
    root.classList.add("is-live");

    var names = root.dataset.agents.split(",").map(function (entry) { return entry.split(":"); });
    var agents = names.map(function (entry, i) {
      return { key: entry[0], name: entry[1], x: 0, y: 0, tx: 0, ty: 0, say: "", trail: [], turn: i, placed: false, press: 0 };
    });
    var agentOf = function (key) { return agents.filter(function (a) { return a.key === key; })[0]; };

    var current = 0, place = 0, run = 0, clock = 0, last = 0, frame = 0;
    var paused = reduced.matches, onScreen = false, busy = null;
    var waits = [], tweens = [], bits = [], outlines = [], scanning = null;
    var width = 0, height = 0;

    // ---- time that stops when the walkthrough is paused
    function wait(ms) {
      var mine = run;
      return new Promise(function (done) { waits.push({ at: clock + ms, done: done, run: mine }); });
    }
    function tween(ms, step) {
      var mine = run;
      return new Promise(function (done) { tweens.push({ from: clock, ms: ms, step: step, done: done, run: mine }); });
    }
    function box(el) {
      var a = el.getBoundingClientRect(), b = canvas.getBoundingClientRect();
      // Lines of code sit close together, so an outline around one stays tight.
      return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height, pad: el.parentNode.className === "wt-code" ? 1 : 0 };
    }
    function glide(agent, x, y) {
      agent.tx = Math.max(4, Math.min(width - 20, x));
      agent.ty = Math.max(4, Math.min(height - 24, y));
      return wait(Math.min(620, 220 + Math.hypot(agent.tx - agent.x, agent.ty - agent.y) * 1.1));
    }
    function burst(agent, el, count) {
      var b = box(el);
      for (var i = 0; i < count; i++) {
        bits.push({ x: agent.x, y: agent.y, tx: b.x + Math.random() * b.w, ty: b.y + Math.random() * b.h, at: clock + i * 14, key: agent.key });
      }
    }

    // ---- writing: every letter keeps its place from the start, so nothing jumps while it is typed
    function letters(el) {
      if (el.wtLetters) return el.wtLetters;
      var list = [], walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), texts = [];
      while (walker.nextNode()) texts.push(walker.currentNode);
      texts.forEach(function (text) {
        var piece = document.createDocumentFragment();
        text.nodeValue.split("").forEach(function (letter) {
          if (/\s/.test(letter)) return piece.appendChild(document.createTextNode(letter));
          var span = document.createElement("span");
          span.textContent = letter;
          piece.appendChild(span);
          list.push(span);
        });
        text.parentNode.replaceChild(piece, text);
      });
      el.wtLetters = list;
      return list;
    }

    var DO = {
      show: function (agent, el) {
        var b = box(el);
        return glide(agent, b.x + Math.min(b.w * 0.6, b.w - 8), b.y + b.h * 0.55).then(function () {
          burst(agent, el, 9);
          return wait(170);
        }).then(function () { finish(el); return wait(240); });
      },
      type: function (agent, el) {
        var list = letters(el), b = box(el);
        list.forEach(function (s) { s.className = "wt-hid"; });
        return glide(agent, b.x + 6, b.y + 8).then(function () {
          finish(el);
          var shown = 0;
          return tween(Math.min(1700, Math.max(350, list.length * 30)), function (p) {
            var to = Math.round(p * list.length);
            while (shown < to) list[shown++].className = "";
            var at = list[Math.max(0, shown - 1)];
            if (at) { var r = box(at); agent.tx = r.x + r.w + 3; agent.ty = r.y + r.h - 5; }
          });
        }).then(function () { return wait(160); });
      },
      draw: function (agent, el) {
        var line = { el: el, p: 0 };
        var b = box(el);
        return glide(agent, b.x, b.y).then(function () {
          outlines.push(line);
          return tween(Math.min(1300, 400 + (b.w + b.h) * 1.4), function (p) {
            line.p = p;
            var at = along(box(el), p);
            agent.tx = at.x; agent.ty = at.y;
          });
        }).then(function () { finish(el); return wait(200); });
      },
      tick: function (agent, el) {
        var b = box(el);
        return glide(agent, b.x + b.w * 0.6, b.y + b.h * 0.6).then(function () {
          agent.press = clock; finish(el); burst(agent, el, 4);
          return wait(260);
        });
      },
      press: function (agent, el) {
        var b = box(el);
        return glide(agent, b.x + b.w * 0.6, b.y + b.h * 0.6).then(function () {
          agent.press = clock; finish(el);
          return wait(420);
        });
      },
      scan: function (agent, el) {
        var b = box(el);
        return glide(agent, b.x + b.w * 0.15, b.y + 6).then(function () {
          return tween(Number(el.dataset.time) || 1500, function (p) {
            var r = box(el);
            scanning = { b: r, p: p, key: agent.key };
            agent.tx = r.x + r.w * (0.5 + 0.38 * Math.sin(p * 15));
            agent.ty = r.y + r.h * p;
          });
        }).then(function () { scanning = null; finish(el); return wait(160); });
      },
      read: function (agent, el) {
        var b = box(el);
        agent.fast = true;
        agent.tx = b.x + b.w * 0.45; agent.ty = b.y + 4;
        return wait(110).then(function () {
          return tween(Number(el.dataset.time) || 150, function (p) {
            scanning = { b: box(el), p: p, key: agent.key };
            agent.tx = b.x + b.w * (0.45 + 0.2 * p); agent.ty = b.y + b.h * 0.75 * p;
          });
        }).then(function () { scanning = null; agent.fast = false; finish(el); });
      },
      flip: function (agent, el) {
        var b = box(el), whole = box(el.parentNode), from = b.x + b.w / 2, y = b.y;
        return glide(agent, from, y).then(function () {
          finish(el);
          return tween(560, function (p) {
            var e = p * p * (3 - 2 * p);
            agent.tx = from + (whole.x * 2 + whole.w - 2 * from) * e;
            agent.ty = y - Math.sin(p * Math.PI) * 26;
          });
        }).then(function () { return wait(260); });
      },
      drop: function (agent, el) {
        var b = box(el);
        return glide(agent, b.x + 8, b.y + b.h / 2).then(function () {
          finish(el);
          return tween(420, function (p) { agent.tx = b.x + 8 + (b.w - 16) * p; });
        }).then(function () { el.classList.add("is-gone"); return wait(420); });
      },
    };
    function finish(el) { el.classList.remove("wt-wait"); el.classList.add("is-done"); }

    // ---- steps
    function reset(step, waiting) {
      step.querySelectorAll("[data-do]").forEach(function (el) {
        el.classList.toggle("wt-wait", waiting);
        el.classList.remove("is-done", "is-gone");
        if (!waiting) el.classList.add("is-done");
        if (el.wtLetters) el.wtLetters.forEach(function (s) { s.className = ""; });
      });
    }
    function go(index) {
      run += 1;
      agents.forEach(function (a) { a.fast = false; });
      waits = []; tweens = []; bits = []; outlines = []; scanning = null; busy = null;
      current = (index + steps.length) % steps.length;
      var step = steps[current], data = step.dataset;
      steps.forEach(function (s, i) { s.classList.toggle("is-current", i === current); s.setAttribute("aria-hidden", String(i !== current)); });
      dots.forEach(function (d, i) {
        d.classList.toggle("is-current", i === current);
        d.classList.toggle("is-past", i < current);
        d.firstElementChild.style.transform = "";
        if (i === current) d.setAttribute("aria-current", "step"); else d.removeAttribute("aria-current");
      });
      root.dataset.locked = data.locked || "off";
      root.dataset.tone = data.tone || "";
      visit(Number(data.at));
      agents.forEach(function (a) { a.say = ""; });
      reset(step, !reduced.matches);
      if (reduced.matches) return draw();
      perform(step, run);
    }
    function perform(step, mine) {
      var pieces = [].slice.call(step.querySelectorAll("[data-do]"));
      pieces.slice().forEach(function (el) {
        if (!el.dataset.after) return;
        pieces.splice(pieces.indexOf(el), 1);
        pieces.splice(pieces.indexOf(step.querySelector(el.dataset.after)) + 1, 0, el);
      });
      var caption = step.querySelector(".wt-caption");
      var words = caption ? caption.textContent.split(/\s+/).length : 0;
      var began = clock;
      var chain = wait(650);
      pieces.forEach(function (el, i) {
        chain = chain.then(function () {
          if (mine !== run) return;
          if ("clear" in el.dataset) outlines = []; // the plan is carried out, its marks can go
          if (el.dataset.node) visit(Number(el.dataset.node)); // a scene can walk the route itself
          progress((i + 0.5) / (pieces.length + 1));
          var parts = el.dataset.do.split(" "), agent = agentOf(parts[0]);
          if (!agent) { finish(el); return wait(Number(el.dataset.ms) || 260); }
          if (busy !== agent) { if (busy) busy.say = ""; busy = agent; }
          agent.say = el.dataset.say || agent.say;
          agent.quiet = parts[1] === "tick" && !el.dataset.say; // the tag would cover the next row
          return DO[parts[1]](agent, el).then(function () { return wait(Number(el.dataset.ms) || 0); });
        });
      });
      chain.then(function () {
        if (mine !== run) return;
        busy = null;
        progress(1);
        // Long enough to read the caption at an easy pace.
        return wait(Math.max(1900, words * 290 - (clock - began))).then(function () { if (mine === run) go(current + 1); });
      });
    }
    function progress(p) { if (dots[current]) dots[current].firstElementChild.style.transform = "scaleX(" + p + ")"; }
    function visit(at) {
      place = at;
      nodes.forEach(function (n, i) {
        n.classList.toggle("is-active", i === at);
        n.classList.toggle("is-past", i < at);
      });
      placeToken();
    }
    function placeToken() {
      var at = place, rail = token.parentNode.getBoundingClientRect();
      var n = nodes[at].querySelector(".wt-icon").getBoundingClientRect();
      var first = nodes[0].querySelector(".wt-icon").getBoundingClientRect();
      var x = n.left + n.width / 2 - rail.left;
      token.style.transform = "translateX(" + x + "px)";
      fill.style.left = first.left + first.width / 2 - rail.left + "px";
      fill.style.width = n.left - first.left + "px";
    }

    // ---- the drawing layer: arrows, trails, flying pixels, outlines
    var tints = {};
    function readTints() {
      var css = getComputedStyle(root);
      agents.forEach(function (a) { tints[a.key] = css.getPropertyValue("--wt-" + a.key).trim() || "#ccc"; });
      tints.edge = css.getPropertyValue("--wt-edge").trim() || "#1b1b1d";
      tints.outline = css.getPropertyValue("--wt-outline").trim() || "#ccee50";
    }
    function along(b, p) {
      var pad = b.pad || 5, x = b.x - pad, y = b.y - pad, w = b.w + pad * 2, h = b.h + pad * 2, d = p * 2 * (w + h);
      if (d < w) return { x: x + d, y: y };
      if (d < w + h) return { x: x + w, y: y + d - w };
      if (d < 2 * w + h) return { x: x + w - (d - w - h), y: y + h };
      return { x: x, y: y + h - (d - 2 * w - h) };
    }
    function rest(agent) {
      var i = agents.indexOf(agent);
      return { x: width - 26 - (agents.length - 1 - i) * 26 + Math.sin(clock / 900 + i * 2) * 3, y: height - 30 + Math.cos(clock / 700 + i * 1.7) * 3 };
    }
    function draw() {
      ctx.clearRect(0, 0, width, height);
      outlines.forEach(function (o) {
        var b = box(o.el), n = Math.floor(((b.w + b.h + 20) * 2) / 6);
        ctx.fillStyle = tints.outline;
        for (var i = 0; i < n * o.p; i++) { var at = along(b, i / n); ctx.fillRect(at.x - 1.25, at.y - 1.25, 2.5, 2.5); }
      });
      if (scanning) {
        var s = scanning, y = s.b.y + s.b.h * s.p, glow = ctx.createLinearGradient(0, y - 34, 0, y);
        ctx.globalAlpha = 0.28;
        glow.addColorStop(0, "transparent"); glow.addColorStop(1, tints[s.key]);
        ctx.fillStyle = glow; ctx.fillRect(s.b.x, Math.max(s.b.y, y - 34), s.b.w, Math.min(34, y - s.b.y));
        ctx.globalAlpha = 1; ctx.fillStyle = tints[s.key]; ctx.fillRect(s.b.x, y - 1, s.b.w, 2);
      }
      bits = bits.filter(function (b) { return clock - b.at < 260; });
      bits.forEach(function (b) {
        var p = Math.max(0, (clock - b.at) / 260), e = 1 - Math.pow(1 - p, 3);
        ctx.fillStyle = tints[b.key];
        ctx.globalAlpha = 1 - p * 0.6;
        ctx.fillRect(b.x + (b.tx - b.x) * e - 2.5, b.y + (b.ty - b.y) * e - 2.5, 5, 5);
      });
      ctx.globalAlpha = 1;
      agents.filter(function (a) { return a !== busy; }).concat(busy || []).forEach(arrow);
    }
    function arrow(a) {
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.strokeStyle = tints[a.key];
      for (var i = 1; i < a.trail.length; i++) {
        var f = 1 - i / a.trail.length;
        ctx.globalAlpha = 0.45 * f; ctx.lineWidth = 3 * f + 0.1;
        ctx.beginPath(); ctx.moveTo(a.trail[i - 1][0], a.trail[i - 1][1]); ctx.lineTo(a.trail[i][0], a.trail[i][1]); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      var since = clock - a.press, k = since < 260 && a.press ? 1 - 0.22 * Math.sin((since / 260) * Math.PI) : 1;
      if (since < 420 && a.press) {
        ctx.globalAlpha = 1 - since / 420; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(a.x, a.y, 4 + since / 16, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      }
      ctx.save();
      ctx.translate(a.x, a.y); ctx.scale(k, k);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(4.6, 15.5); ctx.lineTo(7.9, 8.9); ctx.lineTo(14.8, 6.6); ctx.closePath();
      ctx.lineWidth = 3; ctx.strokeStyle = tints.edge; ctx.stroke();
      ctx.fillStyle = tints[a.key]; ctx.fill();
      ctx.restore();
      if (a !== busy || a.quiet) return;
      var text = a.say ? a.name + " · " + a.say : a.name;
      ctx.font = "600 11px Inter, 'Inter Variable', system-ui, sans-serif";
      var wide = ctx.measureText(text).width + 12, x = Math.max(4, Math.min(width - wide - 4, a.x + 10)), y = a.y + 15 + 19 > height ? a.y - 22 : a.y + 15;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, wide, 18, 5); else ctx.rect(x, y, wide, 18);
      ctx.fillStyle = tints[a.key]; ctx.fill();
      ctx.fillStyle = "#1b1b1d"; ctx.textBaseline = "middle"; ctx.fillText(text, x + 6, y + 9.5);
    }
    function tick(time) {
      var dt = Math.max(0, Math.min(40, time - last));
      last = time;
      clock += dt;
      tweens = tweens.filter(function (t) {
        if (t.run !== run) return false;
        var p = Math.min(1, (clock - t.from) / t.ms);
        t.step(p);
        if (p < 1) return true;
        t.done();
        return false;
      });
      waits = waits.filter(function (w) {
        if (w.run !== run) return false;
        if (clock < w.at) return true;
        w.done();
        return false;
      });
      agents.forEach(function (a) {
        if (a !== busy) { var r = rest(a); a.tx = r.x; a.ty = r.y; }
        if (!a.placed) { a.x = a.tx; a.y = a.ty; a.placed = true; }
        var k = 1 - Math.exp(-dt * (a !== busy ? 0.005 : a.fast ? 0.03 : 0.013));
        a.x += (a.tx - a.x) * k; a.y += (a.ty - a.y) * k;
        a.trail.unshift([a.x, a.y]); a.trail.length = Math.min(a.trail.length, 12);
      });
      draw();
      frame = requestAnimationFrame(tick);
    }

    // ---- controls
    function sync() {
      var on = !paused && onScreen && !reduced.matches;
      cancelAnimationFrame(frame);
      if (on) { last = performance.now(); frame = requestAnimationFrame(tick); }
      root.classList.toggle("is-paused", paused);
      play.setAttribute("aria-label", paused ? "Play the walkthrough" : "Pause the walkthrough");
      play.hidden = reduced.matches;
    }
    function size() {
      var dpr = Math.min(window.devicePixelRatio || 1, 3), b = canvas.getBoundingClientRect();
      width = b.width; height = b.height;
      canvas.width = width * dpr; canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      readTints(); placeToken();
      agents.forEach(function (a) { a.placed = a.placed && a.x < width; });
      if (reduced.matches || paused) { agents.forEach(function (a) { if (!a.placed) { var r = rest(a); a.x = r.x; a.y = r.y; } }); draw(); }
    }
    function choose(index) {
      go(index);
      if (paused && !reduced.matches) { reset(steps[current], false); draw(); }
    }
    dots.forEach(function (d, i) { d.addEventListener("click", function () { choose(i); }); });
    if (steps.length > 1) nodes.forEach(function (n, i) {
      n.addEventListener("click", function () {
        for (var s = 0; s < steps.length; s++) if (Number(steps[s].dataset.at) === i) return choose(s);
      });
    });
    if (steps.length > 1) {
      root.querySelector(".wt-back").addEventListener("click", function () { choose(current - 1); });
      root.querySelector(".wt-next").addEventListener("click", function () { choose(current + 1); });
    }
    play.addEventListener("click", function () {
      paused = !paused;
      if (!paused) go(current);
      sync();
    });
    reduced.addEventListener("change", function () { go(current); sync(); });
    new MutationObserver(readTints).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    new ResizeObserver(size).observe(canvas);
    new IntersectionObserver(function (entries) { onScreen = entries[entries.length - 1].isIntersecting; sync(); }, { threshold: 0.2 }).observe(stage);
    size();
    go(0);
    sync();
  }
  document.addEventListener("DOMContentLoaded", setup);
})();
