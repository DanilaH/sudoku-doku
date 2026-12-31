# Судоку

## Версия 0.18.1 · Android 27

- Значок «Тетрадь» для Android, веб-версии и RuStore. Название установленной игры совпадает с карточкой «Судоку — задачи на каждый день».
- [Сборка значка](docs/ICON.md) и [проверки обновления](docs/RELEASE_CHECKS.md).

## Версия 0.17.0 · Android 24

- Нажатие на квадрат или миниатюру в меню открывает игру. В подсказке ответ со значком глаза открывается отдельно. Повторное касание той же точки не должно стирать цифру или пропускать победу.
- Готовую цифру нельзя поставить в десятую клетку. Ошибку игрока и совпавшие исходные цифры теперь проще отличить. При отмене и повторе видно, какая клетка изменилась.
- Добавлены короткие звуки дерева, карандаша и ластика. Исходные звуковые эффекты созданы в ChatGPT Sound. В игре они воспроизводятся локально, без сети. На Android вибрацию можно отключить отдельно от звука.
- Анимации ввода, заметок и завершения задачи учитывают системную настройку снижения движения.

## Версия 0.16.0 · Android 23

- Квадрат из главного меню можно найти на первом лёгком поле. На месте пропуска стоит вопрос. Начинать можно с любой клетки.
- Когда несколько цифр исключаются по одной причине, объяснение показывает их одновременно. Ответ по-прежнему открывается отдельно.
- [Проверка всех 339 ходов первых семи партий](docs/DIFFICULTY.md#проверка-игровых-подсказок-в-0160) запускается вместе с тестами.

## Версия 0.15.5 · Android 22

- Сохранения защищены от устаревших записей и повреждённых данных в другом профиле. Паузы Android, браузера и игровой платформы учитываются независимо.
- Баннер подстраивается под свободное место. После победы переход дожидается возврата в игру. Сохранены прежние правила показа.
- Каталоги задач упаковываются при сборке. Все 7 200 задач по-прежнему доступны без сети.
- [Как работают сохранения и диагностика](docs/RELIABILITY.md) · [Проверки перед выпуском](docs/RELEASE_CHECKS.md)

## Версия 0.15.4 · Android 21

- С главного экрана можно сразу начать лёгкую партию. Выбор любой из трёх сложностей доступен под основной кнопкой.
- При возврате видны своё поле и число пустых клеток. Время показывается, если включён таймер. После победы можно сразу получить следующую задачу той же сложности.
- У задачи дня и календаря отдельные кнопки в одной карточке. Обычная партия при этом сохраняется. Прогресс по сложности доступен при выборе задачи, медали — в трофеях.

## Версия 0.15.3 · Android 20

- Поле и клавиши остаются на месте до конца партии. Подсказки, проверка и сообщения об ошибках используют общую область. В альбомной ориентации на телефоне управление находится справа.
- Новые профили видят повторы цифр. Сверка с решением остаётся по запросу. Счётчики на клавишах включаются в настройках. При обновлении прежняя видимость счётчиков и конфликтов сохраняется.
- Заметки и их отмена не закрывают объяснение. Исправление последней ошибочной записи восстанавливает связанные заметки. После девятого правильного вхождения цифры её выбор сбрасывается.
- Подсветка завершённых областей и короткие звуки учитывают настройки. На финише видно своё решение, число показов ответа и число автоматических подстановок. В статистике за предыдущие версии учитываются только подстановки.
- Проверки игровой логики и сенсорного ввода находятся в `tests/play-feedback.test.ts`, `tests/help.test.ts`, `tests/polish.test.ts` и `tests/browser/steady-screen.spec.ts`.

## Версия 0.15.2

[Первые лёгкие задачи, пошаговая помощь и события AppMetrica](docs/DIFFICULTY.md) · [Диагностика запуска Android с 0.15.1](docs/ANDROID_STARTUP.md)

## RuStore 0.15

1800 обычных задач (600 на сложность), отдельный ежедневный банк, локальный профиль, статистика и медали. Социальные функции RuStore отложены; регистрация не нужна. Подписанная Android-сборка подготовлена, в магазин ещё не отправлена.

[Сборка и проверки 0.15](docs/RELEASE_15.md) · [Материалы карточки](docs/STORE_RUSTORE.md) · [Политика](https://danilah.github.io/sudoku-doku/privacy.html).

Ниже — история изменений и команды разработки; сведения о старых объёмах банка относятся к указанным версиям.

## Версия 0.4
Переходы экранов и диалогов, отклик на нажатия, новые короткие звуки и помесячные трофеи. Архив задач расширен до января 2025 года без изменения уже существовавших задач 2026 года. [Подробности](docs/MOTION_TROPHIES.md).


TypeScript engine, React/DOM interface, Vite builds, Capacitor Android wrapper, separate Yandex Games package. Kotlin remains the offline generator and regression reference. See [docs/ROADMAP.md](docs/ROADMAP.md) for scope and release gates.

## Version 0.3 — interface redesign

The shipped interface follows the reviewed Brainatee Sudoku screenshots: neutral surfaces, clear 3×3 borders, regular-weight digits, solid muted-blue number keys and four primary tools. Narrow phones use two keypad rows; wider phones use one row when every key remains at least 48px wide. Input mode, redo and checking sit below the keypad. Settings are grouped; home, calendar, statistics, tutorials, dialogs and both themes use the same visual system.

The save format and puzzle bank remain unchanged. A pause-display timing issue is fixed: the timer shows its final active value immediately when paused. Design decisions and acceptance: [docs/UI_REDESIGN.md](docs/UI_REDESIGN.md).

## Version 0.2

Play the web build at https://danilah.github.io/sudoku-doku/.

Two input modes (cell → digit / digit → cells), optional peer-note cleanup with atomic undo, completed-digit markers, in-game settings, sound, larger digits, interactive tutorial, error diagrams and an archive of daily challenges. Ordinary and daily progress are stored independently; schema v1 saves migrate to v2 without losing history. Daily tasks follow the device's local date, use the frozen bank v1 and repeat after 900 dates. Daily and ordinary results have separate totals.

Implementation scope and acceptance: [docs/POLISH_SPEC.md](docs/POLISH_SPEC.md). Automated coverage: 16 core/platform unit tests, 7 web browser scenarios, 2 Yandex SDK scenarios, and the existing Android emulator checks. Screenshots cover small phones, landscape, light/dark themes, larger digits and the daily calendar.

## Web

Node 24 / npm. Exact dependencies are in package-lock.json.

```
npm ci
npm test
npm run verify:bank
npm run build
npm run dev
```

`dist/` is the generic web build; serve over HTTP(S). A loaded game works offline. Offline browser reload is not implemented; Android includes all assets for offline first launch.

## Android

JDK 21, SDK 36 / Build Tools 36.0.0, Gradle 8.14.3.

```
npm ci
npm run android:sync
cd android
./gradlew :app:assembleDebug :app:lintDebug
```

APK: `android/app/build/outputs/apk/debug/app-debug.apk`. Debug uses only demo ads and does not activate AppMetrica. A small application-owned Capacitor plugin integrates SDKs and serial AtomicFile persistence. Optional screen wake is limited to active gameplay. Build with `-PdisableAds=true` to disable ad initialization/requests; `-PforceNoFill=true` exercises no-fill. Both are debug-only switches.

Production properties: `bannerId`, `interstitialId`, `appMetricaKey`, supplied through repository secrets. Release compilation rejects absent/demo/malformed ad IDs. Use the private production certificate introduced with 0.8 for every update; it and its password are backed up outside the repository. Never use the public preview key for store delivery. Published policy: `public/privacy.html`; current listing and manual phone checks: `docs/STORE_RUSTORE.md`. Debug APKs are for testing, not moderation.

## Yandex Games

```
npm run build:yandex
cd dist-yandex
zip -r ../sudoku-yandex.zip .
```

index.html must be at the archive root. Yandex mode loads `/sdk.js`, sends LoadingAPI.ready and gameplay markup, handles pause/resume, uses fullscreen/sticky banners and platform-backed localStorage after SDK initialization. Storage remains localStorage when initialization fails; platform services then stay disabled. This is not platform readiness. Test the package in a platform draft. No fullscreen ads at launch, on Back or inside a party. Platform provisioning/moderation are external release gates.

## Core

Cells are 0..80. Givens are immutable; handwritten notes are separate from solver candidates. Difficulty is the weakest supported technique set completing a puzzle: singles; plus locked candidates; plus naked/hidden pairs. This is a product scale, not universal human difficulty.

Hints include prerequisite eliminations and the next placement. Every step is previewed with an explanation and diagram; application is one undoable action. Incorrect inputs are detected before hint construction. Hint usage remains counted after undo.

A versioned profile snapshot includes the game, notes, undo/redo, settings, ad caps and solved-game records. Writes are serial and atomic; stale revisions are rejected. Corrupt/unsupported saves are not silently erased. Completed games are locked and recorded once by game ID. Best times distinguish applied hints. Uninstall/browser data removal can remove local progress.

## Checks

- `npm test`: input/history, persistence failure, timer and frequency caps.
- `npm run verify:bank`: 900 tasks, exact Kotlin trace match, deduction correctness and independent Python uniqueness validation.
- `npx playwright test`: browser play, restore, hints, pause, completion, statistics, loaded offline gameplay and responsive themes. Screenshots in artifacts/.
- Project workflow: web/Yandex packages, browser tests, Android build/lint and downloadable artifacts.
- Engine workflow: independently compiles/tests the Kotlin reference.

Green CI does not prove ad fill, analytics dashboard delivery, human play quality or store acceptance. Device/platform checks remain required.
