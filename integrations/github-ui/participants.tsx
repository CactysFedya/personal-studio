import { useStudio } from "../../workbench/controller";
import { item } from "../../model";
import { identity, type User, type Row } from "../store";
import { External } from "./shared";

export function Participants({ rows }: { rows: Row[] }) {
  const s = useStudio(),
    users = new Map<string, User & { roles: Set<string> }>();
  function add(u: User | undefined, role: string) {
    if (!u) return;
    if (!users.has(u.id)) users.set(u.id, { ...u, roles: new Set() });
    users.get(u.id)!.roles.add(role);
  }
  for (const x of rows) {
    if (x.login) {
      const user = { login: x.login, id: x.id, avatar: x.avatar || "" };
      const roles = x.kind === "participant-summary" ? x.roles || [] : [x.roles?.join(", ") || "Участник"];
      roles.forEach((role) => add(user, role));
    }
    add(x.author, "Автор");
    x.assignees?.forEach((u) => add(u, "Исполнитель"));
    x.reviewers?.forEach((u) => add(u, "Ревью"));
  }
  return (
    <>
      {rows.some((r) => r.partial) && <p>Нет доступа к collaborators</p>}
      {!users.size && <p>Нет данных об участниках</p>}
      {[...users.values()].map((u) => {
        const uid = identity(u),
          people = s.data.filter((x) => x.type === "people"),
          p = people.find((x) => x.identities?.includes(uid));
        function bind(id: string) {
          if (p && !confirm("Изменить связь с " + p.title + "?")) return;
          const rec = id === "new" ? item("people", u.login) : null;
          s.setData((old) =>
            (rec ? [rec, ...old] : old).map((x) =>
              x.id === (rec?.id || id)
                ? {
                    ...x,
                    demo: false,
                    identities: [...new Set([...(x.identities || []), uid])],
                  }
                : x.identities?.includes(uid)
                  ? { ...x, identities: x.identities.filter((i) => i !== uid) }
                  : x,
            ),
          );
        }
        return (
          <div className="bar" key={uid}>
            <External
              url={"https://github.com/" + u.login}
              text={"@" + u.login}
            />
            <small>{[...u.roles].join(" · ")}</small>
            <i />
            {p && <button onClick={() => s.open(p.id)}>{p.title}</button>}
            <select
              aria-label={"Связь " + u.login}
              value={p?.id || ""}
              onChange={(e) => bind(e.target.value)}
            >
              <option value="">{p ? "Отвязать" : "Связать с человеком"}</option>
              <option value="new">Создать контакт</option>
              {people.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title}
                </option>
              ))}
            </select>
          </div>
        );
      })}
    </>
  );
}
