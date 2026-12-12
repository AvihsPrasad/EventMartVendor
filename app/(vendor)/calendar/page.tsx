import { CalendarView, type CalView } from "@/components/calendar/CalendarView";
import { requireVendor } from "@/lib/server/auth";
import { calendarData } from "@/lib/server/calendar";
import { isYmd, monthGrid, range, startOfWeek } from "@/lib/dates";
import { todayIST } from "@/lib/format";

export const metadata = { title: "Calendar" };

const VIEWS: CalView[] = ["day", "week", "month"];

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const sp = await searchParams;
  const view: CalView = VIEWS.includes(sp.view as CalView) ? (sp.view as CalView) : "week";
  const today = todayIST();
  const anchor = isYmd(sp.date) ? sp.date : today;
  const { vendorId, role } = await requireVendor();

  const days = view === "day" ? [anchor] : view === "week" ? range(startOfWeek(anchor), 7) : monthGrid(anchor);
  const data = await calendarData(vendorId, days[0], days[days.length - 1]);

  return <CalendarView view={view} anchor={anchor} today={today} days={days} data={data} isOwner={role === "owner"} />;
}
