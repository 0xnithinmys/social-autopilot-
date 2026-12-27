"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { readNews } from "@/app/actions";
import type { News, Todo } from "@/lib/notices";
import { IconBell } from "./icons";
import { useLive } from "./Live";
import { openTopUp } from "./TopUp";

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - +new Date(iso)) / 60_000));
  if (m < 1) return "now";
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.round(m / 60)} h`;
  return `${Math.round(m / 1440)} d`;
};

/** What needs you on top, what happened below. */
export default function Bell() {
  const { fresh, seen } = useLive();
  const path = usePathname();
  const box = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<{ todos: Todo[]; news: News[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const close = () => box.current?.hidePopover?.();
  useEffect(close, [path]);
  const opened = (e: React.ToggleEvent<HTMLDivElement>) => {
    if (e.newState !== "open") return;
    setFailed(false);
    readNews().then((d) => (setData(d), seen()), () => setFailed(true));
  };
  return (
    <>
      <button type="button" className={`icon-btn bell${fresh ? " ring" : ""}`} popoverTarget="news" aria-label={fresh ? `Notifications, ${fresh} new` : "Notifications"}>
        <IconBell size={20} />
        {fresh > 0 && <em>{fresh > 9 ? "9+" : fresh}</em>}
      </button>
      <div id="news" popover="auto" className="pop news" ref={box} onToggle={opened}>
        {!data ? (
          <p className="news-none">{failed ? "Notifications could not be loaded. Close this and try again." : "Loading..."}</p>
        ) : (
          <>
            {data.todos.length > 0 && (
              <ul className="todo">
                {data.todos.map((t) => (
                  <li key={t.id} className={t.tone}>
                    <div>
                      <b>{t.title}</b>
                      <span>{t.text}</span>
                    </div>
                    {t.href === "topup" ? (
                      <button type="button" className="btn credit sm" onClick={() => (close(), openTopUp())}>
                        {t.label}
                      </button>
                    ) : (
                      <Link className="btn sm" href={t.href} onClick={close}>
                        {t.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {data.news.length ? (
              <ol className="happened">
                {data.news.map((n) => {
                  const inner = (
                    <>
                      <i className={`mark ${n.kind}`} aria-hidden="true" />
                      <span>
                        <b>{n.title}</b>
                        {n.text && <small>{n.text}</small>}
                      </span>
                      <time dateTime={n.at}>{ago(n.at)}</time>
                    </>
                  );
                  return (
                    <li key={n.id} className={n.fresh ? "fresh" : ""}>
                      {n.href ? (
                        <Link href={n.href} onClick={close}>
                          {inner}
                        </Link>
                      ) : (
                        <div>{inner}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="news-none">Nothing yet. You will hear from Kite when a post is ready or published.</p>
            )}
          </>
        )}
      </div>
    </>
  );
}
