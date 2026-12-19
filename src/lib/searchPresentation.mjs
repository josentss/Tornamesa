const TYPE_LABEL = {
  album: "Album",
  single: "Single / EP",
  compilation: "Compilation",
};

export function searchReleaseHeading(filter) {
  switch (filter) {
    case "single": return "Singles / EPs";
    case "compilation": return "Compilations";
    default: return "Albums";
  }
}

export function searchReleaseMetadata(album, filter) {
  return [
    album.releaseDate && album.releaseDate !== "N/A" ? album.releaseDate : null,
    filter === "all" ? TYPE_LABEL[album.albumType] : null,
  ].filter(Boolean).join(" · ");
}
