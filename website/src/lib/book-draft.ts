/**
 * What has been typed on /book so far, shared by the three tabs (Table, Function, Catering), so
 * switching tab never means typing it again: the party size (each tab clamps it to its own range),
 * the day, the time, the name, the phone and the email. In memory for this visit only.
 */
export type BookDraft = {
  /** null until the visitor has chosen a party size: each tab then starts at its own default */
  guests: number | null;
  date: string;
  time: string;
  name: string;
  phone: string;
  email: string;
};

let draft: BookDraft = { guests: null, date: "", time: "", name: "", phone: "", email: "" };

export const readDraft = (): BookDraft => draft;
export const saveDraft = (patch: Partial<BookDraft>) => {
  draft = { ...draft, ...patch };
};
/** the party size for a tab: the carried-over one clamped to the tab's range, else the tab's default */
export const draftGuests = (min: number, max: number, fallback: number) =>
  draft.guests === null ? fallback : Math.max(min, Math.min(max, draft.guests));

/** the table's limits; past them a function is the better fit */
export const TABLE_GUESTS = { min: 1, max: 8, suggestFrom: 6 } as const;
