export default function ResearchLoading() {
  return (
    <div className="min-h-screen px-4 py-6 md:px-8">
      <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="surface-card h-80 animate-pulse rounded-[32px] p-6" />
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="surface-card h-24 animate-pulse rounded-[24px]" />
            <div className="surface-card h-24 animate-pulse rounded-[24px]" />
            <div className="surface-card h-24 animate-pulse rounded-[24px]" />
            <div className="surface-card h-24 animate-pulse rounded-[24px]" />
          </div>
          <div className="surface-card h-80 animate-pulse rounded-[32px] p-8" />
        </div>
      </div>
    </div>
  );
}
