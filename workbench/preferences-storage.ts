import { useState, useEffect } from "react";

export const read = <T>(key: string, fallback: T): T =>
  JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
export function saved<T>(key: string, initial: T) {
  const [v, set] = useState(() => read(key, initial));
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch {
      alert("Ошибка сохранения " + key);
    }
  }, [v]);
  return [v, set] as const;
}
