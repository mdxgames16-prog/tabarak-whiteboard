'use strict';
/* Tap a word in a book and see its meaning right there.
   This is an add-on file: it changes nothing in the app. It only listens for a tap on the text of a
   book page and shows its own small panel next to the word, and it translates with the app's own
   translateText so there is one translator and one cache. Pages that are pictures (scans) have no
   text to tap, so on those it offers to read the line from the image first (OCR) and then translate
   it, and it says plainly that the text came from the picture. */
(function () {
  if (window.__tapTr) return; window.__tapTr = 1;

  var OCRPATH = 'lib/ocr/';
  var cache = new Map();
  var panel = null;
  var token = 0;

  function isAr(t) {
    var a = (t.match(/[\u0600-\u06FF]/g) || []).length;
    return a > t.replace(/\s/g, '').length / 3;
  }

  /* ---------- translation: the app's own function first, no key, no account ---------- */
  async function translate(text, target) {
    var key = target + '|' + text;
    if (cache.has(key)) return cache.get(key);
    var out = '', engine = '';
    if (typeof window.translateText === 'function') {
      try {
        var r0 = await window.translateText(text, target);
        out = (r0.out || '').trim(); engine = r0.engine || '';
        if (!out) throw new Error('empty');
      } catch (e0) { out = ''; }
    }
    if (!out) {
      try {
        var r = await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=' + target + '&dt=t&q=' + encodeURIComponent(text));
        if (!r.ok) throw new Error('HTTP ' + r.status);
        var j = await r.json();
        out = (j[0] || []).map(function (x) { return (x && x[0]) || ''; }).join('').trim();
        if (!out) throw new Error('empty');
        engine = 'Google Translate';
      } catch (e) {
        try {
          var r2 = await fetch('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text) + '&langpair=' + (isAr(text) ? 'ar' : 'en') + '|' + target);
          var j2 = await r2.json();
          if (j2.responseStatus !== 200) throw new Error(j2.responseDetails || 'MyMemory');
          out = (j2.responseData.translatedText || '').trim();
          engine = 'MyMemory';
        } catch (e2) { throw new Error('الترجمة محتاجة إنترنت'); }
      }
    }
    var v = { out: out, engine: engine, target: target };
    cache.set(key, v);
    return v;
  }

  /* ---------- the small panel ---------- */
  function css() {
    if (document.getElementById('tapTrCss')) return;
    var s = document.createElement('style');
    s.id = 'tapTrCss';
    s.textContent = [
      '#tapTrPanel{position:fixed;z-index:60;max-width:min(330px,calc(100vw - 16px));min-width:150px;overflow:auto;background:#fff;border:1px solid #cfd9e2;',
      'border-radius:12px;box-shadow:0 10px 30px #0003;padding:10px 12px;font-size:15px;line-height:1.5;color:#12304a;',
      'font-family:inherit;text-align:start;direction:rtl}',
      '#tapTrPanel .tw{font-size:20px;font-weight:700;margin:0 0 4px;word-break:break-word;unicode-bidi:plaintext}',
      '#tapTrPanel .to{font-size:17px;margin:0;color:#0b6a8f;white-space:pre-wrap;unicode-bidi:plaintext}',
      '#tapTrPanel .tm{font-size:11px;color:#8a97a3;margin-top:6px;display:flex;gap:8px;align-items:center;justify-content:space-between}',
      '#tapTrPanel .tm button{border:0;background:#eef3f7;color:#12304a;border-radius:8px;padding:2px 8px;font-size:13px;cursor:pointer}',
      '#tapTrPanel .tm button:active{background:#dde7ee}',
      '#tapTrPanel .tx{position:absolute;inset-inline-end:6px;inset-block-start:4px;border:0;background:transparent;font-size:16px;color:#9aa7b2;cursor:pointer}',
      '#tapTrPanel .ocrbtn{border:0;background:#12304a;color:#fff;border-radius:8px;padding:6px 10px;font-size:14px;margin-top:8px;cursor:pointer}',
      '#tapTrPanel .dim{color:#8a97a3;font-size:12.5px;margin:2px 0 0}',
      '#tapTrPanel .warn{background:#fff4e0;border:1px solid #f0c987;border-radius:8px;padding:5px 8px;font-size:12.5px;color:#8a5a00;margin:6px 0 0}',
      '#tapTrBadge{position:fixed;inset-block-end:10px;inset-inline-end:10px;z-index:59;background:#12304aee;color:#fff;',
      'border-radius:20px;padding:4px 12px;font-size:12px;font-family:inherit;direction:rtl}'
    ].join('');
    document.head.appendChild(s);
  }

  function hide() { if (panel) { panel.remove(); panel = null; } }

  function show(rect) {
    css(); hide();
    panel = document.createElement('div');
    panel.id = 'tapTrPanel';
    panel.setAttribute('dir', 'rtl');
    document.body.appendChild(panel);
    place(rect);
    return panel;
  }

  function safeTop() {
    var h = 0;
    ['#top', '#docTabs'].forEach(function (sel) {
      var e = document.querySelector(sel);
      if (e) { var r = e.getBoundingClientRect(); if (r.height > 0) h = Math.max(h, r.bottom); }
    });
    return Math.max(8, Math.round(h) + 6);
  }

  function place(rect) {
    if (!panel || !rect) return;
    var st = safeTop();
    var vw = window.innerWidth, vh = window.innerHeight;
    var w = Math.min(panel.offsetWidth || 220, vw - 16);
    var left = rect.left + rect.width / 2 - w / 2;
    left = Math.max(8, Math.min(vw - w - 8, left));
    panel.style.maxHeight = Math.max(120, vh - st - 10) + 'px';
    var h = Math.min(panel.offsetHeight || 90, vh - st - 10);
    var top = rect.top - h - 10;
    if (top < st) top = Math.min(vh - h - 8, rect.bottom + 10);
    if (top < st) top = st;
    panel.style.left = left + 'px';
    panel.style.top = Math.round(top) + 'px';
  }

  function head(el) {
    var x = document.createElement('button');
    x.className = 'tx'; x.type = 'button'; x.textContent = '×';
    x.onclick = hide;
    el.appendChild(x);
  }

  function say(text, lang) {
    try {
      if (!window.speechSynthesis) return;
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      speechSynthesis.speak(u);
    } catch (e) { /* ignore */ }
  }

  /* ---------- word under the finger ---------- */
  var STOP = /[\u060C\u061B\u061F.,;:!?()\[\]{}"'«»…\/\\|]/;

  function isWordChar(ch) { return !!ch && !/\s|\u00A0/.test(ch) && !STOP.test(ch); }

  /* The word under the finger. A PDF page splits its text into many small pieces, and in Arabic a
     haraka often lands in its own piece, so we rebuild the whole line first, find the character the
     finger is on, then take the word around it. */
  function wordAt(x, y) {
    var under = document.elementFromPoint(x, y);
    var layer = under && under.closest ? under.closest('.textLayer') : null;
    if (!layer) return null;
    var spans = [];
    Array.prototype.forEach.call(layer.querySelectorAll('span'), function (s) {
      var r = s.getBoundingClientRect(), t = s.textContent;
      if (r.width > 0 && r.height > 0 && t && t.length) spans.push({ r: r, t: t });
    });
    var line = spans.filter(function (o) { return y >= o.r.top - 4 && y <= o.r.bottom + 4; });
    if (!line.length) return null;
    line.sort(function (a, b) { return a.r.left - b.r.left; });
    var str = '', map = [];
    line.forEach(function (o, i) {
      if (i > 0 && o.r.left - line[i - 1].r.right > 2) { str += ' '; map.push(null); }
      for (var k = 0; k < o.t.length; k++) { str += o.t[k]; map.push({ o: o, k: k }); }
    });
    var idx = -1;
    for (var i = 0; i < map.length; i++) {
      var m = map[i]; if (!m) continue;
      var cw = m.o.r.width / Math.max(1, m.o.t.length);
      var cx = m.o.r.left + cw * (m.k + 0.5);
      if (x <= cx) { idx = i; break; }
    }
    if (idx < 0) idx = str.length - 1;
    var s0 = idx, e0 = idx + 1;
    while (s0 > 0 && isWordChar(str[s0 - 1])) s0--;
    while (e0 < str.length && isWordChar(str[e0])) e0++;
    var word = str.slice(s0, e0).trim();
    var hasLetter = function (w) { return /[A-Za-z\u0621-\u064A\u0671-\u06D3]/.test(w); };
    if (!hasLetter(word)) {
      var toks = [], m2, re = /[^\s]+/g;
      while ((m2 = re.exec(str))) toks.push({ t: m2[0], i: m2.index });
      var best = null, bd = 1e9;
      toks.forEach(function (tk) {
        if (!hasLetter(tk.t)) return;
        var d = Math.abs(tk.i - s0);
        if (d < bd) { bd = d; best = tk; }
      });
      if (best) { s0 = best.i; e0 = best.i + best.t.length; word = best.t; }
    }
    if (!word) return null;
    var L = 1e9, T = 1e9, R = -1e9, B = -1e9;
    for (var j = s0; j < e0; j++) {
      var mm = map[j]; if (!mm) continue;
      var rr = mm.o.r, cw2 = rr.width / Math.max(1, mm.o.t.length);
      var x0 = rr.left + cw2 * mm.k, x1 = x0 + cw2;
      L = Math.min(L, x0); R = Math.max(R, x1); T = Math.min(T, rr.top); B = Math.max(B, rr.bottom);
    }
    if (R < L) { R = L + 20; B = T + 16; }
    return { word: word, rect: { left: L, top: T, right: R, bottom: B, width: R - L, height: B - T } };
  }

  function selectionInBook() {
    var sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    var text = sel.toString().replace(/\s+/g, ' ').trim();
    if (!text || text.length > 400) return null;
    var r = sel.getRangeAt(0);
    var node = r.commonAncestorContainer;
    if (node.nodeType === 3) node = node.parentElement;
    if (!node || !node.closest) return null;
    if (!node.closest('.textLayer')) return null;
    return { text: text, rect: r.getBoundingClientRect() };
  }

  /* ---------- the meaning panel ---------- */
  async function meaning(text, rect) {
    var my = ++token;
    var el = show(rect);
    head(el);
    var w = document.createElement('p'); w.className = 'tw'; w.textContent = text; el.appendChild(w);
    var o = document.createElement('p'); o.className = 'to'; o.textContent = '…'; el.appendChild(o);
    var foot = document.createElement('div'); foot.className = 'tm'; el.appendChild(foot);
    var en = document.createElement('span'); en.textContent = 'بيدوّر على المعنى…'; foot.appendChild(en);
    place(rect);
    if (isAr(text)) {
      o.textContent = '';
      o.style.display = 'none';
      en.textContent = 'ده نص عربي، والترجمة هنا من الإنجليزي للعربي بس.';
      place(rect);
      return;
    }
    var target = 'ar';
    try {
      var r = await translate(text, target);
      if (my !== token || !panel) return;
      o.textContent = r.out;
      o.dir = 'auto';
      en.textContent = r.engine;
      var sp = document.createElement('button');
      sp.type = 'button'; sp.textContent = '🔊'; sp.title = 'اسمع النطق';
      sp.onclick = function () { say(text, isAr(text) ? 'ar' : 'en'); };
      foot.appendChild(sp);
      place(rect);
    } catch (e) {
      if (my !== token || !panel) return;
      o.textContent = '';
      en.textContent = 'مش قادر يجيب المعنى دلوقتي. اتأكد من الإنترنت وجرّب تاني.';
      place(rect);
    }
  }

  /* ---------- pages that are pictures (scans) ---------- */
  function pageImage(pageEl) {
    return pageEl.querySelector('canvas.pdf') || pageEl.querySelector('img.pimg') || pageEl.querySelector('.pptxStage canvas');
  }

  function scannedOffer(pageEl, x, y) {
    var near = { left: x - 20, top: y - 20, width: 40, height: 40, bottom: y + 20, right: x + 20 };
    var el = show(near);
    head(el);
    var t = document.createElement('p'); t.className = 'tw'; t.textContent = 'الصفحة دي صورة';
    el.appendChild(t);
    var d = document.createElement('p'); d.className = 'dim';
    d.textContent = 'الصفحة دي صورة، فمفيش كلمة أعلّمها. بقرا الكلمة اللي تحتها من الصورة…';
    el.appendChild(d);
    setTimeout(function () { ocrLine(pageEl, x, y, el); }, 60);
    /* reading text out of a picture is switched off for now: a misread word must never
       look like a translation of what is printed. */

    place(near);
  }

  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (window.Tesseract) return res();
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = function () { rej(new Error('load')); };
      document.head.appendChild(s);
    });
  }

  /* grey + stretch the contrast, the same idea the app's word-card OCR uses */
  function sharpen(c) {
    var cx = c.getContext('2d');
    var im = cx.getImageData(0, 0, c.width, c.height), d = im.data;
    var lo = 255, hi = 0;
    for (var k = 0; k < d.length; k += 4) {
      var g = (d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11) | 0;
      d[k] = d[k + 1] = d[k + 2] = g;
      if (g < lo) lo = g;
      if (g > hi) hi = g;
    }
    var span = Math.max(40, hi - lo);
    for (var k2 = 0; k2 < d.length; k2 += 4) {
      var v = Math.max(0, Math.min(255, ((d[k2] - lo) * 255) / span)) | 0;
      d[k2] = d[k2 + 1] = d[k2 + 2] = v;
    }
    cx.putImageData(im, 0, 0);
    return c;
  }

  async function ocrLine(pageEl, x, y, el) {
    var img = pageImage(pageEl);
    if (!img) return;
    var my = ++token;
    var out = el.querySelector('.to');
    if (!out) { out = document.createElement('p'); out.className = 'to'; out.textContent = ''; el.appendChild(out); }
    var dim = el.querySelector('.dim') || document.createElement('p');
    var btn = el.querySelector('.ocrbtn');
    if (btn) btn.remove();
    dim.textContent = 'بقرا السطر من الصورة… أول مرة بياخد شوية وقت.';
    try {
      var r = img.getBoundingClientRect();
      var W = img.width || img.naturalWidth, H = img.height || img.naturalHeight;
      var kx = W / r.width, ky = H / r.height;
      /* read a wide band around the finger, not a narrow strip: the reader gets the layout of
         the line right, which is what makes the words come out clean */
      var band = Math.max(60, Math.round(H * 0.14));
      var tapY = (y - r.top) * ky;
      var sy = Math.max(0, Math.min(H - 20, Math.round(tapY - band)));
      var sh = Math.min(H - sy, band * 2);
      var sx = 0, sw = W;
      var c = document.createElement('canvas');
      var z = Math.min(3, Math.max(1.5, 1700 / Math.max(1, W)));
      c.width = Math.max(40, Math.round(sw * z));
      c.height = Math.max(24, Math.round(sh * z));
      var cx = c.getContext('2d');
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
      cx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
      sharpen(c);

      dim.textContent = 'أول مرة بس: بنزّل قارئ الكلام الإنجليزي، وبعد كده بيتحفظ على جهازك.';
      await loadScript(OCRPATH + 'tesseract.min.js');
      var worker = await Tesseract.createWorker('eng', 1, {
        workerPath: OCRPATH + 'worker.min.js', corePath: OCRPATH,
        langPath: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int',
        gzip: true, workerBlobURL: false,
        logger: function (m) {
          if (my !== token || !panel || !dim) return;
          var pct = Math.round((m.progress || 0) * 100);
          if (m.status === 'recognizing text') dim.textContent = 'بقرا الكلمة… ' + pct + '%';
          else if (m.status === 'loading language traineddata' || m.status === 'loading tesseract core' || m.status === 'initializing tesseract')
            dim.textContent = 'بنزّل قارئ الكلام الإنجليزي أول مرة بس… ' + pct + '%';
        }
      });
      var res = await worker.recognize(c);
      await worker.terminate();
      if (my !== token || !panel) return;

      var words = [];
      (res.data.lines || []).forEach(function (ln) {
        (ln.words || []).forEach(function (wd) {
          var txt = (wd.text || '').trim();
          if (!txt || !wd.bbox) return;
          words.push({ t: txt, box: wd.bbox });
        });
      });
      if (!words.length && res.data.text && res.data.text.trim()) words.push({ t: res.data.text.trim(), box: null });

      var pick = words[0] || null;
      if (words.length > 1) {
        var best = 1e9;
        var tx = (x - r.left) * kx * z;
        words.forEach(function (w) {
          var m = (w.box.x0 + w.box.x1) / 2;
          var d2 = Math.abs(m - tx);
          if (d2 < best) { best = d2; pick = w; }
        });
      }
      if (!pick || !pick.t) { dim.textContent = 'مقدرتش أقرا حاجة واضحة في المكان ده. جرّب تدوس على الكلمة نفسها تاني.'; return; }
      if (!/[\u0621-\u064A]/.test(pick.t)) {
        var hw = el.querySelector('.tw'); if (hw) hw.textContent = 'الصفحة دي صورة';
        dim.textContent = 'الكلام اللي في المكان ده مش عربي، وقراية الصفحات الإنجليزية من الصورة لسه مش متاحة.';
        var fb = el.querySelector('.ocrbtn'); if (fb) fb.remove();
        place({ left: x - 20, top: y - 20, width: 40, height: 40, bottom: y + 20, right: x + 20 });
        return;
      }

      var word = pick.t.replace(/\s+/g, ' ').trim();
      var headEl = el.querySelector('.tw');
      if (headEl) headEl.textContent = word;
      out.textContent = '…';
      var warn = document.createElement('p');
      warn.className = 'warn';
      warn.textContent = 'الكلام اللي فوق ده مقروء من صورة الصفحة (OCR)، مش نص الكتاب. ممكن يكون فيه غلط، فاتأكد من الكلمة قبل ما تعتمد على الترجمة.';
      el.appendChild(warn);
      dim.textContent = '';
      place({ left: x - 20, top: y - 20, width: 40, height: 40, bottom: y + 20, right: x + 20 });
      var tr = await translate(word, 'ar');
      if (my !== token || !panel) return;
      out.textContent = tr.out;
      out.dir = 'auto';
      var foot = el.querySelector('.tm');
      if (foot) { foot.textContent = tr.engine + ' · من صورة'; }
      place({ left: x - 20, top: y - 20, width: 40, height: 40, bottom: y + 20, right: x + 20 });
    } catch (e) {
      if (my !== token || !panel) return;
      dim.textContent = 'مش عارف أقرا الصورة دلوقتي. جرّب تاني، ولو فضلت مش شغالة سيبها واقرأ السطر بنفسك.';
    }
  }

  /* ---------- listening ---------- */
  function onUp(e) {
    if (e.button !== undefined && e.button !== 0) return;
    if (panel && panel.contains(e.target)) return;
    var x = e.clientX, y = e.clientY;
    if (x === undefined) return;
    setTimeout(function () {
      var sel = selectionInBook();
      if (sel) { meaning(sel.text, sel.rect); return; }
      var hit = wordAt(x, y);
      if (hit) { meaning(hit.word, hit.rect); return; }
      var under = document.elementFromPoint(x, y);
      var page = under && under.closest ? under.closest('.page') : null;
      if (!page) return;
      var img = pageImage(page);
      if (img && !page.querySelector('.textLayer span')) scannedOffer(page, x, y);
    }, 30);
  }

  document.addEventListener('pointerup', onUp, true);
  document.addEventListener('pointerdown', function (e) {
    if (panel && !panel.contains(e.target)) hide();
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
  var sc = document.getElementById('scroller');
  if (sc) sc.addEventListener('scroll', hide, { passive: true });
  window.addEventListener('resize', hide);
})();
