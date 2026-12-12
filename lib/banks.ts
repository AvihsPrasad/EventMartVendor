// Client-safe helpers for payout accounts: bank names from IFSC, formats, masks.

/** Common Indian banks by IFSC prefix (first 4 letters). Unknown prefixes fall back to what the vendor typed. */
export const BANKS: Record<string, { name: string; short: string; color: string }> = {
  SBIN: { name: "State Bank of India", short: "SBI", color: "#2d6cdf" },
  HDFC: { name: "HDFC Bank", short: "HDFC", color: "#1d4f9c" },
  ICIC: { name: "ICICI Bank", short: "ICICI", color: "#b0322f" },
  UTIB: { name: "Axis Bank", short: "AXIS", color: "#97144d" },
  KKBK: { name: "Kotak Mahindra Bank", short: "KOTAK", color: "#d6252f" },
  CNRB: { name: "Canara Bank", short: "CNRB", color: "#1b75bb" },
  PUNB: { name: "Punjab National Bank", short: "PNB", color: "#a3262a" },
  BARB: { name: "Bank of Baroda", short: "BOB", color: "#e2621b" },
  UBIN: { name: "Union Bank of India", short: "UBI", color: "#d7232d" },
  IOBA: { name: "Indian Overseas Bank", short: "IOB", color: "#1d5aa6" },
  IDIB: { name: "Indian Bank", short: "IB", color: "#1f5ba8" },
  BKID: { name: "Bank of India", short: "BOI", color: "#f4821f" },
  YESB: { name: "Yes Bank", short: "YES", color: "#1b4f9c" },
  KARB: { name: "Karnataka Bank", short: "KBL", color: "#b8202b" },
  IBKL: { name: "IDBI Bank", short: "IDBI", color: "#0f7a5c" },
  INDB: { name: "IndusInd Bank", short: "INDUS", color: "#8c2633" },
  FDRL: { name: "Federal Bank", short: "FED", color: "#1a4d8f" },
  MAHB: { name: "Bank of Maharashtra", short: "BOM", color: "#2b59a8" },
  UCBA: { name: "UCO Bank", short: "UCO", color: "#1c5aa3" },
  CBIN: { name: "Central Bank of India", short: "CBI", color: "#d22630" },
  KVBL: { name: "Karur Vysya Bank", short: "KVB", color: "#0f6b3a" },
  CIUB: { name: "City Union Bank", short: "CUB", color: "#0d4a8b" },
  SIBL: { name: "South Indian Bank", short: "SIB", color: "#a4262c" },
  IDFB: { name: "IDFC First Bank", short: "IDFC", color: "#9c1d26" },
  AUBL: { name: "AU Small Finance Bank", short: "AU", color: "#5b2a86" },
  PYTM: { name: "Paytm Payments Bank", short: "PAYTM", color: "#00b9f1" },
  AIRP: { name: "Airtel Payments Bank", short: "AIRTEL", color: "#e40000" },
};

export const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const UPI_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,63}@[a-zA-Z][a-zA-Z0-9]{1,31}$/;
export const ACCOUNT_RE = /^\d{9,18}$/;

export const bankFromIfsc = (ifsc: string) => BANKS[ifsc.slice(0, 4).toUpperCase()] ?? null;

/** "•••• •••• 5755" */
export const maskAccount = (last4: string) => `•••• •••• ${last4}`;

/** "shiva•••@okhdfc" — enough to recognise your own UPI id without showing all of it. */
export function maskUpi(upi: string) {
  const [name, handle] = upi.split("@");
  return `${name.slice(0, Math.min(4, Math.max(1, name.length - 2)))}•••@${handle}`;
}

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  upi: "UPI",
  card: "Card",
  netbanking: "Net banking",
  cash: "Cash",
  bank_transfer: "Bank transfer",
  other: "Other",
};
export const PAYMENT_KIND_LABEL: Record<string, string> = { full: "Full payment", advance: "Advance", balance: "Balance", refund: "Refund" };
