"use client";

import { useEffect, useState } from "react";

/**
 * The hero: an invented phishing email (made-up company, made-up domain) that marks
 * its own tells one after another when the page opens, then lets the visitor pick one.
 * Respects reduced motion by showing every tell at once.
 */
const tells = [
  { id: "sender", label: "Lookalike sender", note: "brightwell-hr.co is not brightwell.co.uk." },
  { id: "greeting", label: "No name", note: "Payroll knows who you are. “Dear employee” doesn’t." },
  { id: "pressure", label: "A deadline", note: "Pressure is there to stop you checking." },
  { id: "link", label: "Where the link goes", note: "The button says Brightwell. The address says otherwise." },
] as const;

type TellId = (typeof tells)[number]["id"];

const REAL_URL = "https://brightwell-hr.co/verify?id=88213";

export function PhishDemo() {
  const [shown, setShown] = useState(0);
  const [picked, setPicked] = useState<TellId | null>(null);
  const [hoverLink, setHoverLink] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(tells.length);
      return;
    }
    let n = 0;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      n += 1;
      setShown(n);
      if (n < tells.length) timer = setTimeout(step, 1100);
    };
    timer = setTimeout(step, 900);
    return () => clearTimeout(timer);
  }, []);

  const on = (id: TellId) => (picked ? picked === id : tells.findIndex((t) => t.id === id) < shown);
  const done = shown >= tells.length;
  const note = picked ? tells.find((t) => t.id === picked)?.note : done ? "Four checks. Two seconds. That habit is what the training builds." : "Reading it the way your customers will learn to…";
  const showUrl = hoverLink || on("link");

  return (
    <figure className="relative">
      <div className="chamfer bg-rim p-px">
        <div className="chamfer bg-panel">
          {/* Window bar */}
          <div className="flex items-center gap-2 border-b border-rim px-5 py-3 text-xs text-fog">
            <span className="h-2 w-2 rounded-full bg-rim" />
            <span className="h-2 w-2 rounded-full bg-rim" />
            <span className="h-2 w-2 rounded-full bg-rim" />
            <span className="ml-2">Inbox</span>
            <span className="ml-auto">09:12</span>
          </div>

          <div className="px-5 pb-5 pt-5 sm:px-7">
            <p className="text-lg font-semibold leading-snug text-paper">Action needed: confirm your bank details</p>
            <p className="mt-2 text-sm text-fog">
              Brightwell Payroll{" "}
              <span className="tell rounded-sm px-0.5 font-mono text-[13px] text-paper" data-on={on("sender")}>
                &lt;payroll@brightwell-hr.co&gt;
              </span>
            </p>

            <div className="mt-5 flex flex-col gap-3 text-[15px] leading-relaxed text-paper/90">
              <p>
                <span className="tell rounded-sm px-0.5" data-on={on("greeting")}>
                  Dear employee,
                </span>
              </p>
              <p>
                We are moving to a new payroll system. Please confirm your bank details{" "}
                <span className="tell rounded-sm px-0.5" data-on={on("pressure")}>
                  before 3pm today or this month&apos;s salary will be delayed
                </span>
                .
              </p>
              <p>
                <span
                  className="tell inline-block rounded-sm p-0.5"
                  data-on={on("link")}
                  onMouseEnter={() => setHoverLink(true)}
                  onMouseLeave={() => setHoverLink(false)}
                >
                  <span
                    // Not a real link: it goes nowhere on purpose.
                    role="img"
                    aria-label="A button labelled Confirm bank details"
                    className="chamfer-sm inline-flex h-9 cursor-default items-center bg-[#2f6fde] px-4 text-sm font-semibold text-white"
                  >
                    Confirm bank details
                  </span>
                </span>
              </p>
              <p className="text-fog">Brightwell HR Team</p>
            </div>
          </div>

          {/* Status bar: where the link really goes, as a browser shows it on hover. */}
          <div className="flex h-9 items-center border-t border-rim px-5 font-mono text-xs text-fog" aria-live="polite">
            <span className={`truncate transition-opacity duration-300 ${showUrl ? "opacity-100" : "opacity-0"}`}>
              {REAL_URL}
            </span>
          </div>
        </div>
      </div>

      <figcaption className="mt-5">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Tells in this email">
          {tells.map((t, i) => {
            const active = picked === t.id;
            const revealed = i < shown;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPicked(active ? null : t.id)}
                className={`chamfer-sm h-8 px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-flag ${
                  active
                    ? "bg-flag text-night"
                    : revealed
                      ? "bg-flag/15 text-paper hover:bg-flag/25"
                      : "bg-rim/60 text-fog"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <p className="mt-3 min-h-6 text-sm text-fog" aria-live="polite">
          {note}
        </p>
      </figcaption>
    </figure>
  );
}
