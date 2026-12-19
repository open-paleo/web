import type { Appearance, Genus, Location, Period, Reference, SizeRange } from "./dataset.ts";

/**
 * A reference broken into the parts a citation displays, each already formatted.
 */
export type CitationParts = {
    /**
     * Authors as the reference store gives them: "Osborn, H. F." or several joined by "; ".
     */
    authors: string;

    /**
     * Year of publication, or "n.d." when the store has none.
     */
    year: string;

    /**
     * Title of the work, ending without a period.
     */
    title: string;

    /**
     * What follows the title: a period, or nothing when the title ends in a question mark or
     * an exclamation mark.
     */
    titleEnd: string;

    /**
     * Journal, book or series the work appeared in. Empty when there is none.
     */
    container: string;

    /**
     * Series of a chapter's book or of a journal ("Museum of Northern Arizona Bulletin",
     * "Supplement 57"). Empty when there is none, and for a book in a series, whose series is its
     * container.
     */
    series: string;

    /**
     * The rest of the citation after the title, each sentence with its leading space and its
     * period: " *Journal*, new series, 111: 1-173.", " In *Book*, pp. 371-378. *Series* 60.", then
     * the publisher or a thesis's degree and school. Empty when the reference records none of
     * them.
     */
    source: Array<CitationText>;

    /**
     * Digital object identifier, without a resolver prefix. Empty when there is none.
     */
    doi: string;

    /**
     * Web address of the work when it has no DOI. Empty when there is none.
     */
    url: string;
};

/**
 * A run of citation text, set in italics (the title of a journal, book or series) or in roman.
 */
export type CitationText = {
    /**
     * The text, with any spaces and punctuation around it.
     */
    text: string;

    /**
     * Whether the text is set in italics.
     */
    italic: boolean;
};

/**
 * Formats integers with thousands separators: 9500 becomes "9,500".
 */
const integerFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/**
 * Formats decimals with up to two places, dropping trailing zeros: 3.750 becomes "3.75".
 */
const decimalFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/**
 * Country names for ISO 3166-1 codes, from the runtime's locale data.
 */
const countryNames = new Intl.DisplayNames("en", { type: "region" });

/**
 * Get the surnames from an author list in the reference store's format.
 *
 * Each author is "Surname, Initials", separated by "; ". An author without a comma (a
 * mononym such as Qinggele, or a body such as the International Commission on Zoological
 * Nomenclature) is kept whole.
 *
 * @param authors - The author list.
 * @returns The surnames, in order.
 */
export function getSurnames(authors: string): Array<string>
{
    const surnames = new Array<string>();

    for (const author of authors.split(";"))
    {
        const trimmed = author.trim();

        if (trimmed !== "")
        {
            const commaIndex = trimmed.indexOf(",");

            surnames.push(commaIndex === -1 ? trimmed : trimmed.slice(0, commaIndex));
        }
    }

    return surnames;
}

/**
 * Format an author list as zoological nomenclature cites it: one surname, two joined with
 * "&", or the first followed by "et al." for three or more.
 *
 * @param authors - The author list in the reference store's format.
 * @returns The short form, such as "Fiorillo & Tykoski".
 */
export function formatAuthorNames(authors: string): string
{
    const surnames = getSurnames(formatQuotes(authors));

    if (surnames.length >= 3)
    {
        return surnames[0] + " et al.";
    }
    else if (surnames.length === 2)
    {
        return surnames[0] + " & " + surnames[1];
    }

    return surnames[0] ?? "";
}

/**
 * Format the authority of a name: "Osborn, 1905", or "(Maleev, 1955)" when the species was
 * first named in another genus.
 *
 * @param authors - The author list in the reference store's format.
 * @param year - Year the name was published.
 * @param inParentheses - True when the species was named in another genus.
 * @returns The authority, or an empty string when the authors are unknown.
 */
export function formatAuthority(authors: string | undefined, year: number | undefined, inParentheses: boolean): string
{
    if (!authors)
    {
        return "";
    }

    const authority = year === undefined ? formatAuthorNames(authors) : formatAuthorNames(authors) + ", " + year;

    return inParentheses ? "(" + authority + ")" : authority;
}

/**
 * Format a short in-text citation: "Brochu (2003)".
 *
 * @param reference - The reference.
 * @returns The citation.
 */
export function formatShortCitation(reference: Reference): string
{
    const names = formatAuthorNames(reference.authors ?? reference.id);

    return reference.year === undefined ? names : names + " (" + reference.year + ")";
}

/**
 * Format the other forms in which published works cite a reference, each as a short citation
 * like formatShortCitation()'s: "Kocsis et al. (2014)" for a work keyed 2013. A form's author
 * stands alone, as such citations give it ("Ratkevitch (1998)", "Miolano (1983)" for Casamiquela
 * and Miolano); a form's title follows in quotes.
 *
 * @param reference - The reference.
 * @returns One citation per form, in the dataset's order; none when it has no other forms.
 */
export function formatCitedForms(reference: Reference): Array<string>
{
    const citations = new Array<string>();

    for (const form of reference.also_cited_as ?? [])
    {
        const names = form.author ?? formatAuthorNames(reference.authors ?? reference.id);
        const year = form.year ?? reference.year;
        const citation = year === undefined ? names : names + " (" + year + ")";

        citations.push(form.title ? citation + ", “" + form.title + "”" : citation);
    }

    return citations;
}

/**
 * Format a decimal for display: up to two decimal places, trailing zeros dropped, thousands
 * separated.
 *
 * @param value - The number.
 * @returns The formatted number.
 */
export function formatDecimal(value: number): string
{
    return decimalFormat.format(value);
}

/**
 * Format a size range with its unit: "11.9–13 m", or "3.75 m" when both ends are equal.
 *
 * @param range - The minimum and maximum.
 * @param unit - The unit symbol, such as "m" or "kg".
 * @returns The formatted range.
 */
export function formatSizeRange(range: SizeRange, unit: string): string
{
    const minimum = unit === "kg" ? integerFormat.format(range.min) : formatDecimal(range.min);
    const maximum = unit === "kg" ? integerFormat.format(range.max) : formatDecimal(range.max);

    return range.min === range.max ? minimum + " " + unit : minimum + "–" + maximum + " " + unit;
}

/**
 * Format an age range in millions of years, to one decimal place: "72.2–66.0 million years
 * ago".
 *
 * @param fromMa - Older bound, in millions of years ago.
 * @param toMa - Younger bound, in millions of years ago.
 * @returns The formatted range.
 */
export function formatAgeRange(fromMa: number, toMa: number): string
{
    if (fromMa === toMa)
    {
        return fromMa.toFixed(1) + " million years ago";
    }

    return fromMa.toFixed(1) + "–" + toMa.toFixed(1) + " million years ago";
}

/**
 * Get the English name of a country from its ISO 3166-1 alpha-2 code.
 *
 * @param code - The country code, such as "US".
 * @returns The name, such as "United States", or the code itself if it is not known.
 */
export function formatCountry(code: string): string
{
    return countryNames.of(code) ?? code;
}

// Last words of unit names that already say what the unit is, so a formation, member or bed
// named with one takes no rank word: "Navajo Sandstone", not "Navajo Sandstone Formation".
const lithologyWords = new Set(["Bed", "Beds", "Chalk", "Clay", "Conglomerate", "Greensand", "Grit", "Limestone", "Marl", "Measures", "Mudstone", "Oolite", "Sands", "Sandstone", "Shale", "Siltstone"]);

// Last words that keep even a group from taking its rank word: "Hastings Beds".
const unitTypeWords = new Set(["Bed", "Beds", "Measures"]);

/**
 * Format a rock unit's name with its rank: "Hell Creek Formation", "Lower Greensand Group". A
 * formation, member or bed whose name ends in a rock type takes no rank word ("Navajo
 * Sandstone"), nor does an informal or unranked unit.
 *
 * @param name - The unit's name, as the dataset gives it.
 * @param rank - Its rank, if known.
 * @param isInformal - Whether the unit is an informal one.
 * @returns The name to display.
 */
export function formatUnitName(name: string, rank: string | undefined, isInformal: boolean): string
{
    const words = name.split(" ");
    const lastWord = words[words.length - 1];
    const isGrouping = rank === "group" || rank === "subgroup" || rank === "supergroup";

    if (!rank || isInformal || (words.length > 1 && (isGrouping ? unitTypeWords : lithologyWords).has(lastWord)))
    {
        return formatQuotes(name);
    }

    return formatQuotes(name + " " + capitalizeFirstLetter(rank));
}

/**
 * Format the lithostratigraphic units of a location from finest to broadest: "Valle de la Luna
 * Member, Ischigualasto Formation". An informal division is placed before the unit it
 * qualifies: "upper Hell Creek Formation".
 *
 * @param location - The location.
 * @returns The units, or an empty string when none are recorded.
 */
export function formatStratigraphicUnits(location: Location): string
{
    const texts = new Array<string>();

    for (const label of createUnitLabels(location))
    {
        texts.push(label.text);
    }

    return texts.join(", ");
}

/**
 * One rock unit of a location, as displayed.
 */
export type UnitLabel = {
    /**
     * The unit's name, as the dataset gives it, for finding its page.
     */
    name: string;

    /**
     * The text to display: "upper Hell Creek Formation".
     */
    text: string;
};

/**
 * Create the labels of a location's rock units, from finest to broadest, each with any informal
 * division it qualifies: "upper Hell Creek Formation".
 *
 * @param location - The location.
 * @returns The labels; none when no units are recorded.
 */
export function createUnitLabels(location: Location): Array<UnitLabel>
{
    const labels = new Array<UnitLabel>();
    const ranks: Array<"bed" | "member" | "formation" | "group"> = ["bed", "member", "formation", "group"];

    for (const rank of ranks)
    {
        const name = location[rank];

        if (name)
        {
            const text = formatUnitName(name, rank, false);

            labels.push({ name, text: location.part && location.part_of === rank ? location.part + " " + text : text });
        }
    }

    return labels;
}

/**
 * Format where a type specimen was found, from the broadest place to the country: "Montana,
 * United States".
 *
 * @param location - The location.
 * @returns The region and country.
 */
export function formatPlace(location: Location): string
{
    const parts = new Array<string>();

    if (location.region)
    {
        parts.push(location.region);
    }

    if (location.country)
    {
        parts.push(formatCountry(location.country));
    }

    return formatQuotes(parts.join(", "));
}

/**
 * Turn a controlled-vocabulary value into words: "most-complete" becomes "most complete".
 *
 * @param value - The vocabulary value.
 * @returns The value with hyphens replaced by spaces.
 */
export function formatVocabularyValue(value: string): string
{
    return value.replace(/-/g, " ");
}

/**
 * Capitalize the first letter of a phrase: "nomen dubium" becomes "Nomen dubium".
 *
 * @param text - The phrase.
 * @returns The phrase with its first letter in uppercase.
 */
export function capitalizeFirstLetter(text: string): string
{
    return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Remove a trailing period from a title so the citation can supply its own.
 *
 * @param title - The title.
 * @returns The title without a final period.
 */
function trimFinalPeriod(title: string): string
{
    return title.endsWith(".") ? title.slice(0, -1) : title;
}

/**
 * Get the period that closes a sentence of a citation, unless the sentence already ends in
 * one, or in a question mark or an exclamation mark ("Australia's oldest dinosaur?", "20 pp.", or a
 * publisher's "and Co.").
 *
 * @param text - The sentence, or its last run of text.
 * @returns A period, or an empty string.
 */
export function getSentenceEnd(text: string): string
{
    return /[.?!]$/.test(text) ? "" : ".";
}

/**
 * Format the volume and issue of a work: "21(14)", "60", or "(3)" for an issue alone.
 *
 * @param reference - The reference.
 * @returns The numbering, or an empty string.
 */
function formatNumbering(reference: Reference): string
{
    const volume = reference.volume ?? "";

    return reference.issue ? volume + "(" + reference.issue + ")" : volume;
}

/**
 * Join a work's numbering to its pages: a colon before a page range ("552: 1-101"), a comma
 * before a page count ("93, 200 pp").
 *
 * @param numbering - The volume and issue, or a journal's series and volume.
 * @param pages - The pages or article number.
 * @returns The joined text, or whichever of the two is not empty.
 */
function joinPages(numbering: string, pages: string): string
{
    if (numbering === "" || pages === "")
    {
        return numbering + pages;
    }

    const separator = /\bpp\.?$/.test(pages) ? ", " : ": ";

    return numbering + separator + pages;
}

/**
 * Format the pages of a chapter for the sentence that names its book: "pp. 371-378", "p. 670",
 * or a page count ("81 pp") as it is.
 *
 * @param pages - The pages.
 * @returns The pages with their label.
 */
function formatChapterPages(pages: string): string
{
    if (/\bpp\.?$/.test(pages))
    {
        return pages;
    }

    return (/[-–,]/.test(pages) ? "pp. " : "p. ") + pages;
}

/**
 * Add one sentence to the text of a citation: a leading space, its runs of text and the period
 * that closes it.
 *
 * @param source - The citation's text so far, added to in place.
 * @param sentence - The sentence's runs of text, in order; none of them empty.
 */
function appendSentence(source: Array<CitationText>, sentence: Array<CitationText>): void
{
    if (sentence.length === 0)
    {
        return;
    }

    source.push({ text: " ", italic: false });

    for (const run of sentence)
    {
        source.push(run);
    }

    source.push({ text: getSentenceEnd(sentence[sentence.length - 1].text), italic: false });
}

/**
 * Create the sentence that says where a journal article appeared: "*Journal* 21(14): 259-265",
 * or with the journal's series, "*Journal*, new series, 111: 1-173" and
 * "*Journal*, Supplement 57: 191-200".
 *
 * @param journal - The journal.
 * @param reference - The reference.
 * @returns The sentence's runs of text.
 */
function createJournalSentence(journal: string, reference: Reference): Array<CitationText>
{
    const sentence: Array<CitationText> = [{ text: formatQuotes(journal), italic: true }];
    let numbering = formatNumbering(reference);

    if (reference.series)
    {
        numbering = numbering === "" ? reference.series : reference.series + ", " + numbering;
    }

    const location = joinPages(numbering, reference.pages ?? reference.article_number ?? "");

    if (location !== "")
    {
        sentence.push({ text: (reference.series ? ", " : " ") + formatQuotes(location), italic: false });
    }

    return sentence;
}

/**
 * Create the sentences that say where a chapter appeared: "In *Book*, pp. 371-378", then, for
 * a book in a series, the series and its number: "*Museum of Northern Arizona Bulletin* 60".
 * Without a series, a volume is the book's own: "In *Book* 14, pp. 1-87".
 *
 * @param book - The book.
 * @param reference - The reference.
 * @returns The sentences' runs of text, in order.
 */
function createChapterSentences(book: string, reference: Reference): Array<Array<CitationText>>
{
    const bookSentence: Array<CitationText> = [
        { text: "In ", italic: false },
        { text: formatQuotes(book), italic: true },
    ];
    const numbering = formatNumbering(reference);
    let after = "";

    if (!reference.series && numbering !== "")
    {
        after += " " + numbering;
    }

    if (reference.pages)
    {
        after += ", " + formatChapterPages(reference.pages);
    }

    if (after !== "")
    {
        bookSentence.push({ text: formatQuotes(after), italic: false });
    }

    const sentences = [bookSentence];

    if (reference.series)
    {
        const seriesSentence: Array<CitationText> = [{ text: formatQuotes(reference.series), italic: true }];

        if (numbering !== "")
        {
            seriesSentence.push({ text: " " + numbering, italic: false });
        }

        sentences.push(seriesSentence);
    }

    return sentences;
}

/**
 * Create the sentence that says where any other work appeared: a book in a series and its
 * number, "*U.S. Geological Survey Professional Paper* 552: 1-101" or
 * "*Geological Survey of Canada Memoir* 93, 200 pp"; or the volume and pages alone.
 *
 * @param reference - The reference.
 * @returns The sentence's runs of text; none when the reference records neither.
 */
function createSeriesSentence(reference: Reference): Array<CitationText>
{
    const sentence = new Array<CitationText>();
    const location = joinPages(formatNumbering(reference), reference.pages ?? reference.article_number ?? "");

    if (reference.series)
    {
        sentence.push({ text: formatQuotes(reference.series), italic: true });

        if (location !== "")
        {
            sentence.push({ text: " " + formatQuotes(location), italic: false });
        }
    }
    else if (location !== "")
    {
        sentence.push({ text: formatQuotes(location), italic: false });
    }

    return sentence;
}

/**
 * Break a reference into the parts a full citation displays.
 *
 * @param reference - The reference.
 * @returns The formatted parts.
 */
export function createCitationParts(reference: Reference): CitationParts
{
    const title = formatQuotes(trimFinalPeriod(reference.title ?? ""));
    const source = new Array<CitationText>();

    // Where the work appeared: a journal, a chapter's book and its series, or a book's series.
    if (reference.journal)
    {
        appendSentence(source, createJournalSentence(reference.journal, reference));
    }
    else if (reference.book)
    {
        for (const sentence of createChapterSentences(reference.book, reference))
        {
            appendSentence(source, sentence);
        }
    }
    else
    {
        appendSentence(source, createSeriesSentence(reference));
    }

    // A thesis names its degree and school in place of a publisher.
    let publisher = reference.publisher ?? "";

    if (reference.thesis)
    {
        const degree = formatThesisKind(reference.thesis);

        publisher = reference.school ? degree + ", " + reference.school : degree;
    }

    if (publisher !== "")
    {
        appendSentence(source, [{ text: formatQuotes(publisher), italic: false }]);
    }

    return {
        authors: formatQuotes(reference.authors ?? ""),
        year: reference.year === undefined ? "n.d." : String(reference.year),
        title,
        titleEnd: getSentenceEnd(title),
        container: formatQuotes(reference.journal ?? reference.book ?? reference.series ?? ""),
        series: reference.journal || reference.book ? formatQuotes(reference.series ?? "") : "",
        source,
        doi: reference.doi ?? "",
        url: reference.doi ? "" : reference.url ?? "",
    };
}

/**
 * Get the web address of a record in an outside database.
 *
 * @param source - The database, as the dataset names it.
 * @param id - The record's identifier there.
 * @returns The address, or undefined for an unknown source.
 */
export function getIdentifierUrl(source: string, id: string): string | undefined
{
    if (source === "pbdb")
    {
        return "https://paleobiodb.org/classic/checkTaxonInfo?taxon_no=" + encodeURIComponent(id);
    }
    else if (source === "wikidata")
    {
        return "https://www.wikidata.org/wiki/" + encodeURIComponent(id);
    }
    else if (source === "gbif")
    {
        return "https://www.gbif.org/species/" + encodeURIComponent(id);
    }
    else if (source === "eol")
    {
        return "https://eol.org/pages/" + encodeURIComponent(id);
    }
    else if (source === "zoobank")
    {
        return "https://zoobank.org/NomenclaturalActs/" + encodeURIComponent(id);
    }

    return undefined;
}

/**
 * Get the display name of an outside database.
 *
 * @param source - The database, as the dataset names it.
 * @returns Its name, spelled out for a reader who doesn't know the abbreviation: "Paleobiology
 * Database", "ZooBank".
 */
export function getIdentifierSourceName(source: string): string
{
    if (source === "pbdb")
    {
        return "Paleobiology Database";
    }
    else if (source === "wikidata")
    {
        return "Wikidata";
    }
    else if (source === "gbif")
    {
        return "Global Biodiversity Information Facility";
    }
    else if (source === "eol")
    {
        return "Encyclopedia of Life";
    }
    else if (source === "zoobank")
    {
        return "ZooBank";
    }

    return source;
}

/**
 * Join a list of time units as a span: ["Campanian", "Maastrichtian"] becomes
 * "Campanian–Maastrichtian".
 *
 * @param names - Stage or period names, oldest first.
 * @returns The span.
 */
function joinTimeUnits(names: Array<string>): string
{
    if (names.length <= 1)
    {
        return names[0] ?? "";
    }

    return names[0] + "–" + names[names.length - 1];
}

/**
 * Format a species' geologic age: "Maastrichtian, Late Cretaceous".
 *
 * @param period - The species' period block.
 * @returns The stages and periods, or an empty string when neither is recorded.
 */
export function formatGeologicAge(period: Period): string
{
    const stages = joinTimeUnits(period.stage ?? []);
    const periods = joinTimeUnits(period.name ?? []);

    if (stages && periods)
    {
        return stages + ", " + periods;
    }

    return stages !== "" ? stages : periods;
}

/**
 * Whose age a note about the age's resolution is written for: a species, in its own box, or a
 * genus, whose age is its type species'.
 */
export type AgeNoteSubject = "species" | "genus";

/**
 * Explain how a species' stage relates to the rock unit its type specimen was found in, when that
 * needs saying.
 *
 * @param resolution - The period block's resolution value.
 * @param subject - Whether the note follows the species' own age, or a genus's age taken from its
 *     type species, which the note then names.
 * @returns A short note, or an empty string when the age needs no qualification.
 */
export function describeAgeResolution(resolution: string | undefined, subject: AgeNoteSubject): string
{
    const species = subject === "genus" ? "the type species" : "this species";
    const specimen = subject === "genus" ? "the type specimen of the type species" : "the type specimen";

    if (resolution === "unit")
    {
        return "This is the age of the rock unit as a whole; no closer age has been published for " + species + ".";
    }
    else if (resolution === "reworked")
    {
        return capitalizeFirstLetter(specimen) + " was reworked from older rocks, so this is the age of those rocks.";
    }
    else if (resolution === "horizon")
    {
        return "It isn’t known which bed " + specimen + " came from, so this age covers every bed it may have come from.";
    }

    return "";
}

/**
 * Name the kind of type specimen: "Holotype", or "Syntypes" for a series.
 *
 * @param specimenType - The specimen type, if recorded.
 * @param specimenCount - How many catalog numbers the type has.
 * @returns The label.
 */
export function formatSpecimenType(specimenType: string | undefined, specimenCount: number): string
{
    if (!specimenType || specimenType === "unknown")
    {
        return "Type specimen";
    }

    const label = capitalizeFirstLetter(specimenType);

    return specimenType === "syntype" && specimenCount > 1 ? label + "s" : label;
}

/**
 * Join the non-empty parts of a phrase with commas: ["", "Montana", "United States"] becomes
 * "Montana, United States".
 *
 * @param parts - The parts, some possibly empty.
 * @returns The joined phrase.
 */
export function joinNonEmpty(parts: Array<string>): string
{
    let joined = "";

    for (const part of parts)
    {
        if (part !== "")
        {
            joined = joined === "" ? part : joined + ", " + part;
        }
    }

    return joined;
}

/**
 * Join the items of a list as a sentence does, with "and" before the last and no comma before it:
 * ["Triassic", "Jurassic", "Cretaceous"] becomes "Triassic, Jurassic and Cretaceous".
 *
 * @param items - The items.
 * @returns The list, or an empty string for none.
 */
export function joinWithAnd(items: Array<string>): string
{
    if (items.length <= 1)
    {
        return items[0] ?? "";
    }

    return items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
}

/**
 * Join the items of a list as a sentence offering a choice does, with "or" before the last:
 * ["T'an (1923)", "Tan (1923)"] becomes "T'an (1923) or Tan (1923)".
 *
 * @param items - The items.
 * @returns The list, or an empty string for none.
 */
export function joinWithOr(items: Array<string>): string
{
    if (items.length <= 1)
    {
        return items[0] ?? "";
    }

    return items.slice(0, -1).join(", ") + " or " + items[items.length - 1];
}

/**
 * Get the first sentence of a passage, for a page's search-engine description.
 *
 * A sentence ends at a period, question mark or exclamation mark, optionally followed by a
 * closing quotation mark or parenthesis, then a space and a capital letter. A period after a single capital letter is taken as an initial or an
 * abbreviated genus ("T. rex"), not the end of a sentence.
 *
 * @param text - The passage.
 * @returns Its first sentence, or the whole passage if it is one sentence.
 */
export function getFirstSentence(text: string): string
{
    const sentenceEnd = /(?<!(?:^|\s)\p{Lu})[.?!]["'\u201d\u2019)]?(?=\s+\p{Lu})/u.exec(text);

    return sentenceEnd ? text.slice(0, sentenceEnd.index + sentenceEnd[0].length).trim() : text.trim();
}

/**
 * Split a description into its paragraphs. The dataset separates them with a blank line: the
 * summary its build writes, then a narrative where the record has one.
 *
 * @param text - The description.
 * @returns The paragraphs, trimmed, without empty ones.
 */
export function splitParagraphs(text: string): Array<string>
{
    const paragraphs = new Array<string>();

    for (const paragraph of text.split(/\n\s*\n/u))
    {
        const trimmed = paragraph.trim();

        if (trimmed !== "")
        {
            paragraphs.push(trimmed);
        }
    }

    return paragraphs;
}

/**
 * Format a species' age briefly for a table: the stages, or the periods when no stage is
 * recorded. "Campanian–Maastrichtian", "Late Jurassic".
 *
 * @param period - The species' period block.
 * @returns The span, or an empty string when neither is recorded.
 */
export function formatShortAge(period: Period): string
{
    const stages = joinTimeUnits(period.stage ?? []);

    return stages !== "" ? stages : joinTimeUnits(period.name ?? []);
}

/**
 * Format an age range as bare numbers for a table column: "72.2–66.0".
 *
 * @param fromMa - Older bound, in millions of years ago.
 * @param toMa - Younger bound, in millions of years ago.
 * @returns The range to one decimal place.
 */
export function formatAgeNumbers(fromMa: number, toMa: number): string
{
    return fromMa === toMa ? fromMa.toFixed(1) : fromMa.toFixed(1) + "–" + toMa.toFixed(1);
}

/**
 * Format a genus count: "1 genus", "1,428 genera".
 *
 * @param count - How many genera.
 * @returns The count with the right noun.
 */
export function formatGenusCount(count: number): string
{
    return formatCount(count, "genus", "genera");
}

/**
 * Format a count with its noun: "1 clade", "1,234 clades".
 *
 * @param count - The count.
 * @param singular - The noun for one.
 * @param plural - The noun for any other count.
 * @returns The count and noun.
 */
export function formatCount(count: number, singular: string, plural: string): string
{
    return integerFormat.format(count) + " " + (count === 1 ? singular : plural);
}

/**
 * Name how a genus moved, in lower case: "bipedal", "quadrupedal", or "facultatively bipedal" for
 * the dataset's `facultative`, which on its own wouldn't say what was facultative.
 *
 * @param locomotion - The genus's locomotion value.
 * @returns The words to show, which are also the glossary's term for it.
 */
export function formatLocomotion(locomotion: NonNullable<Genus["locomotion"]>): string
{
    return locomotion === "facultative" ? "facultatively bipedal" : locomotion;
}

/**
 * Say how a genus's integument is known, for the note after it: "direct evidence" when fossils
 * preserve it, "inferred" when it comes from relatives.
 *
 * @param evidence - The appearance's evidence value.
 * @returns The note's text.
 */
export function formatIntegumentEvidence(evidence: NonNullable<Appearance["evidence"]>): string
{
    return evidence === "inferred" ? "inferred" : "direct evidence";
}

/**
 * Name a thesis by the degree it was submitted for: "Doctoral thesis", "Master’s thesis",
 * "Habilitation thesis", or "Dissertation abstract".
 *
 * @param thesis - The reference's thesis value.
 * @returns The kind of thesis.
 */
export function formatThesisKind(thesis: NonNullable<Reference["thesis"]>): string
{
    if (thesis === "dissertation-abstract")
    {
        return "Dissertation abstract";
    }
    else if (thesis === "masters")
    {
        return "Master’s thesis";
    }

    return capitalizeFirstLetter(thesis) + " thesis";
}

/**
 * Name the kind of a published work from the fields its reference has.
 *
 * @param reference - The reference.
 * @returns "Journal article", "Book chapter", "Book", "Doctoral thesis" and so on, or an empty
 * string when the fields don't identify it.
 */
export function describeWorkKind(reference: Reference): string
{
    if (reference.thesis)
    {
        return formatThesisKind(reference.thesis);
    }
    else if (reference.journal)
    {
        return "Journal article";
    }
    else if (reference.book)
    {
        return "Book chapter";
    }
    else if (reference.publisher)
    {
        return "Book";
    }

    return "";
}

/**
 * Generic words that make a specimen name a description ("Berlin specimen", "Felch Quarry
 * skull", "AMNH mummy") rather than a nickname ("Sue", "Big Al"). The dataset stores both kinds
 * in the same field, so the site tells them apart by these words.
 */
const descriptiveSpecimenWordPattern = /\b(specimen|skull|skeleton|mummy|hatchling|exemplar|dinosaur)\b/i;

/**
 * Report whether a notable specimen's name is a description built on a generic word, as
 * opposed to a nickname.
 *
 * @param name - The specimen's name from the dataset.
 * @returns True for names like "Thermopolis specimen"; false for nicknames like "Sue".
 */
export function isDescriptiveSpecimenName(name: string): boolean
{
    return descriptiveSpecimenWordPattern.test(name);
}

/**
 * Format a notable specimen's name for display: a nickname in quotation marks ("Sue",
 * "Fighting Dinosaurs"), a descriptive name as it is ("Berlin specimen").
 *
 * @param name - The specimen's name from the dataset.
 * @returns The name to display.
 */
export function formatSpecimenName(name: string): string
{
    return isDescriptiveSpecimenName(name) ? name : "“" + name + "”";
}

/**
 * Format the short citations for a record's references, so that no two read the same. Two works
 * that would both read "O'Connor et al. (2025)" get the letter from their reference key, as in
 * "O'Connor et al. (2025a)" and "O'Connor et al. (2025b)".
 *
 * @param references - The record's references.
 * @returns The short citation for each reference key.
 */
export function formatDistinctShortCitations(references: Array<Reference>): Map<string, string>
{
    const countByLabel = new Map<string, number>();

    for (const reference of references)
    {
        const label = formatShortCitation(reference);

        countByLabel.set(label, (countByLabel.get(label) ?? 0) + 1);
    }

    const labels = new Map<string, string>();

    for (const reference of references)
    {
        const label = formatShortCitation(reference);
        const keySuffix = /(\d{4})([a-z])$/.exec(reference.id);

        if ((countByLabel.get(label) ?? 0) > 1 && keySuffix && reference.year !== undefined)
        {
            labels.set(reference.id, formatAuthorNames(reference.authors ?? reference.id) + " (" + reference.year + keySuffix[2] + ")");
        }
        else
        {
            labels.set(reference.id, label);
        }
    }

    return labels;
}

/**
 * A non-breaking space, built from its code so the source shows what it is.
 */
const nonBreakingSpace = String.fromCharCode(160);

/**
 * Keep an abbreviated genus on the same line as its epithet: "P. sibiricus" never breaks after
 * "P.". Other names are returned unchanged.
 *
 * @param name - A genus or species name as it appears in prose.
 * @returns The name, with a non-breaking space after a genus initial.
 */
export function bindAbbreviatedGenus(name: string): string
{
    return /^\p{Lu}\. /u.test(name) ? name.replace(" ", nonBreakingSpace) : name;
}

// Characters after which a quotation mark opens a quotation rather than closing one.
const openingContextPattern = /[\s([{“‘—–\-/]/u;

/**
 * Replace the straight quotation marks and apostrophes in dataset text with typographic ones: a
 * mark opens (“ ‘) after a space, an opening bracket or a dash and before a non-space, and closes
 * (” ’) otherwise, which also makes every apostrophe ’. A mark right after a digit is a minute or
 * second mark, as in 30°03'S, and becomes a prime (′ ″).
 *
 * @param text - The text, as the dataset gives it.
 * @returns The text with typographic marks.
 */
export function formatQuotes(text: string): string
{
    if (!text.includes("'") && !text.includes("\""))
    {
        return text;
    }

    let result = "";

    for (let index = 0; index < text.length; index++)
    {
        const character = text[index];

        if (character !== "'" && character !== "\"")
        {
            result += character;
            continue;
        }

        const previous = index > 0 ? text[index - 1] : " ";
        const next = index < text.length - 1 ? text[index + 1] : " ";
        const isSingle = character === "'";

        if (/\d/u.test(previous))
        {
            result += isSingle ? "′" : "″";
        }
        else if (openingContextPattern.test(previous) && !/\s/u.test(next))
        {
            result += isSingle ? "‘" : "“";
        }
        else
        {
            result += isSingle ? "’" : "”";
        }
    }

    return result;
}

/**
 * Split a pronunciation into its readings, which the dataset separates with "; ".
 *
 * @param text - The pronunciation.
 * @returns The readings; none for an empty pronunciation.
 */
export function splitPronunciationReadings(text: string): Array<string>
{
    const readings = new Array<string>();

    for (const reading of text.split(";"))
    {
        if (reading.trim())
        {
            readings.push(reading.trim());
        }
    }

    return readings;
}
