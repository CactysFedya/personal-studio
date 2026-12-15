# Библиотека ui.tsx

Откройте настройки и выберите UI Kit. Страница показывает образцы тем, кнопок, ввода, состояний disabled и loading, диалог ошибки, вкладки, переключатели и шрифты. Остальные компоненты проверяются в сценариях приложения.

- Формы используют Button, IconButton, Input, Select, Checkbox, Radio, Switch, DatePicker, TimePicker и SearchInput. Поля даты и времени зависят от реализации браузера.
- Навигация использует Tabs, TreeView, Dropdown, ContextMenu, Tooltip и CommandPalette. В палитре доступны стрелки и Enter.
- DataTable принимает названия столбцов и строки. ProgressBar принимает долю 0–1. Для представления состояния есть Avatar, Badge, EmptyState и Notification.
- Dialog, Drawer, Inspector, PropertyGrid, SplitPanel и ScrollArea составляют каркас панелей. Разделение вкладок приложения остаётся под управлением Dockview.

Миграция старых форм продолжается. Простые обёртки пока не обеспечивают полного управления фокусом или виртуализации. Системные подтверждения используют браузерные диалоги.
