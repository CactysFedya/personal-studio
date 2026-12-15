import { useStudio } from "../../workbench/controller";
import { stamp } from "./shared";

export function Journal({ ids }: { ids?: string[] }) {
  const { git } = useStudio();
  return (
    <div className="gitPanel">
      <h3>Журнал синхронизации</h3>
      {git.busy > 0 && <p>В очереди и в работе · {git.busy}</p>}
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
