import { NewPassword } from "@/components/auth";
export const metadata = { title: "New password", robots: { index: false }, referrer: "no-referrer" as const };
export default function Page() {
  return <NewPassword />;
}
