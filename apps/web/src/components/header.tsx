"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { ModeToggle } from "./mode-toggle";

export default function Header() {
  const pathname = usePathname();

  const links = [
    { to: "/projects", label: "Projects" },
    { to: "/team", label: "Team" },
    { to: "/expenses", label: "Expenses" },
    { to: "/profit", label: "Profit" },
    { to: "/settings", label: "Settings" },
  ] as const;

  return (
    <div>
      <div className="flex flex-row items-center justify-between px-3 py-2 gap-3">
        <Link href="/" className="font-bold text-sm shrink-0 text-foreground">
          Studio Books
        </Link>
        <nav className="flex gap-1 overflow-x-auto">
          {links.map(({ to, label }) => {
            const isActive = pathname === to || pathname.startsWith(to + "/");
            return (
              <Link
                key={to}
                href={to}
                className={`px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-2 shrink-0">
          <ModeToggle />
        </div>
      </div>
      <hr />
    </div>
  );
}
