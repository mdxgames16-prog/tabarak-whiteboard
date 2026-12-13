'use strict';
/* Tabarak Whiteboard — ADD-ON: record the student's voice while he teaches over Zoom.
   Additive only: one side-panel button and its own modal. The existing recorder
   (voicerec.js, the 🎤 button, the per-ayah buttons) is not touched.
   Load after voicerec.js. Uses el() and toast() from app.js.

   How it works: Chrome shares the whole screen with system audio, the page mixes that
   sound with the microphone, and records the two together. The share dialog is the
   browser's own and cannot be skipped. */
(function () {

  var Z = { ctx: null, dest: null, mic: null, disp: null, rec: null, chunks: [], t0: 0, tick: null, raf: null, buf: null, anMic: null, anStu: null, url: null };

  function fmt(sec) { return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  function isPhone() { return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent); }
  function level(an) {
    if (!an || !Z.buf) return 0;
    an.getByteTimeDomainData(Z.buf);
    var sum = 0;
    for (var i = 0; i < Z.buf.length; i++) { var v = (Z.buf[i] - 128) / 128; sum += v * v; }
    return Math.sqrt(sum / Z.buf.length);
  }
  function cleanup() {
    [Z.mic, Z.disp].forEach(function (st) { if (st) st.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { } }); });
    Z.mic = null; Z.disp = null;
    if (Z.raf) { cancelAnimationFrame(Z.raf); Z.raf = null; }
    if (Z.tick) { clearInterval(Z.tick); Z.tick = null; }
    if (Z.ctx) { try { Z.ctx.close(); } catch (e) { } Z.ctx = null; }
  }
  function finish() { if (Z.rec) { try { if (Z.rec.state !== 'inactive') Z.rec.stop(); } catch (e) { } } }

  function zoomModal() {
    var ov = el('div', { class: 'modalbk' });
    var close = function () { finish(); ov.remove(); };

    var bigBtn = el('button', { class: 'btn', style: 'width:100%;padding:15px;font-size:18px', text: '🎧 سجّل صوت الطالب' });
    var live = el('div', { style: 'display:none' });
    var timeEl = el('div', { style: 'text-align:center;font-size:26px;font-weight:700;color:#c62828', text: '0:00' });
    var micBar = el('i', { style: 'display:block;height:100%;width:0%;background:#1fa6d8' });
    var stuBar = el('i', { style: 'display:block;height:100%;width:0%;background:#1e8e3e' });
    var stopBtn = el('button', { class: 'btn', style: 'width:100%;background:#c62828;margin-top:10px', text: '⏹ وقّف' });
    var result = el('div', { style: 'display:none' });
    var player = el('audio', { controls: '', style: 'width:100%;margin:10px 0' });
    var dl = el('a', { class: 'btn alt', download: 'تسجيل-الطالب.webm', text: '⬇ حمّل التسجيل' });
    var msg = el('p', { class: 'note', text: '' });

    function bar(label, inner) {
      return el('div', { style: 'margin:10px 0' },
        el('div', { style: 'font-size:18px;font-weight:700;color:#12304a;margin-bottom:5px', text: label }),
        el('div', { style: 'height:22px;background:#eceae2;border-radius:11px;overflow:hidden' }, inner));
    }
    live.append(timeEl, bar('صوتك', micBar), bar('الطالب', stuBar), stopBtn);
    result.append(player, el('div', { class: 'row' }, dl));

    async function start() {
      msg.textContent = '';
      result.style.display = 'none';
      if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia || !window.MediaRecorder || !window.AudioContext) {
        msg.textContent = isPhone() ? 'دي بتشتغل على كمبيوتر بكروم أو إيدج' : 'المتصفح ده مش بيدعم التسجيل';
        return;
      }
      bigBtn.disabled = true;

      var disp;
      try {
        disp = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: 1 },
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
          systemAudio: 'include',
          selfBrowserSurface: 'exclude'
        });
      } catch (e) {
        msg.textContent = (e && e.name === 'NotAllowedError') ? 'مشاركة الشاشة اتلغت' : 'مشاركة الشاشة ماشتغلتش';
        bigBtn.disabled = false;
        return;
      }
      Z.disp = disp;
      disp.getVideoTracks().forEach(function (t) {
        try { t.applyConstraints({ frameRate: 1 }).catch(function () { }); } catch (e) { }
        t.addEventListener('ended', finish);
      });
      var stuTracks = disp.getAudioTracks();
      if (!stuTracks.length) {
        cleanup();
        bigBtn.disabled = false;
        msg.textContent = 'المشاركة كانت من غير صوت — لازم تعلّم على «مشاركة الصوت»';
        return;
      }

      try { Z.mic = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { Z.mic = null; }

      var AC = window.AudioContext || window.webkitAudioContext;
      Z.ctx = new AC();
      Z.dest = Z.ctx.createMediaStreamDestination();
      var stuSrc = Z.ctx.createMediaStreamSource(new MediaStream(stuTracks));
      Z.anStu = Z.ctx.createAnalyser(); Z.anStu.fftSize = 2048;
      Z.buf = new Uint8Array(Z.anStu.fftSize);
      stuSrc.connect(Z.anStu); stuSrc.connect(Z.dest);
      Z.anMic = Z.ctx.createAnalyser(); Z.anMic.fftSize = 2048;
      if (Z.mic) {
        var micSrc = Z.ctx.createMediaStreamSource(Z.mic);
        micSrc.connect(Z.anMic); micSrc.connect(Z.dest);
      } else {
        stuSrc.connect(Z.anMic);
      }

      var opt = null;
      ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].forEach(function (m) {
        if (!opt && window.MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) opt = { mimeType: m };
      });
      try { Z.rec = opt ? new MediaRecorder(Z.dest.stream, opt) : new MediaRecorder(Z.dest.stream); }
      catch (e) { cleanup(); bigBtn.disabled = false; msg.textContent = 'التسجيل مش مدعوم على المتصفح ده'; return; }

      Z.chunks = [];
      Z.rec.ondataavailable = function (e) { if (e.data && e.data.size) Z.chunks.push(e.data); };
      Z.rec.onstop = function () {
        var type = (Z.rec && Z.rec.mimeType) || 'audio/webm';
        Z.rec = null;
        cleanup();
        live.style.display = 'none';
        bigBtn.style.display = '';
        bigBtn.disabled = false;
        if (!Z.chunks.length) { msg.textContent = 'التسجيل طلع فاضي'; return; }
        if (Z.url) URL.revokeObjectURL(Z.url);
        Z.url = URL.createObjectURL(new Blob(Z.chunks, { type: type }));
        player.src = Z.url; dl.href = Z.url;
        result.style.display = '';
      };

      Z.rec.start(500);
      Z.t0 = Date.now();
      timeEl.textContent = '0:00';
      Z.tick = setInterval(function () { timeEl.textContent = fmt(Math.floor((Date.now() - Z.t0) / 1000)); }, 500);
      live.style.display = '';
      bigBtn.style.display = 'none';
      (function loop() {
        Z.raf = requestAnimationFrame(loop);
        micBar.style.width = Math.min(100, Math.round(level(Z.anMic) * 170)) + '%';
        stuBar.style.width = Math.min(100, Math.round(level(Z.anStu) * 170)) + '%';
      })();
    }

    bigBtn.onclick = start;
    stopBtn.onclick = finish;

    var box = el('div', { class: 'modal' },
      el('h3', { text: '🎧 تسجيل صوت الطالب مع الزوم' }),
      el('p', { class: 'note', text: 'بيسجّل صوتك انت وصوت الطالب في تسجيل واحد. المتصفح هيسألك مرة واحدة: اختار «الشاشة كاملة» وعلّم على «مشاركة الصوت».' }),
      bigBtn, live, result, msg,
      el('p', { class: 'note', text: 'التسجيل بيفضل جوه الصفحة دي بس — مش بيتحفظ ولا بيترفع.' }),
      el('div', { class: 'row' }, el('button', { class: 'btn alt', text: 'إغلاق · Close', onclick: close })));

    ov.append(box);
    document.body.append(ov);
    ov.addEventListener('pointerdown', function (e) { if (e.target === ov) close(); });
  }

  window.voiceRecZoomModal = zoomModal;
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('btnVoiceZoom');
    if (b) b.onclick = zoomModal;
  });
})();
