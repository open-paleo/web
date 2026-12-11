import * as assert from "node:assert/strict";
import { test } from "node:test";

import { createSearchSuggestions } from "../src/data/search-suggestions.ts";
import { createSiteData } from "../src/data/site-data.ts";
import { findNamedPagePaths, findSuggestions, foldText, prepareSuggestions, scoreName } from "../src/data/suggestion-matching.ts";
import { createUnitIndex } from "../src/data/units.ts";
import { readFixture } from "./fixture.ts";

const dataset = readFixture();
const siteData = createSiteData(dataset);
const suggestions = createSearchSuggestions(siteData, createUnitIndex(dataset, siteData));
const prepared = prepareSuggestions(suggestions);

/**
 * List the names of the suggestions for a query.
 *
 * @param query - What the reader typed.
 * @returns The suggested names, best first.
 */
function suggestNames(query: string): Array<string>
{
    const names = new Array<string>();

    for (const suggestion of findSuggestions(query, prepared, 8))
    {
        names.push(suggestion.name);
    }

    return names;
}

test("suggestions cover genera, species, clades and synonyms, each with its page", () =>
{
    const tyrannosaurus = suggestions.find((suggestion) => suggestion.name === "Tyrannosaurus");
    const rex = suggestions.find((suggestion) => suggestion.name === "Tyrannosaurus rex");
    const clade = suggestions.find((suggestion) => suggestion.name === "Tyrannosauridae");

    assert.equal(tyrannosaurus?.path, "genus/tyrannosaurus/");
    assert.equal(tyrannosaurus?.authority, "Osborn, 1905");
    assert.equal(rex?.path, "genus/tyrannosaurus/#tyrannosaurus-rex");
    assert.equal(clade?.kind, "clade");

    for (const suggestion of suggestions)
    {
        if (suggestion.kind.endsWith("synonym"))
        {
            assert.notEqual(suggestion.synonymOf, "", suggestion.name);
        }
    }
});

test("matching ignores case, accents and punctuation", () =>
{
    assert.equal(foldText("Pérez"), "perez");
    assert.equal(foldText("Osborn (1905)"), "osborn 1905");
    assert.equal(foldText("O’Connor"), foldText("O'Connor"));
    assert.equal(foldText("O'Connor et al. (2025a)"), "o'connor et al 2025a");
    assert.equal(scoreName(foldText("Tyrannosaurus"), foldText("TYRANNO")), 3);
});

test("a whole name beats its start, which beats a later word, which beats the middle", () =>
{
    assert.ok(scoreName("allosaurus", "allosaurus") > scoreName("allosaurus fragilis", "allosaurus"));
    assert.ok(scoreName("allosaurus fragilis", "allo") > scoreName("allosaurus fragilis", "fragi"));
    assert.ok(scoreName("allosaurus fragilis", "fragi") > scoreName("allosaurus fragilis", "losau"));
    assert.equal(scoreName("allosaurus", "raptor"), 0);
});

test("a query of several words matches when each word starts a word of the name", () =>
{
    assert.equal(scoreName(foldText("Osborn (1905) Tyrannosaurus and other Cretaceous carnivorous dinosaurs"), foldText("rex osborn")), 0);
    assert.ok(scoreName(foldText("Osborn (1905) Tyrannosaurus and other Cretaceous carnivorous dinosaurs"), foldText("cretaceous osborn")) > 0);
    assert.ok(scoreName(foldText("Osborn (1905) Tyrannosaurus"), foldText("osborn 1905")) > 0);
});

test("the genus comes before its species and its synonyms", () =>
{
    const names = suggestNames("tyrannosaurus");

    assert.equal(names[0], "Tyrannosaurus");
    assert.ok(names.indexOf("Tyrannosaurus rex") > 0);
});

test("an epithet finds its species", () =>
{
    assert.ok(suggestNames("rex").includes("Tyrannosaurus rex"));
});

test("nothing is suggested for fewer than two characters", () =>
{
    assert.deepEqual(suggestNames("t"), []);
    assert.deepEqual(suggestNames(" "), []);
});

test("rock units are suggested, and a member opens its section on its formation's page", () =>
{
    const hellCreek = suggestions.find((suggestion) => suggestion.name === "Hell Creek Formation");
    const brushyBasin = suggestions.find((suggestion) => suggestion.name === "Brushy Basin Member");

    assert.equal(hellCreek?.kind, "unit");
    assert.equal(hellCreek?.path, "unit/hell-creek/");
    assert.equal(brushyBasin?.path, "unit/morrison/#brushy-basin");
});

test("the name a species was first published under is suggested once, and opens the species", () =>
{
    let originalNameCount = 0;

    for (const genus of siteData.genera)
    {
        for (const species of genus.record.species)
        {
            if (!species.erected_as)
            {
                continue;
            }

            const matches = suggestions.filter((suggestion) => suggestion.name === species.erected_as && suggestion.synonymOf === species.name);

            originalNameCount++;
            assert.equal(matches.length, 1, species.erected_as);
            assert.ok(matches[0].path.startsWith("genus/" + genus.slug + "/#"), species.erected_as);
        }
    }

    assert.ok(originalNameCount > 0);
});

test("a query that is exactly a name finds its record's page", () =>
{
    assert.deepEqual(findNamedPagePaths("tyrannosaurus bataar", prepared), ["genus/tarbosaurus/"]);
    assert.deepEqual(findNamedPagePaths("Tyrannosaurus rex", prepared), ["genus/tyrannosaurus/"]);
    assert.deepEqual(findNamedPagePaths("Brushy Basin Member", prepared), ["unit/morrison/"]);
    assert.deepEqual(findNamedPagePaths("Tyrannosaurus bat", prepared), []);
    assert.deepEqual(findNamedPagePaths("", prepared), []);

    for (const genus of siteData.genera)
    {
        for (const synonym of genus.record.synonyms ?? [])
        {
            assert.ok(findNamedPagePaths(synonym.name, prepared).includes("genus/" + genus.slug + "/"), synonym.name);
        }
    }
});
