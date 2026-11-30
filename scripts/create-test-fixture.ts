import * as fs from "node:fs";
import * as path from "node:path";
import * as url from "node:url";

import type { Clade, Genus, OpenPaleoDataset, StratigraphicUnit, TreeNode } from "../src/data/dataset.ts";
import { datasetFileName, findDatasetDirectory, findGlossaryDirectory, findMediaDirectory, glossaryFileName, mediaFileName } from "../src/data/locate-dataset.ts";

// Builds test/fixtures/open-paleo.json: a small dataset cut from the real one, so tests run
// against real records. It keeps a few named genera plus the first genus (alphabetically) that
// shows each case the tests need, every clade on their lineages, and the tree pruned to those
// clades. Rerun it after a schema change and review the diff.

const namedGenera = ["Tyrannosaurus", "Tarbosaurus", "Nanotyrannus", "Daspletosaurus"];

const scriptDirectory = path.dirname(url.fileURLToPath(import.meta.url));
const rootDirectory = path.join(scriptDirectory, "..");
const datasetDirectory = findDatasetDirectory(rootDirectory, process.env.OPEN_PALEO_DATA);
const dataset = JSON.parse(fs.readFileSync(path.join(datasetDirectory, datasetFileName), "utf8")) as OpenPaleoDataset;

/**
 * Report whether a genus has a species with the given status.
 *
 * @param genus - The genus record.
 * @param status - The status to look for.
 * @returns True if any species has that status.
 */
function hasSpeciesWithStatus(genus: Genus, status: string): boolean
{
    for (const species of genus.species)
    {
        if (species.status === status)
        {
            return true;
        }
    }

    return false;
}

/**
 * The precision of a type species' location a test needs: published coordinates, or only a
 * country.
 */
type LocationCase = "coordinates" | "country";

/**
 * Report whether a genus's type species has a location of the given precision.
 *
 * @param genus - The genus record.
 * @param locationCase - "coordinates" for published coordinates, "country" for a country with
 * no region.
 * @returns True if the type species' location matches.
 */
function hasTypeSpeciesLocation(genus: Genus, locationCase: LocationCase): boolean
{
    for (const species of genus.species)
    {
        if (species.type_species)
        {
            const location = species.location;

            return locationCase === "coordinates"
                ? location?.coordinates !== undefined
                : location?.country !== undefined && location.region_code === undefined && location.coordinates === undefined;
        }
    }

    return false;
}

/**
 * Report whether a genus has a species whose type specimen has a nickname ("Happy").
 *
 * @param genus - The genus record.
 * @returns True if any species' type specimen has a nickname.
 */
function hasNicknamedTypeSpecimen(genus: Genus): boolean
{
    for (const species of genus.species)
    {
        if (species.type_specimen?.nickname)
        {
            return true;
        }
    }

    return false;
}

/**
 * Report whether a genus's type species names an epoch but no stage, so its period comes from
 * the epoch alone.
 *
 * @param genus - The genus record.
 * @returns True if the type species has epoch names and no stages.
 */
function hasEpochWithoutStage(genus: Genus): boolean
{
    for (const species of genus.species)
    {
        if (species.type_species)
        {
            return (species.period.name ?? []).length > 0 && (species.period.stage ?? []).length === 0;
        }
    }

    return false;
}

/**
 * Report whether a genus cites a reference whose key matches a pattern.
 *
 * @param genus - The genus record.
 * @param pattern - Pattern tested against each reference key.
 * @returns True if any key matches.
 */
function hasReferenceKeyMatching(genus: Genus, pattern: RegExp): boolean
{
    for (const reference of genus.references ?? [])
    {
        if (pattern.test(reference.id))
        {
            return true;
        }
    }

    return false;
}

/**
 * Report whether a genus cites a reference that other works cite in another form.
 *
 * @param genus - The genus record.
 * @returns True if one of its references has an also_cited_as form.
 */
function hasReferenceCitedOtherwise(genus: Genus): boolean
{
    for (const reference of genus.references ?? [])
    {
        if ((reference.also_cited_as ?? []).length > 0)
        {
            return true;
        }
    }

    return false;
}

/**
 * Report whether a genus has a species whose pronunciation gives two readings.
 *
 * @param genus - The genus record.
 * @returns True if one does.
 */
function hasSpeciesWithTwoReadings(genus: Genus): boolean
{
    for (const species of genus.species)
    {
        if (species.pronunciation?.phonetic?.includes("; "))
        {
            return true;
        }
    }

    return false;
}

/**
 * Report whether a genus has no pronunciation of its own but one of its species does.
 *
 * @param genus - The genus record.
 * @returns True if so.
 */
function hasPronouncedSpeciesOnly(genus: Genus): boolean
{
    if (genus.pronunciation?.phonetic)
    {
        return false;
    }

    for (const species of genus.species)
    {
        if (species.pronunciation?.phonetic)
        {
            return true;
        }
    }

    return false;
}

/**
 * Find the first genus, alphabetically, that is not yet chosen and passes a test.
 *
 * @param chosen - Genera already in the fixture.
 * @param test - Returns true for a genus that shows the needed case.
 * @returns The genus name.
 */
function findFirstGenus(chosen: Set<string>, test: (genus: Genus) => boolean): string
{
    for (const name of Object.keys(dataset.genera).sort())
    {
        if (!chosen.has(name) && test(dataset.genera[name]))
        {
            return name;
        }
    }

    throw new Error("No genus in the dataset passes the test.");
}

/**
 * Copy the part of a tree whose nodes are all in the kept set.
 *
 * @param node - A node of the full tree.
 * @param keptClades - Names of the clades to keep.
 * @returns The pruned subtree.
 */
function pruneTree(node: TreeNode, keptClades: Set<string>): TreeNode
{
    const pruned: TreeNode = {};

    for (const name of Object.keys(node))
    {
        if (keptClades.has(name))
        {
            pruned[name] = pruneTree(node[name], keptClades);
        }
    }

    return pruned;
}

const chosen = new Set<string>(namedGenera);

chosen.add(findFirstGenus(chosen, (genus) => hasSpeciesWithStatus(genus, "nomen dubium")));
chosen.add(findFirstGenus(chosen, (genus) => (genus.iczn_cases ?? []).length > 0));
chosen.add(findFirstGenus(chosen, (genus) => hasReferenceKeyMatching(genus, /'/)));
chosen.add(findFirstGenus(chosen, (genus) => hasReferenceKeyMatching(genus, /\P{ASCII}/u)));
chosen.add(findFirstGenus(chosen, (genus) => hasEpochWithoutStage(genus)));
chosen.add(findFirstGenus(chosen, (genus) => hasTypeSpeciesLocation(genus, "coordinates")));
chosen.add(findFirstGenus(chosen, (genus) => hasTypeSpeciesLocation(genus, "country")));
chosen.add(findFirstGenus(chosen, (genus) => hasNicknamedTypeSpecimen(genus)));
chosen.add(findFirstGenus(chosen, (genus) => hasSpeciesWithTwoReadings(genus)));
chosen.add(findFirstGenus(chosen, (genus) => hasPronouncedSpeciesOnly(genus)));
chosen.add(findFirstGenus(chosen, (genus) => hasReferenceCitedOtherwise(genus)));

const genera: Record<string, Genus> = {};
const keptClades = new Set<string>();

for (const name of [...chosen].sort())
{
    const genus = dataset.genera[name];

    genera[name] = genus;

    for (const cladeName of genus.taxonomy)
    {
        keptClades.add(cladeName);
    }
}

const clades: Record<string, Clade> = {};

for (const name of [...keptClades].sort())
{
    if (dataset.clades[name])
    {
        clades[name] = dataset.clades[name];
    }
}

// The rock units the kept species were found in, and the units those belong to.
const stratigraphy: Record<string, StratigraphicUnit> = {};
const unitNames = new Array<string>();

for (const genus of Object.values(genera))
{
    for (const species of genus.species)
    {
        const location = species.location;

        if (location)
        {
            unitNames.push(location.group ?? "", location.formation ?? "", location.member ?? "", location.bed ?? "");
        }
    }
}

for (let index = 0; index < unitNames.length; index++)
{
    const unit = dataset.stratigraphy?.[unitNames[index]];

    if (unit && !stratigraphy[unitNames[index]])
    {
        stratigraphy[unitNames[index]] = unit;
        unitNames.push(unit.parent ?? "");
    }
}

const fixture: OpenPaleoDataset = {
    _metadata: {
        ...dataset._metadata,
        genus_count: Object.keys(genera).length,
        clade_count: Object.keys(clades).length,
    },
    timescale: dataset.timescale,
    tree: pruneTree(dataset.tree, keptClades),
    clades,
    genera,
    stratigraphy,
};

const outputPath = path.join(rootDirectory, "test", "fixtures", datasetFileName);

fs.writeFileSync(outputPath, JSON.stringify(fixture, null, 2) + "\n");
console.log("Wrote " + Object.keys(genera).join(", ") + " to " + outputPath);

// The glossary is copied whole while it is small.
const glossaryDirectory = findGlossaryDirectory(rootDirectory, process.env.OPEN_PALEO_GLOSSARY);
const glossaryOutputPath = path.join(rootDirectory, "test", "fixtures", glossaryFileName);

fs.copyFileSync(path.join(glossaryDirectory, glossaryFileName), glossaryOutputPath);
console.log("Copied the glossary to " + glossaryOutputPath);

// The media are copied whole too: the index and its outlines.
const mediaDirectory = findMediaDirectory(rootDirectory, process.env.OPEN_PALEO_MEDIA);
const fixtureDirectory = path.join(rootDirectory, "test", "fixtures");

fs.copyFileSync(path.join(mediaDirectory, mediaFileName), path.join(fixtureDirectory, mediaFileName));
fs.rmSync(path.join(fixtureDirectory, "outlines"), { recursive: true, force: true });
fs.cpSync(path.join(mediaDirectory, "outlines"), path.join(fixtureDirectory, "outlines"), { recursive: true });
console.log("Copied the media to " + fixtureDirectory);
