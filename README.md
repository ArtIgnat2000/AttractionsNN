# AttractionsNN

**Текущий выпуск: 3.1.1 (2 декабря 2026)** · показывается на всех экранах (значок v3.1.1 в нижней панели).

**Правило релизов: каждый мерж в `main` сопровождается бампом версии** (`package.json`, значок `.release-tag` в нижней панели, эта строка и `git tag`/`gh release`). Мелкие правки — patch (3.1.0 → 3.1.1), новые функции — minor (3.1.0 → 3.2.0).

Интерактивная презентация «Нижний Новгород — путешествие для детей»: 32 слайда в режиме «Большое путешествие» (27 достопримечательностей) и 17 слайдов в режиме «Короткое путешествие» (12 главных), озвучка и викторина.

## Маршрут и настройка презентации

Достопримечательности идут в порядке путешествия: **Вокруг Кремля → Большая Покровская → Старые улочки → Стрелка и Заречная часть → Зелёные места → Автозавод и Сормово**. Нижегородский кремль — первый слайд.

Настройка презентации («Короткое путешествие» / «Большое путешествие») — на обложке и кнопкой-шестерёнкой в правом верхнем углу; выбор сохраняется в браузере (localStorage `nn-mode`). По умолчанию открывается «Большое путешествие» (defaultMode в `assets/data.js`). Главные места помечены флагом `key` в данных.

Тексты всех озвученных слайдов — в [`docs/voiceover.md`](docs/voiceover.md).

## Структура

- `index.html` — разметка презентации (без встроенных ресурсов; ссылается на `assets/`).
- `assets/styles.css` — все стили, включая `@font-face` (подмножества latin/cyrillic, `font-display: swap`).
- `assets/data.js` — контент презентации (тексты, слайды, вопросы викторины) как ES-модуль.
- `assets/app.js` — логика: навигация, ленивое создание слайдов достопримечательностей и викторины, озвучка по нажатию, подгонка заголовков через `requestAnimationFrame`.
- `assets/images/original/*.jpg` — исходные иллюстрации 1376×768 (источник для сборки).
- `assets/images/*-{640,960,1376}.{avif,webp,jpg}` — готовые варианты изображений, закоммичены в репозиторий, чтобы сайт работал из корня без сборки.
- `assets/images/naash-logo.png` — логотип школы НААШ 186 (на обложке, рядом с авторами проекта).
- `assets/audio/*.mp3` — озвучка (32 файла; при открытии страницы автоматически запускается обложка, остальные — по кнопке «Слушать» в нижней панели; тексты — в `docs/voiceover.md`).
- `assets/fonts/*.woff2` — шрифты Unbounded, Manrope, JetBrains Mono.
- `scripts/build.mjs` — сборка в `dist/`: адаптивные изображения (AVIF/WebP/JPEG, 640/960/1376 px), минификация CSS/JS, копирование статики.
- `scripts/smoke-test.mjs` — функциональный смоук-тест собранного сайта (jsdom) + проверка всех ссылок.
- `.github/workflows/deploy-pages.yml` — сборка и публикация на GitHub Pages при изменении `main`.
- `docs/performance.md` — результаты аудита и план оптимизации (выполнено).
- `docs/voiceover.md` — тексты озвучки всех слайдов (для повторной записи и переиспользования).

## Локальный запуск

Корень репозитория — самодостаточный сайт (все ресурсы, включая варианты изображений, закоммичены). Достаточно любого статического сервера:

```bash
python3 -m http.server 8000 --bind 0.0.0.0
```

Затем открыть <http://localhost:8000>.

Нужен Node.js ≥ 20 только для пересборки после изменения исходников (картинок, CSS, JS, данных):

```bash
npm ci
npm run build  # перегенерирует варианты изображений и dist/
npm test       # сборка + смоук-тест
```

GitHub Pages всегда публикует собранный `dist/` (workflow). Варианты изображений закоммичены в корень, чтобы сайт одинаково работал и из корня, и из `dist/`.

## Публикация

Сайт публикуется через GitHub Pages из каталога `dist/`:

<https://artignat2000.github.io/AttractionsNN/>

Workflow **Deploy static site to GitHub Pages** при пуше в `main` выполняет `npm ci`, `npm run build` и загружает `dist/`. При необходимости его можно запустить вручную.

## Что сделано по оптимизации

- Из `index.html` (было 10,2 МиБ, base64) убраны все изображения, аудио и шрифты; HTML — 11 КБ (~2,9 КБ gzip).
- Изображения подключены через `<picture>` (AVIF → WebP → JPEG) с `srcset` 640/960/1376 px и `sizes`; обложка — с `fetchpriority="high"` и preload, остальные — `loading="lazy"` + `decoding="async"`.
- Аудио не хранится в DOM: URL строится из ключа по нажатию «Слушать».
- Слайды достопримечательностей и викторина создаются при приближении (текущий ± 1), а не при загрузке.
- Вместо постоянного `MutationObserver` подгонка заголовков выполняется по событиям (навигация, resize, готовность шрифтов, перерисовка викторины) и объединяется через `requestAnimationFrame`.
- Удалены дубли изображений между разметкой и данными, мёртвые данные (`pauses`, `subline`, `icon`, `credit`, `source`).
- Практический эффект: начальный объём — HTML+CSS+JS (~15 КБ gzip) + критичные шрифты (~34 КБ) + обложка AVIF (~22–90 КБ в зависимости от экрана) против ~7,7 МиБ gzip до.

Подробности, замеры и ограничения (GitHub Pages и кэширование, отсутствие браузера в среде разработки) — в [`docs/performance.md`](docs/performance.md).

## Источники иллюстраций (по фотографиям)

Все 27 изображений достопримечательностей — авторские акварельные иллюстрации в едином стиле серии, выполненные художественной ретушью реальных фотографий объектов (привязка к виду, красным стенам кремля и памятнику Минина и Пожарского сохранена; только цвет, тени, кадрирование, уборка людей/артефактов и водяных знаков). Фотореализма нет, фантастики нет. Лицензия на фотоисточники не ограничивалась.

| Слайда | Материал (see `photo-candidates/`) | Источник (сайт) |
|--------|-------------------------------------|------------------|
| Нижегородский кремль | `kremlin/source.jpg` | [TripGuide.ru](https://tripguide.ru/) |
| Художественный музей | `artmuseum/3-2.jpg` | [Wikimedia Commons](https://commons.wikimedia.org/) |
| Площадь Минина и Пожарского | `mininin-square/results-3.jpg` | [Russpass](https://russpass.ru/event/5fbcabe15e7ea700188dea15) |
| Памятник Минину и Пожарскому | `mininin-pomnik/results-1.jpg` | [nizhnij-novgorod-dostoprimechatelnosti.ru](https://nizhnij-novgorod-dostoprimechatelnosti.ru/) |
| Усадьба Рукавишниковых | `rukavishnikov/results-4.jpg` | [architectureguru.ru](https://architectureguru.ru/) |
| Чкаловская лестница | `chkalov/results-2.jpg` | [Путёвка](https://www.putevka.com/) |
| Домик Петра Первого | `petra/27-4.webp` | [Медиалайк](https://medialike.ru/mesta/6602-nizhniy-novgorod-pochainskaya-ulica-27.html) |
| Рождественская улица | `rozhdestvenskaya/results-3.jpg` | [nizhnij-novgorod-dostoprimechatelnosti.ru](https://nizhnij-novgorod-dostoprimechatelnosti.ru/rozhdestvenskaya-ulicza/) |
| Большая Покровская | `pokrovskaya/results-4.jpg` | [Tripadvisor](https://www.tripadvisor.ru/) |
| Театр драмы | `dramteatr/13-2.jpg` | открытый поиск (см. `photo-candidates/NOTES.md`) |
| Госбанк | `gosbank/26-4.jpg` | [Tripadvisor](https://www.tripadvisor.ru/) |
| Театр кукол | `kukolteatr/39-1.jpg` | [Wikimedia Commons](https://commons.wikimedia.org/) |
| Палаты Олисова | `olisov/results-1.jpg` | [Tripadvisor](https://www.tripadvisor.ru/) |
| Домик Каширина | `kashirin/results-2.jpg` | [Путёвка](https://www.putevka.com/) |
| Серобусыгинский квартал | `serobusyginsky/59-1.jpg` | [NewsNN](https://newsnn.ru/news/2025-07-09/s-59-pod-ezdami-i-dlinoy-v-1-km-kak-vyglyadit-samyy-bolshoy-dom-v-nizhnem-novgorode-5432255) |
| Печерский монастырь | `monastery/results-4.jpg` | [33ways.ru](https://33ways.ru/rossija/pechersky-voznesensky-monastyr-nizhny-novgorod/) |
| Пакгаузы | `pakgauzy/results-4.jpg` | [packhouses.strelkapark.ru](https://packhouses.strelkapark.ru/) |
| Собор Александра Невского | `nevsky/results-4.jpg` | [Advantour](https://advantour.com/) |
| Стадион «Нижний Новгород» | `stadion/results-1.webp` | открытый поиск (см. `photo-candidates/NOTES.md`) |
| Нижегородская ярмарка | `yarmarka/results-2.jpg` | [Putidorogi-NN](https://putidorogi-nn.ru/) |
| Гребной канал | `grebnoy2/results-1.jpg` | [ru.wikipedia.org](https://ru.wikipedia.org/wiki/Гребной_канал_(Нижний_Новгород)) |
| Нижегородский цирк | `cirk/results-1.jpg` | [live.mts.ru](https://live.mts.ru/) |
| Музей «Паровозы России» | `parovoz/results-4.jpg` | [NashaPlaneta](https://nashaplaneta.net/) |
| Парк «Швейцария» | `park/results-2.jpg` | [Tripadvisor](https://www.tripadvisor.ru/) |
| Щёлковский хутор | `khutor/results-2.jpg` | [Tonkosti.ru](https://tonkosti.ru/) |
| Музей истории ГАЗ | `gaz/results-3.webp` | [Mamado.su](https://mamado.su/) |
| Спасо-Преображенский собор | `spasopreobrazh/results-3.jpg` | [Putidorogi-NN](https://putidorogi-nn.ru/evropa/797-spaso-preobrazhenskij-sobor-v-nizhnem-novgorode) |

Каталог кандидатов и обоснования выбора — `photo-candidates/NOTES.md`. Факты о достопримечательностях — из статьи [Т—Ж «25 достопримечательностей Нижнего Новгорода»](https://t-j.ru/dostoprimechatelnosti-nizhniy/) и статьи [Extraguide «Топ-80 достопримечательностей Нижнего Новгорода»](https://extraguide.ru/russia/nizhny-novgorod/sights/).
