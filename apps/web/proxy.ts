import { NextResponse, type NextRequest } from "next/server";
import { webOpen } from "@/lib/launch";
/** Hiding the links is not enough: before launch, the addresses themselves lead to the waitlist. */
export default function proxy(req: NextRequest) {
  return webOpen ? NextResponse.next() : NextResponse.redirect(new URL("/waitlist", req.nextUrl.origin));
}
export const config = { matcher: ["/app/:path*", "/login", "/join", "/new-password"] };
