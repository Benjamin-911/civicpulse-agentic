import Link from "next/link";

const NAV = [
  { href: "/", label: "Report" },
  { href: "/ask", label: "Ask the desk", fullReload: true },
  { href: "/console", label: "Agency console" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/architecture", label: "Architecture" },
] as const;

function PulseMark() {
  return (
    <svg
      aria-hidden="true"
      width="30"
      height="30"
      viewBox="0 0 30 30"
      fill="none"
      className="shrink-0"
    >
      <rect width="30" height="30" rx="9" fill="var(--color-primary)" />
      <path
        d="M5.5 16.2h4.1l2.2-5.4 3.2 9.2 2.6-6.1 1.8 3.4h5.1"
        stroke="#fff"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SiteHeader({ current }: { current?: string }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/95">
      <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <PulseMark />
          <span className="flex flex-col leading-none">
            <span className="text-[17px] font-semibold tracking-tight text-ink">
              CivicPulse
            </span>
            <span className="mt-1 hidden text-[10px] font-semibold uppercase tracking-[0.16em] text-muted sm:block">
              Freetown civic desk
            </span>
          </span>
        </Link>

        <nav
          aria-label="Main"
          className="-mx-1 flex items-center gap-0.5 overflow-x-auto pb-0.5 sm:mx-0 sm:pb-0"
        >
          {NAV.map((item) => {
            const active = current === item.href;
            const className = `whitespace-nowrap rounded-full px-2.5 py-2 text-[13px] font-semibold transition-colors sm:px-3 ${
              active
                ? "bg-primary-soft text-primary"
                : "text-ink-soft hover:bg-surface-2 hover:text-primary"
            }`;
            // The agent page loads its runtime as a page script, so it is always a
            // full navigation: a client-side transition would leave the runtime bound
            // to the previous DOM.
            if ("fullReload" in item && item.fullReload) {
              return (
                <a
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={className}
                >
                  {item.label}
                </a>
              );
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={className}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
