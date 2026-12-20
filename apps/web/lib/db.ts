"use client";
import { api, connect } from "@parentos/api-client";
export const db = connect(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
export const client = api(db);
