import { useRef } from "react";
import { useStudio, saved } from "../workbench/controller";
import { Rows } from "../workbench/rows";
import { Button, IconButton, Tabs, SearchInput, DataTable } from "../ui";
import { Plus, Upload, FileText } from "lucide-react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { TableKit } from "@tiptap/extension-table";
import { Title, type Props } from "./cards";
import { Attachments } from "./properties";
import { Bold, Italic, Heading2, Table, Code, Link, List } from "lucide-react";
function Rich({ r }: Props) {
  const s = useStudio();
  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({ link: { openOnClick: false } }),
        TableKit,
        Markdown,
      ],
      content: r.body,
      contentType: "markdown",
      onUpdate: ({ editor }) => s.update(r, { body: editor.getMarkdown() }),
    },
    [r.id],
  );
  if (!editor) return <p>Загрузка редактора…</p>;
  const chain = () => editor.chain().focus();
  return (
    <>
      <div className="bar richtools">
        {(
          [
            [
              "Заголовок",
              Heading2,
              () => chain().toggleHeading({ level: 2 }).run(),
            ],
            ["Полужирный", Bold, () => chain().toggleBold().run()],
            ["Курсив", Italic, () => chain().toggleItalic().run()],
            ["Список", List, () => chain().toggleBulletList().run()],
            ["Код", Code, () => chain().toggleCodeBlock().run()],
            [
              "Таблица",
              Table,
              () => chain().insertTable({ rows: 3, cols: 3 }).run(),
            ],
            [
              "Ссылка",
              Link,
              () => {
                const href = prompt("Адрес https://");
                if (href?.startsWith("https://"))
                  chain().setLink({ href }).run();
              },
            ],
          ] as const
        ).map(([title, I, fn]) => (
          <IconButton key={title} title={title} onClick={fn}>
            <I />
          </IconButton>
        ))}
      </div>
      <EditorContent editor={editor} />
    </>
  );
}
export function NoteCard({ r }: Props) {
  const s = useStudio(),
    [mode, M] = saved("noteMode", "Визуальный");
  return (
    <div className="record">
      <Title r={r} />
      <div className="bar">
        <Tabs values={["Визуальный", "Markdown"]} value={mode} onChange={M} />
        <i />
        <Button
          onClick={() =>
            s.update(r, {
              meta: { ...r.meta, template: r.meta?.template ? "" : "1" },
            })
          }
        >
          {r.meta?.template ? "Снять шаблон" : "Сделать шаблоном"}
        </Button>
        {r.meta?.template && (
          <Button
            onClick={() =>
              s.add("notes", r.project, undefined, { body: r.body })
            }
          >
            Использовать
          </Button>
        )}
      </div>
      {mode === "Markdown" ? (
        <textarea
          className="markdown"
          aria-label="Markdown"
          value={r.body}
          onChange={(e) => s.update(r, { body: e.target.value })}
        />
      ) : (
        <Rich r={r} />
      )}
      <Attachments r={r} />
    </div>
  );
}
function useLibrary(type: string) {
  const s = useStudio(),
    f = s.filters[type] || "Все",
    [q, Q] = saved(type + "Search", "");
  const rows = s.data
    .filter(
      (x) =>
        x.type === type &&
        (f === "Все" ||
          f === "Недавние" ||
          (f === "Избранное" && x.star) ||
          (f === "Шаблоны" && x.meta?.template) ||
          (f.startsWith("#") && x.tags?.includes(f.slice(1)))) &&
        (x.title + x.body + x.tags).toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) =>
      (b.meta?.modified || "").localeCompare(a.meta?.modified || ""),
    );
  return {
    s,
    rows: f === "Недавние" ? rows.slice(0, 10) : rows,
    search: (
      <SearchInput
        placeholder="Поиск"
        value={q}
        onChange={(e) => Q(e.target.value)}
      />
    ),
  };
}
export function Notes() {
  const { s, search, rows } = useLibrary("notes");
  return (
    <>
      <div className="heading">
        <h1>Заметки</h1>
        <i />
        {search}
        <button className="primary" onClick={() => s.add("notes")}>
          <Plus />
          Новая заметка
        </button>
      </div>
      {rows.map((r) => (
        <button
          key={r.id}
          className="noteLine"
          onClick={() => s.browse(r.id)}
          onDoubleClick={() => s.open(r.id)}
        >
          <FileText />
          <span>
            {s.title(r.id)}
            <small>{r.body.slice(0, 120)}</small>
          </span>
          <i />
          {r.meta?.folder}
        </button>
      ))}
      {!rows.length && <p>Заметок нет</p>}
    </>
  );
}
export function Documents() {
  const { s, rows, search } = useLibrary("documents"),
    ref = useRef<HTMLInputElement>(null),
    [view, V] = saved("filesView", "Таблица");
  return (
    <>
      <div className="heading">
        <h1>Документы</h1>
        <Tabs values={["Таблица", "Список"]} value={view} onChange={V} />
        <i />
        {search}
        <button className="primary" onClick={() => ref.current?.click()}>
          <Upload />
          Загрузить
        </button>
        <input
          hidden
          ref={ref}
          type="file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            if (
              f.size > 262144 ||
              s.data.reduce(
                (n, x) =>
                  n + (x.files || []).reduce((a, b) => a + b.data.length, 0),
                0,
              ) +
                f.size * 1.4 >
                1500000
            )
              return alert("Лимит 256 КБ на файл и около 1 МБ суммарно");
            const reader = new FileReader();
            reader.onerror = () => alert("Ошибка чтения файла");
            reader.onload = () =>
              s.add("documents", "", undefined, {
                title: f.name,
                files: [
                  { name: f.name, data: String(reader.result).split(",")[1] },
                ],
                meta: {
                  mime: f.type,
                  size: String(f.size),
                  modified: new Date(f.lastModified).toISOString(),
                },
              });
            reader.readAsDataURL(f);
          }}
        />
      </div>
      <p>До 256 КБ на файл · локальная библиотека</p>
      {view === "Список" ? (
        <Rows rows={rows} />
      ) : (
        <DataTable columns={["Имя", "Тип", "Размер", "Изменён"]}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <button onClick={() => s.browse(r.id)}>{r.title}</button>
              </td>
              <td>{r.meta?.mime}</td>
              <td>{r.meta?.size} Б</td>
              <td>{r.meta?.modified?.slice(0, 10)}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </>
  );
}
export function DocumentCard({ r }: Props) {
  const file = r.files?.[0],
    mime = r.meta?.mime || "",
    src = "data:" + mime + ";base64," + file?.data;
  return (
    <div className="record">
      <Title r={r} />
      {file ? (
        <>
          <a
            download={file.name}
            href={"data:application/octet-stream;base64," + file.data}
          >
            Скачать оригинал
          </a>
          {/^image\/(png|jpeg|gif|webp)$/.test(mime) ? (
            <img src={src} alt={r.title} />
          ) : mime === "application/pdf" && navigator.pdfViewerEnabled ? (
            <iframe title="PDF" src={src} />
          ) : mime.startsWith("text/") ? (
            <pre>
              {new TextDecoder().decode(
                Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0)),
              )}
            </pre>
          ) : (
            <p>Предпросмотр недоступен</p>
          )}
        </>
      ) : (
        <p>Нет файла</p>
      )}
    </div>
  );
}
