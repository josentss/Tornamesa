export default function ArtistSkeleton() {
  return (
    <main role="status" aria-label="Loading artist" className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <span className="sr-only">Loading artist</span>
      <div aria-hidden="true" className="motion-safe:animate-pulse">
        <div className="flex items-center gap-4 sm:gap-7 border-b border-[#2a3645] pb-7">
          <div className="w-28 sm:w-44 md:w-52 aspect-square shrink-0 rounded-lg bg-[#131e2c]" />
          <div className="flex-1 min-w-0 space-y-3">
            <div className="w-14 h-3 rounded bg-[#131e2c]" />
            <div className="w-4/5 h-8 rounded bg-[#131e2c]" />
            <div className="w-24 h-4 rounded bg-[#131e2c]" />
          </div>
        </div>
        <div className="w-36 h-5 mt-8 rounded bg-[#131e2c]" />
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 mt-5">
          {Array.from({ length: 5 }, (_, i) => <div key={i} className="min-w-0"><div className="aspect-square rounded-lg bg-[#131e2c]" /><div className="w-3/4 h-3 mt-3 rounded bg-[#131e2c]" /></div>)}
        </div>
      </div>
    </main>
  );
}
