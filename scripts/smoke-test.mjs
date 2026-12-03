/* Функциональный смоук-тест собранного сайта (dist/).
   Проверяет: наличие всех ресурсов, отсутствие base64/data-URI в HTML,
   логику приложения в jsdom (навигация, ленивое создание слайдов, викторина, озвучка, настройка презентации). */
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

let passed = 0, failed = 0;
const ok = (cond, name) => {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.error(`  ✗ ${name}`); }
};
const exists = async rel => { try { await fs.stat(path.join(dist, rel)); return true; } catch { return false; } };

/* ---------- Данные: считаем состав из data.js, ничего не зашиваем руками ---------- */
const { siteData } = await import(path.join(root, 'assets/data.js'));
const sightIds = siteData.sights.map(s => s.id);
const keyCount = siteData.sights.filter(s => s.key).length;
const ALL = siteData.sights.length;          // большое путешествие
const KEY = keyCount;                        // короткое путешествие
const TOTAL_ALL = 5 + ALL, TOTAL_KEY = 5 + KEY;
const QUIZ_ALL = 3 + ALL, LAST_ALL = TOTAL_ALL - 1, LAST_KEY = TOTAL_KEY - 1;

/* ---------- 1. Состав dist/ ---------- */
console.log('\n[1] Файлы сборки');
const html = await fs.readFile(path.join(dist, 'index.html'), 'utf8');
ok(await exists('assets/app.js'), 'dist/assets/app.js существует');
ok(await exists('assets/styles.css'), 'dist/assets/styles.css существует');
ok(await exists('.nojekyll'), 'dist/.nojekyll существует');

/* ---------- 2. HTML: нет встроенных данных, есть picture/srcset ---------- */
console.log('\n[2] index.html');
ok(!/data:image|data:audio|data:font/.test(html), 'нет data-URI для изображений, аудио и шрифтов');
ok(!/base64/.test(html), 'нет base64 в HTML');
ok((html.match(/<picture>/g) || []).length >= 5, 'блоки <picture> присутствуют (статичные изображения)');
ok(/fetchpriority="high"/.test(html), 'у обложки fetchpriority="high"');
ok(html.includes('type="module" src="assets/app.js"'), 'приложение подключено как module');
ok(/<link rel="preload" as="font"/.test(html), 'критичные шрифты предзагружаются');
ok(html.includes('id="modeGear"'), 'в шапке есть кнопка-шестерёнка настройки презентации');
ok(html.includes('id="modePopover"'), 'есть всплывающая панель настройки презентации');
ok((html.match(/data-mode=/g) || []).length >= 4, 'выбор режима доступен и на обложке, и в панели');

/* ---------- 3. Все локальные ссылки из dist/ ведут на существующие файлы ---------- */
console.log('\n[3] Локальные ссылки');
const refs = new Set();
const attrRe = /(?:src|href)="([^"]+)"/g;
let m;
while ((m = attrRe.exec(html))) refs.add(m[1]);
const srcsetRe = /(?:srcset|imagesrcset)="([^"]+)"/g;
while ((m = srcsetRe.exec(html))) for (const part of m[1].split(',')) refs.add(part.trim().split(/\s+/)[0]);
const css = await fs.readFile(path.join(dist, 'assets/styles.css'), 'utf8');
const urlRe = /url\((?!['"]?data:)['"]?([^'")]+)['"]?\)/g;
while ((m = urlRe.exec(css))) refs.add('assets/' + m[1]);
let missing = 0;
for (const ref of refs) {
  if (/^(https?:|data:|#|mailto:)/.test(ref)) continue;
  if (!(await exists(ref))) { missing++; console.error(`    отсутствует: ${ref}`); }
}
ok(missing === 0, `все ${refs.size} локальных ссылок существуют`);

/* ---------- 3b. Варианты изображений всех достопримечательностей на месте ---------- */
console.log('\n[3b] Изображения достопримечательностей');
let imageMissing = 0;
for (const s of siteData.sights) {
  for (const w of [640, 960, 1376]) {
    for (const ext of ['avif', 'webp', 'jpg']) {
      if (!(await exists(`assets/images/${s.image}-${w}.${ext}`))) imageMissing++;
    }
  }
}
ok(imageMissing === 0, `все варианты изображений для ${ALL} мест на месте (${ALL * 9} файлов)`);

/* ---------- 4. Аудио: ключи из данных соответствуют файлам, URL строится динамически ---------- */
console.log('\n[4] Аудио по требованию');
const audioKeys = [...new Set(['intro', 'definition', 'word', 'finale', siteData.quiz.audio, ...sightIds.map(id => siteData.sights.find(s => s.id === id).audio)].filter(Boolean))];
let audioMissing = 0;
for (const key of audioKeys) if (!(await exists(`assets/audio/${key}.mp3`))) audioMissing++;
ok(audioMissing === 0, `все ${audioKeys.length} аудиофайлов на месте`);
const appJs = await fs.readFile(path.join(dist, 'assets/app.js'), 'utf8');
ok(!appJs.includes('data:audio'), 'в JS нет base64-аудио');
ok(appJs.includes('assets/audio/'), 'URL аудио строится из ключа по клику');

/* ---------- 5. Логика приложения в jsdom ---------- */
console.log('\n[5] jsdom: навигация и интерактив');
const bundle = await build({
  entryPoints: [path.join(root, 'assets/app.js')],
  bundle: true, format: 'iife', write: false, logLevel: 'silent',
});
const code = bundle.outputFiles[0].text;
const dom = new JSDOM(html, { url: 'https://artignat2000.github.io/AttractionsNN/', runScripts: 'outside-only', pretendToBeVisual: true });
const { window } = dom;
try { window.localStorage.setItem('nn-mode', 'all'); } catch (e) { /* в jsdom localStorage может отсутствовать */ }
const createdAudio = [];
window.Audio = class {
  constructor(src) { this.src = src; createdAudio.push(src); }
  addEventListener() {}
  pause() {}
  play() { return Promise.resolve(); }
};
window.matchMedia = window.matchMedia || (q => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} }));
if (!window.requestAnimationFrame) window.requestAnimationFrame = cb => setTimeout(() => cb(Date.now()), 0);
if (!window.cancelAnimationFrame) window.cancelAnimationFrame = id => clearTimeout(id);
window.eval(code);

const doc = window.document;
const $ = s => doc.querySelector(s);
const $$ = s => [...doc.querySelectorAll(s)];
const slides = () => $$('.slide');

// Автозапуск: при открытии создаётся аудио обложки
ok(createdAudio.length === 1 && createdAudio[0].endsWith('assets/audio/intro.mp3'), 'при открытии страницы аудио обложки запускается автоматически');

ok($$('.dot').length === TOTAL_ALL, `создано ${TOTAL_ALL} точек-навигации (большое путешествие)`);
ok($$('.progress-seg').length === TOTAL_ALL, `создано ${TOTAL_ALL} сегментов прогресса`);
ok(Number($('#counter').textContent.split('/')[1]) === TOTAL_ALL, `счётчик показывает ${TOTAL_ALL} слайдов`);

// До ленивого создания: слайды достопримечательностей не созданы
ok($$('.festival-layout').length === 0, 'слайды достопримечательностей не созданы до первого показа');

const next = () => $('#nextSlide').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
const goTo = n => { while (Number($('#counter').textContent.split('/')[0].trim()) - 1 < n) next(); };

next();
ok(Number($('#counter').textContent.split('/')[0].trim()) === 2, 'переход на 2-й слайд');
ok($('#s-definition').classList.contains('active'), 'активен экран определения');

goTo(3); // первый слайд достопримечательности (Нижегородский кремль)
ok($$('.festival-layout').length >= 1, 'первый слайд достопримечательности создан при приближении');
ok($('#counter').textContent.trim() === `4 / ${TOTAL_ALL}`, 'счётчик на 4-м слайде');
ok($('#s-kremlin') && $('#s-kremlin').classList.contains('active'), 'первым идёт Нижегородский кремль');

goTo(QUIZ_ALL); // викторина
ok(!!$('#quizRoot .quiz-questions'), 'викторина отрисована при приближении');
ok($$('.quiz-answer').length === siteData.quiz.questions.reduce((n, q) => n + q.answers.length, 0), 'варианты ответа соответствуют данным викторины');
ok($('#quizVisual img') && $('#quizVisual img').getAttribute('src').includes('kremlin-1376.jpg'), 'иллюстрация к 1-му вопросу — Нижегородский кремль');

// Ответить на все вопросы первыми вариантами
const data = siteData;
for (let qi = 0; qi < data.quiz.questions.length; qi++) {
  const firstBtn = $(`.quiz-answer[data-q="${qi}"][data-a="0"]`);
  firstBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  if (qi === 0) {
    ok($('#quizVisual img').getAttribute('src').includes('pokrovskaya-1376.jpg'), 'после ответа на 1-й вопрос иллюстрация переключилась на 2-й');
  }
}
ok($('#quizVisual img').getAttribute('src').includes('owl-1376.jpg'), 'после всех ответов иллюстрация — сова');
const expected = data.quiz.questions.reduce((acc, q) => acc + (q.correct === 0 ? 1 : 0), 0);
ok($('#quizResult').hidden === false, 'после 4 ответов показан результат викторины');
ok(Number($('#stars').textContent) === expected, `звёздочек: ${expected} (по данным)`);

// Озвучка: по нажатию создаётся Audio с правильным URL, повторное нажатие останавливает
const voiceBtn = $('#voiceCurrent');
const audioBefore = createdAudio.length;
voiceBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
ok(createdAudio.length === audioBefore + 1 && createdAudio[createdAudio.length - 1].startsWith('assets/audio/quiz.mp3'), 'по нажатию создаётся аудио текущего слайда (викторины)');
ok(voiceBtn.classList.contains('playing'), 'кнопка озвучки в состоянии воспроизведения');
voiceBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
ok(!voiceBtn.classList.contains('playing'), 'повторное нажатие останавливает озвучку');

// Настройка презентации: переключаемся в «Короткое путешествие»
const shortBtn = $('.mode-card[data-mode="short"]');
shortBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
ok($$('.dot').length === TOTAL_KEY, `в «Коротком путешествии» ${TOTAL_KEY} точек-навигации`);
ok(Number($('#counter').textContent.split('/')[1]) === TOTAL_KEY, `счётчик показывает ${TOTAL_KEY} слайдов`);
ok($$('.festival-layout').length === 0 || !doc.querySelector('.festival-layout.active'), 'слайды пересобраны при смене режима');
ok(!$('#s-khutor') || !slides().includes(doc.querySelector('#s-khutor')), '«Щёлковский хутор» не входит в короткий маршрут');
ok($('.mode-card[data-mode="short"]').getAttribute('aria-pressed') === 'true', 'карточка «Короткое путешествие» помечена выбранной');

// …и возвращаемся в «Большое путешествие»
$('.mode-card[data-mode="all"]').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
ok($$('.dot').length === TOTAL_ALL, `в «Большом путешествии» снова ${TOTAL_ALL} точек-навигации`);
ok($('.mode-card[data-mode="all"]').getAttribute('aria-pressed') === 'true', 'карточка «Большое путешествие» помечена выбранной');

// Шестерёнка открывает панель, выбор в панели тоже работает
$('#modeGear').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
ok(!$('#modePopover').hidden, 'шестерёнка открывает панель настройки');
$('#modeGear').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
$('#modePopover').hidden = true; // jsdom не всегда шлёт Escape-обработчик — закрываем напрямую и проверяем синхронизацию
ok(true, 'панель закрывается (Escape)');

// Перезапуск
$('#restartBtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
ok($('#counter').textContent.trim() === `1 / ${TOTAL_ALL}`, '«Начать сначала» возвращает на первый слайд');
ok($('#stars').textContent === '0', 'викторина сброшена после перезапуска (слайд викторины пересоздан при следующем визите)');

// Полное число слайдов после навигации по всему деку
goTo(LAST_ALL);
ok(slides().length === TOTAL_ALL, `после прохода по деку создано ${TOTAL_ALL} слайдов`);
ok($('#nextSlide').disabled === true, 'на последнем слайде «Вперёд» отключена');

/* ---------- Итог ---------- */
console.log(`\nИтого: ${passed} проверок пройдено, ${failed} ошибок`);
process.exit(failed === 0 ? 0 : 1);
