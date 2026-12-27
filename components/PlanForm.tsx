"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import type { ActionState } from "@/app/actions";
import { addDays, cleanPlan, describePlan, isPostingDay, MAX_PER_DAY, monthly, type Plan, runway, weekdayOf } from "@/lib/plan";
import { creditsFor, type Kind, KIND_IDS, KINDS, PACKS, rupees } from "@/lib/pricing";
import { KindArt } from "./Kite";
import { Back } from "./Back";
import Form from "./Form";
import { Say } from "./Say";

const ZONES = [["Asia/Kolkata", "India"], ["Asia/Dubai", "UAE"], ["Asia/Riyadh", "Saudi Arabia"], ["Asia/Singapore", "Singapore"], ["Europe/London", "United Kingdom"], ["America/New_York", "US Eastern"], ["America/Los_Angeles", "US Pacific"], ["Australia/Sydney", "Sydney"]] as const;
const WEEK = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [0, "Sun"]] as const;
const START = ["09:00", "13:00", "17:00"];

/** How often, what and when to post, with the next five weeks drawn as you choose. */
export default function PlanForm({ plan: saved, timeZone, platforms, credits, today, action, submit, busy, back }: {
  plan: Plan; timeZone: string; platforms: number; credits: number; today: string; action: (prev: ActionState, form: FormData) => Promise<ActionState>; submit: string; busy: string; back?: boolean;
}) {
  const [state, run, pending] = useActionState(action, null);
  const [p, setP] = useState<Plan>(saved);
  const [fixed, setFixed] = useState(saved.times.length > 0);
  const [times, setTimes] = useState<string[]>(START.map((t, i) => saved.times[i] ?? t));
  const [tz, setTz] = useState(timeZone);
  const [all, setAll] = useState<string[]>([]);
  // The full list differs between server and browser, so it is added after loading.
  useEffect(() => setAll(Intl.supportedValuesOf?.("timeZone") ?? []), []);
  const set = (x: Partial<Plan>) => setP((o) => ({ ...o, ...x }));
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const perDay = p.mode === "every" ? 1 : p.perDay;
  const plan = useMemo(() => cleanPlan({ ...p, perDay, times: fixed ? times.slice(0, perDay) : [] }), [p, perDay, fixed, times]);
  const others = all.filter((z) => !ZONES.some(([x]) => x === z));
  // The button always works; what is missing is said in words, here and by the server.
  const missing = !p.kinds.length ? "Tick at least one kind of post." : p.mode === "weekdays" && !p.weekdays.length ? "Choose at least one day." : "";
  const twice = fixed && new Set(times.slice(0, perDay)).size < perDay;

  return (
    <Form action={run} className="plan">
      <input type="hidden" name="plan" value={JSON.stringify({ ...plan, kinds: p.kinds, weekdays: p.weekdays })} />
      <input type="hidden" name="timeZone" value={tz} />
      <div className="form">
        <fieldset>
          <legend>How often?</legend>
          <div className="tabs" role="radiogroup" aria-label="How often">
            {([["daily", "Every day"], ["weekdays", "On chosen days"], ["every", "Every few days"]] as const).map(([id, name]) => (
              <label key={id}>
                <input type="radio" name="mode" checked={p.mode === id} onChange={() => set({ mode: id })} />
                <span>{name}</span>
              </label>
            ))}
          </div>
          {p.mode === "weekdays" && (
            <div className="days" role="group" aria-label="Posting days">
              {WEEK.map(([d, n]) => (
                <label key={d}>
                  <input type="checkbox" checked={p.weekdays.includes(d)} onChange={() => set({ weekdays: toggle(p.weekdays, d) })} />
                  <span>{n}</span>
                </label>
              ))}
            </div>
          )}
          {p.mode === "every" ? (
            <label className="say-line">
              One post every <input type="number" min={2} max={30} value={p.every} onChange={(e) => set({ every: Number(e.target.value) })} aria-label="Days between posts" /> days
            </label>
          ) : (
            <div className="tabs" role="radiogroup" aria-label="Posts on each posting day">
              {Array.from({ length: MAX_PER_DAY }, (_, i) => i + 1).map((n) => (
                <label key={n}>
                  <input type="radio" name="perDay" checked={p.perDay === n} onChange={() => set({ perDay: n })} />
                  <span>{n === 1 ? "Once a day" : n === 2 ? "Twice a day" : `${n} times a day`}</span>
                </label>
              ))}
            </div>
          )}
        </fieldset>

        <fieldset>
          <legend>Which kinds?</legend>
          <p>Tick every kind you want. Kite takes turns between them, and leans towards the ones your audience likes.</p>
          <div className="kinds small">
            {KIND_IDS.map((k: Kind) => (
              <label key={k}>
                <input type="checkbox" checked={p.kinds.includes(k)} onChange={() => set({ kinds: toggle(p.kinds, k) })} />
                <i className="tick-mark" aria-hidden="true" />
                <KindArt kind={k} />
                <b>{KINDS[k].name}</b>
                <span>{creditsFor(k, platforms)} credits</span>
              </label>
            ))}
          </div>
          <div className="row">
            <p className={p.kinds.length ? "quiet" : "msg bad"} aria-live="polite">
              {p.kinds.length ? `${p.kinds.length} of ${KIND_IDS.length} chosen` : "Nothing is ticked. Tick at least one kind to continue."}
            </p>
            {p.kinds.length < KIND_IDS.length && (
              <button type="button" className="btn sm" onClick={() => set({ kinds: [...KIND_IDS] })}>
                Choose all
              </button>
            )}
          </div>
        </fieldset>

        <fieldset>
          <legend>What time?</legend>
          <div className="tabs" role="radiogroup" aria-label="What time">
            <label>
              <input type="radio" name="when" checked={!fixed} onChange={() => setFixed(false)} />
              <span>Kite finds the best time</span>
            </label>
            <label>
              <input type="radio" name="when" checked={fixed} onChange={() => setFixed(true)} />
              <span>I choose</span>
            </label>
          </div>
          <div className="row">
            {fixed &&
              times.slice(0, perDay).map((t, i) => (
                <div className="field" key={i}>
                  <label htmlFor={`t${i}`}>{perDay === 1 ? "Time" : `Post ${i + 1}`}</label>
                  <input id={`t${i}`} type="time" value={t} required onChange={(e) => setTimes((o) => o.map((x, j) => (j === i ? e.target.value : x)))} />
                </div>
              ))}
            <div className="field">
              <label htmlFor="tz">Time zone</label>
              <select id="tz" value={tz} onChange={(e) => setTz(e.target.value)}>
                {!ZONES.some(([z]) => z === tz) && !others.includes(tz) && <option value={tz}>{tz}</option>}
                {ZONES.map(([z, n]) => (
                  <option key={z} value={z}>
                    {n}
                  </option>
                ))}
                {others.length > 0 && (
                  <optgroup label="All time zones">
                    {others.map((z) => (
                      <option key={z} value={z}>
                        {z.replace(/_/g, " ")}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
          </div>
          {twice && <p className="quiet">Two posts have the same time, so Kite will find the times instead.</p>}
        </fieldset>
      </div>

      <aside className="plan-side">
        <Weeks plan={{ ...plan, anchor: saved.mode === "every" && saved.every === plan.every ? plan.anchor : today }} today={today} credits={credits} platforms={platforms} />
        {missing && <p className="msg bad">{missing}</p>}
        <div className="plan-go">
          <button className="btn ink big wide" disabled={pending}>
            {pending ? busy : submit}
          </button>
          {back && <Back disabled={pending} />}
        </div>
        {!missing && <Say state={state} />}
      </aside>
    </Form>
  );
}

/** Five weeks from this Monday: a kite for every post, pale once the credits have run out. */
function Weeks({ plan, today, credits, platforms }: { plan: Plan; today: string; credits: number; platforms: number }) {
  const first = addDays(today, -((weekdayOf(today) + 6) % 7));
  const m = monthly(plan, platforms);
  let left = runway(credits, plan, platforms).posts;
  return (
    <div className="weeks" aria-live="polite">
      <h2>{describePlan(plan)}</h2>
      <div className="weeks-grid" aria-hidden="true">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <b key={i}>{d}</b>
        ))}
        {Array.from({ length: 35 }, (_, i) => {
          const day = addDays(first, i);
          const n = day >= today && isPostingDay(plan, day) ? plan.perDay : 0;
          return (
            <span key={day} className={day === today ? "today" : day < today ? "past" : ""}>
              {Number(day.slice(8))}
              <i>
                {Array.from({ length: n }, (_, j) => (
                  <em key={j} className={left-- > 0 ? "" : "bare"} />
                ))}
              </i>
            </span>
          );
        })}
      </div>
      <p>
        About {m.posts} posts and {m.credits} credits a month, around <b>{rupees(Math.round((m.credits * PACKS.growth.inr) / PACKS.growth.credits) * 100)}</b> at the {PACKS.growth.name} price.
      </p>
    </div>
  );
}
