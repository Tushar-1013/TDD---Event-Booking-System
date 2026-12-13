const pad = (value: number) => String(value).padStart(2, '0');

/**
 * ISO date-time -> the "YYYY-MM-DDTHH:mm" value a <input type="datetime-local"> expects,
 * expressed in the viewer's local time.
 */
export function toDateTimeLocal(iso: string): string {
  const date = new Date(iso);
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/** A <input type="datetime-local"> value (local time) -> the ISO 8601 UTC string the API expects. */
export function fromDateTimeLocal(value: string): string {
  return new Date(value).toISOString();
}
