type DateTimeParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function getDateTimeParts(date: Date, timeZone: string): DateTimeParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  };
}

function dateToIsoDate({ year, month, day }: Pick<DateTimeParts, "year" | "month" | "day">) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function dateToDisplayDate({ year, month, day }: Pick<DateTimeParts, "year" | "month" | "day">) {
  return `${String(month).padStart(2, "0")}/${String(day).padStart(2, "0")}/${year}`;
}

function formatWeekday(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(date);
}

export function formatDateInTimeZone(date: Date, timeZone: string) {
  return dateToDisplayDate(getDateTimeParts(date, timeZone));
}

export function formatWarDateInTimeZone(date: Date, timeZone: string) {
  return `${formatDateInTimeZone(date, timeZone)} (${formatWeekday(date, timeZone)})`;
}

export function formatWarCalendarDate(date: string) {
  const formattedDate = formatCalendarDate(date);
  const calendarDate = new Date(`${date}T12:00:00Z`);
  const weekday = formatWeekday(calendarDate, "UTC");
  return `${formattedDate} (${weekday})`;
}

export function formatCalendarDate(date: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error("Enter a valid calendar date.");

  const [, yearValue, monthValue, dayValue] = match;
  const year = Number(yearValue);
  const month = Number(monthValue);
  const day = Number(dayValue);
  const normalizedDate = new Date(Date.UTC(year, month - 1, day));
  if (normalizedDate.getUTCFullYear() !== year
    || normalizedDate.getUTCMonth() + 1 !== month
    || normalizedDate.getUTCDate() !== day) {
    throw new Error("Enter a valid calendar date.");
  }

  return dateToDisplayDate({ year, month, day });
}

export function formatDateTimeInTimeZone(date: Date, timeZone: string) {
  const calendarDate = formatDateInTimeZone(date, timeZone);
  const timeParts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);
  const hour = timeParts.find((part) => part.type === "hour")?.value;
  const minute = timeParts.find((part) => part.type === "minute")?.value;
  const dayPeriod = timeParts.find((part) => part.type === "dayPeriod")?.value;

  if (!hour || !minute || !dayPeriod) {
    throw new Error("Unable to format the date and time.");
  }

  return `${calendarDate} ${hour}:${minute} ${dayPeriod}`;
}

export function formatWarDateTimeInTimeZone(date: Date, timeZone: string) {
  const formattedDateTime = formatDateTimeInTimeZone(date, timeZone);
  const datePrefix = `${formatDateInTimeZone(date, timeZone)} `;
  return formattedDateTime.replace(datePrefix, `${formatWarDateInTimeZone(date, timeZone)} `);
}

export function getDateInTimeZone(date: Date, timeZone: string) {
  return dateToIsoDate(getDateTimeParts(date, timeZone));
}

export function getDateTimeInTimeZone(date: Date, timeZone: string) {
  const parts = getDateTimeParts(date, timeZone);
  return {
    date: dateToIsoDate(parts),
    time: `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`,
  };
}

export function addDaysToDate(date: string, days: number) {
  const [year, month, day] = date.split("-").map(Number);
  const result = new Date(Date.UTC(year, month - 1, day + days));
  return dateToIsoDate({
    year: result.getUTCFullYear(),
    month: result.getUTCMonth() + 1,
    day: result.getUTCDate(),
  });
}

export function getSundayOfWeek(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return addDaysToDate(date, -weekday);
}

export function zonedDateTimeToIso(date: string, time: string, timeZone: string) {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(time);
  if (!dateMatch || !timeMatch) {
    throw new Error("Enter a valid war date and time.");
  }

  const target: DateTimeParts = {
    year: Number(dateMatch[1]),
    month: Number(dateMatch[2]),
    day: Number(dateMatch[3]),
    hour: Number(timeMatch[1]),
    minute: Number(timeMatch[2]),
    second: Number(timeMatch[3] ?? 0),
  };
  const normalizedDate = new Date(Date.UTC(target.year, target.month - 1, target.day));
  if (normalizedDate.getUTCFullYear() !== target.year
    || normalizedDate.getUTCMonth() + 1 !== target.month
    || normalizedDate.getUTCDate() !== target.day) {
    throw new Error("Enter a valid war date and time.");
  }

  const targetUtc = Date.UTC(target.year, target.month - 1, target.day, target.hour, target.minute, target.second);
  let adjustedUtc = targetUtc;

  for (let attempt = 0; attempt < 4; attempt++) {
    const actual = getDateTimeParts(new Date(adjustedUtc), timeZone);
    const actualAsUtc = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, actual.second);
    const difference = targetUtc - actualAsUtc;
    if (difference === 0) return new Date(adjustedUtc).toISOString();
    adjustedUtc += difference;
  }

  const actual = getDateTimeParts(new Date(adjustedUtc), timeZone);
  if (dateToIsoDate(actual) !== dateToIsoDate(target)
    || actual.hour !== target.hour
    || actual.minute !== target.minute
    || actual.second !== target.second) {
    throw new Error("That local war time does not exist in the guild timezone because of a daylight-saving change.");
  }

  return new Date(adjustedUtc).toISOString();
}
