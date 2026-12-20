import { Login } from "@/components/auth";
export const metadata = { title: "Sign in", robots: { index: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const { mode } = await searchParams;
  return <Login start={mode === "up" ? "up" : mode === "forgot" ? "forgot" : "in"} />;
}
