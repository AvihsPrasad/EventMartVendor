/** UI preference cookies (not httpOnly: read by client components; never used for authorization). */
export const SIDEBAR_COOKIE = "em_sidebar";

/** Status banners the user closed: "<vendorId>:<status>:<last admin action>" keys, so a banner comes back when the status changes. */
export const BANNER_COOKIE = "em_banners_closed";
export const bannerKey = (vendorId: number, status: string, action: string | null | undefined) => `${vendorId}:${status}:${action ?? "-"}`;
export const parseClosedBanners = (raw: string | undefined) => (raw ? decodeURIComponent(raw).split(",").filter(Boolean) : []);
