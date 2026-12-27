export type Film = {
  id: string;
  title: string;
  year: string;
  rating: number;
  runtime: number | null;
  poster: string;
  backdrop: string | null;
  overview: string;
  genres: number[];
};

export type PagedResult = {
  items: Film[];
  page: number;
  totalPages: number;
};

export type HomeFeeds = {
  trending: Film[];
  movies: Film[];
  shows: Film[];
  anime: Film[];
  topMovies: Film[];
  topShows: Film[];
};

export const TMDB_GENRES: Record<number, string> = {
  12: "Adventure",
  14: "Fantasy",
  16: "Animation",
  18: "Drama",
  27: "Horror",
  28: "Action",
  35: "Comedy",
  36: "History",
  37: "Western",
  53: "Thriller",
  80: "Crime",
  99: "Documentary",
  878: "Sci-Fi",
  9648: "Mystery",
  10402: "Music",
  10749: "Romance",
  10751: "Family",
  10752: "War",
  10759: "Action & Adventure",
  10762: "Kids",
  10763: "News",
  10764: "Reality",
  10765: "Sci-Fi & Fantasy",
  10766: "Soap",
  10767: "Talk",
  10768: "War & Politics",
};

const GENRE_NAME_TO_ID: Record<string, number> = Object.fromEntries(
  Object.entries(TMDB_GENRES).map(([id, name]) => [name.toLowerCase(), +id]),
);

const TMDB_BASE = "https://api.themoviedb.org/3";
const IMG_BASE = "https://image.tmdb.org/t/p";
const KEY_STORAGE = "waves-tmdb-key";
const ENV_KEY = (
  (import.meta.env.VITE_TMDB_API_KEY as string | undefined) || ""
).trim();

export function hasEnvTmdbKey(): boolean {
  return Boolean(ENV_KEY);
}

export function getTmdbKey(): string {
  try {
    const saved = (localStorage.getItem(KEY_STORAGE) || "").trim();
    return saved || ENV_KEY;
  } catch {
    return ENV_KEY;
  }
}

export function saveTmdbKey(key: string): void {
  const clean = key.trim();
  try {
    if (clean) localStorage.setItem(KEY_STORAGE, clean);
    else localStorage.removeItem(KEY_STORAGE);
  } catch {}
}

function isBearerToken(key: string): boolean {
  return key.startsWith("eyJ") && key.includes(".");
}

async function tmdbFetch<T>(
  path: string,
  params: Record<string, string | number | boolean> = {},
  signal?: AbortSignal,
): Promise<T> {
  const key = getTmdbKey();
  if (!key) throw new Error("TMDB API key is not configured.");
  const url = new URL(`${TMDB_BASE}/${path}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== "" && v !== undefined && v !== null)
      url.searchParams.set(k, String(v));
  }
  const headers: Record<string, string> = { Accept: "application/json" };
  if (isBearerToken(key)) headers.Authorization = `Bearer ${key}`;
  else url.searchParams.set("api_key", key);
  const res = await fetch(url.toString(), { headers, signal });
  if (res.status === 401)
    throw new Error("Invalid TMDB API key. Check your key in TMDB Settings.");
  if (!res.ok) throw new Error(`TMDB request failed (${res.status}).`);
  return res.json() as Promise<T>;
}

type TmdbRaw = {
  id: number;
  media_type?: string;
  adult?: boolean;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  runtime?: number | null;
  poster_path?: string | null;
  backdrop_path?: string | null;
  overview?: string;
  genre_ids?: number[];
  genres?: { id: number; name: string }[];
};

function mapTmdbItem(x: TmdbRaw, forceKind?: "movie" | "tv"): Film | null {
  if (!x || x.adult || x.media_type === "person" || !x.poster_path) return null;
  const kind =
    forceKind ||
    (x.media_type === "tv" || (!x.title && x.name) ? "tv" : "movie");
  const title = x.title || x.name;
  if (!title) return null;
  const date = x.release_date || x.first_air_date || "";
  return {
    id: `${kind}/${x.id}`,
    title,
    year: date.slice(0, 4),
    rating: Math.round((Number(x.vote_average) || 0) * 10) / 10,
    runtime: typeof x.runtime === "number" && x.runtime > 0 ? x.runtime : null,
    poster: `${IMG_BASE}/w500${x.poster_path}`,
    backdrop: x.backdrop_path ? `${IMG_BASE}/w780${x.backdrop_path}` : null,
    overview: x.overview || "",
    genres: Array.isArray(x.genre_ids)
      ? x.genre_ids
      : Array.isArray(x.genres)
        ? x.genres.map((g) => g.id)
        : [],
  };
}

export async function searchTmdb(
  query: string,
  page = 1,
  signal?: AbortSignal,
): Promise<PagedResult> {
  const data = await tmdbFetch<{
    results?: TmdbRaw[];
    page?: number;
    total_pages?: number;
  }>(
    "search/multi",
    { query, page, include_adult: false },
    signal,
  );
  return {
    items: (data.results || [])
      .map((x) => mapTmdbItem(x))
      .filter((x): x is Film => x !== null),
    page: data.page || page,
    totalPages: Math.min(data.total_pages || 1, 500),
  };
}

export async function discoverTmdb(
  category: "Movies" | "TV Shows" | "Anime",
  opts: {
    page?: number;
    genre?: string;
    sort?: string;
    signal?: AbortSignal;
  } = {},
): Promise<PagedResult> {
  const page = opts.page || 1;
  const isMovie = category === "Movies";
  const path = isMovie ? "discover/movie" : "discover/tv";
  const sortBy =
    opts.sort === "Rating"
      ? "vote_average.desc"
      : opts.sort === "Newest"
        ? isMovie
          ? "primary_release_date.desc"
          : "first_air_date.desc"
        : "popularity.desc";
  const params: Record<string, string | number | boolean> = {
    page,
    include_adult: false,
    sort_by: sortBy,
  };
  if (opts.sort === "Rating") {
    params["vote_count.gte"] = isMovie ? 200 : 100;
  }
  if (category === "Anime") {
    params.with_original_language = "ja";
    params.with_genres =
      opts.genre && opts.genre !== "16" ? `16,${opts.genre}` : "16";
  } else if (opts.genre) {
    params.with_genres = opts.genre;
  }
  const forceKind = isMovie ? "movie" : "tv";
  const data = await tmdbFetch<{
    results?: TmdbRaw[];
    page?: number;
    total_pages?: number;
  }>(path, params, opts.signal);
  return {
    items: (data.results || [])
      .map((x) => mapTmdbItem(x, forceKind))
      .filter((x): x is Film => x !== null),
    page: data.page || page,
    totalPages: Math.min(data.total_pages || 1, 500),
  };
}

export async function fetchTmdbDetails(
  id: string,
  signal?: AbortSignal,
): Promise<Film | null> {
  if (!/^(movie|tv)\/\d+$/.test(id)) return null;
  const kind = id.startsWith("tv/") ? "tv" : "movie";
  const raw = await tmdbFetch<TmdbRaw>(id, {}, signal);
  return mapTmdbItem(raw, kind);
}

export async function fetchTmdbHome(signal?: AbortSignal): Promise<HomeFeeds> {
  const routes: [string, Record<string, string | number>, "movie" | "tv" | undefined][] = [
    ["trending/all/week", {}, undefined],
    ["movie/popular", {}, "movie"],
    ["tv/popular", {}, "tv"],
    ["discover/tv", { with_genres: 16, with_original_language: "ja" }, "tv"],
    ["movie/top_rated", {}, "movie"],
    ["tv/top_rated", {}, "tv"],
  ];
  const results = await Promise.all(
    routes.map(([path, params, kind]) =>
      tmdbFetch<{ results?: TmdbRaw[] }>(path, params, signal).then((d) =>
        (d.results || [])
          .map((x) => mapTmdbItem(x, kind))
          .filter((x): x is Film => x !== null),
      ),
    ),
  );
  return {
    trending: results[0],
    movies: results[1],
    shows: results[2],
    anime: results[3],
    topMovies: results[4],
    topShows: results[5],
  };
}

type TvmazeResult = {
  show?: {
    name?: string;
    premiered?: string | null;
    runtime?: number | null;
    rating?: { average?: number | null };
    externals?: { imdb?: string | null };
    image?: { medium?: string | null; original?: string | null } | null;
    genres?: string[];
    summary?: string | null;
  };
};

export async function searchTvmaze(
  query: string,
  signal?: AbortSignal,
): Promise<Film[]> {
  const res = await fetch(
    `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(query)}`,
    { signal },
  );
  if (!res.ok) return [];
  const rows = (await res.json()) as TvmazeResult[];
  return rows
    .map((r): Film | null => {
      const s = r.show;
      const imdb = s?.externals?.imdb;
      const poster = s?.image?.medium || s?.image?.original;
      if (!s?.name || !imdb || !poster) return null;
      const genreIds = (s.genres || [])
        .map((g) => GENRE_NAME_TO_ID[g.toLowerCase()])
        .filter((n): n is number => Boolean(n));
      return {
        id: `tv/${imdb}`,
        title: s.name,
        year: (s.premiered || "").slice(0, 4),
        rating: Math.round((Number(s.rating?.average) || 0) * 10) / 10,
        runtime: s.runtime || null,
        poster,
        backdrop: s.image?.original || poster,
        overview: (s.summary || "").replace(/<[^>]+>/g, "").trim(),
        genres: genreIds,
      };
    })
    .filter((x): x is Film => x !== null);
}

export function parseDirectId(input: string): Film | null {
  const q = input.trim();
  const explicit = q.match(/^(movie|tv)\/(\d+|tt\d+)$/i);
  if (explicit) {
    const kind = explicit[1].toLowerCase() === "tv" ? "tv" : "movie";
    const rawId = explicit[2];
    return {
      id: `${kind}/${rawId}`,
      title: `${kind === "tv" ? "TV Show" : "Movie"} (${rawId})`,
      year: "",
      rating: 0,
      runtime: null,
      poster: "",
      backdrop: null,
      overview: `Play directly via embedded player using ID ${kind}/${rawId}.`,
      genres: [],
    };
  }
  const imdb = q.match(/^tt\d{5,}$/i);
  if (imdb) {
    return {
      id: `movie/${imdb[0]}`,
      title: `IMDb Title (${imdb[0]})`,
      year: "",
      rating: 0,
      runtime: null,
      poster: "",
      backdrop: null,
      overview: `Play directly via embedded player using IMDb ID ${imdb[0]}.`,
      genres: [],
    };
  }
  return null;
}
