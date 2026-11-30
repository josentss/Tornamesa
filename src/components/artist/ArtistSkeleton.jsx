export default function ArtistSkeleton() {
  return (
    <main role="status" aria-label="Loading artist" className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <span className="sr-only">Loading artist</span>
      <div aria-hidden="true" className="motion-safe:animate-pulse">
        <div className="flex items-center gap-5 sm:gap-9 rounded-2xl bg-gradient-to-br from-[#1b3041] via-[#131e2c] to-[#0a0f16] border border-[#2a3645]/70 px-4 py-7 sm:px-9 sm:py-10">
          <div className="w-36 sm:w-48 md:w-56 aspect-square shrink-0 rounded-full bg-[#131e2c]" />
          <div className="flex-1 min-w-0 space-y-3">
            <div className="w-14 h-3 rounded bg-[#131e2c]" />
            <div className="w-4/5 h-8 rounded bg-[#131e2c]" />
            <div className="w-24 h-4 rounded bg-[#131e2c]" />
          </div>
        </div>
        <div className="w-36 h-5 mt-8 rounded bg-[#131e2c]" />
        <div className="flex overflow-hidden md:grid md:grid-cols-5 gap-3 md:gap-5 mt-5">
          {Array.from({ length: 5 }, (_, i) => <div key={i} className="w-[136px] sm:w-[160px] md:w-auto min-w-0 shrink-0"><div className="aspect-square rounded-lg bg-[#131e2c]" /><div className="w-3/4 h-3 mt-3 rounded bg-[#131e2c]" /></div>)}
        </div>
      </div>
    </main>
  );
}
