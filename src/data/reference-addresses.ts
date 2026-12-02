import { createSlug } from "./slugs.ts";

// Page addresses for references. A reference's address is its key as a slug: lowercase, accents
// removed and punctuation dropped (d'emic2012a becomes demic2012a). Keys keep every character the
// author prints, so two can reduce to the same slug ("t'an1923a" and "tan1923a"). Then neither
// takes it: the shared slug becomes a page listing them all, and each gets the slug followed by a
// code made from its full key. The code depends on that key alone, so a later key reducing to the
// same slug never moves the earlier ones.

/**
 * An address several reference keys reduce to, and the keys, for the page that lists them.
 */
export type ReferenceAddressClash = {
    /**
     * The shared address: reference/{slug}/.
     */
    slug: string;

    /**
     * The keys that reduce to it, in the order given.
     */
    ids: Array<string>;
};

/**
 * Every reference's address, and the addresses that list several references.
 */
export type ReferenceAddresses = {
    /**
     * Each key's address, by key.
     */
    slugById: Map<string, string>;

    /**
     * The addresses several keys reduce to, in order of their first key.
     */
    clashes: Array<ReferenceAddressClash>;
};

/**
 * Create a short code from a reference key, to tell apart keys that reduce to the same slug:
 * FNV-1a over the key's UTF-16 code units, written in base 36 and padded to seven characters. The
 * key is normalized to NFC first, so the same key typed with combined or separate accents gets the
 * same code.
 *
 * @param key - The reference key: "t'an1923a".
 * @returns The code, seven lowercase letters and digits.
 */
export function createKeyCode(key: string): string
{
    const text = key.normalize("NFC");
    let hash = 0x811c9dc5;

    for (let index = 0; index < text.length; index++)
    {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }

    return hash.toString(36).padStart(7, "0");
}

/**
 * Create the addresses of the references with the given keys. A key with a slug of its own keeps
 * it; keys that share a slug each get the slug and their code ("tan1923a-0abc123"), and the slug
 * itself goes to the page listing them.
 *
 * @param ids - The reference keys.
 * @returns Each key's address, and the shared addresses.
 */
export function createReferenceAddresses(ids: Array<string>): ReferenceAddresses
{
    const idsBySlug = new Map<string, Array<string>>();

    for (const id of ids)
    {
        const slug = createSlug(id);
        const group = idsBySlug.get(slug);

        if (group)
        {
            group.push(id);
        }
        else
        {
            idsBySlug.set(slug, [id]);
        }
    }

    const slugById = new Map<string, string>();
    const clashes = new Array<ReferenceAddressClash>();

    for (const [slug, group] of idsBySlug)
    {
        if (group.length === 1)
        {
            slugById.set(group[0], slug);
            continue;
        }

        for (const id of group)
        {
            slugById.set(id, slug + "-" + createKeyCode(id));
        }

        clashes.push({ slug, ids: group });
    }

    return { slugById, clashes };
}
