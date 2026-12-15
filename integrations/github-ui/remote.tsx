import { useStudio } from "../../workbench/controller";
import type { RecordItem as R } from "../../contracts/workspace";
import { Button } from "../../ui";
import { MarkdownView } from "../../projects/markdown";
import { rowId, repoId, kinds } from "../store";
import { External, stamp } from "./shared";
import { Participants } from "./participants";

export function Remote({ r }: { r: R }) {
  const s = useStudio(),
    x = s.git.rows.find((v) => rowId(v) === r.id);
  if (!x) return null;
  const detail = s.git.rows.find(
    (d) => d.repo === x.repo && d.kind === "detail" && d.id === x.id,
  );
  const comments = s.git.rows.filter(
    (c) =>
      c.repo === x.repo &&
      c.kind === "comments" &&
      c.issue_url?.endsWith("/" + x.number),
  );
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
      {comments.map((c) => (
        <div key={c.id}>
          <h3>
            {c.author?.login} · {stamp(c.updated)}
          </h3>
          <MarkdownView text={c.body || ""} />
        </div>
      ))}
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
