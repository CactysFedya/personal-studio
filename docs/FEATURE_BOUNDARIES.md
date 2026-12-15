# Функциональные границы UI (D1)

Карточки: modules/tasks, calendar, projects, people, reminders, ideas. Общие поля: modules/shared/record-fields.tsx. GitHub: integrations/github-ui/{catalog,settings,sync,participants,remote,technical,repository,journal,shared}. Старые cards.tsx и views.tsx — только реэкспорты для совместимости. Новые потребители импортируют целевой компонент напрямую.

Это декомпозиция UI, не полная изоляция: общий контекст useStudio, общий RecordItem DTO и некоторые зависимости от реестра остаются. Не добавлять новые реализации в фасады. Тест feature-boundaries-test.mjs проверяет фасады и запрещает их импорт из выделенных реализаций. Существующие E2E и visual проверяют поведение. SQLite, внешние API и дизайн не меняются.
