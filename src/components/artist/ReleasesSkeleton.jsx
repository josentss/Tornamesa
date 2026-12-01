export default function ReleasesSkeleton() {
  return (
    <main role="status" aria-label="Loading releases" className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <span className="sr-only">Loading releases</span>
      <div aria-hidden="true" className="motion-safe:animate-pulse">
        <div className="w-40 h-8 rounded bg-[#131e2c]" />
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 md:gap-5 mt-6">
          {Array.from({ length: 10 }, (_, i) => <div key={i} className="aspect-square rounded-lg bg-[#131e2c]" />)}
        </div>
      </div>
    </main>
  );
}
