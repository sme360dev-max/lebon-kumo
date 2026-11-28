"use client";

import { useEffect, useRef, useState } from "react";
import { cartActions, useLiveItem } from "@/lib/store";
import { IconCheck, IconPlus } from "@/components/Icons";

type Props = {
  id: string;
  name: string;
  /** "text" is the quiet "+ add" link; "round" is the compact + button. */
  variant?: "text" | "round";
  className?: string;
};

export function AddButton({ id, name, variant = "text", className = "" }: Props) {
  const [added, setAdded] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  // live: an item the café has marked sold out today can't be added (demo: always available)
  const { available } = useLiveItem(id, 0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!available) {
    return (
      <span className={`${variant === "round" ? "add-round" : "add-text"} ${className}`} aria-label={`${name} is sold out today`} data-sold-out={id}>
        <span>sold out</span>
      </span>
    );
  }

  const add = () => {
    cartActions.add(id);
    setAdded(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAdded(false), 1400);
  };

  if (variant === "round") {
    return (
      <button type="button" onClick={add} className={`add-round ${className}`} aria-label={`Add ${name} to your order`} data-add={id}>
        {added ? <IconCheck size={18} /> : <IconPlus size={18} />}
      </button>
    );
  }
  return (
    <button type="button" onClick={add} className={`add-text ${className}`} aria-label={`Add ${name} to your order`} data-add={id}>
      {added ? <IconCheck size={14} /> : <IconPlus size={14} />}
      <span aria-live="polite">{added ? "added" : "add"}</span>
    </button>
  );
}
