# Нагрузочный эксперимент H

Базовая версия — 1d25fdaeb09b027cdfb6b9706d5c65fee60f9568 (v0.5), текущая — точный SHA ветки. CI запускает обе версии на одном runner с Python 3.12 и одинаковыми зависимостями. Реальные HTTP-обработчики FastAPI вызываются через TestClient, на временных SQLite; без реальных токенов, сетевых запросов и browser startup.

## Наборы и метрики

- Workspace: 1 000, 10 000, 50 000 одинаковых задач, один редактируемый объект. Первичное заполнение и один разогрев не входят в измерение. PUT baseline против PATCH current. GET полного снимка отдельно.
- Git cache: те же размеры, 10% Issues и 90% комментариев, один репозиторий. Полный GET против workspace-проекции, затем повторный неизменившийся опрос. Техническая страница current — 100 объектов.
- Три замера времени (медиана и исходные значения), отдельный запуск с tracemalloc для пика выделений Python. Размеры тел HTTP без сжатия. SQL-триггеры считают логические мутации записей, а не физические байты диска. Проверяются точные данные, порядок и число изменённых записей.

## Локальный запуск

Из текущего checkout (после установки requirements):

```sh
git worktree add --detach /tmp/studio-v05 1d25fdaeb09b027cdfb6b9706d5c65fee60f9568
python3 tools/benchmark.py --source /tmp/studio-v05 --mode baseline --output benchmark-results/baseline.json
python3 tools/benchmark.py --source . --mode current --output benchmark-results/current.json
python3 tools/compare_benchmark.py benchmark-results/baseline.json benchmark-results/current.json benchmark-results/report.md
git worktree remove /tmp/studio-v05
```

Скрипт создаёт пустой dist при необходимости для импорта StaticFiles, не использует пользовательскую базу. CI сохраняет studio-benchmark artifact и выводит Markdown в Job Summary. Время не используется как жёсткий порог: разные runner дают разный результат. Проверки мутаций, целостности и размера страницы обязательны.

## Ограничения

Не измеряются реальная сеть, браузерный DOM, RSS, нативные выделения SQLite, Tauri, конкурентная нагрузка или частный GitHub. Данные синтетические; особенно объём проекции зависит от доли технических категорий. PATCH всё ещё читает все записи для проверки инвариантов. Не делать вывод о ускорении до появления фактического отчёта.
