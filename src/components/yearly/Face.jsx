import Image from "next/image";

// A profile picture in its owner's color: blue for you, paper for them.
export default function Face({ src, name, you = false, className = "w-10" }) {
  return (
    <span className={"relative block aspect-square shrink-0 overflow-hidden rounded-full border-2 bg-[#1f2b3a] " +
      (you ? "border-[#7cc7e8] " : "border-[#d6d3cd] ") + className}>
      {src ? <Image src={src} alt="" fill sizes="96px" className="object-cover" />
        : <span aria-hidden="true" className="flex h-full w-full items-center justify-center text-sm font-bold text-[#7cc7e8]">
            {String(name || "?")[0].toUpperCase()}
          </span>}
    </span>
  );
}
