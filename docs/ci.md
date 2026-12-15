# Непрерывная интеграция

[Studio CI](../.github/workflows/studio-ci.yml) выполняется при PR в main, обновлении main или ручном запуске. Задание использует Ubuntu 24.04, Chrome, Node 24 и Python 3.12. Для локального запуска установите зависимости по [CONTRIBUTING.md](../CONTRIBUTING.md) и укажите CHROME, если Chromium установлен вне /usr/bin/chromium.

1. npm test проверяет TypeScript, сборку, Python, браузерные сценарии и работу с временной SQLite.
2. npm run visual проверяет геометрию интерфейса и сохраняет PNG. Артефакт studio-visual доступен семь дней.
3. Для оценки регрессии сравните снимки в обеих темах. Нативную приёмку проводите отдельно по [DESKTOP_BUILD.md](DESKTOP_BUILD.md).

Не передавайте секреты в тесты. Подробности проверок в [TESTING.md](TESTING.md).
