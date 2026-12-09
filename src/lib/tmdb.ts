// All TMDB (The Movie Database) API calls live here so pages and partials share one copy.
// Runs on the server only — the API key never reaches the browser.
// Docs: https://developer.themoviedb.org/reference

export type Movie = {
    id: number;
    title: string;
    year: string;
    poster: string;
    services: string[]; // where to watch, e.g. ["Netflix", "Hulu"]
    streaming: boolean; // true = subscription/free, false = rent/buy only
};

type WatchInfo = { services: string[]; streaming: boolean };

const apiKey = import.meta.env.TMDB_API_KEY;
const BASE = "https://api.themoviedb.org/3";
const IMAGE_BASE = "https://image.tmdb.org/t/p/w342"; // w342 = poster width in px
const REGION = "US";

// Calls a TMDB endpoint, e.g. tmdb("/search/movie", { query: "batman" })
async function tmdb(path: string, params: Record<string, string> = {}) {
    const url = new URL(BASE + path);
    url.searchParams.set("api_key", apiKey);
    for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, value);
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error(`TMDB ${path} failed: ${res.status}`);
    return res.json();
}

// Where to watch a movie in the US (1 request). Data provided by JustWatch.
// Prefers subscription/free services, falls back to rent/buy.
export async function getServices(id: number): Promise<WatchInfo> {
    const data = await tmdb(`/movie/${id}/watch/providers`);
    const region = data.results?.[REGION];
    if (!region) return { services: [], streaming: false };

    // Unique provider names across the given categories
    const namesFor = (types: string[]) => [
        ...new Set<string>(
            types.flatMap((type) =>
                (region[type] ?? []).map((p: any) => p.provider_name.trim()),
            ),
        ),
    ];

    // flatrate = subscription, ads = free with ads
    const streaming = namesFor(["flatrate", "free", "ads"]);
    if (streaming.length) return { services: streaming, streaming: true };

    // Rent/buy only (empty list = not available anywhere)
    return { services: namesFor(["rent", "buy"]), streaming: false };
}

// Turns TMDB's movie results into our Movie shape, adding where to watch.
// 1 request per movie (posters and years already come with the results).
async function toMovies(results: any[]): Promise<Movie[]> {
    return Promise.all(
        results.map(async (m) => ({
            id: m.id,
            title: m.title,
            year: m.release_date?.slice(0, 4) ?? "",
            poster: m.poster_path ? IMAGE_BASE + m.poster_path : "",
            ...(await getServices(m.id)),
        })),
    );
}

// Search movies by title: 1 request + 1 per result (up to 20).
export async function searchMovies(q: string): Promise<Movie[]> {
    const data = await tmdb("/search/movie", {
        query: q,
        include_adult: "false",
        region: REGION,
    });
    return toMovies(data.results ?? []);
}

// Default home page list, popular movies: 1 request + 1 per movie (20).
export async function getDefaultMovies(): Promise<Movie[]> {
    const data = await tmdb("/movie/popular", { region: REGION });
    return toMovies(data.results ?? []);
}
