/**
 * All date logic goes through Temporal, pinned to India time.
 *
 * Frontmatter dates stay `Date` objects: Astro's content cache and
 * @astrojs/rss only understand `Date`, so convert here, at the point of use.
 */
const SITE_TIME_ZONE = 'Asia/Kolkata';

export function toInstant(date: Date): Temporal.Instant {
	return date.toTemporalInstant();
}

function toSiteDateTime(date: Date): Temporal.ZonedDateTime {
	return toInstant(date).toZonedDateTimeISO(SITE_TIME_ZONE);
}

const indianDateFormatter = new Intl.DateTimeFormat('en-IN', {
	year: 'numeric',
	month: 'short',
	day: 'numeric',
	hour: '2-digit',
	minute: '2-digit',
	timeZone: SITE_TIME_ZONE,
});

/**
 * Formats a date and time using Indian locale settings, e.g. "13 May 2026, 05:36 pm".
 *
 * Formats the Date itself, not a Temporal value: V8 ignores `hour: '2-digit'`
 * for Temporal types ("5:36 pm"), and search.js, which can't use Temporal,
 * would then disagree with the entry pages.
 */
export function formatDate(date: Date | undefined): string {
	if (!date) return '';
	return indianDateFormatter.format(date);
}

/**
 * Returns the year and zero-padded month of a date as seen in India.
 * Used for entry URLs and the archive, so they don't depend on the
 * build machine's time zone (Netlify builds in UTC).
 */
export function getYearMonth(date: Date): { year: number; month: string } {
	const { year, month } = toSiteDateTime(date);
	return { year, month: String(month).padStart(2, '0') };
}

/**
 * Full month name for an archive page, e.g. "October".
 * Uses PlainDate because PlainYearMonth.toLocaleString() throws
 * "Mismatched calendars" for the en-IN locale.
 */
export function formatMonthName(year: number, month: number): string {
	return Temporal.PlainDate.from({ year, month, day: 1 }).toLocaleString(
		'en-IN',
		{ month: 'long' },
	);
}

/**
 * Sort comparator, newest first. Temporal types throw on `valueOf()`,
 * so comparisons go through Temporal.Instant.compare.
 */
export function newestFirst(a: Date, b: Date): number {
	return Temporal.Instant.compare(toInstant(b), toInstant(a));
}

/**
 * Machine-readable timestamp for `<time datetime>` and search metadata,
 * e.g. "2026-09-25T06:02:00Z".
 */
export function toISO(date: Date): string {
	return toInstant(date).toString();
}

const dayFormatter = new Intl.DateTimeFormat('en-IN', {
	weekday: 'long',
	day: 'numeric',
	month: 'long',
	year: 'numeric',
	timeZone: SITE_TIME_ZONE,
});

const timeFormatter = new Intl.DateTimeFormat('en-IN', {
	hour: 'numeric',
	minute: '2-digit',
	timeZone: SITE_TIME_ZONE,
});

/** The day as seen in India, e.g. "2024-05-21": for grouping and `<time datetime>`. */
export function toDayISO(date: Date): string {
	return toSiteDateTime(date).toPlainDate().toString();
}

/** A day heading, e.g. "Tuesday, 21 May 2024". */
export function formatDay(date: Date): string {
	return dayFormatter.format(date);
}

/** The time of day, e.g. "5:30 am". */
export function formatTime(date: Date): string {
	return timeFormatter.format(date);
}

const shortDayFormatter = new Intl.DateTimeFormat('en-IN', {
	day: 'numeric',
	month: 'short',
	year: 'numeric',
	timeZone: SITE_TIME_ZONE,
});

/**
 * A day in a compact list or a search result, e.g. "13 May 2026". No
 * Temporal, so search.js can use it in the browser.
 */
export function formatShortDay(date: Date): string {
	return shortDayFormatter.format(date);
}
