export const stamp = (s?: string) => (s ? new Date(s).toLocaleString("ru") : "—");
export function External({ url, text = "GitHub ↗" }: { url?: string; text?: string }) {
  return url?.startsWith("https://github.com/") ? (
    <a target="_blank" rel="noopener noreferrer" href={url}>
      {text}
    </a>
  ) : null;
}
