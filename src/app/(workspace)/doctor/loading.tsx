export default function DoctorLoading() {
  return (
    <div className="min-h-screen px-4 py-6 md:px-8">
      <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="surface-card h-80 animate-pulse rounded-[32px] p-6" />
        <div className="space-y-6">
          <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
            <div className="surface-card h-96 animate-pulse rounded-[32px] p-8" />
            <div className="surface-card h-96 animate-pulse rounded-[32px] p-8" />
          </div>
        </div>
      </div>
    </div>
  );
}
