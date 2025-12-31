import { format } from "date-fns";

export function formatUTCToLocal(date: Date | string): string {
  const fmt = "yyyy/MM/dd h:mm a";
  const utcDate = new Date(date);

  if (!isNaN(utcDate.getTime())) {
    // Get offset in hours (e.g., CST = -6)
    const offsetMinutes = utcDate.getTimezoneOffset();
    // Apply offset: subtract because getTimezoneOffset returns minutes to ADD to get UTC
    const localDate = new Date(utcDate.getTime() - offsetMinutes * 60 * 1000);

    return format(localDate, fmt);
  }

  return format(new Date(date), fmt);
}
