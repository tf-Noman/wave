import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Film as FilmIcon,
  Flame,
  Info,
  KeyRound,
  LoaderCircle,
  Menu,
  Play,
  Plus,
  Search,
  Star,
  X,
} from "lucide-react";
import library from "./catalog.json";
import {
  discoverTmdb,
  fetchTmdbDetails,
  fetchTmdbHome,
  getTmdbKey,
  hasEnvTmdbKey,
  parseDirectId,
  saveTmdbKey,
  searchTmdb,
  searchTvmaze,
  TMDB_GENRES,
  type Film,
} from "./tmdb";

const baseEntries: Record<string, Film> = library.entries;
const genres: Record<number, string> = {
  ...TMDB_GENRES,
  ...library.genres,
  878: "Sci-Fi",
};
const [
  baseTrending,
  baseMovies,
  baseShows,
  baseAnime,
  baseTopMovies,
  baseTopShows,
] = library.groups;
const slides = library.features.filter((id) => baseEntries[id]),
  pages = ["Home", "Movies", "TV Shows", "Anime", "My List"];
const tv = (id: string) => id.startsWith("tv/");
const origin = "https://bingeapi.st";

function storedIds(key: string): string[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(data)
      ? data.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

function storedFilms(): Record<string, Film> {
  try {
    const data = JSON.parse(localStorage.getItem("waves-saved-films") || "{}");
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

function Meta({ film: f }: { film: Film }) {
  return (
    <div className="meta flex items-center flex-wrap">
      {f.rating > 0 && (
        <span className="flex items-center gap-1.5">
          <Star size={16} fill="#ffce48" stroke="#ffce48" />
          {f.rating.toFixed(1)}
        </span>
      )}
      {f.year && <span>{f.year}</span>}
      {f.runtime ? (
        <span>
          {Math.floor(f.runtime / 60)}h {f.runtime % 60}m
        </span>
      ) : tv(f.id) ? (
        <span>TV Series</span>
      ) : null}
      {f.genres.some((n) => genres[n]) && (
        <span>
          {f.genres
            .map((n) => genres[n])
            .filter(Boolean)
            .slice(0, 2)
            .join(", ")}
        </span>
      )}
      <b>HD</b>
    </div>
  );
}

function Poster({
  id,
  db,
  open,
}: {
  id: string;
  db: Record<string, Film>;
  open: (id: string) => void;
}) {
  const f = db[id];
  if (!f) return null;
  return (
    <button className="poster text-left min-w-0" onClick={() => open(id)}>
      <div className="cover">
        {f.poster ? (
          <img src={f.poster} loading="lazy" alt="" />
        ) : (
          <div className="poster-fallback">
            <FilmIcon size={34} />
          </div>
        )}
        {f.rating > 0 && (
          <span>
            <Star size={12} fill="#ffce48" stroke="#ffce48" />
            {f.rating.toFixed(1)}
          </span>
        )}
        <i>
          <Play fill="currentColor" />
        </i>
      </div>
      <strong className="truncate block">{f.title}</strong>
      <small>
        {f.year ? `${f.year}　·　` : ""}
        {tv(id) ? "TV Show" : "Movie"}
      </small>
    </button>
  );
}

function Shelf({
  title,
  ids,
  db,
  open,
  filter = false,
}: {
  title: string;
  ids: string[];
  db: Record<string, Film>;
  open: (id: string) => void;
  filter?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null),
    [type, setType] = useState(0);
  const list = [...new Set(ids)]
    .filter((id) => db[id])
    .filter((id) => !type || tv(id) === (type === 2));
  function scroll(d: number) {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    if (max <= 0) return;
    el.scrollTo({
      left:
        d > 0 && el.scrollLeft >= max - 2
          ? 0
          : d < 0 && el.scrollLeft < 2
            ? max
            : el.scrollLeft + d * el.clientWidth,
      behavior: "smooth",
    });
  }
  return (
    <section className="shelf">
      <div className="rowhead flex items-center">
        <h2>
          {filter && <Flame className="accent" size={27} fill="currentColor" />}
          {title}
        </h2>
        {filter && (
          <div className="tabs flex">
            {["All", "Movies", "TV Shows"].map((name, i) => (
              <button
                key={name}
                className={type === i ? "active" : ""}
                onClick={() => {
                  setType(i);
                  if (ref.current) ref.current.scrollLeft = 0;
                }}
              >
                {name}
              </button>
            ))}
          </div>
        )}
        <div className="ml-auto flex gap-2">
          <button
            aria-label={"Previous " + title}
            className="arrow"
            onClick={() => scroll(-1)}
          >
            <ChevronLeft />
          </button>
          <button
            aria-label={"Next " + title}
            className="arrow"
            onClick={() => scroll(1)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="rail" ref={ref}>
        {list.map((id) => (
          <Poster key={id} id={id} db={db} open={open} />
        ))}
      </div>
    </section>
  );
}

export default function App() {
  const [db, setDb] = useState<Record<string, Film>>(() => ({
    ...storedFilms(),
    ...baseEntries,
  }));
  const [homeGroups, setHomeGroups] = useState({
    trending: baseTrending,
    movies: baseMovies,
    shows: baseShows,
    anime: baseAnime,
    topMovies: baseTopMovies,
    topShows: baseTopShows,
  });
  const [page, setPage] = useState("Home"),
    [query, setQuery] = useState(""),
    [index, setIndex] = useState(0),
    [selected, select] = useState(""),
    [playing, play] = useState(false),
    [menu, setMenu] = useState(false),
    [saved, save] = useState(() => storedIds("waves-list")),
    [recent, remember] = useState(() => storedIds("waves-recent")),
    [error, setError] = useState(false),
    [sort, setSort] = useState("Popular"),
    [genre, setGenre] = useState("");

  // TMDB API key modal & status
  const [tmdbKey, setTmdbKey] = useState(() => getTmdbKey()),
    [keyModal, setKeyModal] = useState(false),
    [keyDraft, setKeyDraft] = useState("");

  // Live search state
  const [remoteSearchIds, setRemoteSearchIds] = useState<string[]>([]),
    [searchPage, setSearchPage] = useState(1),
    [searchTotalPages, setSearchTotalPages] = useState(1),
    [searchLoading, setSearchLoading] = useState(false),
    [searchError, setSearchError] = useState(""),
    [searchSource, setSearchSource] = useState<"" | "tmdb" | "tvmaze">("");

  // Live discover/browse state
  const [browseIds, setBrowseIds] = useState<string[]>([]),
    [browsePage, setBrowsePage] = useState(1),
    [browseTotalPages, setBrowseTotalPages] = useState(1),
    [browseLoading, setBrowseLoading] = useState(false),
    [browseError, setBrowseError] = useState("");

  const player = useRef<HTMLIFrameElement>(null),
    searchInput = useRef<HTMLInputElement>(null),
    navRef = useRef<HTMLElement>(null),
    menuBtnRef = useRef<HTMLButtonElement>(null),
    hero = db[slides[index]] || baseEntries[slides[0]],
    current = db[selected];
  const search = query.trim().toLowerCase(),
    home = page === "Home" && !search,
    hasKey = Boolean(tmdbKey);

  const mergeFilms = useCallback((items: Film[]) => {
    if (!items.length) return;
    setDb((prev) => {
      const next = { ...prev };
      for (const f of items) {
        const existing = next[f.id];
        next[f.id] = existing
          ? {
              ...existing,
              ...f,
              runtime: f.runtime ?? existing.runtime,
              overview: f.overview || existing.overview,
              backdrop: f.backdrop || existing.backdrop,
            }
          : f;
      }
      return next;
    });
  }, []);

  const unique = useCallback(
    (ids: string[]) => [...new Set(ids)].filter((id) => db[id]),
    [db],
  );

  function go(name: string) {
    setPage(name);
    setQuery("");
    setMenu(false);
    setSort("Popular");
    setGenre("");
    setSearchError("");
    window.scrollTo(0, 0);
  }
  function close() {
    select("");
    play(false);
    setError(false);
  }
  function watch(id: string) {
    setMenu(false);
    select(id);
    play(true);
    setError(false);
    remember((prev) => [...new Set([id, ...prev])].slice(0, 18));
  }

  // Persist My List, Recently Watched, and cached dynamic Film entries for them
  useEffect(() => {
    try {
      localStorage.setItem("waves-list", JSON.stringify(saved));
      localStorage.setItem("waves-recent", JSON.stringify(recent));
      const dynamicCache: Record<string, Film> = {};
      for (const id of new Set([...saved, ...recent])) {
        if (db[id] && !baseEntries[id]) dynamicCache[id] = db[id];
      }
      localStorage.setItem("waves-saved-films", JSON.stringify(dynamicCache));
    } catch {}
  }, [saved, recent, db]);

  // Refresh home shelves from live TMDB API when key is available
  useEffect(() => {
    if (!tmdbKey) {
      setHomeGroups({
        trending: baseTrending,
        movies: baseMovies,
        shows: baseShows,
        anime: baseAnime,
        topMovies: baseTopMovies,
        topShows: baseTopShows,
      });
      return;
    }
    const ctrl = new AbortController();
    fetchTmdbHome(ctrl.signal)
      .then((feeds) => {
        const allItems = [
          ...feeds.trending,
          ...feeds.movies,
          ...feeds.shows,
          ...feeds.anime,
          ...feeds.topMovies,
          ...feeds.topShows,
        ];
        mergeFilms(allItems);
        setHomeGroups({
          trending: feeds.trending.map((f) => f.id),
          movies: feeds.movies.map((f) => f.id),
          shows: feeds.shows.map((f) => f.id),
          anime: feeds.anime.map((f) => f.id),
          topMovies: feeds.topMovies.map((f) => f.id),
          topShows: feeds.topShows.map((f) => f.id),
        });
      })
      .catch(() => {
        // Keep static fallback silently on home
      });
    return () => ctrl.abort();
  }, [tmdbKey, mergeFilms]);

  // Live debounced search (TMDB when key set, TVmaze fallback otherwise)
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setRemoteSearchIds([]);
      setSearchPage(1);
      setSearchTotalPages(1);
      setSearchLoading(false);
      setSearchError("");
      setSearchSource("");
      return;
    }
    const direct = parseDirectId(q);
    if (direct) mergeFilms([direct]);

    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      setSearchError("");
      try {
        if (tmdbKey) {
          const res = await searchTmdb(q, 1, ctrl.signal);
          mergeFilms(res.items);
          setRemoteSearchIds(res.items.map((f) => f.id));
          setSearchPage(res.page);
          setSearchTotalPages(res.totalPages);
          setSearchSource("tmdb");
        } else {
          const tvItems = await searchTvmaze(q, ctrl.signal);
          mergeFilms(tvItems);
          setRemoteSearchIds(tvItems.map((f) => f.id));
          setSearchPage(1);
          setSearchTotalPages(1);
          setSearchSource(tvItems.length ? "tvmaze" : "");
        }
      } catch (err) {
        if (ctrl.signal.aborted) return;
        setSearchError(
          err instanceof Error ? err.message : "Live search failed.",
        );
      } finally {
        if (!ctrl.signal.aborted) setSearchLoading(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, tmdbKey, mergeFilms]);

  async function loadMoreSearch() {
    if (!tmdbKey || searchLoading || searchPage >= searchTotalPages) return;
    setSearchLoading(true);
    setSearchError("");
    try {
      const res = await searchTmdb(query.trim(), searchPage + 1);
      mergeFilms(res.items);
      setRemoteSearchIds((prev) => [
        ...new Set([...prev, ...res.items.map((f) => f.id)]),
      ]);
      setSearchPage(res.page);
      setSearchTotalPages(res.totalPages);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Load more failed.");
    } finally {
      setSearchLoading(false);
    }
  }

  // Live discover browse for Movies / TV Shows / Anime when TMDB key is set
  const browseCategory =
    !search && (page === "Movies" || page === "TV Shows" || page === "Anime")
      ? page
      : null;

  useEffect(() => {
    if (!browseCategory || !tmdbKey) {
      setBrowseIds([]);
      setBrowsePage(1);
      setBrowseTotalPages(1);
      setBrowseLoading(false);
      setBrowseError("");
      return;
    }
    const ctrl = new AbortController();
    setBrowseLoading(true);
    setBrowseError("");
    discoverTmdb(browseCategory, { page: 1, genre, sort, signal: ctrl.signal })
      .then((res) => {
        mergeFilms(res.items);
        setBrowseIds(res.items.map((f) => f.id));
        setBrowsePage(res.page);
        setBrowseTotalPages(res.totalPages);
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setBrowseError(
          err instanceof Error ? err.message : "Failed to load catalog.",
        );
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setBrowseLoading(false);
      });
    return () => ctrl.abort();
  }, [browseCategory, tmdbKey, genre, sort, mergeFilms]);

  async function loadMoreBrowse() {
    if (
      !browseCategory ||
      !tmdbKey ||
      browseLoading ||
      browsePage >= browseTotalPages
    )
      return;
    setBrowseLoading(true);
    setBrowseError("");
    try {
      const res = await discoverTmdb(browseCategory, {
        page: browsePage + 1,
        genre,
        sort,
      });
      mergeFilms(res.items);
      setBrowseIds((prev) => [
        ...new Set([...prev, ...res.items.map((f) => f.id)]),
      ]);
      setBrowsePage(res.page);
      setBrowseTotalPages(res.totalPages);
    } catch (err) {
      setBrowseError(err instanceof Error ? err.message : "Load more failed.");
    } finally {
      setBrowseLoading(false);
    }
  }

  // Enrich selected title with full TMDB details (runtime, overview, genres)
  useEffect(() => {
    if (!selected || !tmdbKey || !/^(movie|tv)\/\d+$/.test(selected)) return;
    const item = db[selected];
    if (item && (tv(selected) ? Boolean(item.overview) : Boolean(item.runtime)))
      return;
    const ctrl = new AbortController();
    fetchTmdbDetails(selected, ctrl.signal)
      .then((full) => {
        if (full) mergeFilms([full]);
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [selected, tmdbKey, mergeFilms]);

  // Close mobile nav menu when clicking outside
  useEffect(() => {
    if (!menu) return;
    function outside(e: PointerEvent) {
      const target = e.target as Node;
      if (
        !navRef.current?.contains(target) &&
        !menuBtnRef.current?.contains(target)
      )
        setMenu(false);
    }
    window.addEventListener("pointerdown", outside);
    return () => window.removeEventListener("pointerdown", outside);
  }, [menu]);

  useEffect(() => {
    function message(e: MessageEvent) {
      if (
        e.origin !== origin ||
        e.source !== player.current?.contentWindow ||
        e.data?.source !== "bingeapi_player"
      )
        return;
      if (e.data.event === "error") setError(true);
      if (e.data.event === "play") setError(false);
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        close();
        setMenu(false);
        setKeyModal(false);
      }
      if (playing && e.code === "Space" && e.target === document.body) {
        e.preventDefault();
        player.current?.contentWindow?.postMessage(
          { source: "bingeapi_player_command", command: "toggle" },
          origin,
        );
      }
    }
    document.body.style.overflow = selected || keyModal ? "hidden" : "";
    window.addEventListener("message", message);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("message", message);
      window.removeEventListener("keydown", key);
      document.body.style.overflow = "";
    };
  }, [selected, playing, keyModal]);

  function openKeyModal() {
    setMenu(false);
    setKeyDraft(tmdbKey);
    setKeyModal(true);
  }

  function submitKey(e: React.FormEvent) {
    e.preventDefault();
    const clean = keyDraft.trim();
    saveTmdbKey(clean);
    setTmdbKey(getTmdbKey());
    setKeyModal(false);
  }

  function add(id: string) {
    const has = saved.includes(id),
      label = has ? "Remove from My List" : "Add to My List";
    return (
      <button
        title={label}
        aria-label={label}
        className={"round " + (has ? "added" : "")}
        onClick={() =>
          save((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev],
          )
        }
      >
        {has ? <Check /> : <Plus />}
      </button>
    );
  }

  function buttons(f: Film, more = false) {
    return (
      <div className="actions flex items-center gap-3">
        <button className="watch" onClick={() => watch(f.id)}>
          <Play size={20} fill="currentColor" />
          Watch Now
        </button>
        {add(f.id)}
        {more && (
          <button
            className="round"
            aria-label="More information"
            onClick={() => select(f.id)}
          >
            <Info size={22} />
          </button>
        )}
      </div>
    );
  }

  const allIds = useMemo(() => Object.keys(db), [db]);
  const directMatch = search ? parseDirectId(query) : null;
  const localMatches = search
    ? allIds.filter((id) => db[id].title.toLowerCase().includes(search))
    : [];

  const usingLiveBrowse = Boolean(browseCategory && hasKey && browseIds.length);
  const pool = unique(
    search
      ? [
          ...(directMatch ? [directMatch.id] : []),
          ...remoteSearchIds,
          ...localMatches,
        ]
      : page === "My List"
        ? saved
        : usingLiveBrowse
          ? browseIds
          : page === "Anime"
            ? homeGroups.anime
            : page === "Movies"
              ? [...homeGroups.movies, ...allIds.filter((id) => !tv(id))]
              : [...homeGroups.shows, ...allIds.filter(tv)],
  );

  // Use full TMDB genre list when browsing via TMDB API; otherwise options present in pool
  const options =
    browseCategory && hasKey
      ? Object.keys(genres)
          .map(Number)
          .filter((n) => (browseCategory === "Anime" ? n !== 16 : true))
          .sort((a, b) => genres[a].localeCompare(genres[b]))
      : [...new Set(pool.flatMap((id) => db[id].genres))]
          .filter((n) => genres[n])
          .sort((a, b) => genres[a].localeCompare(genres[b]));

  const activeGenre = genre && options.includes(+genre) ? genre : "";
  const results = usingLiveBrowse
    ? pool
    : pool.filter(
        (id) => !activeGenre || db[id].genres.includes(+activeGenre),
      );
  if (!usingLiveBrowse) {
    if (sort === "Rating") results.sort((a, b) => db[b].rating - db[a].rating);
    if (sort === "Newest")
      results.sort((a, b) => db[b].year.localeCompare(db[a].year));
  }

  return (
    <>
      <header className="flex items-center">
        <button className="brand flex items-center" onClick={() => go("Home")}>
          <svg
            viewBox="0 0 48 40"
            width="44"
            fill="none"
            stroke="currentColor"
            strokeWidth="6"
            strokeLinecap="round"
          >
            {[0, 9, 18].map((y) => (
              <path
                key={y}
                transform={`translate(0 ${y})`}
                d="M4 14C14 -2 30 24 44 5"
              />
            ))}
          </svg>
          Waves
        </button>
        <nav ref={navRef} className={menu ? "opened" : ""}>
          {pages.slice(0, 4).map((name) => (
            <button
              className={page === name && !search ? "on" : ""}
              onClick={() => go(name)}
              key={name}
            >
              {name}
            </button>
          ))}
        </nav>
        <div
          className="search flex items-center gap-3 ml-auto"
          onClick={() => searchInput.current?.focus()}
        >
          <Search size={19} />
          <input
            ref={searchInput}
            value={query}
            placeholder="Search any movie, TV show, or TMDB ID..."
            aria-label="Search titles"
            onFocus={() => setMenu(false)}
            onChange={(e) => {
              setQuery(e.target.value);
              setMenu(false);
              setGenre("");
              setSort("Popular");
              window.scrollTo(0, 0);
            }}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={(e) => {
                e.stopPropagation();
                setQuery("");
                setGenre("");
                setSort("Popular");
              }}
            >
              <X size={17} />
            </button>
          )}
        </div>
        <button
          className={
            "list flex items-center gap-2 " +
            (page === "My List" && !search ? "accent" : "")
          }
          aria-label="My List"
          onClick={() => go("My List")}
        >
          <Bookmark size={20} />
          <span>My List</span>
        </button>
        <button
          className={"apikey-btn " + (hasKey ? "accent" : "")}
          aria-label="TMDB API Settings"
          title={
            hasKey
              ? "TMDB API connected (click to manage)"
              : "Connect TMDB API key for all movies & search"
          }
          onClick={openKeyModal}
        >
          <KeyRound size={18} />
        </button>
        <button
          ref={menuBtnRef}
          className="hamburger"
          aria-label="Navigation"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
      </header>
      {home ? (
        <>
          <section className="hero">
            <img
              className="backdrop"
              key={hero.id}
              src={hero.backdrop || hero.poster}
              alt=""
            />
            <div className="shade" />
            <div className="intro">
              {index === 0 ? (
                <h1>
                  <img src="/art/dune.png" alt={hero.title} />
                </h1>
              ) : (
                <h1>{hero.title}</h1>
              )}
              <Meta film={hero} />
              <p>
                {index === 0
                  ? "Paul Atreides unites with Chani and the Fremen while on a warpath of revenge against the conspirators who destroyed his family."
                  : hero.overview}
              </p>
              {buttons(hero, true)}
            </div>
            <div className="slides flex items-center">
              <button
                className="step"
                aria-label="Previous feature"
                onClick={() =>
                  setIndex((index + slides.length - 1) % slides.length)
                }
              >
                <ChevronLeft />
              </button>
              {slides.map((id, i) => (
                <button
                  key={id}
                  aria-label={db[id]?.title || id}
                  aria-pressed={index === i}
                  className={"thumb " + (index === i ? "chosen" : "")}
                  onClick={() => setIndex(i)}
                >
                  <img
                    alt=""
                    src={db[id]?.backdrop || db[id]?.poster || ""}
                  />
                </button>
              ))}
              <button
                className="step"
                aria-label="Next feature"
                onClick={() => setIndex((index + 1) % slides.length)}
              >
                <ChevronRight />
              </button>
            </div>
          </section>
          <main>
            <Shelf
              title="Trending Now"
              filter
              ids={[...homeGroups.trending, ...library.picks]}
              db={db}
              open={select}
            />
            {recent.length > 0 && (
              <Shelf
                title="Recently Watched"
                ids={recent}
                db={db}
                open={select}
              />
            )}
            <Shelf
              title="Fan Favorites"
              ids={library.picks}
              db={db}
              open={select}
            />
            <Shelf
              title="Popular Movies"
              ids={homeGroups.movies}
              db={db}
              open={select}
            />
            <Shelf
              title="Popular TV Shows"
              ids={homeGroups.shows}
              db={db}
              open={select}
            />
            <Shelf
              title="Anime"
              ids={homeGroups.anime}
              db={db}
              open={select}
            />
            <Shelf
              title="Top Rated"
              ids={[...homeGroups.topMovies, ...homeGroups.topShows]}
              db={db}
              open={select}
            />
          </main>
        </>
      ) : (
        <main className="browse">
          <div className="flex items-center flex-wrap gap-3 mb-7">
            <h2 className="mr-auto">
              {search ? `Results for “${query}”` : page}
              {(searchLoading || browseLoading) && (
                <LoaderCircle className="spin accent" size={22} />
              )}
            </h2>
            {(pool.length > 0 || (browseCategory && hasKey)) && (
              <>
                <select
                  aria-label="Genre"
                  value={activeGenre}
                  onChange={(e) => setGenre(e.target.value)}
                >
                  <option value="">All genres</option>
                  {options.map((n) => (
                    <option value={n} key={n}>
                      {genres[n]}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Sort"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >
                  <option>Popular</option>
                  <option>Rating</option>
                  <option>Newest</option>
                </select>
              </>
            )}
          </div>

          {!hasKey && (search || browseCategory) && (
            <div className="api-banner">
              <span>
                <KeyRound size={17} className="accent" />
                {search
                  ? searchSource === "tvmaze"
                    ? "Showing live TV results (TVmaze) + local library. Add a free TMDB API key to search all movies & TV shows."
                    : "Showing local library results. Add a free TMDB API key to search all movies & TV shows (or enter a TMDB/IMDb ID like movie/27205 or tt1375666)."
                  : "Showing the built-in catalog. Add a free TMDB API key to browse all movies, TV shows, and anime with pagination."}
              </span>
              <button onClick={openKeyModal}>Connect TMDB API</button>
            </div>
          )}

          {(searchError || browseError) && (
            <div className="api-banner error">
              <span>
                <CircleAlert size={17} />
                {search ? searchError : browseError}
              </span>
              <button onClick={openKeyModal}>Manage Key</button>
            </div>
          )}

          <div className="gridlist">
            {results.map((id) => (
              <Poster key={id} id={id} db={db} open={select} />
            ))}
          </div>

          {search && hasKey && searchPage < searchTotalPages && (
            <div className="loadmore">
              <button onClick={loadMoreSearch} disabled={searchLoading}>
                {searchLoading ? (
                  <>
                    <LoaderCircle className="spin" size={18} /> Loading...
                  </>
                ) : (
                  `Load More Results (${searchPage}/${searchTotalPages})`
                )}
              </button>
            </div>
          )}

          {usingLiveBrowse && browsePage < browseTotalPages && (
            <div className="loadmore">
              <button onClick={loadMoreBrowse} disabled={browseLoading}>
                {browseLoading ? (
                  <>
                    <LoaderCircle className="spin" size={18} /> Loading...
                  </>
                ) : (
                  `Load More (${browsePage}/${browseTotalPages})`
                )}
              </button>
            </div>
          )}

          {!results.length && !searchLoading && !browseLoading && (
            <div className="empty">
              {page === "My List" && !search
                ? "Your list is empty. Use + to save a title."
                : search && !hasKey
                  ? "No matching titles found locally. Connect a free TMDB API key to search all movies & TV shows, or enter an ID like movie/27205 or tt1375666."
                  : "No matching titles found."}
              {search && !hasKey && (
                <button onClick={openKeyModal}>Connect TMDB API</button>
              )}
              <button onClick={() => go("Home")}>Explore Home</button>
            </div>
          )}
        </main>
      )}
      <footer>
        Waves　·　This product uses the TMDB API but is not endorsed or
        certified by TMDB.
      </footer>
      {current && (
        <div className="overlay" onClick={close}>
          <section
            role="dialog"
            aria-modal="true"
            aria-label={current.title}
            className={playing ? "dialog cinema" : "dialog"}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="round dismiss"
              autoFocus
              aria-label="Close"
              onClick={close}
            >
              <X />
            </button>
            {playing ? (
              <>
                <h3>{current.title}</h3>
                <iframe
                  ref={player}
                  title={current.title}
                  src={`${origin}/embed/${selected}${tv(selected) ? "/1/1" : ""}?servers=80,85,87,81,86,96,95,84,93,88,82,94,91,92`}
                  allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                  allowFullScreen
                />
                {error && (
                  <p className="flex items-center gap-2 p-4">
                    <CircleAlert /> Playback unavailable. Try another server in
                    the player.
                  </p>
                )}
              </>
            ) : (
              <>
                <div
                  className="detailimg"
                  style={{
                    backgroundImage: current.backdrop
                      ? `linear-gradient(transparent 50%,#15171b),url(${current.backdrop}),url(${current.poster})`
                      : current.poster
                        ? `linear-gradient(transparent 50%,#15171b),url(${current.poster})`
                        : "linear-gradient(transparent 50%,#15171b)",
                  }}
                />
                <div className="details">
                  <h2>{current.title}</h2>
                  <Meta film={current} />
                  <p>{current.overview || "No description available."}</p>
                  {buttons(current)}
                </div>
              </>
            )}
          </section>
        </div>
      )}
      {keyModal && (
        <div className="overlay" onClick={() => setKeyModal(false)}>
          <section
            role="dialog"
            aria-modal="true"
            aria-label="TMDB API Settings"
            className="dialog key-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="round dismiss"
              aria-label="Close"
              onClick={() => setKeyModal(false)}
            >
              <X />
            </button>
            <h2>
              <KeyRound className="accent" size={24} />
              TMDB API Key
            </h2>
            <p>
              Paste your free TMDB v3 API key or v4 Read Access Token from{" "}
              <a
                href="https://www.themoviedb.org/settings/api"
                target="_blank"
                rel="noreferrer"
              >
                themoviedb.org/settings/api
              </a>{" "}
              to unlock live search across all movies &amp; TV shows and full
              paginated browsing. Stored only in your browser.
              {hasEnvTmdbKey() &&
                " (A default VITE_TMDB_API_KEY env var is also configured.)"}
            </p>
            <form onSubmit={submitKey}>
              <input
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder="Paste TMDB API key or Read Access Token..."
                autoFocus
              />
              <div className="actions flex items-center gap-3">
                <button type="submit" className="watch">
                  Save &amp; Enable
                </button>
                {tmdbKey && (
                  <button
                    type="button"
                    className="key-clear"
                    onClick={() => {
                      saveTmdbKey("");
                      setKeyDraft("");
                      setTmdbKey(getTmdbKey());
                      setKeyModal(false);
                    }}
                  >
                    Clear Key
                  </button>
                )}
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
