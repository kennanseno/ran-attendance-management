export function AuthStatus({ auth, reason }: { auth?: string; reason?: string }) {
  if (auth !== "failed") return null;

  return (
    <p role="alert" className="mx-auto mb-4 max-w-6xl rounded-md border border-red-400/20 bg-red-400/[0.07] px-4 py-3 text-xs text-red-300">
      Discord sign-in failed: {reason ?? "Authentication failed"}
    </p>
  );
}
