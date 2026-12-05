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
    await Promise.all(['700 150px "Aref Ruqaa"', '700 120px Amiri', '800 60px Vazirmatn', '500 44px Vazirmatn'].map((f) => document.fonts.load(f)));
    const cv = $('certCanvas'), x = cv.getContext('2d');
    const W = cv.width, H = cv.height, cx = W / 2;
    const V = 'Vazirmatn, Tahoma, sans-serif', R = '"Aref Ruqaa", Amiri, serif', A = 'Amiri, serif';
    const DEEP = '#3b1a86', GOLD = '#b48b3c', INK = '#2a1f45', MUTED = '#6b5f86';
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
    // paper with a faint guilloche
    x.fillStyle = '#fffdf8'; x.fillRect(0, 0, W, H);
    x.save(); x.globalAlpha = 0.06; x.strokeStyle = DEEP; x.lineWidth = 2;
    for (let r = 120; r < 1300; r += 34) { x.beginPath(); x.ellipse(cx, H / 2, r * 1.45, r, 0, 0, Math.PI * 2); x.stroke(); }
    x.restore();
    // frame: deep band, gold line, thin inner line
    x.fillStyle = DEEP; x.fillRect(40, 40, W - 80, 26); x.fillRect(40, H - 66, W - 80, 26); x.fillRect(40, 40, 26, H - 80); x.fillRect(W - 66, 40, 26, H - 80);
    x.strokeStyle = GOLD; x.lineWidth = 5; x.strokeRect(86, 86, W - 172, H - 172);
    x.strokeStyle = DEEP; x.lineWidth = 1.5; x.strokeRect(100, 100, W - 200, H - 200);
    // corner ornaments
    const corner = (px, py, sx, sy) => {
      x.save(); x.translate(px, py); x.scale(sx, sy);
      x.strokeStyle = GOLD; x.lineWidth = 4;
      x.beginPath(); x.moveTo(0, 150); x.quadraticCurveTo(0, 0, 150, 0); x.stroke();
      x.beginPath(); x.moveTo(0, 100); x.quadraticCurveTo(10, 10, 100, 0); x.stroke();
      x.fillStyle = DEEP; x.beginPath(); x.moveTo(34, 10); x.lineTo(58, 34); x.lineTo(34, 58); x.lineTo(10, 34); x.closePath(); x.fill();
      x.restore();
    };
    corner(112, 112, 1, 1); corner(W - 112, 112, -1, 1); corner(112, H - 112, 1, -1); corner(W - 112, H - 112, -1, -1);
    x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    // school line with gold rules
    const rule = (y, half, gap) => { x.strokeStyle = GOLD; x.lineWidth = 3; x.beginPath(); x.moveTo(cx - gap - half, y); x.lineTo(cx - gap, y); x.moveTo(cx + gap, y); x.lineTo(cx + gap + half, y); x.stroke(); };
    x.fillStyle = DEEP; x.font = `800 42px ${V}`; x.fillText('الثانوية ١١٥', cx, 205); rule(192, 150, 160);
    // title
    x.fillStyle = DEEP; x.font = `700 150px ${R}`; x.fillText('شهادة إتمام', cx, 375);
    x.fillStyle = GOLD; x.font = `700 40px ${V}`; x.fillText('برنامج تدريبي', cx, 445); rule(432, 160, 150);
    // body
    x.fillStyle = MUTED; x.font = `500 44px ${V}`; x.fillText('تشهد إدارة الثانوية ١١٥ بأن المعلمة', cx, 545);
    let size = 124; x.font = `700 ${size}px ${A}`;
    while (x.measureText(name).width > W - 560 && size > 64) { size -= 4; x.font = `700 ${size}px ${A}`; }
    x.fillStyle = INK; x.fillText(name, cx, 690);
    const nw = Math.min(x.measureText(name).width / 2 + 90, 700);
    x.strokeStyle = GOLD; x.lineWidth = 3; x.beginPath(); x.moveTo(cx - nw, 735); x.lineTo(cx + nw, 735); x.stroke();
    x.fillStyle = GOLD; x.beginPath(); x.moveTo(cx, 722); x.lineTo(cx + 13, 735); x.lineTo(cx, 748); x.lineTo(cx - 13, 735); x.closePath(); x.fill();
    x.fillStyle = MUTED; x.font = `500 44px ${V}`; x.fillText('قد أتمّت بنجاح البرنامج التدريبي', cx, 825);
    x.fillStyle = DEEP; x.font = `800 62px ${V}`; x.fillText('«هندسة التعلّم: كيف نصمّم تعلّماً يبقى؟»', cx, 915);
    // hours
    x.font = `700 40px ${V}`;
    const hours = 'بواقع ساعتين تدريبيتين (٢)';
    const hw = x.measureText(hours).width + 80;
    x.fillStyle = '#f1eaf9'; roundRect(x, cx - hw / 2, 950, hw, 70, 35); x.fill();
    x.strokeStyle = '#d6c6f1'; x.lineWidth = 2; roundRect(x, cx - hw / 2, 950, hw, 70, 35); x.stroke();
    x.fillStyle = DEEP; x.fillText(hours, cx, 998);
    // signatures
    const sig = (sx, role, who) => {
      x.strokeStyle = '#bfb2d6'; x.lineWidth = 2; x.beginPath(); x.moveTo(sx - 210, 1105); x.lineTo(sx + 210, 1105); x.stroke();
      x.fillStyle = MUTED; x.font = `600 32px ${V}`; x.fillText(role, sx, 1152);
      x.fillStyle = DEEP; x.font = `800 42px ${V}`; x.fillText(who, sx, 1204);
    };
    sig(W - 420, 'المعلمة المشرفة', 'نجاح السيف');
    sig(cx, 'المعلمة المشرفة', 'صفية الغامدي');
    sig(420, 'مديرة المدرسة', 'بدرية البوقان');
    // seal
    const seal = (sx, sy) => {
      x.save(); x.translate(sx, sy);
      x.fillStyle = DEEP; x.beginPath(); x.arc(0, 0, 112, 0, Math.PI * 2); x.fill();
      x.strokeStyle = GOLD; x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 98, 0, Math.PI * 2); x.stroke();
      x.fillStyle = '#d9c38c'; x.font = `700 36px ${V}`; x.fillText('✦', 0, -30);
      x.fillStyle = '#fff'; x.font = `800 30px ${V}`; x.fillText('الثانوية', 0, 14);
      x.fillText('١١٥', 0, 52);
      x.restore();
    };
    seal(300, 650);
    // date and number
    const date = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
    let h = 0; for (const ch of name + date) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const no = 'LE115-' + h.toString(36).toUpperCase().padStart(6, '0').slice(-6);
    x.fillStyle = MUTED; x.font = `500 30px ${V}`;
    x.textAlign = 'right'; x.fillText(`تاريخ الإصدار: ${date}`, W - 190, 1272);
    x.textAlign = 'left'; x.fillText(`رقم الشهادة: ⁦${no}⁩`, 190, 1272);
    x.textAlign = 'center';
  }

  function roundRect(x, X, Y, w, h, r) {
    x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r);
    x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath();
  }

  renderSteps();
})();
