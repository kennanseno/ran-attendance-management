import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const providerError = request.nextUrl.searchParams.get("error_description")
    ?? request.nextUrl.searchParams.get("error");

  if (providerError) {
    return NextResponse.redirect(
      new URL(`/?auth=failed&reason=${encodeURIComponent(providerError)}`, request.url),
    );
  }

  if (!code) {
    return NextResponse.redirect(new URL("/?auth=failed&reason=missing-code", request.url));
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    return NextResponse.redirect(new URL("/?auth=failed&reason=missing-config", request.url));
  }

  const requestedPath = request.nextUrl.searchParams.get("next");
  const nextPath = requestedPath?.startsWith("/") && !requestedPath.startsWith("//")
    ? requestedPath
    : "/dashboard";
  const redirectResponse = NextResponse.redirect(new URL(nextPath, request.url));
  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value, options }) => {
          redirectResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      new URL(`/?auth=failed&reason=${encodeURIComponent(error.message)}`, request.url),
    );
  }

  return redirectResponse;
}
