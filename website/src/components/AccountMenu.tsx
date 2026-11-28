"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { auth, firstName, useSession } from "@/lib/auth";
import { Seal } from "@/components/Seal";
import { IconUser } from "@/components/Icons";

const items = [
  { href: "/account/", label: "Profile", id: "profile" },
  { href: "/passport/", label: "My Passport", id: "passport" },
  { href: "/account/#bookings", label: "My bookings", id: "bookings" },
] as const;

/**
 * Next to the cart. Signed out: a "Sign in" pill (icon only on phones).
 * Signed in: an avatar with initials and the first name, opening a menu with
 * Profile, My Passport, My bookings and Sign out. Keyboard: Enter / Space /
 * ArrowDown open it, arrows move, Esc or a click outside closes it.
 */
export function AccountMenu() {
  const session = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  const menuItems = () => [...(rootRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];

  useEffect(() => {
    if (!open) return;
    menuItems()[0]?.focus();
    const onDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!session) {
    return (
      <Link href="/login/" className="account-signin" data-testid="account-signin" aria-label="Sign in">
        <IconUser size={17} />
        <span className="account-signin-label">Sign in</span>
      </Link>
    );
  }

  const onMenuKey = (event: KeyboardEvent) => {
    const list = menuItems();
    const at = list.indexOf(document.activeElement as HTMLElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      list[(at + (event.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      list[event.key === "Home" ? 0 : list.length - 1]?.focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  const signOut = async () => {
    setOpen(false);
    await auth.signOut();
    router.push("/");
  };

  return (
    <div ref={rootRef} className="account" data-open={open || undefined}>
      <button
        ref={buttonRef}
        type="button"
        className="account-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        data-testid="account-button"
      >
        <span className="account-avatar" aria-hidden="true">
          {/* the member's own seal (lib/seal.ts), small: navy on light blue, their initials in its centre */}
          <Seal name={session.name} compact />
        </span>
        <span className="account-name">{firstName(session.name)}</span>
        <span className="sr-only">: your account</span>
      </button>
      {open && (
        <div id={menuId} className="account-menu" role="menu" aria-label="Your account" onKeyDown={onMenuKey} data-testid="account-menu">
          <p className="account-menu-who" role="presentation">
            <b>{session.name}</b>
            {session.email}
          </p>
          {items.map((item) => (
            <Link key={item.id} href={item.href} role="menuitem" className="account-menu-item" onClick={() => setOpen(false)} data-testid={`account-${item.id}`}>
              {item.label}
            </Link>
          ))}
          <hr className="account-menu-divider" />
          <button type="button" role="menuitem" className="account-menu-item" onClick={signOut} data-testid="account-signout">
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
