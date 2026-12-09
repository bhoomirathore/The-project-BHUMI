// Derived from the single applications dataset (no hardcoded separate figures)
export function buildTrendData(applications = []) {
  const days = [];
  const today = new Date();
  for (let offset = -10; offset <= 0; offset += 2) {
    const start = new Date(today);
    start.setDate(today.getDate() + offset - 1);
    start.setHours(0, 0, 0, 0);

    const end = new Date(today);
    end.setDate(today.getDate() + offset);
    end.setHours(23, 59, 59, 999);

    const label = end.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
    });

    let registrations = 0;
    let mutations = 0;
    for (const app of applications) {
      if (app.submittedAt) {
        const ts = new Date(app.submittedAt).getTime();
        if (ts >= start.getTime() && ts <= end.getTime()) registrations += 1;
      }
      if (app.approvedAt || app.completedAt) {
        const ts = new Date(app.completedAt || app.approvedAt).getTime();
        if (ts >= start.getTime() && ts <= end.getTime()) mutations += 1;
      }
    }

    days.push({ month: label, registrations, mutations });
  }
  return days;
}
