/**
 * Functions & catering: packages and platters (data/functions.json, zod
 * checked at build time) priced from the real menu, and validation for a
 * quote request. Pure; no browser APIs. Demo pricing.
 */
import { z } from "zod";
import functionsJson from "@/data/functions.json";
import { type MenuItem, menuItems } from "@/lib/content";
import { withCms } from "@/lib/cms";
import { normalisePhone } from "@/lib/booking";

const ref = z.string().regex(/^[^/]+\/[^/]+$/, "a menu reference is \"Section/Name\"");

const functionsSchema = z.object({
  demo: z.literal(true),
  occasions: z.array(z.string().min(1)).min(1),
  functionGuests: z.object({ min: z.number().int().positive(), max: z.number().int().positive() }),
  cateringPeople: z.object({ min: z.number().int().positive(), max: z.number().int().positive() }),
  packages: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        line: z.string(),
        courses: z.array(z.object({ label: z.string(), choices: z.array(ref).min(1) })).min(1),
      }),
    )
    .min(1),
  platters: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        line: z.string(),
        serves: z.number().int().positive(),
        serve: z.array(z.object({ item: ref, share: z.number().positive().max(1) })).min(1),
      }),
    )
    .min(1),
});

const data = functionsSchema.parse(withCms("functions", functionsJson));

/** "Section/Name" → the menu item; a reference that isn't on the menu fails the build. */
export function menuRef(reference: string): MenuItem {
  const [section, name] = reference.split("/");
  const item = menuItems.find((entry) => entry.section === section && entry.key === name);
  if (!item) throw new Error(`functions.json: "${reference}" is not on the menu`);
  return item;
}

/** Rounded to the nearest 50c. */
export const toHalfDollar = (amount: number) => Math.round(amount * 2) / 2;
export const formatPP = (amount: number) => `from $${amount.toFixed(amount % 1 === 0 ? 0 : 2)} pp`;

export type FunctionPackage = {
  id: string;
  name: string;
  line: string;
  courses: Array<{ label: string; choices: MenuItem[] }>;
  /** per person: the cheapest choice of every course, summed, to the nearest $0.50 */
  perPerson: number;
};

export type Platter = {
  id: string;
  name: string;
  line: string;
  serves: number;
  serve: Array<{ item: MenuItem; share: number }>;
  /** per person: the serve's real item prices x shares, summed, to the nearest $0.50 */
  perPerson: number;
};

export const packages: FunctionPackage[] = data.packages.map((pkg) => {
  const courses = pkg.courses.map((course) => ({ label: course.label, choices: course.choices.map(menuRef) }));
  const perPerson = toHalfDollar(courses.reduce((sum, course) => sum + Math.min(...course.choices.map((item) => item.price)), 0));
  return { id: pkg.id, name: pkg.name, line: pkg.line, courses, perPerson };
});

export const platters: Platter[] = data.platters.map((platter) => {
  const serve = platter.serve.map((part) => ({ item: menuRef(part.item), share: part.share }));
  const perPerson = toHalfDollar(serve.reduce((sum, part) => sum + part.item.price * part.share, 0));
  return { id: platter.id, name: platter.name, line: platter.line, serves: platter.serves, serve, perPerson };
});

export const occasions = data.occasions;
export const FUNCTION_GUESTS = data.functionGuests;
export const CATERING_PEOPLE = data.cateringPeople;

/* ───────────── quote requests ───────────── */

export type EnquiryKind = "function" | "catering";
export type EnquiryInput = {
  kind: EnquiryKind;
  people: number;
  date: string;
  time: string;
  phone: string;
  email: string;
  notes: string;
  /** function */
  occasion?: string;
  packageId?: string;
  /** catering */
  method?: "pick-up" | "delivery";
  platters?: Record<string, number>;
};
export type EnquiryField = "people" | "date" | "time" | "phone" | "email" | "notes" | "occasion" | "package" | "platters";
export type EnquiryErrors = Partial<Record<EnquiryField, string>>;

/** Platters needed to feed a number of people (each serves `serves`). */
export const plattersFor = (people: number, serves = 10) => Math.max(1, Math.ceil(people / serves));

export function validateEnquiry(input: EnquiryInput, isPastDate: (iso: string) => boolean = () => false): EnquiryErrors {
  const errors: EnquiryErrors = {};
  const range = input.kind === "function" ? FUNCTION_GUESTS : CATERING_PEOPLE;
  const noun = input.kind === "function" ? "guests" : "people";
  if (!Number.isInteger(input.people) || input.people < range.min) errors.people = `${input.kind === "function" ? "Functions" : "Catering"} start at ${range.min} ${noun}.`;
  else if (input.people > range.max) errors.people = `For more than ${range.max} ${noun}, please call us.`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) errors.date = "Pick a day.";
  else if (isPastDate(input.date)) errors.date = "That day has already passed.";
  if (!/^\d{2}:\d{2}$/.test(input.time)) errors.time = "Pick a time.";
  const phone = normalisePhone(input.phone.trim());
  if (!phone) errors.phone = "We need a phone number to call you with a quote.";
  else if (!/^0[2-478]\d{8}$/.test(phone)) errors.phone = "Enter an Australian number, e.g. 0412 345 678.";
  const email = input.email.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = "That email doesn't look right.";
  if (input.notes.trim().length > 500) errors.notes = "Keep notes under 500 characters.";
  if (input.kind === "function") {
    if (!input.occasion || !occasions.includes(input.occasion)) errors.occasion = "What's the occasion?";
    if (!packages.some((pkg) => pkg.id === input.packageId)) errors.package = "Choose a package.";
  } else {
    const chosen = Object.entries(input.platters ?? {}).filter(([id, qty]) => qty > 0 && platters.some((p) => p.id === id));
    if (chosen.length === 0) errors.platters = "Choose at least one platter.";
  }
  return errors;
}

/** One line for lists: "Birthday for 20 guests, Brunch Table package" / "Platters for 30 people, pick-up". */
export function enquirySummary(input: EnquiryInput): string {
  if (input.kind === "function") {
    const pkg = packages.find((p) => p.id === input.packageId);
    const occasion = input.occasion ? input.occasion[0].toUpperCase() + input.occasion.slice(1) : "Function";
    return `${occasion} for ${input.people} guests, ${pkg?.name ?? "a"} package`;
  }
  return `Platters for ${input.people} people, ${input.method ?? "pick-up"}`;
}
