import { useState, useRef, useEffect } from "react";
import { useStudio } from "../workbench/controller";
import { Button, IconButton } from "../ui";
import { ArrowUpRight, Bot } from "lucide-react";
const endpoint = "http://127.0.0.1:11434/api/chat";
type Turn = { question: string; answer: string; model: string; source: string };
export function useConversation() {
  const [history, save] = useState<Turn[]>([]),
    [text, write] = useState(""),
    [source, choose] = useState(""),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false);
  const session = useRef<AbortController | null>(null);
  useEffect(() => () => session.current?.abort(), []);
  async function ask(model: string, context: string) {
    if (!model.trim() || !text.trim() || session.current) return;
    if (/cloud/i.test(model)) {
      fail("Укажите локальную модель Ollama");
      return;
    }
    if (
      !confirm(
        "Передать запрос" +
          (context ? " и выбранный текст" : "") +
          " в Ollama на 127.0.0.1? Убедитесь, что модель работает локально.",
      )
    )
      return;
    const control = new AbortController();
    session.current = control;
    const timer = setTimeout(() => control.abort(), 90000);
    setBusy(true);
    fail("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        redirect: "error",
        credentials: "omit",
        signal: control.signal,
        body: JSON.stringify({
          model: model.trim(),
          stream: false,
          messages: [
            {
              role: "user",
              content: context
                ? text + "\n\nМатериал для анализа\n" + context
                : text,
            },
          ],
        }),
      });
      if (!response.ok) throw Error();
      const answer = (await response.json()).message?.content;
      if (typeof answer !== "string" || !answer) throw Error();
      save((h) => [...h.slice(-29), { question: text, answer, model, source }]);
      write("");
      choose("");
    } catch {
      fail(
        control.signal.aborted
          ? "Запрос отменён"
          : "Нет ответа. Проверьте Ollama, имя модели и разрешение доступа с этого адреса.",
      );
    } finally {
      clearTimeout(timer);
      session.current = null;
      setBusy(false);
    }
  }
  return {
    history,
    text,
    write,
    source,
    choose,
    error,
    busy,
    ask,
    cancel: () => session.current?.abort(),
    clear: () => {
      save([]);
      fail("");
      choose("");
      write("");
    },
  };
}
export function Assistant() {
  const s = useStudio(),
    c = s.conversation,
    record = s.get(c.source),
    model = s.prefs.model || "";
  const context = record
    ? [record.title, record.details || record.body].join("\n").slice(0, 8000)
    : "";
  return (
    <div className="assistant">
      <h3>
        <Bot />
        Ассистент
        <i />
        {s.assistant && (
          <IconButton
            title="В отдельную вкладку"
            onClick={() => s.open("assistant")}
          >
            <ArrowUpRight />
          </IconButton>
        )}
      </h3>
      <button onClick={() => s.navigate("settings", "ИИ")}>
        {model ? "Ollama · " + model : "Настроить локальную модель"}
      </button>
      <p>
        Только чтение. В запрос попадут вопрос и выбранный текст. История
        остаётся в памяти до перезагрузки.
      </p>
      {c.history.map((turn, i) => (
        <div key={i}>
          <strong>{turn.question}</strong>
          <p>{turn.model}</p>
          {s.get(turn.source) && (
            <Button onClick={() => s.open(turn.source)}>
              {s.title(turn.source)}
            </Button>
          )}
          <pre>{turn.answer}</pre>
        </div>
      ))}
      <select
        aria-label="Источник"
        disabled={c.busy}
        value={c.source}
        onChange={(e) => c.choose(e.target.value)}
      >
        <option value="">Без контекста</option>
        {s.data.map((x) => (
          <option key={x.id} value={x.id}>
            {x.title}
          </option>
        ))}
      </select>
      {context && <pre>{context}</pre>}
      <textarea
        placeholder="Задать вопрос"
        disabled={c.busy}
        rows={4}
        value={c.text}
        onChange={(e) => c.write(e.target.value)}
      />
      {c.error && <p role="alert">{c.error}</p>}
      <div className="bar">
        {c.busy ? (
          <Button onClick={c.cancel}>Отменить запрос</Button>
        ) : (
          <>
            <Button
              className="primary"
              disabled={!model.trim() || !c.text.trim()}
              onClick={() => void c.ask(model, context)}
            >
              Спросить
            </Button>
            <Button onClick={c.clear}>Очистить</Button>
          </>
        )}
      </div>
    </div>
  );
}
