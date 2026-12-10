export function dashboardPeriodError(from: string, to: string) {
  function parseDate(value: string) {
    if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    const time = Date.parse(`${value}T00:00:00Z`);
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : NaN;
  }

  const start = parseDate(from);
  const end = parseDate(to);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return "Chọn ngày bắt đầu và kết thúc hợp lệ.";
  if (end < start) return "Ngày kết thúc phải từ ngày bắt đầu trở đi.";
  if ((end - start) / 86_400_000 >= 366) return "Chọn khoảng thời gian tối đa 366 ngày.";
  return null;
}

export function bucketLabel(date: string, monthly: boolean, short = false) {
  const [year, month, day] = date.split("-");
  const displayYear = short ? year.slice(-2) : year;
  if (monthly) return `${month}/${displayYear}`;
  return short ? `${day}/${month}` : `${day}/${month}/${displayYear}`;
}
