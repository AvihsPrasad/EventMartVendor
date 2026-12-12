// Help page content: FAQs about the vendor portal as it works today, and the topics a support message can have.
// Keep answers short, and point to the page where the job is done.

export type Faq = { q: string; a: string; link?: { href: string; label: string }; tags?: string };

export const FAQS: Faq[] = [
  {
    q: "How do I add a new business?",
    a: "Open Business and choose New business. Fill in the name, category, address and contact details, then add photos and at least one package. EventMart reviews every new business before customers can see it in the app.",
    link: { href: "/business/new", label: "Add a business" },
    tags: "create listing vendor shop",
  },
  {
    q: "How long does the review take, and why is my business still pending?",
    a: "Most businesses are reviewed within 1–2 working days. You'll get a notification when it's approved or not approved. A business with no photos or no packages takes longer, so add those first. The Status tab on the business shows where it stands.",
    link: { href: "/business", label: "See my businesses" },
    tags: "approval approve pending status live hidden not showing",
  },
  {
    q: "How do I create or change a package?",
    a: "Go to Packages and choose Add package. Give it a name, price and what's included. Changes show in the customer app straight away for approved businesses.",
    link: { href: "/packages", label: "Open Packages" },
    tags: "price pricing menu offer plan",
  },
  {
    q: "How do I block dates when I'm not available?",
    a: "Open Calendar, pick the day and switch it to unavailable. Customers can't book a blocked day. For non-hall businesses, \"Bookings per day\" in your business details sets how many bookings a day can take.",
    link: { href: "/calendar", label: "Open Calendar" },
    tags: "availability holiday leave capacity block",
  },
  {
    q: "How do I accept or decline a booking request?",
    a: "New requests appear in Orders under Upcoming. Open the order and choose Accept or Decline. The customer is told straight away in the app.",
    link: { href: "/orders", label: "Open Orders" },
    tags: "order request confirm reject cancel",
  },
  {
    q: "How do I add my bank account or UPI for payouts?",
    a: "Only the business owner can do this. Open Payments, choose Add account and enter your bank details or UPI ID. Mark one account as primary — that's where your money is sent.",
    link: { href: "/payments", label: "Open Payments" },
    tags: "bank upi payout money settlement ifsc",
  },
  {
    q: "How do I reply to a customer review?",
    a: "Open Reviews and choose Reply under the review. Your reply is public in the app, so keep it polite. You can edit or remove it later.",
    link: { href: "/reviews", label: "Open Reviews" },
    tags: "rating feedback stars",
  },
  {
    q: "How do I print an order acknowledgement?",
    a: "Open the order and choose Print. You get an A4 page with your business name, the customer, the date and the payments, ready to print or save as PDF.",
    link: { href: "/orders", label: "Open Orders" },
    tags: "pdf receipt invoice print",
  },
  {
    q: "How do I add staff to my business?",
    a: "Staff can manage orders, calendar and reviews, but can't see payout details. Adding staff from the portal is coming soon — until then, send us a message with their email and we'll add them.",
    tags: "team member employee owner role access",
  },
];

export const TOPICS = {
  account: "My account / sign-in",
  listing: "Business listing & review",
  bookings: "Orders & bookings",
  payments: "Payments & payouts",
  technical: "Something isn't working",
  other: "Something else",
} as const;
export type Topic = keyof typeof TOPICS;
