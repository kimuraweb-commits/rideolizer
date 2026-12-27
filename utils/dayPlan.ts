export function isDayPlan(startMode: string | null | undefined): boolean {
  return startMode === 'day';
}

export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function localDayInputValue(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dayPlanStartIso(dayValue: string): string {
  const [year, month, day] = dayValue.split('-').map(Number);
  return startOfLocalDay(new Date(year, (month || 1) - 1, day || 1)).toISOString();
}

export function dayPlanEndMs(scheduledAt: string | Date): number {
  return new Date(scheduledAt).getTime() + 24 * 60 * 60 * 1000;
}

export function dayPlanIsOpen(scheduledAt: string | Date, now = Date.now()): boolean {
  const start = new Date(scheduledAt).getTime();
  return now >= start && now < dayPlanEndMs(scheduledAt);
}

export function dayPlanIsPast(scheduledAt: string | Date, now = Date.now()): boolean {
  return now >= dayPlanEndMs(scheduledAt);
}
