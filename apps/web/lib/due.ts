"use client";
import { daysBetween, formatDate } from "@parentos/core";
import { useApp } from "./app";
export const useDue = () => {
  const { t, l, today } = useApp();
  return (on: string) => {
    const n = daysBetween(today, on);
    return n < 0 ? t("due.overdue", { date: formatDate(on, l) }) : n === 0 ? t("due.today") : n === 1 ? t("due.tomorrow") : t("due.days", { count: n });
  };
};
export const docCats = [
  "birth_certificate",
  "school_record",
  "report_card",
  "transfer_certificate",
  "admission",
  "identity",
  "passport",
  "insurance",
  "medical_report",
  "vaccination",
  "prescription",
  "fee_receipt",
  "certificate",
  "other",
] as const;
export const expenseCats = [
  "school_fees",
  "tuition",
  "books",
  "stationery",
  "transportation",
  "sports",
  "healthcare",
  "clothing",
  "food",
  "entertainment",
  "pocket_money",
  "miscellaneous",
] as const;
