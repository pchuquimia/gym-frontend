export function formatBirthDateKey(year, month, day) {
  return [year, month, day].map((value, index) => String(value).padStart(index === 0 ? 4 : 2, "0")).join("-");
}

export function getBirthDateLimits(date = new Date()) {
  return {
    minYear: 1900,
    today: [date.getFullYear(), date.getMonth() + 1, date.getDate()],
  };
}

export function birthDateParts(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const { minYear, today } = getBirthDateLimits();
  const parts = value.split("-").map(Number);
  const [year, month, day] = parts;
  if (year < minYear || value > formatBirthDateKey(...today)) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.toISOString().slice(0, 10) === value ? parts : null;
}
