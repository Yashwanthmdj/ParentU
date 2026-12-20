import { daysBetween, formatDate } from "@parentos/core";
import { useApp, useT } from "./core";
export const useDue = () => {
  const t = useT(),
    l = useApp((s) => s.locale);
  return (today: string, due: string) => {
    const n = daysBetween(today, due);
    return n < 0 ? t("due.overdue", { date: formatDate(due, l) }) : n === 0 ? t("due.today") : n === 1 ? t("due.tomorrow") : t("due.days", { count: n });
  };
};
