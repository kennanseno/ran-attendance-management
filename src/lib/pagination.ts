export type PaginationSearchParams = Record<string, string | string[] | undefined>;

export function getPageNumber(value: string | string[] | undefined) {
  const rawValue = Array.isArray(value) ? value[0] : value;
  const page = Number(rawValue);
  return Number.isSafeInteger(page) && page > 0 ? Math.min(page, 1_000_000) : 1;
}

export function getPageHref(
  pathname: string,
  searchParams: PaginationSearchParams,
  page: number,
  pageParamName = "page",
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (key === "page" || key === pageParamName || typeof value !== "string" || value === "") continue;
    query.set(key, value);
  }
  if (page > 1) query.set(pageParamName, String(page));
  const queryString = query.toString();
  return queryString ? `${pathname}?${queryString}` : pathname;
}
