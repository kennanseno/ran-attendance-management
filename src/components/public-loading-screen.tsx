type PublicLoadingScreenProps = {
  page: "home" | "guild" | "invitation";
};

function SkeletonBlock({ className }: { className: string }) {
  return <div className={`loading-skeleton ${className}`} aria-hidden="true" />;
}

export function PublicLoadingScreen({ page }: PublicLoadingScreenProps) {
  if (page === "guild") {
    return (
      <main className="guild-auth-bg grid min-h-screen place-items-center px-5 text-[#edf4ff]" aria-busy="true" aria-label="Loading guild creation">
        <section className="app-panel w-full max-w-md p-6">
          <div className="mb-6 flex items-center gap-3 border-b border-white/[0.08] pb-5">
            <SkeletonBlock className="size-9 rounded-md" />
            <div className="flex-1">
              <SkeletonBlock className="h-4 w-32" />
              <SkeletonBlock className="mt-2 h-3 w-48" />
            </div>
          </div>
          <div role="status" className="sr-only">Loading guild creation form</div>
          <SkeletonBlock className="h-10 w-full" />
          <SkeletonBlock className="mt-4 h-10 w-full" />
          <SkeletonBlock className="mt-4 h-11 w-full" />
        </section>
      </main>
    );
  }

  if (page === "invitation") {
    return (
      <main className="grid min-h-screen place-items-center bg-[#071126] p-4 text-[#edf4ff]" aria-busy="true" aria-label="Loading invitation">
        <section className="app-panel w-full max-w-md p-6">
          <SkeletonBlock className="h-3 w-32" />
          <SkeletonBlock className="mt-4 h-6 w-56" />
          <SkeletonBlock className="mt-3 h-3 w-full" />
          <SkeletonBlock className="mt-2 h-3 w-4/5" />
          <SkeletonBlock className="mt-6 h-11 w-full" />
          <div role="status" className="sr-only">Loading invitation</div>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[#071126] text-[#edf4ff]" aria-busy="true" aria-label="Loading Guild Ledger">
      <nav className="mx-auto flex h-[72px] max-w-7xl items-center justify-between border-b border-white/[0.07] px-5">
        <div className="flex items-center gap-3">
          <SkeletonBlock className="size-10 rounded-md" />
          <div>
            <SkeletonBlock className="h-3 w-24" />
            <SkeletonBlock className="mt-2 h-2.5 w-28" />
          </div>
        </div>
        <SkeletonBlock className="h-10 w-32" />
      </nav>
      <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:py-20 lg:min-h-[590px] lg:grid-cols-2 lg:gap-16 lg:py-24">
        <div>
          <SkeletonBlock className="h-7 w-44 rounded-full" />
          <SkeletonBlock className="mt-7 h-12 w-full max-w-xl sm:h-16" />
          <SkeletonBlock className="mt-3 h-12 w-4/5 max-w-lg sm:h-16" />
          <SkeletonBlock className="mt-7 h-4 w-full max-w-xl" />
          <SkeletonBlock className="mt-3 h-4 w-5/6 max-w-lg" />
          <div className="mt-8 flex gap-4">
            <SkeletonBlock className="h-11 w-36" />
            <SkeletonBlock className="h-11 w-32" />
          </div>
        </div>
        <section className="app-panel w-full p-6" aria-hidden="true">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
            <SkeletonBlock className="h-4 w-28" />
            <SkeletonBlock className="h-6 w-16 rounded-full" />
          </div>
          <SkeletonBlock className="mt-5 h-32 w-full" />
          <div className="mt-4 space-y-3">
            <SkeletonBlock className="h-9 w-full" />
            <SkeletonBlock className="h-9 w-full" />
            <SkeletonBlock className="h-9 w-full" />
          </div>
        </section>
      </section>
      <section className="mx-auto grid max-w-7xl gap-4 px-5 pb-16 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <article key={index} className="app-panel p-5">
            <SkeletonBlock className="h-3 w-24" />
            <SkeletonBlock className="mt-4 h-4 w-40" />
            <SkeletonBlock className="mt-3 h-3 w-full" />
            <SkeletonBlock className="mt-2 h-3 w-4/5" />
          </article>
        ))}
      </section>
      <div role="status" className="sr-only">Loading Guild Ledger</div>
    </main>
  );
}
