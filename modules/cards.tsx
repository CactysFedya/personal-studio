// Compatibility entry point; implementations belong to functional modules.
export { Title, Meta, Description, type Props } from "./shared/record-fields";
export { TaskCard } from "./tasks/card";
export { EventCard } from "./calendar/card";
export { ProjectList } from "./projects/list";
export { ProjectCard, PersonCard, People } from "./people/cards";
export { ReminderCard, Timeline } from "./reminders/cards";
export { Ideas, IdeaCard } from "./ideas/cards";
