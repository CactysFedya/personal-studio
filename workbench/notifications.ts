import { saved } from "./preferences-storage";
import { appendNotification, countsAsUnread } from "./policies";

export function useNotifications() {
  const [logs, log] = saved<string[]>("history", []);
  const [unread, count] = saved("unread", 0);
  function notify(text: string) {
    if (countsAsUnread(text)) count((n) => n + 1);
    const time = new Date().toLocaleTimeString("ru");
    log((list) => appendNotification(list, text, time));
  }
  return { logs, log, unread, count, notify };
}
