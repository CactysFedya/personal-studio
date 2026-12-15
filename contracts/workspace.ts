// Compatibility DTO for SQLite snapshots, import/export and generic editors.
// New business logic should use domain models rather than this transport shape.
export type RecordItem = {
  id: string;
  type: string;
  title: string;
  date: string;
  time: string;
  project: string;
  body: string;
  done: boolean;
  color: string;
  star: boolean;
  priority: string;
  folder?:string; links?:string[];identities?:string[];
  meta?: Record<string, string>;
  files?: { name: string; data: string }[];
  demo?: boolean;
  status?: string;
  person?: string;
  parent?: string;
  tags?: string;
  checklist?: string;
  comments?: string;
  history?: string[];
  depends?: string;
  repeat?: string;
  alarm?: string;
  fired?: string;
  calendar?: string;
  details?: string;
  place?: string;
  endDay?: string;
  allDay?: boolean;
  link?: string;
  milestone?: string;
};
