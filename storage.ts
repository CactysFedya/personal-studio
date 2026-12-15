import { useEffect, useState } from "react";
import { seed, type RecordItem } from "./model";
let revision = -1;
let initial = "";
let initialDemo = "";
let queue = Promise.resolve();
export async function hydrate() {
  try {
    const response = await requestAPI("/api/workspace", { cache: "no-store" });
    if (
      !response.ok ||
      !response.headers.get("content-type")?.includes("application/json")
    )
      return;
    const remote = await response.json();
    if (!Number.isInteger(remote.revision)) return;
    const local = localStorage.items;
    if (
      remote.revision &&
      local &&
      localStorage.revision != remote.revision &&
      (localStorage.pending || !localStorage.revision)
    ) {
      if (
        !confirm(
          "Есть отдельные локальные изменения. Открыть SQLite, оставив локальную копию в ключе recovered? Отмена открывает только локальную версию.",
        )
      )
        return;
      localStorage.recovered = local;
      localStorage.removeItem("pending");
    }
    revision = remote.revision;
    if (revision && !localStorage.pending) {
      initial = JSON.stringify(remote.items);
      localStorage.items = initial;
      initialDemo = localStorage.demo = JSON.stringify(remote.demo);
      localStorage.revision = String(revision);
    }
  } catch (error) {
    console.warn(error);
  }
}
export function useRecords() {
  const [data, set] = useState<RecordItem[]>(() =>
    localStorage.items
      ? JSON.parse(localStorage.items)
      : seed().map((r) => ({ ...r, demo: true })),
  );
  const [stored, ack] = useState(data);
  const dirty =
    stored === data
      ? []
      : data.filter((x) => !stored.includes(x)).map((x) => x.id);
  const [status, report] = useState(revision < 0 ? "Локально" : "SQLite");
  useEffect(() => {
    const json = JSON.stringify(data);
    try {
      localStorage.items = json;
      if (
        initial === json &&
        !localStorage.pending &&
        localStorage.demo === initialDemo
      )
        return;
      localStorage.pending = "1";
    } catch {
      report("Ошибка локальной записи");
    }
    if (revision < 0) {
      if (localStorage.items === json) ack(data);
      return;
    }
    report("Сохранение…");
    const timer = setTimeout(() => {
      queue = queue.then(async () => {
        try {
          const res = await requestAPI("/api/workspace?revision=" + revision, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              items: data,
              demo: JSON.parse(localStorage.demo || "true"),
            }),
          });
          if (!res.ok) throw Error(String(res.status));
          revision = (await res.json()).revision;
          localStorage.revision = String(revision);
          initial = json;
          initialDemo = localStorage.demo;
          if (localStorage.items === json) {
            localStorage.removeItem("pending");
            ack(data);
            report("SQLite");
          }
        } catch (err) {
          report("Не записано в SQLite · " + err);
        }
      });
    }, 200);
    return () => clearTimeout(timer);
  }, [data]);
  return [data, set, status, dirty] as const;
}
export async function requestAPI(path: string, options: RequestInit = {}) {
  const native = (
    window as Window & {
      __TAURI__?: { core: { invoke: (c: string) => Promise<string> } };
    }
  ).__TAURI__;
  if (!native) return fetch(path, options);
  const [port, token] = (await native.core.invoke("connection")).split(" ");
  if (!/^\d+$/.test(port) || !/^\w{64}$/.test(token)) throw Error("API");
  return fetch("http://127.0.0.1:" + port + path, {
    ...options,
    redirect: "error",
    headers: { ...options.headers, Authorization: "Bearer " + token },
  });
}
