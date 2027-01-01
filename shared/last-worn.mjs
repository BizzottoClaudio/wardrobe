// "When did I last wear this?", as the short line under an outfit card.
//
// Pure, so the wording can be tested at any date. Days are counted on the
// user's own calendar (local midnight), not in hours: something worn last night
// at 23:00 was worn "yesterday" at 08:00, even though fewer than 24 hours passed.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Within this many days the count reads better than a date ("Worn 5 days ago"). */
export const LAST_WORN_RELATIVE_DAYS = 6;

function localMidnight(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/**
 * @param {string|null|undefined} lastWornAt - ISO timestamp of the latest wear, or nothing
 * @param {Date} [now]
 * @returns {string} "Never worn", "Worn today", "Worn yesterday", "Worn 3 days ago",
 *   "Worn 12 Nov", or "Worn 12 Nov 2025" for another year.
 */
export function lastWornLabel(lastWornAt, now = new Date()) {
  const worn = lastWornAt ? new Date(lastWornAt) : null;
  if (!worn || !Number.isFinite(worn.getTime())) return "Never worn";
  // Rounded: a daylight-saving night is 23 or 25 hours long.
  const days = Math.round((localMidnight(now) - localMidnight(worn)) / 86_400_000);
  // A wear dated after "now" is a clock disagreement between two devices, and
  // the honest reading of it is that it happened today.
  if (days <= 0) return "Worn today";
  if (days === 1) return "Worn yesterday";
  if (days <= LAST_WORN_RELATIVE_DAYS) return `Worn ${days} days ago`;
  const date = `${worn.getDate()} ${MONTHS[worn.getMonth()]}`;
  return worn.getFullYear() === now.getFullYear() ? `Worn ${date}` : `Worn ${date} ${worn.getFullYear()}`;
}
