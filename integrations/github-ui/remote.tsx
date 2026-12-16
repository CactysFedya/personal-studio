import { useStudio } from "../../workbench/controller";
import type { RecordItem as R } from "../../contracts/workspace";
import { Button } from "../../ui";
import { MarkdownView } from "../../projects/markdown";
import { rowId, repoId, kinds, type Row } from "../store";
import { useCachePage } from "../cache-page";
import { External, stamp } from "./shared";
import { Participants } from "./participants";

export function Remote({ r }: { r: R }) {
  const s = useStudio(),
    x = s.git.rows.find((v) => rowId(v) === r.id);
  return x ? <RemoteContent key={r.id} r={r} x={x} /> : null;
}

function RemoteContent({r, x}: {r: R; x: Row}) {
  const s = useStudio();
  const details = useCachePage(x.repo, "detail", "", "", s.git.revision,
    {uid: x.id, enabled: x.kind === "pulls"});
  const detail = details.page?.rows[0];
  const thread = useCachePage(x.repo, "comments", "", "", s.git.revision,
    {issue: x.number, enabled: !!x.number && ["issues", "pulls"].includes(x.kind)});
  const comments = thread.page?.rows ?? [];
  return (
    <div className="gitPanel">
      <div className="bar">
        <button onClick={() => s.open(repoId(x.repo))}>{r.meta?.repo}</button>
        {kinds[x.kind]} {x.number && "#" + x.number} · {x.state || x.branch}{" "}
        <External url={x.url} />
        <i />
        <Button onClick={() => s.inspect(r.id)}>Свойства</Button>
      </div>
      <h1>{x.title}</h1>
      <p>
        {x.stale ? "Нет в последней выборке · " : ""}Только чтение ·{" "}
        {x.author?.login} {x.head && x.head + " → " + x.base}{" "}
        {x.labels?.join(" · ")} {x.milestone} {x.updated?.slice(0, 10)}
      </p>
      {x.created_at && (
        <small>
          Создано {stamp(x.created_at)} · {x.state_reason}
        </small>
      )}
      {x.kind === "pulls" && (
        <>
          <Button
            disabled={!!s.git.busy}
            onClick={() => s.git.call("sync", { repo: x.repo, pull: x.number })}
          >
            Загрузить ревью, проверки и файлы
          </Button>
          {details.loading && <small>Чтение ревью…</small>}
          {details.error && <p className="error">{details.error}</p>}
          {detail && (
            <details open>
              <summary>
                Ревизия {detail.sha?.slice(0, 8)} ·{" "}
                {detail.sha !== x.sha
                  ? "Устарела"
                  : detail.mergeable == null
                    ? "Слияние не проверено"
                    : detail.mergeable
                      ? "Без конфликтов"
                      : "Есть конфликты"}
              </summary>
              {detail.checks?.map((c, i) => (
                <p key={i}>
                  {c.name} · {c.status}
                </p>
              )) ?? <p>Проверки недоступны</p>}
              {detail.reviews?.map((v, i) => (
                <div key={i}>
                  <b>
                    {v.author?.login} · {v.state}
                  </b>
                  <MarkdownView text={v.body} />
                </div>
              ))}
              {detail.files?.map((f) => (
                <p key={f.name}>
                  {f.name} +{f.added} −{f.removed}
                </p>
              ))}
            </details>
          )}
        </>
      )}
      <MarkdownView text={r.body} base={x.url} />
      {thread.loading && !!x.number && <small>Чтение комментариев…</small>}
      {thread.error && <p className="error">{thread.error}</p>}
      {comments.map((c) => (
        <div key={c.id}>
          <h3>
            {c.author?.login} · {stamp(c.updated)}
          </h3>
          <MarkdownView text={c.body || ""} />
        </div>
      ))}
      {(thread.number > 1 || thread.page?.next != null) && (
        <div className="bar">
          <button disabled={thread.loading || thread.number === 1} onClick={thread.previous}>Назад</button>
          <small>Комментарии · страница {thread.number}</small>
          <button disabled={thread.loading || thread.page?.next == null} onClick={thread.next}>Далее</button>
        </div>
      )}
      <Participants rows={[x]} />
      <h3>Личные заметки</h3>
      <textarea
        aria-label="Личные заметки"
        value={r.details || ""}
        onChange={(e) => s.update(r, { details: e.target.value })}
      />
    </div>
  );
}
