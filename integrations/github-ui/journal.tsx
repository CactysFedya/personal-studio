import { useStudio } from "../../workbench/controller";
import { stamp } from "./shared";

export function Journal({ ids }: { ids?: string[] }) {
  const { git } = useStudio();
  const jobs = git.jobs.filter((job) => !ids || ids.includes(job.repo));
  const active = jobs.filter((job) => job.status === "queued" || job.status === "running");
  const history = jobs.filter((job) => job.status === "completed" || job.status === "failed").slice(0, 10);
  const statuses = { queued: "В очереди", running: "В работе", completed: "Завершено", failed: "Ошибка" };
  const actions: Record<string, string> = {
    sync: "Синхронизация", connect: "Подключение", disconnect: "Отключение",
    refresh: "Каталог", register: "Добавление", pause: "Пауза", clear: "Очистка кеша",
  };
  return (
    <div className="gitPanel">
      <h3>Журнал синхронизации</h3>
      <h4>Очередь операций</h4>
      {!git.jobsOnline && <p>Статус очереди недоступен</p>}
      <p>В очереди · {active.filter((j) => j.status === "queued").length} · В работе · {active.filter((j) => j.status === "running").length}</p>
      {[...active, ...history].map((job) => (
        <div className="bar" key={job.id}>
          <small>{stamp(job.finished || job.started || job.queued)}</small>
          <span>{actions[job.action] || job.action} · {git.repos.find((r) => r.id === job.repo)?.full_name || job.repo || "Аккаунт"}</span>
          <i />
          <small>{job.source === "auto" ? "Авто" : "Вручную"} · {statuses[job.status]}</small>
        </div>
      ))}
      {!jobs.length && git.jobsOnline && <p>Операций в текущем сеансе нет</p>}
      <pre className="gitlog">
        {git.events
          .filter((e) => !ids || ids.includes(e.repo))
          .map((e) =>
            [
              stamp(e.stamp),
              git.repos.find((r) => r.id === e.repo)?.full_name,
              e.message,
            ].join("  "),
          )
          .join("\n") || "Операций пока нет"}
      </pre>
    </div>
  );
}
