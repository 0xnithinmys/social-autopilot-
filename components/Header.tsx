"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { logout } from "@/app/(auth)/actions";
import { runway, type Plan } from "@/lib/plan";
import Bell from "./Bell";
import { IconBrand, IconCalendar, IconHome, IconList, IconPlus, IconPosts } from "./icons";
import { Beta, KiteMark, Spool } from "./Kite";
import { useLive } from "./Live";
import { openTopUp } from "./TopUp";

const PAGES = [
  { href: "/", label: "Home", Icon: IconHome },
  { href: "/posts", label: "Posts", Icon: IconPosts },
  { href: "/topics", label: "Topics", Icon: IconList },
  { href: "/plan", label: "Plan", Icon: IconCalendar },
  { href: "/brand", label: "Brand", Icon: IconBrand },
];
const isOn = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));
const Wait = () => <i className={useLinkStatus().pending ? "wait on" : "wait"} aria-hidden="true" />;

export default function Header({ name, email, admin, plan, platforms }: { name: string; email: string; admin: boolean; plan: Plan; platforms: number }) {
  const path = usePathname();
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => menu.current?.hidePopover?.(), [path]);
  return (
    <>
      <header className="top">
        <div className="top-in">
          <Link href="/" className="logo" aria-label="Guava Kite beta, home">
            <KiteMark size={30} />
            Guava Kite
            <Beta />
          </Link>
          <nav aria-label="Main">
            {PAGES.map(({ href, label }) => (
              <Link key={href} href={href} aria-current={isOn(path, href) ? "page" : undefined}>
                {label}
                <Wait />
              </Link>
            ))}
          </nav>
          <div className="top-end">
            <Credits plan={plan} platforms={platforms} />
            <Link href="/create" className="btn ink top-create">
              <IconPlus size={16} /> Create
            </Link>
            <Bell />
            <button type="button" className="me" popoverTarget="menu" aria-label="Your account">
              {name.trim()[0]?.toUpperCase() ?? "K"}
            </button>
          </div>
        </div>
        <div id="menu" popover="auto" className="pop menu" ref={menu}>
          <p>
            <b>{name}</b>
            <span>{email}</span>
          </p>
          <Link href="/brand" className="only-small">Brand</Link>
          <Link href="/billing">Credits and payments</Link>
          <Link href="/settings">Settings</Link>
          {admin && <Link href="/admin">Admin</Link>}
          <form action={logout}>
            <button>Sign out</button>
          </form>
        </div>
      </header>
      <nav className="tabbar" aria-label="Main">
        {[PAGES[0], PAGES[1], { href: "/create", label: "Create", Icon: IconPlus }, PAGES[2], PAGES[3]].map(({ href, label, Icon }) => (
          <Link key={href} href={href} aria-current={isOn(path, href) ? "page" : undefined} className={href === "/create" ? "mid" : ""}>
            <Icon size={21} />
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}

/** Credits, always in sight and always one click from a recharge. */
function Credits({ plan, platforms }: { plan: Plan; platforms: number }) {
  const { credits } = useLive();
  const shown = useCount(credits);
  const { days } = runway(credits, plan, platforms);
  return (
    <button type="button" className={`credits${days <= 5 ? " low" : ""}`} onClick={openTopUp} aria-label={`${credits} credits, about ${days} days of posts. Add credits`}>
      <Spool fill={days / 40} size={26} />
      <b>{shown.toLocaleString("en-IN")}</b>
      <span>{days <= 0 ? "Recharge" : `${days} ${days === 1 ? "day" : "days"}`}</span>
      <i aria-hidden="true">
        <IconPlus size={14} />
      </i>
    </button>
  );
}

/** Counts from the old number to the new one. */
function useCount(to: number) {
  const [n, setN] = useState(to);
  const from = useRef(to);
  useEffect(() => {
    const a = from.current;
    from.current = to;
    if (a === to || matchMedia("(prefers-reduced-motion: reduce)").matches) return setN(to);
    const t0 = performance.now();
    let id = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 900);
      setN(Math.round(a + (to - a) * (1 - (1 - k) ** 3)));
      if (k < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [to]);
  return n;
}
