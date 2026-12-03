/* Сборка production-бандла в dist/:
   1. генерирует адаптивные изображения (AVIF/WebP/JPEG, 640/960/1376 px);
   2. минифицирует CSS (esbuild) и JS (esbuild, bundle + minify);
   3. копирует HTML, шрифты, аудио, favicon.
   Исходные файлы в корне не меняются: dist/ — полностью собранный сайт. */
import { build, transform } from 'esbuild';
import sharp from 'sharp';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const WIDTHS = [640, 960, 1376];
const k = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

await fs.rm(dist, { recursive: true, force: true });
await fs.mkdir(path.join(dist, 'assets/images'), { recursive: true });
await fs.mkdir(path.join(dist, 'assets/audio'), { recursive: true });
await fs.mkdir(path.join(dist, 'assets/fonts'), { recursive: true });

/* ---------- 1. Изображения ---------- */
const srcDir = path.join(root, 'assets/images/original');
const names = (await fs.readdir(srcDir)).filter(f => /\.jpe?g$/i.test(f)).map(f => f.replace(/\.jpe?g$/i, ''));
let imageBytes = 0;
const imageReport = [];
for (const name of names) {
  const input = path.join(srcDir, `${name}.jpg`);
  for (const width of WIDTHS) {
    const resized = sharp(input).rotate().resize({ width, withoutEnlargement: true });
    const jobs = [
      ['avif', resized.clone().avif({ quality: 50 })],
      ['webp', resized.clone().webp({ quality: 80 })],
      ['jpg', resized.clone().jpeg({ quality: 82, progressive: true, mozjpeg: true })],
    ];
    for (const [ext, pipeline] of jobs) {
      const out = path.join(dist, 'assets/images', `${name}-${width}.${ext}`);
      const info = await pipeline.toFile(out);
      imageBytes += info.size;
      imageReport.push({ name, width, ext, bytes: info.size });
    }
  }
}
console.log(`images: ${names.length} sources → ${imageReport.length} files, ${(imageBytes / 1024 / 1024).toFixed(2)} MiB`);

/* ---------- 2. CSS ---------- */
const css = await fs.readFile(path.join(root, 'assets/styles.css'), 'utf8');
const cssOut = await transform(css, { loader: 'css', minify: true });
await fs.writeFile(path.join(dist, 'assets/styles.css'), cssOut.code);
console.log(`css: ${k(Buffer.byteLength(css))} → ${k(Buffer.byteLength(cssOut.code))} B`);

/* ---------- 3. JS (bundle + minify) ---------- */
await build({
  entryPoints: [path.join(root, 'assets/app.js')],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2020',
  outfile: path.join(dist, 'assets/app.js'),
  logLevel: 'silent',
});
console.log('js: bundle + minify → dist/assets/app.js');

/* ---------- 4. Копирование статики ---------- */
await fs.copyFile(path.join(root, 'index.html'), path.join(dist, 'index.html'));
await fs.copyFile(path.join(root, 'assets/favicon.svg'), path.join(dist, 'assets/favicon.svg'));
await fs.copyFile(path.join(root, 'assets/images/naash-logo.png'), path.join(dist, 'assets/images/naash-logo.png'));
for (const dir of ['audio', 'fonts']) {
  for (const file of await fs.readdir(path.join(root, 'assets', dir))) {
    await fs.copyFile(path.join(root, 'assets', dir, file), path.join(dist, 'assets', dir, file));
  }
}
await fs.writeFile(path.join(dist, '.nojekyll'), '');

/* ---------- 5. Итоги ---------- */
async function dirSize(dir) {
  let total = 0;
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    total += entry.isDirectory() ? await dirSize(full) : (await fs.stat(full)).size;
  }
  return total;
}
const total = await dirSize(dist);
console.log(`dist/: ${(total / 1024 / 1024).toFixed(2)} MiB total`);
