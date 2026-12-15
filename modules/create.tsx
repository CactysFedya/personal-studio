import { useEffect, useRef, useState } from "react";
import { useStudio } from "../workbench/controller";
import type { RecordItem } from "../model";
import { X } from "lucide-react";
import { frequencies } from "./dates";
export function CreateTask({ initial }: { initial: RecordItem }) {
  const s = useStudio(),
    [r, set] = useState(initial),
    dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  const field = (key: keyof RecordItem) => ({
    value: String(r[key] || ""),
    onChange: (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => set({ ...r, [key]: e.target.value }),
  });
  const choices = (type: string) =>
    s.data
      .filter((x) => x.type === type)
      .map((x) => (
        <option key={x.id} value={x.id}>
          {x.title}
        </option>
      ));
  return (
    <dialog
      className="composer"
      ref={dialog}
      aria-label="Новая задача"
      onCancel={() => s.draft(null)}
      onClick={(e) => {
        if (e.target === dialog.current) s.draft(null);
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          s.createTask(
            r,
            (e.nativeEvent as SubmitEvent).submitter?.id === "expand",
          );
        }}
      >
        <div className="bar">
          <h3>Новая задача</h3>
          <i />
          <button
            type="button"
            aria-label="Отмена"
            onClick={() => s.draft(null)}
          >
            <X />
          </button>
        </div>
        <input
          autoFocus
          required
          aria-label="Название"
          placeholder="Название"
          maxLength={500}
          {...field("title")}
        />
        <textarea
          rows={2}
          placeholder="Описание"
          aria-label="Описание"
          {...field("body")}
        />
        <div className="pair">
          <label>
            Срок
            <input type="date" {...field("date")} />
          </label>
          <label>
            Проект
            <select {...field("project")}>
              <option value="">Без проекта</option>
              {choices("projects")}
            </select>
          </label>
          <label>
            Приоритет
            <select {...field("priority")}>
              <option value="">Обычный</option>
              {["Высокий", "Средний", "Низкий"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Напомнить
            <input type="datetime-local" {...field("alarm")} />
          </label>
        </div>
        <details>
          <summary>Дополнительные свойства</summary>
          <div className="pair">
            <label>
              Исполнитель
              <select {...field("person")}>
                <option value="">Не назначен</option>
                {choices("people")}
              </select>
            </label>
            <label>
              Время
              <input type="time" {...field("time")} />
            </label>
            <label>
              Теги
              <input {...field("tags")} />
            </label>
            <label>
              Повтор
              <select {...field("repeat")}>
                <option value="">Без повтора</option>
                {frequencies.map((f, i) => (
                  <option key={f} value={f}>
                    {["Ежедневно", "Еженедельно", "Ежемесячно", "Ежегодно"][i]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </details>
        <div className="bar">
          <i />
          <button type="button" onClick={() => s.draft(null)}>
            Отменить
          </button>
          <button type="submit" className="primary" disabled={!r.title.trim()}>
            Создать задачу
          </button>
          <button type="submit" id="expand" disabled={!r.title.trim()}>
            Создать и открыть
          </button>
        </div>
      </form>
    </dialog>
  );
}
