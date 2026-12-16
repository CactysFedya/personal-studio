import { useStudio } from "../../workbench/controller";
import { Rows } from "../../workbench/rows";
import { Button } from "../../ui";
import { Plus } from "lucide-react";
import { Remote } from "../../integrations/github-ui/remote";
import { Attachments } from "../properties";
import { Title, Description, Complete, Lines, History, type Props } from "../shared/record-fields";

export function TaskCard({ r }: Props) {
  const s = useStudio();
  return (
    <div className="record">
      {r.id.startsWith("github:") ? (
        <Remote r={r} />
      ) : (
        <>
          <Title r={r} />
          <Complete r={r} />
          <Description r={r} />
        </>
      )}
      <Lines r={r} field="checklist" title="Чек-лист" />
      <h3>
        Подзадачи
        <i />
        <Button
          onClick={() => s.add("tasks", r.project, r.date, { parent: r.id })}
        >
          <Plus />
          Подзадача
        </Button>
      </h3>
      <Rows rows={s.data.filter((x) => x.parent === r.id)} />
      <Lines r={r} field="comments" title="Комментарии" />
      <Attachments r={r} />
      <History r={r} />
    </div>
  );
}
