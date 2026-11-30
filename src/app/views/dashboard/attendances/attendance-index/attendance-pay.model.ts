export function attendancePeriodPay(employee: any, rows: any[]): { base: number; discounts: number; extras: number; net: number } | null {
  const salary = employee?.salary;
  if (employee?.status === false || rows.some(row => row.calculation_excluded)
    || salary == null || !Number.isFinite(Number(salary)) || Number(salary) < 0) return null;
  const base = Math.round(Math.round(Number(salary) * 100) / (employee?.type === 'partime' ? 4 : 2));
  if (employee?.payroll_uses_attendance === false) return { base: base / 100, discounts: 0, extras: 0, net: base / 100 };
  if (!rows.length || rows.some(row => row.salary_extra == null)) return null;
  let discounts = 0, extras = 0;
  for (const row of rows) {
    const adjustment = Math.round(Number(row.salary_extra) * 100);
    if (!Number.isFinite(adjustment)) return null;
    discounts += Math.max(0, -adjustment);
    extras += Math.max(0, adjustment);
  }
  return { base: base / 100, discounts: discounts / 100, extras: extras / 100, net: (base - discounts + extras) / 100 };
}
