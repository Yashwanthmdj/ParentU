// LOCAL ADAPTER. Serves the same handlers that Supabase Edge Functions run, from one Deno process.
const names = ["document-url", "document-finalize", "ai", "billing-webhook", "checkout", "jobs", "account-delete"];
const handlers = Object.fromEntries(await Promise.all(names.map(async (n) => [n, (await import(`../../supabase/functions/${n}/handler.ts`)).handler])));
Deno.serve({ port: Number(Deno.env.get("FUNCTIONS_PORT")), hostname: "127.0.0.1" }, (req) => {
  const n = new URL(req.url).pathname.split("/")[1] ?? "";
  return n === "health" ? new Response("ok") : (handlers[n]?.(req) ?? new Response("Not found", { status: 404 }));
});
