# Personal Studio 0.5.1 · Architecture & Core Refactoring (кандидат на выпуск)

Локальный планировщик с вкладками Dockview. После npm ci и npm run build сборка для браузера находится в dist. Установочного пакета Tauri пока нет.

[План работ](docs/roadmap.md) · [Задачи](https://github.com/CactysFedya/personal-studio/issues) · [Участие](CONTRIBUTING.md) · [Агенты](AGENTS.md) · [CI](docs/ci.md)

[Итоговый аудит и измерения v0.5.1](docs/RELEASE_AUDIT_051.md) · [Архитектурные контракты](docs/ARCHITECTURE_CONTRACTS.md)

## О проекте

Personal Studio объединяет задачи, календарь, контакты, заметки и проекты в одном рабочем пространстве. Приложение хранит данные локально. Для работы не нужен аккаунт GitHub.

![Мой день в Nodrix Light](docs/images/home.png)

[Календарь в Nodrix Dark](docs/images/calendar.png) · [Разделение редактора](docs/images/split.png)

## Проекты и GitHub

[Дерево](docs/PROJECT_FOLDERS.md) · [Проект](docs/PROJECTS.md) · [Репозитории](docs/REPOSITORIES.md) · [Подключить GitHub](docs/GITHUB_INTEGRATION.md) · [Синхронизация](docs/SYNCHRONIZATION.md)

![Обзор проекта на имитаторе GitHub](docs/images/v05-overview.png)

Откройте настройки GitHub и введите fine-grained PAT только в локальном приложении. После остановки API авторизация потребуется снова. Автообновление работает при запущенном backend даже при закрытой вкладке. Синхронизация работает только на чтение. Встроенный снимок не включает кеш репозиториев. Для полной копии сохраните файл studio.sqlite3 при остановленном API.

## Архитектурные уровни

| Уровень | Код | Назначение |
|---|---|---|
| Оболочка | main.tsx, workbench/, ui.tsx | React, Dockview, команды, вкладки |
| Планировщик | model.tsx, modules/ | Объекты, связи, FullCalendar |
| Хранилище | storage.ts, backend.py | FastAPI, SQLite, снимки |
| Рабочий стол | src-tauri, desktop.py | Tauri 2 и локальный процесс API |

[Архитектура](docs/ARCHITECTURE.md) · [Состояние версии](docs/PROGRESS.md) · [Безопасность](docs/SECURITY.md) · [История](CHANGELOG.md)

## Подготовка из Git

Нужны Node.js 24 и Python 3.12. Из корня репозитория выполните

```sh
npm ci
npm run build
```

## Запуск

Войдите в каталог studio, где находятся backend.py и dist. В Python 3.12 создайте виртуальное окружение и активируйте его. На Linux и macOS выполните

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn backend:app --host 127.0.0.1 --port 8000
```

В PowerShell на Windows выполните

```powershell
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m uvicorn backend:app --host 127.0.0.1 --port 8000
```

Откройте http://127.0.0.1:8000. При работе с данными дождитесь надписи SQLite внизу. Остановите сервер клавишами Ctrl+C. Не публикуйте его в сети.

## Проверка кандидата 0.5.1 на Mac

Остановите сервер, дождитесь сохранения изменений и убедитесь, что нет несохранённого pending. Сохраните локальные изменения Git и резервную копию базы. Если git status показывает незакоммиченные изменения, остановитесь и сохраните их перед переключением.

```sh
cd ~/Developer/personal-studio
git status --short
# Только после остановки API и проверки git status:
if [ -f studio.sqlite3 ]; then cp -p studio.sqlite3 "studio-$(date +%Y%m%d-%H%M%S).sqlite3"; fi
git fetch origin
git switch feature/29-core-refactoring
git pull --ff-only
export PATH="$(brew --prefix node@24)/bin:$PATH"
npm ci && npm run build
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn backend:app --host 127.0.0.1 --port 8000
```

Первая загрузка переводит базу к схеме 4. Используйте тот же адрес и профиль браузера, без очистки localStorage. Проверьте проекты, задачи, личные заметки и GitHub. Токен вводится только локально. Для отката остановите API и используйте прежнюю версию с отдельной копией базы до миграции; не открывайте v4 в старом backend. Нативное окно и установщик пока не подтверждены.

## Обновление с 0.4 на Mac (историческая инструкция v0.5)

Остановите сервер сочетанием Ctrl+C. В Terminal откройте прежний каталог проекта. При локальных изменениях сохраните их до перехода на другую ветку. Команды рассчитаны на существующее окружение .venv и Node.js 24 через Homebrew.

```sh
cd ~/Developer/personal-studio
git status --short
if [ -f studio.sqlite3 ]; then cp -p studio.sqlite3 "studio-$(date +%Y%m%d-%H%M%S).sqlite3"; fi
git fetch origin
git switch feature/projects-git-integration-v05
git pull --ff-only
export PATH="$(brew --prefix node@24)/bin:$PATH"
npm ci && npm run build
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn backend:app --host 127.0.0.1 --port 8000
```

Дождитесь успешной сборки и запуска. Используйте тот же адрес http://127.0.0.1:8000 и прежний профиль браузера. Cmd+Shift+R обновит ресурсы без удаления данных. При первом запуске SQLite обновится с версии 2 до 3. Для возврата к 0.4 используйте сохранённую копию в отдельном каталоге и профиле. Снимки не включают настройки браузера.

[Аудит Nodrix](docs/NODRIX_AUDIT.md) · [Graphite](docs/images/graphite.png) · [Старт](docs/images/welcome.png) · [Новая задача](docs/images/compact-task.png)

## Обновление с 0.2

Остановите сервер и скопируйте studio.sqlite3. Используйте тот же профиль и адрес. Перед запуском обновите зависимости и пересоберите dist. Будет выполнена миграция до схемы 3. Возвращаясь к старой версии, используйте отдельную копию базы.

[Аудит](docs/UI_UX_AUDIT.md) · [Новая оболочка](docs/WORKBENCH_ARCHITECTURE.md) · [Навигация](docs/NAVIGATION_MODEL.md) · [Сценарии](docs/USER_FLOWS.md) · [Inspector открыт](docs/images/inspector.png) · [Inspector скрыт](docs/images/without-inspector.png)

## Переход с 0.1

1. Сохраните экспорт JSON и копию файла studio.sqlite3 при остановленном сервере. Старая версия хранила текущие записи в браузере, база содержала только снимки.
2. Запустите обновлённый сервер из папки с прежней базой. Откройте его в том же браузере, профиле, по тому же адресу и порту. localhost и 127.0.0.1 имеют разные хранилища.
3. При пустом рабочем наборе SQLite клиент загрузит записи браузера. Проверьте их и сохраните снимок в настройках. Не запускайте одновременно старую и новую версии.
4. Удаление демо очищает только отмеченные примеры 0.2. Изменённые примеры и все данные 0.1 сохраняются. Резервные снимки остаются в БД.

## Быстрый старт

- Ctrl K ищет записи. Ctrl Shift P вызывает команды. Ctrl Enter открывает черновик задачи. Enter сохраняет его, Escape отменяет. Ctrl 1–7 переключают основные модули. В macOS поддерживается Cmd.
- Перетащите вкладку к краю группы для разделения. Правая кнопка открывает контекстное меню. Сохраните раскладку через палитру команд.
- Откройте «Задачи», выберите таблицу для массового завершения или Kanban для переноса между статусами. Поиск включает теги. Правый клик удаляет сохранённый фильтр.
- В календаре выделите интервал. Перетаскивание и растягивание доступны у одиночных событий. Выбор повторяющегося события открывает всю серию. Экспорт ICS учитывает видимые календари и поиск. Повторный импорт создаёт новые записи.
- Для переноса напоминания откройте «Напоминания» и нажмите «+10 мин». Уведомления работают при запущенном интерфейсе. При открытии обрабатываются пропуски.
- В настройках можно выбрать тему, открыть UI Kit, настроить модули, создать или восстановить последний снимок. JSON предназначен для экспорта. Импорт JSON записей пока отсутствует.

## Локальные интеграции

Почта читает текст из EML через FastAPI и сохраняет локальные черновики. Репозитории принимают файл JSON отдельного объекта или массива Issues и запросов на слияние. Выберите провайдера и укажите путь проекта. Удалённая синхронизация и отправка писем отсутствуют.

Для локального ассистента в «Настройки → ИИ» укажите имя установленной модели Ollama. Каждый запрос требует подтверждения. Без выбранного источника прикладывается только вопрос. История не передаётся и очищается при перезапуске.

## Разработка

Node.js 24, npm ci, npm run dev. Для production используйте npm run build. Для тестов выполните npm test и npm run visual. Детали в docs/TESTING.md. Инструкция для настольной оболочки находится в docs/DESKTOP_BUILD.md. Ограничения перечислены в docs/PROGRESS.md.
