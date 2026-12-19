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
      {/* Same order as the profile. Wide screens: identity and figures left, favorites right. */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_560px] lg:items-center lg:gap-x-10 lg:gap-y-6">
        <div className="flex flex-col items-center lg:items-start">
          <div className="flex flex-col items-center lg:flex-row lg:gap-6">
            <div className="h-24 w-24 shrink-0 rounded-full bg-[#1f2b3a] md:h-28 md:w-28" />
            <div className="flex flex-col items-center lg:items-start">
              <div className={`mt-4 h-8 w-48 ${bone} md:h-9 lg:mt-0`} />
              <div className={`mt-3 h-4 w-40 ${bone}`} />
              <div className={`mt-3 h-4 w-44 ${bone}`} />
            </div>
          </div>
          <div className={`mt-4 h-4 w-56 ${bone}`} />
          <div className="mt-5 flex w-full max-w-sm items-center gap-2 md:w-auto">
            <div className={`h-11 flex-1 md:w-32 md:flex-none ${bone}`} />
            <div className={`h-11 flex-1 md:w-24 md:flex-none ${bone}`} />
            <div className={`h-11 w-11 ${bone}`} />
          </div>
        </div>
        <div className="mx-auto mt-6 h-[74px] max-w-[520px] border-y border-[#2a3645] lg:mx-0 lg:mt-0 lg:h-[64px] lg:max-w-none lg:border-b-0" />
        <div className="mx-auto mt-8 grid max-w-[568px] grid-cols-3 gap-4 md:mt-10 md:gap-5 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mx-0 lg:mt-0 lg:max-w-none">
          {[0, 1, 2].map((cover) => (
            <div key={cover} className={`aspect-square ${bone}`} />
          ))}
        </div>
      </div>
      <div className="mt-10 flex flex-col gap-8 md:mt-12 lg:flex-row">
        <div className="min-w-0 flex-1">
          <div className={`h-[52px] w-full ${bone}`} />
          <div className={`mt-4 h-[272px] ${card} rounded-xl`} />
        </div>
        <div className="hidden w-[320px] shrink-0 space-y-4 lg:block">
          <div className={`h-[340px] ${card} rounded-xl`} />
          <div className={`h-[230px] ${card} rounded-xl`} />
        </div>
      </div>
    </Loading>
  );
}

export function AlbumSkeleton() {
  return (
    <Loading label="Loading album" className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-5 md:px-6 pt-0 md:pt-7 pb-10 md:pb-9">
      <div className="flex flex-col md:flex-row md:items-center gap-5 md:gap-8 mb-7 md:mb-5">
        <div className={`w-[64%] max-w-[280px] mx-auto md:mx-0 md:w-[26%] md:shrink-0 aspect-square rounded-xl ${bone}`} />
        <div className="flex-1 min-w-0 space-y-3">
          <div className={`h-8 md:h-12 w-4/5 mx-auto md:mx-0 ${bone}`} />
          <div className={`h-5 w-1/2 mx-auto md:mx-0 ${bone}`} />
          <div className={`h-4 w-2/5 mx-auto md:mx-0 ${bone}`} />
          <div className="flex gap-2 pt-2"><div className={`h-[50px] flex-1 md:max-w-[160px] ${bone}`} /><div className={`w-[50px] h-[50px] ${bone}`} /><div className={`w-[50px] h-[50px] ${bone}`} /></div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-10 lg:items-start">
        <div className="min-w-0">
          <div className="pb-3 md:pb-2"><div className={`w-28 h-6 ${bone}`} /></div>
          {Array.from({ length: 5 }, (_, i) => <div key={i} className="h-[52px] md:h-[40px] flex items-center justify-between border-y border-[#2a3645]"><div className={`w-2/5 h-4 ${bone}`} /><div className={`w-8 h-4 ${bone}`} /></div>)}
        </div>
        <div className="min-w-0">
          <div className={`w-32 h-6 mb-3 md:mb-2 ${bone}`} />
          <div className={`w-full h-20 ${bone}`} />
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
