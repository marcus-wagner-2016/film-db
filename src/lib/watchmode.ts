// All Watchmode API calls live here so pages and partials share one copy.
// Runs on the server only — the API key never reaches the browser.

export type Movie = {
    id: number;
    title: string;
    year: number;
    poster: string;
    name: string; // where to watch, e.g. "Stream: Netflix"
};

const apiKey = import.meta.env.WATCHMODE_API_KEY;
const BASE = "https://api.watchmode.com/v1";

// Max search results to show. Each one costs 1 extra request for its sources.
const MAX_SEARCH_RESULTS = 8;

// Movies on the default home page. Each one costs 2 extra requests.
const DEFAULT_LIST_SIZE = 4;

// Where to watch a movie (1 request).
// Prefers subscription/free services, falls back to rent/buy.
export async function getServices(id: number): Promise<string> {
    const sources = await fetch(
        `${BASE}/title/${id}/sources/?apiKey=${apiKey}&regions=US`,
    ).then((r) => r.json());

    if (!Array.isArray(sources)) return "Not available";

    // Unique service names for the given source types
    const namesFor = (types: string[]) => [
        ...new Set<string>(
            sources
                .filter((s: any) => types.includes(s.type))
                .map((s: any) => s.name),
        ),
    ];

    const streaming = namesFor(["sub", "free"]);
    if (streaming.length) return `Stream: ${streaming.join(", ")}`;

    const rentBuy = namesFor(["rent", "buy"]);
    if (rentBuy.length) return `Rent/buy: ${rentBuy.join(", ")}`;

    return "Not available";
}

// Search movies by title: 1 request + 1 per result.
export async function searchMovies(q: string): Promise<Movie[]> {
    const data = await fetch(
        `${BASE}/autocomplete-search/?apiKey=${apiKey}&search_value=${encodeURIComponent(q)}&search_type=3`,
    ).then((r) => r.json());

    const results = (data.results ?? []).slice(0, MAX_SEARCH_RESULTS);

    return Promise.all(
        results.map(async (r: any) => ({
            id: r.id,
            title: r.name,
            year: r.year,
            poster: r.image_url,
            name: await getServices(r.id),
        })),
    );
}

// Default home page list: 1 request + 2 per movie (details + sources).
export async function getDefaultMovies(): Promise<Movie[]> {
    const data = await fetch(
        `${BASE}/list-titles/?apiKey=${apiKey}&types=movie&limit=${DEFAULT_LIST_SIZE}`,
    ).then((r) => r.json());

    const list = data.titles ?? [];

    return Promise.all(
        list.map(async (m: { id: number; title: string; year: number }) => {
            const [details, services] = await Promise.all([
                fetch(`${BASE}/title/${m.id}/details/?apiKey=${apiKey}`).then(
                    (r) => r.json(),
                ),
                getServices(m.id),
            ]);

            return {
                id: m.id,
                title: m.title,
                year: m.year,
                poster: details.poster,
                name: services,
            };
        }),
    );
}
