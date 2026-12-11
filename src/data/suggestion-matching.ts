import type { SearchSuggestion, SuggestionKind } from "./search-suggestions.ts";

// Matches typed text against names. The build and the browser both use it, so it imports
// nothing from Node.

/**
 * A suggestion with its name prepared for matching.
 */
export type PreparedSuggestion = {
    /**
     * The suggestion.
     */
    suggestion: SearchSuggestion;

    /**
     * Its name folded for matching: lowercase, without accents.
     */
    foldedName: string;
};

/**
 * A suggestion that matches, with how well.
 */
type ScoredSuggestion = {
    /**
     * The suggestion.
     */
    suggestion: SearchSuggestion;

    /**
     * How well it matches: higher is better.
     */
    score: number;
};

// Match scores, best first: the whole name, its start, the start of a later word (a species
// epithet), anywhere in it.
const exactScore = 4;
const startScore = 3;
const wordStartScore = 2;
const containsScore = 1;

// At equal scores, records come before synonyms and original names, and genera first.
const kindOrder: Array<SuggestionKind> = ["genus", "clade", "species", "unit", "genus-synonym", "species-synonym", "original-name", "clade-synonym", "reference"];

/**
 * Fold text for matching: lowercase, without accents, and with punctuation other than hyphens
 * and apostrophes turned into spaces, so "pérez" matches "Perez" and "osborn 1905" matches
 * "Osborn (1905)".
 *
 * @param text - The text.
 * @returns The folded text.
 */
export function foldText(text: string): string
{
    // Typographic apostrophes match straight ones, whichever the text or the query uses.
    return text.replace(/[‘’]/gu, "'").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}'\- ]+/gu, " ").replace(/\s+/g, " ").trim();
}

/**
 * Report whether every word of a query starts a word of a name, in any order: "rex osborn"
 * matches "osborn 1905 tyrannosaurus rex".
 *
 * @param foldedName - The name, folded.
 * @param words - The query's words, folded.
 * @returns True if each word starts a word of the name.
 */
function startsEveryWord(foldedName: string, words: Array<string>): boolean
{
    for (const word of words)
    {
        if (!foldedName.startsWith(word) && !foldedName.includes(" " + word))
        {
            return false;
        }
    }

    return true;
}

/**
 * Prepare suggestions for matching, folding each name once.
 *
 * @param suggestions - The suggestions.
 * @returns The prepared suggestions, in the same order.
 */
export function prepareSuggestions(suggestions: Array<SearchSuggestion>): Array<PreparedSuggestion>
{
    const prepared = new Array<PreparedSuggestion>();

    for (const suggestion of suggestions)
    {
        prepared.push({ suggestion, foldedName: foldText(suggestion.keywords ? suggestion.name + " " + suggestion.keywords : suggestion.name) });
    }

    return prepared;
}

/**
 * Score how well a folded name matches a folded query.
 *
 * @param foldedName - The name, folded.
 * @param foldedQuery - The query, folded.
 * @returns The score, or 0 for no match.
 */
export function scoreName(foldedName: string, foldedQuery: string): number
{
    if (foldedName === foldedQuery)
    {
        return exactScore;
    }
    else if (foldedName.startsWith(foldedQuery))
    {
        return startScore;
    }
    else if (foldedName.includes(" " + foldedQuery))
    {
        return wordStartScore;
    }
    else if (foldedName.includes(foldedQuery) || (foldedQuery.includes(" ") && startsEveryWord(foldedName, foldedQuery.split(" "))))
    {
        return containsScore;
    }

    return 0;
}

/**
 * Order two matches: by score, then by kind (records before synonyms, genera first), then
 * shorter names first, then alphabetically.
 *
 * @param first - One match.
 * @param second - The other.
 * @returns A negative number when the first comes first.
 */
function compareMatches(first: ScoredSuggestion, second: ScoredSuggestion): number
{
    return second.score - first.score
        || kindOrder.indexOf(first.suggestion.kind) - kindOrder.indexOf(second.suggestion.kind)
        || first.suggestion.name.length - second.suggestion.name.length
        || first.suggestion.name.localeCompare(second.suggestion.name, "en");
}

/**
 * Find the best suggestions for what the reader has typed.
 *
 * @param query - What the reader typed.
 * @param suggestions - Every suggestion, prepared.
 * @param limit - How many to return.
 * @returns The best matches, best first; none for a query shorter than two characters.
 */
export function findSuggestions(query: string, suggestions: Array<PreparedSuggestion>, limit: number): Array<SearchSuggestion>
{
    const foldedQuery = foldText(query);

    if (foldedQuery.length < 2)
    {
        return [];
    }

    const matches = new Array<ScoredSuggestion>();

    for (const prepared of suggestions)
    {
        const score = scoreName(prepared.foldedName, foldedQuery);

        if (score > 0)
        {
            matches.push({ suggestion: prepared.suggestion, score });
        }
    }

    matches.sort(compareMatches);

    const best = new Array<SearchSuggestion>();

    for (const match of matches.slice(0, limit))
    {
        best.push(match.suggestion);
    }

    return best;
}

/**
 * Find the pages whose record has exactly the name the reader typed, case and accents ignored:
 * the record's own name, a synonym, or the name a species was first published under. A species
 * gives its genus's page, and a member or bed its unit's page.
 *
 * @param query - What the reader typed.
 * @param suggestions - Every suggestion, prepared.
 * @returns The pages' paths below the site's base, each once, records before synonyms.
 */
export function findNamedPagePaths(query: string, suggestions: Array<PreparedSuggestion>): Array<string>
{
    const foldedQuery = foldText(query);
    const matches = new Array<ScoredSuggestion>();

    for (const prepared of suggestions)
    {
        // A name with keywords is folded together with them, so its own name is folded again.
        if (foldedQuery !== "" && prepared.foldedName.startsWith(foldedQuery) && foldText(prepared.suggestion.name) === foldedQuery)
        {
            matches.push({ suggestion: prepared.suggestion, score: exactScore });
        }
    }

    matches.sort(compareMatches);

    const paths = new Array<string>();

    for (const match of matches)
    {
        const pagePath = match.suggestion.path.split("#")[0];

        if (!paths.includes(pagePath))
        {
            paths.push(pagePath);
        }
    }

    return paths;
}
