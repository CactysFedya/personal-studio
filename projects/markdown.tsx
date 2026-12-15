import Markdown from "react-markdown";
import gfm from "remark-gfm";
import highlight from "rehype-highlight";
import { useStudio, saved } from "../workbench/controller";
import type { RecordItem as R } from "../model";
import { Tabs } from "../ui";

export function MarkdownView({ text, base }: { text: string; base?: string }) {
  function resolve(value: string | undefined) {
    if (!value) return;
    try {
      const u = new URL(value, base);
      if (u.protocol === "https:" && !u.username && !u.password) return u.href;
    } catch {}
  }
  return (
    <div className="md">
      <Markdown
        skipHtml
        remarkPlugins={[gfm]}
        rehypePlugins={[highlight]}
        components={{
          a: ({ href, children }) => {
            const url = resolve(href);
            return url ? (
              <a href={url} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ) : (
              <span>{children}</span>
            );
          },
          img: ({ src, alt }) => {
            const url = resolve(typeof src === "string" ? src : "");
            if (
              url &&
              base &&
              url.startsWith("https://github.com/") &&
              url.includes("/blob/")
            ) {
              const u = new URL(url);
              return (
                <img
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  alt={alt}
                  src={
                    "https://raw.githubusercontent.com" +
                    u.pathname.replace("/blob/", "/")
                  }
                />
              );
            }
            return <span>{alt}</span>;
          },
        }}
      >
        {text}
      </Markdown>
    </div>
  );
}
export function MarkdownEditor({
  r,
  source = false,
}: {
  r: R;
  source?: boolean;
}) {
  const s = useStudio(),
    [mode, M] = saved("md:" + r.id, source ? "Markdown" : "Просмотр");
  return (
    <>
      <div className="bar">
        <Tabs
          values={["Markdown", "Просмотр", "Рядом"]}
          value={mode}
          onChange={M}
        />
      </div>
      <div className={mode === "Рядом" ? "mdSplit" : ""}>
        {mode !== "Просмотр" && (
          <textarea
            className="mdSource"
            aria-label="Markdown"
            placeholder="Описание в Markdown"
            value={r.body}
            onChange={(e) => s.update(r, { body: e.target.value })}
          />
        )}
        {mode !== "Markdown" && (
          <MarkdownView text={r.body || "Описание пока не добавлено."} />
        )}
      </div>
    </>
  );
}
