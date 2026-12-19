/**
 * discos que su metadata está oculta en spotify y que no son stremeables
 *
 * keywords: si la consulta del usuario está incluída entonces sacamos de aquí el id
 */
export const CATALOG_EXTRAS = [
  {
    id: '2rT82YYlV9UoxBYLIezkRq',
    title: 'Lift Your Skinny Fists Like Antennas to Heaven',
    artist: 'Godspeed You! Black Emperor',
    keywords: [
      'lift your skinny fists',
      'skinny fists',
      'antennas to heaven',
      'lift your skinny',
      'godspeed you',
      'godspeed you black emperor',
      'gybe',
    ],
  },

  {
    id: '0XKw8i6Hlz6oV9moQcjjR5',
    title: 'Yanqui U.X.O.',
    artist: 'Godspeed You! Black Emperor',
    keywords: [
      'yanqui uxo',
      'yanqui',
      'godspeed you black emperor',
      'godspeed you',
      'gybe',
    ],
  },

  {
    id: '20YQiWvyD8Yi7Xge7ukVrm',
    title: 'Loveless',
    artist: 'my bloody valentine',
    keywords: [
      'loveless',
      'my bloody valentine',
      'lovele',
      'my bloody',
      'bloody valentine',
    ],
  },

  {
    id: '4DH7vXyYdLG0OWvnoI48GJ',
    title: 'Endless',
    artist: 'Frank Ocean',
    keywords: [
      'endless',
      'frank ocean',
      'endless frank ocean',
      'endle',
      'endless frank',
    ],
  },

  {
    id: '182D7nDZqcYghZKQxnSJ03',
    title: 'Nostalgia Ultra',
    artist: 'Frank Ocean',
    keywords: [
      'nostalgia ultra',
      'frank ocean',
      'nostalgia frank ocean',
      'nostalgia ultra frank ocean',
      'ultra frank',
      'nostalgia frank',
    ],
  },

  {
    id: '2WIJUm8je4Pz033J9pP2uA',
    title: 'Ex Military',
    artist: 'Death Grips',
    keywords: [
      'ex military',
      'death grips',
      'ex military death grips',
      'ex military death',
      'ex military grips',
      'military death grips',
      'exmilitary',
    ],
  },

  {
    id: '56AnBpwjok0M4gUhgMRLxi',
    title: 'Diamond Jubilee',
    artist: 'Cindy Lee',
    keywords: [
      'diamond jubilee',
      'cindy lee',
      'diamond cindy',
      'cindy diamond jubilee',
    ],
  },

  {
    id: '11cVBbfOAdGzq6lMMscDOC',
    title: 'The Ecstatic',
    artist: 'Mos Def',
    keywords: [
      'the ecstatic',
      'mos def',
      'mos def the ecstatic',
    ],
  },

  {
    id: '30bTXMxsMsYn7QbwmDW3rj',
    title: 'Allelujah! Dont Bend! Ascend!',
    artist: 'Godspeed You! Black Emperor',
    keywords: [
      'allelujah! dont bend! ascend!',
      'allelujah dont bend ascend',
      'allelujah gybe',
      'allelujah!',
      'gybe',
      'godspeed you black emperor',
      'godspeed you',
    ],
  },

  {
    id: '7sh2Z8jj1iySpHRAnGd9w5',
    title: 'F♯ A♯ ∞',
    artist: 'Godspeed You! Black Emperor',
    keywords: [
      'f# a# ∞',
      'f sharp a sharp infinity',
      'f# a# infinity',
      'fa sharp',
      'gybe',
      'godspeed you black emperor',
      'godspeed you',
    ],
  },

  {
    id: '3ld6n4RnKT8mYYOhAOg2Kf',
    title: 'Asunder, Sweet and Other Distress',
    artist: 'Godspeed You! Black Emperor',
    keywords: [
      'asunder sweet and other distress',
      'asunder sweet',
      'asunder',
      'other distress',
      'gybe',
      'godspeed you black emperor',
      'godspeed you',
    ],
  },

  {
    id: '2eOMttZbB9lBc9LLMj56xj',
    title: 'Luciferian Towers',
    artist: 'Godspeed You! Black Emperor',
    keywords: [
      'luciferian towers',
      'luciferian',
      'luciferian towers gybe',
      'gybe',
      'godspeed you black emperor',
      'godspeed you',
    ],
  },

  {
    id: '1RDLG5wi0a2Lrgdxs32tKL',
    title: "G_d's Pee AT STATE'S END!",
    artist: 'Godspeed You! Black Emperor',
    keywords: [
      "g_d's pee at state's end",
      'gds pee at states end',
      'gds pee',
      'g d s pee',
      "gd's pee",
      'gods pee',
      'gods pee at states end',
      'gds pee gybe',
      'states end',
      "state's end",
      'gybe',
      'godspeed you black emperor',
      'godspeed you',
    ],
  },

  {
    id: '1qG30zCAZ30hsmA5wAlaQ3',
    title: '“NO TITLE AS OF 13 FEBRUARY 2024 28,340 DEAD”',
    artist: 'Godspeed You! Black Emperor',
    keywords: [
      'no title as of 13 february 2024 28340 dead',
      'no title as of 13 february 2024',
      '28,340 dead',
      '28340 dead',
      'no title gybe',
      'gybe',
      'godspeed you black emperor',
      'godspeed you',
    ],
  },

  // agregar más:
  // {
  //   id: 'SPOTIFY_ALBUM_ID_22CHARS',
  //   title: 'Album Title',
  //   artist: 'Artist',
  //   keywords: ['phrase one', 'phrase two'],
  // },
];

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function matchCatalogExtras(query) {
  const q = norm(query);
  if (q.length < 2) return [];

  const ids = [];
  for (const entry of CATALOG_EXTRAS) {
    const titleN = norm(entry.title);
    const titleHit =
      titleN.length >= 4 &&
      (q.includes(titleN) ||
        titleN.includes(q) ||
        q.split(' ').filter((t) => t.length > 2 && titleN.includes(t))
          .length >= 2);

    const kwHit = (entry.keywords || []).some((kw) => {
      const k = norm(kw);
      if (k.length < 4) return false;
      return q.includes(k) || k.includes(q);
    });

    if (titleHit || kwHit) {
      // Prefer a specifically requested title/alias over a band-wide keyword.
      const exactKeyword = (entry.keywords || []).some((kw) => norm(kw) === q);
      const rank = titleN === q ? 3 : exactKeyword ? 2 : titleHit ? 1 : 0;
      ids.push({ id: entry.id, rank });
    }
  }
  return [...new Set(ids.sort((a, b) => b.rank - a.rank).map(({ id }) => id))];
}

// Only an unambiguous exact title or album-specific alias gets priority over
// a regular Spotify search. Shared artist aliases retain normal search flow.
export function matchExactCatalogExtraId(query) {
  const q = norm(query);
  if (q.length < 2) return null;
  const exact = CATALOG_EXTRAS.filter(entry =>
    norm(entry.title) === q ||
    (norm(entry.artist) !== q && (entry.keywords || []).some(kw => norm(kw) === q))
  );
  return exact.length === 1 ? exact[0].id : null;
}

// Fetch only curated IDs, prioritising local rows. A broad artist query may
// match many extras; never spend the whole Spotify budget on one request.
export const MAX_EXTRA_REMOTE_PER_SEARCH = 2;

export async function resolveCatalogExtras(query, { known = [], loadLocal, resolveRemote, reserve, allowRemote = true, exactOnly = false }) {
  const matched = matchCatalogExtras(query);
  const ids = exactOnly ? matched.filter(id => id === matchExactCatalogExtraId(query)) : matched;
  if (!ids.length) return [];
  const byId = new Map(known.filter((album) => album?.id).map((album) => [album.id, album]));
  const missing = ids.filter((id) => !byId.has(id));
  // getLocalAlbumsByIds accepts at most 10 IDs per lookup.
  for (let i = 0; i < missing.length; i += 10) {
    const batch = missing.slice(i, i + 10);
    for (const album of await loadLocal(batch)) {
      if (batch.includes(album?.id)) byId.set(album.id, album);
    }
  }
  if (allowRemote) {
    let attempts = 0;
    for (const id of ids) {
      if (attempts >= MAX_EXTRA_REMOTE_PER_SEARCH) break;
      if (byId.has(id) || !await reserve(id)) continue;
      attempts += 1;
      try {
        const album = await resolveRemote(id);
        if (album?.id === id) byId.set(id, album);
      } catch (error) {
        console.warn('catalog extra resolution:', id, error.message);
      }
    }
  }
  return ids.map((id) => byId.get(id)).filter(Boolean);
}
