import Link from "next/link";
import { TOOLS } from "@/lib/tools";

const cardClass =
  "ui-box flex h-full gap-3.5 p-4 transition-colors duration-[120ms] hover:bg-[var(--raised)]";

export default function Dashboard() {
  return (
    // From md up the content sits in a left column so the background art on the right stays visible.
    <main className="w-full flex-1 px-4 pb-28 pt-10 sm:px-8 sm:pt-14 md:w-[52vw] md:min-w-[34rem] md:max-w-[46rem] md:pl-[4vw] md:pr-0">
      <header className="flex items-start justify-between gap-4 rounded-3xl bg-[var(--tint)] p-6">
        <div>
          <h1 className="text-5xl tracking-[-0.03em]">Toolbox</h1>
          <p className="mt-2 text-[var(--ink)]/85">
            Small utilities for media, links, and formatting. Most run entirely in
            your browser.
          </p>
        </div>
        <form action="/api/logout" method="post" className="shrink-0">
          <button type="submit" className="bg-[var(--band-line)] px-4 py-2 text-sm font-semibold hover:bg-[var(--raised)]">
            Log out
          </button>
        </form>
      </header>

      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {TOOLS.map((tool) => (
          <li key={tool.href}>
            <Link href={tool.href} className={cardClass}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-[var(--tint)] text-[var(--accent)] [&_svg]:h-[22px] [&_svg]:w-[22px]">
                {tool.icon}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold">{tool.name}</span>
                <span className="mt-0.5 block text-sm leading-snug text-[var(--soft)]">{tool.description}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {/* The side-panel extension, packed from the extension/ folder when the app starts or builds. */}
      <a
        href="/toolbox-companion.zip"
        download="toolbox-companion.zip"
        className="ui-box mt-4 flex flex-wrap items-center justify-between gap-3 p-5 transition-colors duration-[120ms] hover:bg-[var(--raised)]"
      >
        <span className="min-w-0 flex-1 basis-64">
          <span className="font-semibold">Companion extension</span>
          <span className="block text-sm text-[var(--soft)]">
            Download the zip, unzip it, then in Chrome open chrome://extensions, turn on Developer mode and choose Load unpacked.
          </span>
        </span>
        <span className="text-sm font-semibold text-[var(--accent)]">Download</span>
      </a>
    </main>
  );
}
