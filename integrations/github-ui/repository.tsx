import { useStudio } from "../../workbench/controller";
import type { RecordItem as R } from "../../contracts/workspace";
import { Button } from "../../ui";
import { Star, GitBranch, RefreshCw } from "lucide-react";
import { RepositoryItem } from "../../modules/repositories";
import { repoId, defaults } from "../store";
import { External } from "./shared";
import { Remote } from "./remote";
import { Technical } from "./technical";
import { Journal } from "./journal";

export function RepoCard({ r }: { r: R }) {
  const s = useStudio(),
    repo = s.git.repos.find((x) => repoId(x.id) === r.id);
  if (!repo)
    return r.id.startsWith("github:") ? (
      <Remote r={r} />
    ) : (
      <RepositoryItem r={r} />
    );
  return (
    <div className="gitPanel">
      <div className="heading">
        <GitBranch />
        <h1>{r.title}</h1>
        <i />
        <button onClick={() => s.update(r, { star: !r.star })}>
          <Star fill={r.star ? "currentColor" : "none"} />
        </button>
        <Button disabled={!!s.git.busy} onClick={() => s.git.sync(r.id)}>
          <RefreshCw />
          Обновить
        </Button>
      </div>
      <p>{repo.description}</p>
      <p>
        {[
          repo.visibility,
          repo.language,
          repo.default_branch,
          repo.topics?.join(", "),
          Object.keys(repo.permissions || {})
            .filter((k) => repo.permissions?.[k])
            .join(", "),
        ]
          .filter(Boolean)
          .join(" · ")}{" "}
        <External url={repo.html_url} />
      </p>
      <div className="bar">
        <Button
          onClick={() =>
            s.add("projects", "", undefined, {
              title: repo.name,
              links: [r.id],
              meta: {
                icon: "Код",
                auto: repo.settings.auto ? "1" : "0",
                importKinds: (repo.settings.categories || defaults).join(","),
              },
            })
          }
        >
          Создать проект
        </Button>
        {s.data
          .filter((x) => x.type === "projects" && x.links?.includes(r.id))
          .map((x) => (
            <button key={x.id} onClick={() => s.open(x.id)}>
              {x.title}
            </button>
          ))}
      </div>
      <Technical repos={[repo]} scope={r.id} />
      <Journal ids={[repo.id]} />
    </div>
  );
}
