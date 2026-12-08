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
    <Loading label="Loading profile" className="w-full max-w-5xl mx-auto px-5 md:px-6 pt-6 md:pt-10">
      {/* The header block: identity and figures. Wide screens frame it as one panel. */}
      <div className="md:rounded-xl md:border md:border-[#2a3645] md:bg-[#131e2c]/90 md:p-6">
        <div className="flex items-center gap-4 md:items-start md:gap-6">
          <div className="h-20 w-20 shrink-0 rounded-full bg-[#1f2b3a] md:h-[104px] md:w-[104px]" />
          <div className="flex-1 space-y-2.5">
            <div className={`h-7 w-44 ${bone} md:h-8`} />
            <div className={`h-4 w-28 ${bone}`} />
            <div className={`h-4 w-36 ${bone}`} />
          </div>
        </div>
        <div className="mt-5 h-16 border-y border-[#2a3645] md:mt-6 md:border-b-0 md:pt-5" />
      </div>
      <div className="mt-6 md:mt-8 flex flex-col gap-6 lg:flex-row lg:gap-8">
        <div className="flex-1 min-w-0 grid grid-cols-3 gap-3 md:gap-4 content-start">
          {[0, 1, 2].map((cover) => (
            <div key={cover} className={`aspect-square ${bone}`} />
          ))}
        </div>
        <div className="hidden w-[300px] shrink-0 space-y-4 lg:block">
          <div className={`h-[300px] ${card} rounded-xl`} />
          <div className={`h-[230px] ${card} rounded-xl`} />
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
