(() => {
  const C = window.COURSE;
  const KEY = 'learning-engineering-115';
  const MAX_EDITS = 2;
  const TEST = new URLSearchParams(location.search).has('test');
  const ARABIC = ['١', '٢', '٣'];

  const load = () => {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
  };
  const state = Object.assign({ watched: [false, false, false], passed: [false, false, false], name: '', edits: 0 }, load());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: progress lasts this visit */ } };

  const $ = (id) => document.getElementById(id);
  const unlocked = (i) => i === 0 || state.passed[i - 1];
  const allPassed = () => state.passed.every(Boolean);
  let current = null;

  function youtubeId(v) {
    if (!v) return '';
    const m = v.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
    return m ? m[1] : (/^[\w-]{11}$/.test(v) ? v : '');
  }

  function renderSteps() {
    const items = C.units.map((u, i) => {
      const done = state.passed[i], open = unlocked(i);
      return `<li><button class="step ${done ? 'done' : ''} ${current === i ? 'current' : ''}" data-i="${i}" ${open ? '' : 'disabled'}>
        <span class="num">${done ? '✓' : ARABIC[i]}</span>
        <span class="txt"><b>الدرس ${ARABIC[i]}: ${u.title}</b><small>${u.desc}</small></span>
        <span class="state">${done ? 'مكتمل' : open ? 'ابدئي' : 'مقفل'}</span></button></li>`;
    });
    const certOpen = allPassed();
    items.push(`<li><button class="step ${state.name ? 'done' : ''} ${current === 'cert' ? 'current' : ''}" data-i="cert" ${certOpen ? '' : 'disabled'}>
      <span class="num">${state.name ? '✓' : '★'}</span>
      <span class="txt"><b>شهادة الإتمام</b><small>تُفتح بعد اجتياز الدروس الثلاثة</small></span>
      <span class="state">${state.name ? 'صدرت' : certOpen ? 'متاحة' : 'مقفلة'}</span></button></li>`);
    $('steps').innerHTML = items.join('');
    $('steps').querySelectorAll('.step').forEach((b) => b.addEventListener('click', () => {
      const i = b.dataset.i;
      if (i === 'cert') openCert(); else openUnit(Number(i));
    }));
  }

  // ---------- units ----------
  let ytReady = null, player = null, pollTimer = null;
  function loadYouTube() {
    if (!ytReady) ytReady = new Promise((resolve) => {
      window.onYouTubeIframeAPIReady = resolve;
      const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
    });
    return ytReady;
  }

  function markWatched(i) {
    if (state.watched[i]) return;
    state.watched[i] = true; save();
    unlockQuiz(i);
  }

  function unlockQuiz(i) {
    $('quiz').classList.toggle('locked', !state.watched[i]);
    const hint = $('watchHint');
    hint.className = 'hint' + (state.watched[i] ? ' ok' : '');
    hint.textContent = state.watched[i] ? 'أحسنتِ! أجيبي عن الأسئلة لتنتقلي إلى الدرس التالي.' : 'شاهدي الدرس حتى نهايته، ثم تُفتح الأسئلة.';
  }

  async function openUnit(i) {
    if (!unlocked(i)) return;
    current = i; renderSteps();
    $('cert').hidden = true; $('unit').hidden = false;
    const u = C.units[i];
    $('unitTag').textContent = `الدرس ${ARABIC[i]} من ٣`;
    $('unitTitle').textContent = u.title;
    $('unitDesc').textContent = u.desc;
    clearInterval(pollTimer);
    if (player) { try { player.destroy(); } catch { /* already gone */ } player = null; }
    $('videoBox').innerHTML = '<div id="player"></div>';
    const id = youtubeId(u.youtube);
    if (!id) {
      $('videoBox').innerHTML = '<div class="soon">سيُضاف فيديو هذا الدرس قريباً</div>';
      if (TEST) markWatched(i);
    } else {
      await loadYouTube();
      player = new YT.Player('player', {
        videoId: id, playerVars: { rel: 0, modestbranding: 1, playsinline: 1, hl: 'ar' },
        events: { onStateChange: (e) => { if (e.data === YT.PlayerState.ENDED) markWatched(i); } },
      });
      // Counts as watched near the end too, in case the player never reports "ended".
      pollTimer = setInterval(() => {
        try { const d = player.getDuration(), t = player.getCurrentTime(); if (d > 0 && t / d > 0.9) markWatched(i); } catch { /* player not ready */ }
      }, 2000);
    }
    renderQuiz(i);
    unlockQuiz(i);
    $('unit').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function shuffled(n, seed) {
    const a = [...Array(n).keys()];
    let s = seed;
    for (let k = n - 1; k > 0; k--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor((s / 233280) * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
    return a;
  }

  function renderQuiz(i) {
    const u = C.units[i];
    const html = u.questions.map((q, qi) => {
      const order = shuffled(q.options.length, (i + 1) * 31 + qi * 7);
      return `<div class="q" data-q="${qi}"><h3>${qi + 1}. ${q.q}</h3>${order.map((oi) => `<label class="opt"><input type="radio" name="q${qi}" value="${oi}"><span>${q.options[oi]}</span></label>`).join('')}</div>`;
    }).join('');
    const passed = state.passed[i];
    $('quiz').innerHTML = `<h3 style="text-align:center;color:var(--deep);margin:0">أسئلة الدرس</h3>${html}
      <div class="center"><button class="btn" id="checkBtn" type="button">تحقّقي من إجاباتي</button></div>
      <p class="result" id="result"></p>
      <div class="center" id="nextBox" ${passed ? '' : 'hidden'}></div>`;
    $('checkBtn').addEventListener('click', () => grade(i));
    if (passed) showNext(i);
  }

  function grade(i) {
    const u = C.units[i];
    let right = 0, answered = 0;
    u.questions.forEach((q, qi) => {
      const box = $('quiz').querySelector(`[data-q="${qi}"]`);
      const pick = box.querySelector('input:checked');
      box.classList.remove('right', 'wrong');
      if (!pick) return;
      answered++;
      const ok = pick.value === '0';
      if (ok) right++;
      box.classList.add(ok ? 'right' : 'wrong');
    });
    const res = $('result');
    if (answered < u.questions.length) { res.className = 'result no'; res.textContent = 'أجيبي عن جميع الأسئلة أولاً.'; return; }
    if (right >= C.passMark) {
      state.passed[i] = true; save();
      res.className = 'result ok';
      res.textContent = `أحسنتِ! ${right} من ${u.questions.length}`;
      showNext(i); renderSteps();
    } else {
      res.className = 'result no';
      res.textContent = `${right} من ${u.questions.length}. تحتاجين ${C.passMark} إجابات صحيحة على الأقل، راجعي الأسئلة المظللة وحاولي مرة أخرى.`;
    }
  }

  function showNext(i) {
    const box = $('nextBox'); box.hidden = false;
    box.innerHTML = i < C.units.length - 1
      ? `<button class="btn lime" type="button" id="nextBtn">الدرس التالي ←</button>`
      : `<button class="btn lime" type="button" id="nextBtn">احصلي على شهادتكِ ←</button>`;
    $('nextBtn').addEventListener('click', () => (i < C.units.length - 1 ? openUnit(i + 1) : openCert()));
  }

  // ---------- certificate ----------
  function openCert() {
    if (!allPassed()) return;
    current = 'cert'; renderSteps();
    clearInterval(pollTimer);
    if (player) { try { player.destroy(); } catch { /* gone */ } player = null; }
    $('unit').hidden = true; $('cert').hidden = false;
    if (state.name) { showCert(); } else { $('nameForm').hidden = false; $('certWrap').hidden = true; $('editHint').textContent = `يمكنكِ تعديل الاسم بعد إصدار الشهادة مرتين فقط.`; }
    $('cert').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function editsLeft() { return Math.max(0, MAX_EDITS - state.edits); }

  async function showCert() {
    $('nameForm').hidden = true; $('certWrap').hidden = false;
    $('editBtn').disabled = editsLeft() === 0;
    $('editHint').textContent = editsLeft() ? `يمكنكِ تعديل الاسم ${editsLeft() === 2 ? 'مرتين' : 'مرة واحدة'} فقط.` : 'استُخدمت مرات التعديل المتاحة.';
    await drawCert(state.name);
  }

  $('nameForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('nameInput').value.trim().replace(/\s+/g, ' ');
    if (name.length < 3) { $('editHint').textContent = 'اكتبي اسمكِ الكامل.'; return; }
    if (state.name && name !== state.name) state.edits += 1;
    state.name = name; save();
    showCert(); renderSteps();
  });

  $('editBtn').addEventListener('click', () => {
    if (!editsLeft()) return;
    $('nameInput').value = state.name;
    $('nameForm').hidden = false; $('certWrap').hidden = true;
    $('nameBtn').textContent = 'حفظ الاسم';
    $('editHint').textContent = `تعديل ${editsLeft() === 2 ? 'أول' : 'أخير'}: بعد الحفظ يبقى لكِ ${editsLeft() - 1 === 1 ? 'تعديل واحد' : 'لا تعديلات'}.`;
    $('nameInput').focus();
  });

  $('downloadBtn').addEventListener('click', () => {
    $('certCanvas').toBlob((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'شهادة-هندسة-التعلم.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
  });

  async function drawCert(name) {
    await Promise.all(['900 120px Vazirmatn', '700 60px Vazirmatn', '500 44px Vazirmatn'].map((f) => document.fonts.load(f)));
    const cv = $('certCanvas'), x = cv.getContext('2d');
    const W = cv.width, H = cv.height, F = 'Vazirmatn, Tahoma, sans-serif';
    x.clearRect(0, 0, W, H);
    x.fillStyle = '#f6f2fb'; x.fillRect(0, 0, W, H);
    // soft corner shapes
    x.fillStyle = '#e3d6f6'; x.beginPath(); x.arc(0, H, 420, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#d3c0f1'; x.beginPath(); x.arc(W, 0, 360, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#eef6d4'; x.beginPath(); x.arc(W - 60, H - 40, 200, 0, Math.PI * 2); x.fill();
    // frame
    x.strokeStyle = '#3b1a86'; x.lineWidth = 14; x.strokeRect(60, 60, W - 120, H - 120);
    x.strokeStyle = '#a5c63b'; x.lineWidth = 4; x.strokeRect(92, 92, W - 184, H - 184);
    x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    const cx = W / 2;
    // school badge
    x.fillStyle = '#3b1a86'; roundRect(x, cx - 170, 150, 340, 74, 37); x.fill();
    x.fillStyle = '#fff'; x.font = `800 40px ${F}`; x.fillText('الثانوية ١١٥', cx, 201);
    x.fillStyle = '#3b1a86'; x.font = `900 120px ${F}`; x.fillText('شهادة إتمام', cx, 390);
    x.fillStyle = '#a5c63b'; roundRect(x, cx - 110, 420, 220, 10, 5); x.fill();
    x.fillStyle = '#6b5f86'; x.font = `500 46px ${F}`; x.fillText('تشهد الثانوية ١١٥ بأن المعلمة', cx, 530);
    // name, shrunk to fit
    let size = 118; x.font = `900 ${size}px ${F}`;
    while (x.measureText(name).width > W - 420 && size > 60) { size -= 4; x.font = `900 ${size}px ${F}`; }
    x.fillStyle = '#2a1f45'; x.fillText(name, cx, 690);
    x.strokeStyle = '#d6c6f1'; x.lineWidth = 3; x.beginPath(); x.moveTo(cx - 520, 730); x.lineTo(cx + 520, 730); x.stroke();
    x.fillStyle = '#6b5f86'; x.font = `500 46px ${F}`; x.fillText('أتمّت البرنامج التدريبي', cx, 820);
    x.fillStyle = '#5a34ad'; x.font = `800 64px ${F}`; x.fillText('«هندسة التعلّم: كيف نصمّم تعلّماً يبقى؟»', cx, 915);
    x.fillStyle = '#6b5f86'; x.font = `500 40px ${F}`; x.fillText('بدروسه الثلاثة واجتياز اختباراته', cx, 990);
    const date = new Intl.DateTimeFormat('ar-SA', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
    x.font = `500 36px ${F}`; x.fillText(`حُرّرت في ${date}`, cx, 1050);
    // signatures
    const sig = (sx, title, lines) => {
      x.fillStyle = '#6b5f86'; x.font = `700 36px ${F}`; x.fillText(title, sx, 1175);
      x.fillStyle = '#3b1a86'; x.font = `800 44px ${F}`;
      lines.forEach((l, k) => x.fillText(l, sx, 1238 + k * 56));
    };
    sig(W - 520, 'إشراف المعلمتين', ['نجاح السيف', 'صفية الغامدي']);
    sig(520, 'مديرة المدرسة', ['بدرية البوقان']);
    x.strokeStyle = '#d6c6f1'; x.lineWidth = 3;
    [[W - 520], [520]].forEach(([sx]) => { x.beginPath(); x.moveTo(sx - 190, 1130); x.lineTo(sx + 190, 1130); x.stroke(); });
    // seal
    x.fillStyle = '#3b1a86'; x.beginPath(); x.arc(cx, 1215, 88, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#a5c63b'; x.lineWidth = 6; x.beginPath(); x.arc(cx, 1215, 72, 0, Math.PI * 2); x.stroke();
    x.fillStyle = '#a5c63b'; x.font = `900 64px ${F}`; x.fillText('✦', cx, 1238);
  }

  function roundRect(x, X, Y, w, h, r) {
    x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r);
    x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath();
  }

  renderSteps();
})();
