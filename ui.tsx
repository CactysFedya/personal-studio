import { useState, type ComponentProps, type ReactNode } from "react";
export function Button({
  loading,
  ...p
}: ComponentProps<"button"> & { loading?: boolean }) {
  return (
    <button {...p} disabled={loading || p.disabled} aria-busy={loading}>
      {loading ? "Загрузка…" : p.children}
    </button>
  );
}
export const IconButton = ({
  title,
  ...p
}: ComponentProps<"button"> & { title: string }) => (
  <Button title={title} aria-label={title} {...p} />
);
export function Input({
  error,
  ...props
}: ComponentProps<"input"> & { error?: string }) {
  return (
    <>
      <input aria-invalid={!!error} {...props} />
      {error && <small role="alert">{error}</small>}
    </>
  );
}
function field(type: string) {
  return (p: ComponentProps<"input">) => <Input type={type} {...p} />;
}
export const SearchInput = field("search"),
  Checkbox = field("checkbox"),
  Radio = field("radio"),
  DatePicker = field("date"),
  TimePicker = field("time");
export const Switch = (p: ComponentProps<"input">) => (
  <Checkbox role="switch" {...p} />
);
export const Select = (p: ComponentProps<"select">) => <select {...p} />;
export const ProgressBar = ({ value }: { value: number }) => (
  <div
    role="progressbar"
    aria-valuenow={Math.round(value * 100)}
    className="progress"
  >
    <div style={{ width: value * 100 + "%" }} />
  </div>
);
export function Tabs({
  values,
  value,
  onChange,
}: {
  values: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="inline">
      {values.map((x) => (
        <Button
          key={x}
          className={value === x ? "chosen" : ""}
          onClick={() => onChange(x)}
        >
          {x}
        </Button>
      ))}
    </div>
  );
}
export function DataTable({
  columns,
  children,
}: {
  columns: string[];
  children: ReactNode;
}) {
  return (
    <div style={{ overflow: "auto" }}>
      <table>
        <thead>
          <tr>
            {columns.map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export const EmptyState = ({ children }: { children: ReactNode }) => (
  <p>{children}</p>
);
export function Kit() {
  const [v, set] = useState("Активная"),
    [overlay, show] = useState(""),
    close = () => show("");
  return (
    <>
      <h1>Nodrix · UI Kit</h1>
      <div className="bar">
        <Button className="primary" onClick={() => show("dialog")}>
          Диалог
        </Button>
        <Button onClick={() => show("drawer")}>Панель</Button>
        <Avatar name="Personal Studio" />
        <Badge>Активно</Badge>
        {overlay === "dialog" && (
          <Dialog title="Диалог" close={close}>
            <Input error="Пример ошибки" />
          </Dialog>
        )}
        {overlay === "drawer" && (
          <Drawer title="Панель" close={close}>
            <Notification>Уведомление</Notification>
          </Drawer>
        )}
        <Button disabled>Недоступна</Button>
        <Button loading />
        <Checkbox defaultChecked />
        <Radio defaultChecked />
        <SearchInput placeholder="Поиск" />
        <DatePicker />
        <TimePicker />
      </div>
      <Tabs values={["Активная", "Вкладка"]} value={v} onChange={set} />
      <ProgressBar value={0.65} />
      {["accent", "warn", "orange", "ok", "bad", "fg", "muted"].map((x) => (
        <div className="bar" key={x}>
          <div
            style={{ width: 80, height: 32, background: "var(--" + x + ")" }}
          />
          <code>--{x}</code>
        </div>
      ))}
      <h3>Заголовок панели · 15 px</h3>Основной текст · Робото
    </>
  );
}
export const Badge = ({ children }: { children: ReactNode }) => (
  <small className="badge">{children}</small>
);
export const Avatar = ({ name }: { name: string }) => (
  <span className="avatar" title={name}>
    {name
      .split(" ")
      .slice(0, 2)
      .map((x) => x[0])
      .join("")}
  </span>
);
export const Tooltip = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => <span title={title}>{children}</span>;
export const ScrollArea = ({ children }: { children: ReactNode }) => (
  <div style={{ overflow: "auto", maxHeight: "100%" }}>{children}</div>
);
export const Notification = ({ children }: { children: ReactNode }) => (
  <div role="status" className="tile">
    {children}
  </div>
);
export function Dropdown({
  label,
  actions,
}: {
  label: string;
  actions: Record<string, () => void>;
}) {
  return (
    <details className="dropdown">
      <summary>{label}</summary>
      <div className="tile">
        {Object.entries(actions).map(([k, f]) => (
          <button
            key={k}
            onClick={(e) => {
              e.currentTarget.closest("details")!.open = false;
              f();
            }}
          >
            {k}
          </button>
        ))}
      </div>
    </details>
  );
}
export function ContextMenu({
  x,
  y,
  actions,
}: {
  x: number;
  y: number;
  actions: Record<string, () => void>;
}) {
  return (
    <div className="popup" role="menu" style={{ left: x, top: y }}>
      {Object.entries(actions).map(([k, f]) => (
        <button role="menuitem" key={k} onClick={f}>
          {k}
        </button>
      ))}
    </div>
  );
}
export function CommandPalette({
  close,
  placeholder,
  results,
  query,
  set,
}: {
  close: () => void;
  placeholder: string;
  results: ReadonlyArray<readonly [string, () => void]>;
  query: string;
  set: (v: string) => void;
}) {
  const [index, pick] = useState(0);
  function choose(i: number) {
    if (results[i]) {
      results[i][1]();
      close();
    }
  }
  return (
    <div className="shade" onMouseDown={close}>
      <div className="palette popup" onMouseDown={(e) => e.stopPropagation()}>
        <input
          autoFocus
          placeholder={placeholder}
          value={query}
          onChange={(e) => {
            pick(0);
            set(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") choose(index);
            if (["ArrowDown", "ArrowUp"].includes(e.key) && results.length) {
              e.preventDefault();
              const n =
                (index + (e.key === "ArrowDown" ? 1 : -1) + results.length) %
                results.length;
              pick(n);
              e.currentTarget.parentElement
                ?.querySelectorAll("button")
                [n]?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
        {results.map(([k], i) => (
          <button
            className={index === i ? "chosen" : ""}
            key={i}
            onClick={() => choose(i)}
          >
            {k}
          </button>
        ))}
        {!results.length && <EmptyState>Ничего не найдено</EmptyState>}
      </div>
    </div>
  );
}
type OverlayProps = { title: string; close: () => void; children: ReactNode };
export function Dialog({ title, close, children }: OverlayProps) {
  return (
    <div className="shade" onClick={close}>
      <div
        className="palette popup"
        role="dialog"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <h3>{title}</h3>
        {children}
        <Button onClick={close}>Закрыть</Button>
      </div>
    </div>
  );
}
export function Drawer({ title, close, children }: OverlayProps) {
  return (
    <div className="shade" onClick={close}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <Button onClick={close}>Закрыть</Button>
        <h3>{title}</h3>
        {children}
      </aside>
    </div>
  );
}
export function PropertyGrid({ children }: { children: ReactNode }) {
  return <div className="fields">{children}</div>;
}
export function Inspector({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <>
      <h3>{title}</h3>
      {children}
    </>
  );
}
export function SplitPanel({
  left,
  right,
}: {
  left: ReactNode;
  right: ReactNode;
}) {
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <div
        style={{
          resize: "horizontal",
          overflow: "auto",
          width: "50%",
          maxWidth: "75%",
        }}
      >
        {left}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>{right}</div>
    </div>
  );
}
export function TreeView<T extends { id: string; parent?: string }>({
  items,
  render,
}: {
  items: T[];
  render: (item: T, depth: number) => ReactNode;
}) {
  const visited = new Set<string>();
  function walk(row: T, depth: number): ReactNode {
    if (visited.has(row.id)) return null;
    visited.add(row.id);
    return (
      <div key={row.id}>
        {render(row, depth)}
        {items
          .filter((x) => x.parent === row.id)
          .map((x) => walk(x, depth + 1))}
      </div>
    );
  }
  return (
    <>
      {items
        .filter((x) => !x.parent || !items.some((y) => y.id === x.parent))
        .map((x) => walk(x, 0))}
      {items.map((x) => walk(x, 0))}
    </>
  );
}
export function InspectorSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <details open className="properties">
      <summary>{title}</summary>
      <PropertyGrid>{children}</PropertyGrid>
    </details>
  );
}
