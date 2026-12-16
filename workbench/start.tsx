import {
  Layers,
  Search,
  Settings,
  Command,
  LayoutDashboard,
  ListChecks,
} from "lucide-react";
import { useStudio } from "./controller";
export function Welcome() {
  const s = useStudio();
  return (
    <div className="welcome">
      <div>
        <Layers className="mark" />
        <h1>Personal Studio</h1>
        <p>Личная рабочая среда для планирования, проектов и знаний</p>
        <div className="welcomeLinks">
          <div>
            <h3>Начало работы</h3>
            <button onClick={() => s.open("home")}>
              <LayoutDashboard />
              Мой день
            </button>
            <button onClick={() => s.open("tasks")}>
              <ListChecks />
              Задачи
            </button>
            <button onClick={() => s.palette("search")}>
              <Search />
              Поиск<kbd>Ctrl K</kbd>
            </button>
            <button onClick={() => s.palette("commands")}>
              <Command />
              Палитра команд<kbd>Ctrl Shift P</kbd>
            </button>
            <button onClick={() => s.open("settings")}>
              <Settings />
              Настройки
            </button>
          </div>
          {s.recent.some((id) => s.get(id)) && (
            <div>
              <h3>Недавние объекты</h3>
              {s.recent
                .filter((id) => s.get(id))
                .slice(0, 6)
                .map((id) => (
                  <button key={id} onClick={() => s.open(id)}>
                    {s.title(id)}
                  </button>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
