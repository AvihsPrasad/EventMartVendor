// Package kinds and price units: shared by the vendor package editor (client) and its server actions.
// Must agree with the customer app's pricing (../newEMApple/lib/pricing.ts) and the packages CHECK constraints.

export type PackageKind = "hall" | "menu" | "service" | "rental";
export type PackageUnit = "event" | "plate" | "person" | "item" | "day";

export const PACKAGE_KINDS: { value: PackageKind; label: string; plural: string; hint: string }[] = [
  { value: "hall", label: "Hall / venue", plural: "Halls & venues", hint: "One hall per booking; you set how many guests it seats." },
  { value: "menu", label: "Food menu", plural: "Food menus", hint: "Priced per plate or per person, so it scales with the guest count." },
  { value: "service", label: "Service", plural: "Services", hint: "Photography, makeup, DJ, decoration and so on." },
  { value: "rental", label: "Rental item", plural: "Rental items", hint: "Things customers rent by the piece or by the day." },
];

/** Which price units make sense for each kind (the editor only offers these). */
export const PACKAGE_UNITS_BY_KIND: Record<PackageKind, PackageUnit[]> = {
  hall: ["event"],
  menu: ["plate", "person"],
  service: ["event", "person", "day", "item"],
  rental: ["item", "day", "event"],
};

export const UNIT_LABEL: Record<PackageUnit, string> = {
  event: "per event",
  plate: "per plate",
  person: "per person",
  item: "per item",
  day: "per day",
};

/** What the minimum quantity means for a unit (event-priced packages have no minimum). */
export const MIN_QTY_LABEL: Partial<Record<PackageUnit, string>> = {
  plate: "Minimum plates",
  person: "Minimum guests",
  item: "Minimum items",
  day: "Minimum days",
};
