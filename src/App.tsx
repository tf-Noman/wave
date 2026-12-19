import { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Flame,
  Info,
  Menu,
  Play,
  Plus,
  Search,
  Star,
  X,
} from "lucide-react";
import library from "./catalog.json";

type Film = {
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
const db: Record<string, Film> = library.entries;
const genres: Record<number, string> = {
  14: "Fantasy",
  27: "Horror",
  37: "Western",
  99: "Documentary",
  10402: "Music",
  10749: "Romance",
  10762: "Kids",
  10763: "News",
  10764: "Reality",
  10766: "Soap",
  10767: "Talk",
  10768: "War & Politics",
  ...library.genres,
  878: "Sci-Fi",
};
const [trending, movies, shows, anime, topMovies, topShows] = library.groups;
const slides = library.features.filter((id) => db[id]),
  pages = ["Home", "Movies", "TV Shows", "Anime", "My List"];
const all = Object.keys(db),
  tv = (id: string) => id.startsWith("tv/");
const unique = (ids: string[]) => [...new Set(ids)].filter((id) => db[id]);
const origin = "https://bingeapi.st";
function Meta({ film: f }: { film: Film }) {
  return (
    <div className="meta flex items-center flex-wrap">
      <span className="flex items-center gap-1.5">
        <Star size={16} fill="#ffce48" stroke="#ffce48" />
        {f.rating.toFixed(1)}
      </span>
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
function Poster({ id, open }: { id: string; open: (id: string) => void }) {
  const f = db[id];
  return (
    <button className="poster text-left min-w-0" onClick={() => open(id)}>
      <div className="cover">
        <img src={f.poster} loading="lazy" alt="" />
        <span>
          <Star size={12} fill="#ffce48" stroke="#ffce48" />
          {f.rating.toFixed(1)}
        </span>
        <i>
          <Play fill="currentColor" />
        </i>
      </div>
      <strong className="truncate block">{f.title}</strong>
      <small>
        {f.year}　·　{tv(id) ? "TV Show" : "Movie"}
      </small>
    </button>
  );
}
function Shelf({
  title,
  ids,
  open,
  filter = false,
}: {
  title: string;
  ids: string[];
  open: (id: string) => void;
  filter?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null),
    [type, setType] = useState(0);
  const list = unique(ids).filter((id) => !type || tv(id) === (type === 2));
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
                  ref.current!.scrollLeft = 0;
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
          <Poster key={id} id={id} open={open} />
        ))}
      </div>
    </section>
  );
}
function stored(key: string): string[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(data)
      ? data.filter((id): id is string => typeof id === "string" && Boolean(db[id]))
      : [];
  } catch {
    return [];
  }
}
export default function App() {
  const [page, setPage] = useState("Home"),
    [query, setQuery] = useState(""),
    [index, setIndex] = useState(0),
    [selected, select] = useState(""),
    [playing, play] = useState(false),
    [menu, setMenu] = useState(false),
    [saved, save] = useState(() => stored("waves-list")),
    [recent, remember] = useState(() => stored("waves-recent")),
    [error, setError] = useState(false),
    [sort, setSort] = useState("Popular"),
    [genre, setGenre] = useState("");
  const player = useRef<HTMLIFrameElement>(null),
    searchInput = useRef<HTMLInputElement>(null),
    navRef = useRef<HTMLElement>(null),
    menuBtnRef = useRef<HTMLButtonElement>(null),
    hero = db[slides[index]],
    current = db[selected];
  const search = query.trim().toLowerCase(),
    home = page === "Home" && !search;
  function go(name: string) {
    setPage(name);
    setQuery("");
    setMenu(false);
    setSort("Popular");
    setGenre("");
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
    remember((prev) => unique([id, ...prev]).slice(0, 18));
  }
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
    try {
      localStorage.setItem("waves-list", JSON.stringify(saved));
      localStorage.setItem("waves-recent", JSON.stringify(recent));
    } catch {}
  }, [saved, recent]);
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
      }
      if (playing && e.code === "Space" && e.target === document.body) {
        e.preventDefault();
        player.current?.contentWindow?.postMessage(
          { source: "bingeapi_player_command", command: "toggle" },
          origin,
        );
      }
    }
    document.body.style.overflow = selected ? "hidden" : "";
    window.addEventListener("message", message);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("message", message);
      window.removeEventListener("keydown", key);
      document.body.style.overflow = "";
    };
  }, [selected, playing]);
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
  const pool = unique(
    search
      ? all.filter((id) => db[id].title.toLowerCase().includes(search))
      : page === "My List"
        ? saved
        : page === "Anime"
          ? anime
          : page === "Movies"
            ? [...movies, ...all.filter((id) => !tv(id))]
            : [...shows, ...all.filter(tv)],
  );
  const options = [...new Set(pool.flatMap((id) => db[id].genres))]
    .filter((n) => genres[n])
    .sort((a, b) => genres[a].localeCompare(genres[b]));
  const activeGenre = genre && options.includes(+genre) ? genre : "";
  const results = pool.filter(
    (id) => !activeGenre || db[id].genres.includes(+activeGenre),
  );
  if (sort === "Rating") results.sort((a, b) => db[b].rating - db[a].rating);
  if (sort === "Newest")
    results.sort((a, b) => db[b].year.localeCompare(db[a].year));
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
            placeholder="Search movies, TV shows..."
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
                  aria-label={db[id].title}
                  aria-pressed={index === i}
                  className={"thumb " + (index === i ? "chosen" : "")}
                  onClick={() => setIndex(i)}
                >
                  <img alt="" src={db[id].backdrop || db[id].poster} />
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
              ids={[...trending, ...library.picks]}
              open={select}
            />
            {recent.length > 0 && (
              <Shelf title="Recently Watched" ids={recent} open={select} />
            )}
            <Shelf title="Fan Favorites" ids={library.picks} open={select} />
            <Shelf title="Popular Movies" ids={movies} open={select} />
            <Shelf title="Popular TV Shows" ids={shows} open={select} />
            <Shelf title="Anime" ids={anime} open={select} />
            <Shelf
              title="Top Rated"
              ids={[...topMovies, ...topShows]}
              open={select}
            />
          </main>
        </>
      ) : (
        <main className="browse">
          <div className="flex items-center flex-wrap gap-3 mb-7">
            <h2 className="mr-auto">
              {search ? `Results for “${query}”` : page}
            </h2>
            {pool.length > 0 && (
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
          <div className="gridlist">
            {results.map((id) => (
              <Poster key={id} id={id} open={select} />
            ))}
          </div>
          {!results.length && (
            <div className="empty">
              {page === "My List" && !search
                ? "Your list is empty. Use + to save a title."
                : "No matching titles in this library."}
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
                      : `linear-gradient(transparent 50%,#15171b),url(${current.poster})`,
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
    </>
  );
}
