// Goals the manager should judge in the review for `month`:
// anything due this month, plus older goals still unresolved.
export const goalsToEvaluate = (goals, month) =>
  goals.filter((g) => {
    const due = g.due_month.slice(0, 7);
    return due === month || (due < month && g.status === 'open');
  });
export const STATUSES = ['open', 'met', 'partly', 'missed'];
