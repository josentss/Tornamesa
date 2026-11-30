// Placeholders shaped like the page that is coming, so nothing jumps when it lands.
const bone = 'bg-[#1f2b3a] rounded';
const card = 'bg-[#131e2c]/90 border border-[#2a3645]';

function Loading({ label, className, children }) {
  return (
    <div role="status" className={`motion-safe:animate-pulse ${className}`}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <Loading label="Loading profile" className="relative w-full max-w-5xl mx-auto px-4 sm:px-6 md:px-8 mt-16 sm:mt-20">
      <div className={`relative ${card} rounded-2xl pt-16 sm:pt-20 pb-8 px-5 sm:px-6 md:px-10`}>
        <div className="absolute -top-12 sm:-top-16 left-1/2 -translate-x-1/2">
          <div className="w-24 h-24 sm:w-32 sm:h-32 md:w-36 md:h-36 rounded-full bg-[#1f2b3a] border-[4px] sm:border-[5px] border-[#131e2c]" />
        </div>
        <div className="flex flex-col items-center gap-4 pt-4">
          <div className={`h-7 w-48 ${bone}`} />
          <div className={`h-4 w-28 ${bone}`} />
          <div className={`h-4 w-40 mt-2 ${bone}`} />
          <div className={`h-16 w-full max-w-md mt-4 ${bone}`} />
        </div>
      </div>
    </Loading>
  );
}

export function AlbumSkeleton() {
  return (
    <Loading label="Loading album" className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 md:px-8 pt-8 sm:pt-10 md:pt-14 pb-14">
      <div className="flex flex-col md:flex-row gap-6 sm:gap-8 md:gap-10">
        <div className="w-full md:w-72 flex-shrink-0 flex flex-col gap-4">
          <div className={`w-full max-w-[280px] sm:max-w-none mx-auto md:mx-0 aspect-square rounded-xl ${bone}`} />
          <div className={`h-36 ${card} rounded-xl`} />
        </div>
        <div className="flex-1 min-w-0 space-y-4">
          <div className={`h-9 w-3/4 ${bone}`} />
          <div className={`h-5 w-1/2 ${bone}`} />
          <div className={`h-4 w-1/3 ${bone}`} />
          <div className={`h-64 mt-8 ${card} rounded-xl`} />
        </div>
      </div>
    </Loading>
  );
}

export function DiarySkeleton() {
  return (
    <Loading label="Loading diary" className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-14">
      <div className={`h-9 w-32 ${bone}`} />
      <div className={`h-4 w-44 mt-3 ${bone}`} />
      <div className={`h-10 w-full mt-8 ${bone}`} />
      <div className="mt-6 space-y-3">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className={`flex gap-4 p-3 ${card} rounded-xl`}>
            <div className={`w-14 h-14 shrink-0 ${bone}`} />
            <div className="flex-1 min-w-0 space-y-2 py-1">
              <div className={`h-4 w-2/3 ${bone}`} />
              <div className={`h-3 w-1/3 ${bone}`} />
            </div>
          </div>
        ))}
      </div>
    </Loading>
  );
}

export function PageSkeleton() {
  return (
    <Loading label="Loading page" className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-14">
      <div className={`h-9 w-48 ${bone}`} />
      <div className={`h-4 w-64 max-w-full mt-3 ${bone}`} />
      <div className={`h-72 mt-8 ${card} rounded-xl`} />
    </Loading>
  );
}
