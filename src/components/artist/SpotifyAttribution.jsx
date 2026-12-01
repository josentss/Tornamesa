export default function SpotifyAttribution({ href }) {
  return (
    <div className="mt-8 flex justify-end">
      <a href={href} target="_blank" rel="noopener noreferrer" className="p-2 inline-block" aria-label="Data and images from Spotify" title="Data and images from Spotify">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="https://prowly-prod.s3.eu-west-1.amazonaws.com/uploads/1036/assets/56128/large_Spotify_Logo_RGB_White.png"
          width="92" height="28" alt="Spotify" referrerPolicy="no-referrer" className="w-[92px] h-auto" />
      </a>
    </div>
  );
}
