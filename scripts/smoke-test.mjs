/* Функциональный смоук-тест собранного сайта (dist/).
   Проверяет: наличие всех ресурсов, отсутствие base64/data-URI в HTML,
   логику приложения в jsdom (навигация, ленивое создание слайдов, викторина, озвучка). */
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
const stripQuery = url => url.split('?')[0];
const exists = async rel => { try { await fs.stat(path.join(dist, stripQuery(rel))); return true; } catch { return false; } };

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
ok(/type="module" src="assets\/app\.js\?v=[^"]+"/.test(html), 'приложение подключено как module с fingerprint');
ok(/<link rel="preload" as="font"/.test(html), 'критичные шрифты предзагружаются');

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

/* ---------- 4. Аудио: ключи из данных соответствуют файлам, URL строится динамически ---------- */
console.log('\n[4] Аудио по требованию');
const { siteData } = await import(path.join(root, 'assets/data.js'));
const audioKeys = [...new Set([...siteData.sights.map(s => s.audio), siteData.quiz.audio, 'intro', 'finale'].filter(Boolean))];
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

ok($$('.dot').length === 17, 'создано 17 точек-навигации');
ok($$('.progress-seg').length === 17, 'создано 17 сегментов прогресса');
ok(Number($('#counter').textContent.split('/')[1]) === 17, 'счётчик показывает 17 слайдов');

// До ленивого создания: 12 слайдов достопримечательностей ещё не созданы
ok($$('.festival-layout').length === 0, 'слайды достопримечательностей не созданы до первого показа');

const next = () => $('#nextSlide').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
const goTo = n => { while (Number($('#counter').textContent.split('/')[0].trim()) - 1 < n) next(); };

next();
ok(Number($('#counter').textContent.split('/')[0].trim()) === 2, 'переход на 2-й слайд');
ok($('#s-definition').classList.contains('active'), 'активен экран определения');

goTo(4); // первый слайд достопримечательности (Гребной канал)
ok($$('.festival-layout').length >= 1, 'первый слайд достопримечательности создан при приближении');
ok($('#counter').textContent.trim() === '5 / 17', 'счётчик на 5-м слайде');

goTo(15); // викторина
ok(!!$('#quizRoot .quiz-questions'), 'викторина отрисована при приближении');
ok($$('.quiz-answer').length === siteData.quiz.questions.reduce((n, q) => n + q.answers.length, 0), 'варианты ответа соответствуют данным викторины');

// Ответить на все вопросы первыми вариантами
const data = siteData;
for (let qi = 0; qi < data.quiz.questions.length; qi++) {
  const firstBtn = $(`.quiz-answer[data-q="${qi}"][data-a="0"]`);
  firstBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
}
const expected = data.quiz.questions.reduce((acc, q) => acc + (q.correct === 0 ? 1 : 0), 0);
ok($('#quizResult').hidden === false, 'после 4 ответов показан результат викторины');
ok(Number($('#stars').textContent) === expected, `звёздочек: ${expected} (по данным)`);

// Озвучка: по нажатию создаётся Audio с правильным URL, повторное нажатие останавливает
const voiceBtn = $('.quiz-header .voice-btn');
voiceBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
ok(createdAudio.length === 1 && createdAudio[0].startsWith('assets/audio/quiz.mp3'), 'озвучка грузится только после нажатия');
ok(voiceBtn.classList.contains('playing'), 'кнопка озвучки в состоянии воспроизведения');
voiceBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
ok(!voiceBtn.classList.contains('playing'), 'повторное нажатие останавливает озвучку');

// Перезапуск
$('#restartBtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
ok($('#counter').textContent.trim() === '1 / 17', '«Начать сначала» возвращает на первый слайд');
ok($('#stars').textContent === '0', 'викторина сброшена после перезапуска (слайд викторины пересоздан при следующем визите)');

// Полное число слайдов после навигации по всему деку
goTo(16);
ok(slides().length === 17, 'после прохода по деку создано 17 слайдов');
ok($('#nextSlide').disabled === true, 'на последнем слайде «Вперёд» отключена');

/* ---------- Итог ---------- */
console.log(`\nИтого: ${passed} проверок пройдено, ${failed} ошибок`);
process.exit(failed === 0 ? 0 : 1);
