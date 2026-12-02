import * as assert from "node:assert/strict";
import { test } from "node:test";

import { joinWithOr } from "../src/data/format.ts";
import { createKeyCode, createReferenceAddresses } from "../src/data/reference-addresses.ts";
import { createSiteData } from "../src/data/site-data.ts";
import { readFixture } from "./fixture.ts";

// The keys below are reference keys as strings, the input the addresses are made from; the
// clashing pair is the one release 2026.12.01.2 of the dataset has.

test("a key with an address of its own keeps it", () =>
{
    const addresses = createReferenceAddresses(["osborn1905a", "d'emic2012a", "agnolín2010a"]);

    assert.equal(addresses.slugById.get("osborn1905a"), "osborn1905a");
    assert.equal(addresses.slugById.get("d'emic2012a"), "demic2012a");
    assert.equal(addresses.slugById.get("agnolín2010a"), "agnolin2010a");
    assert.deepEqual(addresses.clashes, []);
});

test("keys that reduce to the same address each get their own, and the shared one lists them", () =>
{
    const addresses = createReferenceAddresses(["t'an1923a", "tan1923a", "osborn1905a"]);
    const tan = addresses.slugById.get("tan1923a") ?? "";
    const apostrophe = addresses.slugById.get("t'an1923a") ?? "";

    assert.deepEqual(addresses.clashes, [{ slug: "tan1923a", ids: ["t'an1923a", "tan1923a"] }]);
    assert.equal(tan, "tan1923a-" + createKeyCode("tan1923a"));
    assert.equal(apostrophe, "tan1923a-" + createKeyCode("t'an1923a"));
    assert.notEqual(tan, apostrophe);
    assert.match(tan, /^tan1923a-[0-9a-z]{7}$/);
});

test("a clashing key's address doesn't change when another key joins the clash", () =>
{
    const two = createReferenceAddresses(["foö2020a", "fôo2020a"]);
    const three = createReferenceAddresses(["foo2020a", "fôo2020a", "foö2020a"]);

    assert.equal(two.slugById.get("foö2020a"), three.slugById.get("foö2020a"));
    assert.equal(two.slugById.get("fôo2020a"), three.slugById.get("fôo2020a"));
    assert.equal(three.slugById.get("foo2020a"), "foo2020a-" + createKeyCode("foo2020a"));
});

test("the code is the same for a key typed with combined or separate accents", () =>
{
    assert.equal(createKeyCode("agnolín2010a"), createKeyCode("agnolín2010a"));
});

test("the fixture's references keep their plain addresses", () =>
{
    const siteData = createSiteData(readFixture());

    assert.equal(siteData.referenceById.get("osborn1905a")?.slug, "osborn1905a");
    assert.deepEqual(siteData.referenceClashes, []);
});

test("joinWithOr offers a choice", () =>
{
    assert.equal(joinWithOr(["T'an (1923)", "Tan (1923)"]), "T'an (1923) or Tan (1923)");
    assert.equal(joinWithOr(["A", "B", "C"]), "A, B or C");
    assert.equal(joinWithOr(["A"]), "A");
    assert.equal(joinWithOr([]), "");
});
