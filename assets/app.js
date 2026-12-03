/* Приложение презентации «Нижний Новгород — путешествие для детей».
   Разметка отрисовывает данные из assets/data.js; изображения и аудио —
   отдельные оптимизированные файлы, которые загружаются по необходимости.
   Маршрут достопримечательностей строится по режиму показа:
   «Короткое путешествие» (главные места) или «Большое путешествие» (всё). */
import { siteData as D } from './data.js';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const escape = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const IMAGE_WIDTHS = [640, 960, 1376];
const SIZES_FULL = '(max-width: 1440px) 90vw, 1296px';
const SIZES_OWL = '(max-width: 900px) calc(100vw - 40px), 470px';
const srcset = (key, ext) => IMAGE_WIDTHS.map(w => `assets/images/${key}-${w}.${ext} ${w}w`).join(', ');
const picture = (key, alt, sizes, { priority = false } = {}) =>
  `<picture><source type="image/avif" srcset="${srcset(key, 'avif')}" sizes="${sizes}">`
  + `<source type="image/webp" srcset="${srcset(key, 'webp')}" sizes="${sizes}">`
  + `<img src="assets/images/${key}-1376.jpg" srcset="${srcset(key, 'jpg')}" sizes="${sizes}" alt="${escape(alt)}" width="1376" height="768"${priority ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"></picture>`;

/* ---------- Режим показа: «short» (Короткое) / «all» (Большое путешествие) ---------- */

const STORAGE_KEY = 'nn-mode';
function loadMode() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'short' || saved === 'all') return saved;
  } catch (e) { /* localStorage недоступен — работаем в памяти */ }
  return D.defaultMode === 'short' ? 'short' : 'all';
}
let mode = loadMode();
const visibleSights = () => (mode === 'all' ? D.sights : D.sights.filter(s => s.key));

/* ---------- Статические блоки контента ---------- */

function renderDefinition() {
  const detail = D.definitionDetail.replace('{count}', D.countWords[mode] || D.countWords.all);
  $('#defRoot').innerHTML = `<div class="def-header"><div><p class="eyebrow">${D.definitionEyebrow}</p><h2>${D.definitionTitle}</h2></div><p class="def-origin">${D.definitionOrigin}</p></div><div class="def-card"><p class="def-lead">${D.definition}</p><p class="def-detail">${detail}</p></div><div class="def-signs">${D.signs.map((s, i) => `<article class="def-sign"><div class="def-sign-head"><span class="def-sign-icon" style="--sign-bg:${s.colorSoft};--sign-fg:${s.color}">${['⌛', '✦', '?', '♡'][i]}</span><h3>${s.title}</h3></div><p>${s.text}</p></article>`).join('')}</div>`;
}

/* ---------- Динамическая сборка деки ---------- */

const deck = $('#deck');
const quizSection = $('#s-quiz');
let slidesMeta = [];
let slidesCount = 0;

function staticSlides() {
  return [
    { title: $('#s-poster').dataset.title, el: $('#s-poster') },
    { title: $('#s-definition').dataset.title, el: $('#s-definition') },
    { title: $('#s-word').dataset.title, el: $('#s-word') },
  ];
}

function buildDeck() {
  // Удаляем ранее созданные слайды достопримечательностей (викторина и финал — статичные).
  for (const m of slidesMeta) {
    if (m.sight && m.el) m.el.remove();
  }
  slidesMeta = [
    ...staticSlides(),
    ...visibleSights().map(sight => ({ title: sight.name, sight })),
    { title: quizSection.dataset.title, el: quizSection, isQuiz: true },
    { title: $('#s-recap').dataset.title, el: $('#s-recap') },
  ];
  slidesCount = slidesMeta.length;
}

function createSightSection(meta, index) {
  const s = meta.sight;
  const section = document.createElement('section');
  section.className = 'slide';
  section.id = 's-' + s.id;
  section.dataset.title = s.name;
  section.dataset.zone = s.zone || '';
  section.setAttribute('aria-hidden', 'true');
  if (s.audio) section.dataset.audio = s.audio;
  const kicker = s.zone ? `${s.zone} · ${s.kind}` : `Нижний Новгород · ${s.kind}`;
  section.innerHTML = `<div class="festival-layout" style="--fest:${s.color};--fest-soft:${s.colorSoft}"><div class="fest-copy"><div class="fest-heading"><p class="fest-country">${escape(kicker)}</p><h2 class="fest-name">${escape(s.name)}</h2></div><p class="fest-hook">${escape(s.hook)}</p></div><figure class="fest-visual">${picture(s.image, s.alt, SIZES_FULL)}<figcaption class="fest-stamp"><span class="fest-stamp-label">Исследуем город</span>${escape(s.stamp)}</figcaption></figure><div class="fest-wow"><span class="fest-wow-tag">ВАУ!</span><p class="fest-wow-text">${escape(s.wow)}</p></div></div>`;
  let ref = quizSection;
  for (let j = index + 1; j < slidesMeta.length; j++) {
    if (slidesMeta[j].el) { ref = slidesMeta[j].el; break; }
  }
  ref.before(section);
  meta.el = section;
}

let quizRendered = false;
function ensureSlide(i) {
  if (i < 0 || i >= slidesCount) return;
  const meta = slidesMeta[i];
  if (!meta.el) createSightSection(meta, i);
  if (meta.isQuiz && !quizRendered) renderQuiz();
}

/* ---------- Викторина ---------- */

let answered = 0, score = 0;
let quizAnswered = [];
const quizVisualHTML = i => {
  if (i === -1) return `${picture('owl', 'Сказочная сова поздравляет: все вопросы отвечены!', SIZES_OWL)}<figcaption class="quiz-visual-caption">Все вопросы отвечены!</figcaption>`;
  const q = D.quiz.questions[i];
  const key = q.image || 'owl';
  const caption = q.imageCaption || 'Нижний Новгород';
  return `${picture(key, caption, SIZES_OWL)}<figcaption class="quiz-visual-caption">${escape(caption)}</figcaption>`;
};
function updateQuizVisual() {
  const fig = $('#quizVisual');
  if (!fig) return;
  const next = D.quiz.questions.findIndex((_, i) => !quizAnswered[i]);
  fig.innerHTML = quizVisualHTML(next);
}
function renderQuiz() {
  answered = score = 0;
  quizAnswered = D.quiz.questions.map(() => false);
  quizRendered = true;
  $('#quizRoot').innerHTML = `<div class="quiz-header"><div><p class="eyebrow">${D.quiz.eyebrow}</p><h2>Викторина</h2></div><div class="quiz-stars">Звёздочки <span class="quiz-stars-value" id="stars">0</span> / 4</div></div><div class="quiz-body"><figure class="quiz-visual" id="quizVisual">${quizVisualHTML(0)}</figure><div class="quiz-questions">${D.quiz.questions.map((q, i) => `<article class="quiz-question"><p class="quiz-question-text">${i + 1}. ${q.text}</p><div class="quiz-answers">${q.answers.map((a, j) => `<button class="quiz-answer" type="button" data-q="${i}" data-a="${j}">${a}</button>`).join('')}</div><p class="quiz-feedback" aria-live="polite"></p></article>`).join('')}<div class="quiz-result" id="quizResult" hidden><p class="quiz-result-text"></p><button class="quiz-replay" type="button">Попробовать снова ↺</button></div></div></div>`;
  scheduleFit();
}

/* ---------- Навигация ---------- */

const dotsNav = $('#dots');
const progressNav = $('#progress');

function buildNav() {
  dotsNav.textContent = '';
  progressNav.textContent = '';
  slidesMeta.forEach((meta, i) => {
    for (const target of ['dots', 'progress']) {
      const b = document.createElement('button');
      b.className = target === 'dots' ? 'dot' : 'progress-seg';
      b.type = 'button';
      b.setAttribute('aria-label', meta.title);
      b.dataset.title = meta.title;
      b.innerHTML = target === 'progress' ? '<i></i>' : '';
      b.addEventListener('click', () => go(i));
      $('#' + target).append(b);
    }
  });
}

let current = 0, audio = null, playing = null;

const voiceCurrent = $('#voiceCurrent');
function currentAudioKey() {
  const active = $('.slide.active');
  return active ? (active.dataset.audio || '') : '';
}
function syncVoiceButton() {
  const key = currentAudioKey();
  voiceCurrent.hidden = !key;
  if (!key) return;
  const isPlaying = !!audio && playing === voiceCurrent;
  voiceCurrent.classList.toggle('playing', isPlaying);
  voiceCurrent.innerHTML = isPlaying ? '<span aria-hidden="true">⏸</span><span class="voice-current-text">Остановить</span>' : '<span aria-hidden="true">🔊</span><span class="voice-current-text">Слушать</span>';
  voiceCurrent.setAttribute('aria-pressed', String(isPlaying));
}
function stopAudio() {
  if (audio) audio.pause();
  audio = playing = null;
  syncVoiceButton();
}

function go(n) {
  if (n < 0 || n >= slidesCount) return;
  stopAudio();
  for (let i = n - 1; i <= n + 1; i++) ensureSlide(i);
  current = n;
  slidesMeta.forEach((meta, i) => {
    if (!meta.el) return;
    meta.el.classList.toggle('active', i === current);
    meta.el.setAttribute('aria-hidden', String(i !== current));
  });
  [...dotsNav.children].forEach((b, i) => {
    b.classList.toggle('active', i === current);
    b.setAttribute('aria-current', i === current ? 'step' : 'false');
  });
  [...progressNav.children].forEach((b, i) => {
    b.classList.toggle('done', i < current);
    b.classList.toggle('now', i === current);
  });
  $('#counter').textContent = `${current + 1} / ${slidesCount}`;
  $('#previousSlide').disabled = current === 0;
  $('#nextSlide').disabled = current === slidesCount - 1;
  deck.scrollTop = 0;
  $('#pauseCloud').hidden = true;
  if (current === slidesCount - 1) confetti();
  syncVoiceButton();
  scheduleFit();
}

$('#previousSlide').addEventListener('click', () => go(current - 1));
$('#nextSlide').addEventListener('click', () => go(current + 1));
$('#restartBtn').addEventListener('click', () => { renderQuiz(); go(0); });
$('#fullscreenBtn').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.().catch(() => {});
});
$('#pauseSkip').addEventListener('click', () => { $('#pauseCloud').hidden = true; });

/* ---------- Настройка презентации: шестерёнка и выбор на обложке ---------- */

const gearBtn = $('#modeGear');
const popover = $('#modePopover');
const modeButtons = () => $$('.mode-option, .mode-card');

function syncModeUI() {
  for (const b of modeButtons()) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  $('#modeGearLabel').textContent = D.modes[mode].label;
  gearBtn.setAttribute('aria-expanded', String(!popover.hidden));
}

function closePopover() {
  popover.hidden = true;
  syncModeUI();
}

function setMode(next) {
  if (next !== 'short' && next !== 'all') return;
  if (next === mode) { closePopover(); return; }
  // Запоминаем место остановки: в новом режиме открываем ту же достопримечательность (если она там есть).
  const currentMeta = slidesMeta[current];
  const currentSight = currentMeta && currentMeta.sight ? currentMeta.sight.id : null;
  const currentStatic = currentMeta && currentMeta.el ? currentMeta.el.id : null;
  mode = next;
  try { localStorage.setItem(STORAGE_KEY, mode); } catch (e) { /* приватный режим — без сохранения */ }
  stopAudio();
  buildDeck();
  buildNav();
  renderDefinition();
  let target = 0;
  if (currentSight) {
    const idx = slidesMeta.findIndex(m => m.sight && m.sight.id === currentSight);
    if (idx >= 0) target = idx;
  } else if (currentStatic) {
    const idx = slidesMeta.findIndex(m => m.el && m.el.id === currentStatic);
    if (idx >= 0) target = idx;
  }
  go(target);
  closePopover();
  syncModeUI();
}

for (const b of modeButtons()) b.addEventListener('click', () => setMode(b.dataset.mode));

gearBtn.addEventListener('click', e => {
  e.stopPropagation();
  popover.hidden = !popover.hidden;
  syncModeUI();
});
document.addEventListener('click', e => {
  if (!popover.hidden && !e.target.closest('#modePopover') && !e.target.closest('#modeGear')) closePopover();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !popover.hidden) closePopover();
});

/* ---------- Делегированные клики: озвучка, ответы викторины ---------- */

const AUDIO_KEY = /^[a-z0-9-]+$/;
function startAudio(key) {
  // Аудио создаётся только по нажатию пользователя (или при автозапуске обложки) и сразу загружается.
  stopAudio();
  voiceCurrent.classList.remove('attn');
  audio = new Audio(`assets/audio/${key}.mp3`);
  playing = voiceCurrent;
  syncVoiceButton();
  audio.addEventListener('ended', stopAudio, { once: true });
  audio.addEventListener('error', stopAudio, { once: true });
  const playResult = audio.play();
  if (playResult && typeof playResult.catch === 'function') {
    playResult.catch(() => { stopAudio(); voiceCurrent.classList.add('attn'); });
  }
}
voiceCurrent.addEventListener('click', () => {
  if (playing === voiceCurrent) { stopAudio(); return; }
  const key = currentAudioKey();
  if (!AUDIO_KEY.test(key)) return;
  startAudio(key);
});
document.addEventListener('click', e => {
  const a = e.target.closest('.quiz-answer');
  if (a && !a.disabled) {
    const q = D.quiz.questions[+a.dataset.q];
    const box = a.closest('.quiz-question');
    const correct = +a.dataset.a === q.correct;
    box.querySelectorAll('button').forEach((btn, i) => {
      btn.disabled = true;
      if (i === q.correct) btn.classList.add('correct');
    });
    if (!correct) a.classList.add('wrong'); else score++;
    answered++;
    quizAnswered[+a.dataset.q] = true;
    updateQuizVisual();
    const f = box.querySelector('.quiz-feedback');
    f.textContent = correct ? 'Верно! +1 звёздочка' : 'Правильный ответ: ' + q.answers[q.correct];
    f.classList.add(correct ? 'good' : 'bad');
    $('#stars').textContent = score;
    if (answered === D.quiz.questions.length) {
      $('#quizResult').hidden = false;
      $('#quizResult p').textContent = D.quiz.results[score];
      if (score === D.quiz.questions.length) confetti();
      scheduleFit();
    }
    return;
  }
  if (e.target.closest('.quiz-replay')) { stopAudio(); renderQuiz(); }
});

document.addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); go(current + 1); }
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(current - 1); }
  if (e.key === 'Home') go(0);
  if (e.key === 'End') go(slidesCount - 1);
  if (e.key.toLowerCase() === 'f') $('#fullscreenBtn').click();
});

let touchX = 0, touchY = 0;
deck.addEventListener('touchstart', e => { touchX = e.changedTouches[0].clientX; touchY = e.changedTouches[0].clientY; }, { passive: true });
deck.addEventListener('touchend', e => {
  const dx = e.changedTouches[0].clientX - touchX, dy = e.changedTouches[0].clientY - touchY;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) go(current + (dx < 0 ? 1 : -1));
}, { passive: true });

/* ---------- Конфетти в финале ---------- */

function confetti() {
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas');
  c.className = 'confetti-canvas';
  document.body.append(c);
  c.width = innerWidth;
  c.height = innerHeight;
  const ctx = c.getContext('2d');
  if (!ctx) { c.remove(); return; }
  const p = Array.from({ length: 90 }, () => ({ x: Math.random() * c.width, y: -Math.random() * c.height, v: 2 + Math.random() * 4, color: ['#aa7a31', '#567ca0', '#22b573', '#f1453d'][Math.random() * 4 | 0] }));
  let t = 0;
  function frame() {
    ctx.clearRect(0, 0, c.width, c.height);
    p.forEach(o => { o.y += o.v; o.x += Math.sin(t / 30); ctx.fillStyle = o.color; ctx.fillRect(o.x, o.y, 6, 10); });
    if (t++ < 220) requestAnimationFrame(frame); else c.remove();
  }
  frame();
}

/* ---------- Подгонка заголовков: rAF + явные события вместо MutationObserver ---------- */

// Уменьшаем только слишком крупные заголовки: самое длинное слово должно помещаться целиком.
function fitHeadings() {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  document.querySelectorAll('.slide.active h1, .slide.active h2, .slide.active h3').forEach(h => {
    h.style.removeProperty('font-size');
    const st = getComputedStyle(h);
    const parent = h.parentElement;
    const available = parent.clientWidth - parseFloat(getComputedStyle(parent).paddingLeft || 0) - parseFloat(getComputedStyle(parent).paddingRight || 0) - 12;
    if (available <= 0) return;
    const original = parseFloat(st.fontSize);
    ctx.font = `${st.fontWeight} ${original}px ${st.fontFamily}`;
    const spacing = parseFloat(st.letterSpacing) || 0;
    const longest = Math.max(...h.textContent.split(/\s+/).filter(Boolean).map(w => ctx.measureText(w).width + spacing * (w.length - 1)));
    if (longest > available) h.style.fontSize = `${Math.floor(original * available / longest)}px`;
  });
}

let fitFrame = 0;
function scheduleFit() {
  cancelAnimationFrame(fitFrame);
  fitFrame = requestAnimationFrame(fitHeadings);
}

window.addEventListener('resize', scheduleFit);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleFit);

/* ---------- Старт ---------- */

renderDefinition();
buildDeck();
buildNav();
syncModeUI();
go(0);
// Автозапуск озвучки обложки при открытии: браузер может отклонить без жеста пользователя — тогда просто оставляем кнопку «Слушать» заметной.
try {
  const autoKey = currentAudioKey();
  if (AUDIO_KEY.test(autoKey) && !audio) startAudio(autoKey);
} catch (e) { /* автозапуск недоступен — ждём жест пользователя */ }
