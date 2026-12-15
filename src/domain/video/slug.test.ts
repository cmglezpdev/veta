import { describe, expect, it } from "vitest";
import { isValidDirName, slugify, slugifyWithId } from "./slug.ts";

/**
 * Each case pins one stage of the slugify pipeline: normalization, accent folding,
 * truncation, Windows escaping, trailing cleanup, and the externalId fallback.
 */
describe("slugify", () => {
  it("lowercases and hyphenates a plain title", () => {
    expect(slugify("Building OpenCode with Dax Raad", "1VqKUrxR2C8")).toBe(
      "building-opencode-with-dax-raad",
    );
  });

  it("strips combining marks after NFKD normalization", () => {
    expect(slugify("Café résumé", "abc12345678")).toBe("cafe-resume");
  });

  it("truncates at a hyphen boundary within 60 characters", () => {
    const long =
      "This Is An Extremely Long Video Title That Should Be Truncated At A Hyphen Boundary Not Mid Word";
    const slug = slugify(long, "abc12345678");
    expect(slug.length).toBeLessThanOrEqual(60);
    // a hyphen anchored at the end of the string: the cut must not leave one dangling
    expect(slug).not.toMatch(/-$/);
    // the 60-char window ends mid-title, so the last word must have been dropped whole
    expect(slug.endsWith("-word")).toBe(false);
  });

  it.each([
    ["CON", "con"],
    ["PRN report", "prn-report"],
    ["AUX channel", "aux-channel"],
    ["NUL device", "nul-device"],
    ["COM1 port", "com1-port"],
    ["COM9 port", "com9-port"],
    ["LPT1 printer", "lpt1-printer"],
    ["LPT9 printer", "lpt9-printer"],
  ])("prefixes Windows-reserved stem %s with v-", (title, expectedSuffix) => {
    const slug = slugify(title, "abc12345678");
    expect(slug.startsWith("v-")).toBe(true);
    expect(slug.endsWith(expectedSuffix)).toBe(true);
  });

  it("strips trailing dots and spaces", () => {
    expect(slugify("Hello World...   ", "abc12345678")).toBe("hello-world");
  });

  it("falls back to externalId when the title slug is empty", () => {
    expect(slugify("!!!", "1VqKUrxR2C8")).toBe("1vqkurxr2c8");
  });

  it.each([
    ["-wtIMTCHWuI", "v--wtimtchwui"],
    ["_OBlgSz8sSM", "v-_oblgsz8ssm"],
  ])(
    "prefixes the %s fallback, since base64url ids may not start a dirName",
    (externalId, expected) => {
      const slug = slugify("", externalId);
      expect(slug).toBe(expected);
      expect(isValidDirName(slug)).toBe(true);
    },
  );

  it("replaces non-alphanumeric runs with a single hyphen", () => {
    expect(slugify("foo---bar   baz", "abc12345678")).toBe("foo-bar-baz");
  });
});

/**
 * The invariant that matters: whatever `slugify` returns is always a legal dirName.
 * The corpus below is the adversarial half; the explicit rejections are the guard rail.
 */
describe("isValidDirName", () => {
  it("accepts every title crossed with every externalId from a hostile corpus", () => {
    const externalIds = [
      "1VqKUrxR2C8", // ordinary YouTube id
      "-wtIMTCHWuI", // base64url id opening with a hyphen
      "_OBlgSz8sSM", // ... and with an underscore
      "-_-_-_-_-_-", // nothing but separators
      ".", // path components an id must never become
      "..",
      "id with spaces", // characters no dirName may keep
    ];
    const titles = [
      "", // empty title -> externalId fallback
      ".", // path component that must never survive
      "..", // parent traversal, likewise
      "!!!", // nothing but punctuation -> empty slug -> fallback
      "CON", // bare Windows device name
      "com9", // device name already lowercased
      "  spaces  ", // leading and trailing whitespace
      "Café 🎬 résumé", // accents plus an astral-plane emoji
      "a".repeat(200), // beyond MAX_SLUG_LENGTH, no hyphen to cut at
      "file/name\\test", // path separators, both flavours
      "trailing dots...", // dots Windows would silently strip
      "under_score-and.dots", // characters legal in a dirName but not in a slug
      "日本語タイトル", // no ASCII at all -> fallback
      "Mixed CASE Title!", // uppercase plus trailing punctuation
      "lpt9:", // device name followed by an illegal character
      "aux.", // device name with the dot Windows ignores
    ];

    for (const title of titles) {
      for (const externalId of externalIds) {
        const slug = slugify(title, externalId);
        const label = `${JSON.stringify(title)} / ${JSON.stringify(externalId)}`;
        expect(isValidDirName(slug), `invalid slug for ${label}: ${slug}`).toBe(true);
      }
    }
  });

  it("rejects dot and double-dot", () => {
    expect(isValidDirName(".")).toBe(false);
    expect(isValidDirName("..")).toBe(false);
  });
});

describe("slugifyWithId", () => {
  it("appends the lowercased id after the title slug", () => {
    expect(slugifyWithId("Morning News", "bBbBbBbBbBb")).toBe("morning-news-bbbbbbbbbbb");
  });

  it("keeps two titles that agree on their first 60 characters apart", () => {
    const part1 = "Introduction to Distributed Systems Lecture Series Fall Semester Part 1";
    const part2 = "Introduction to Distributed Systems Lecture Series Fall Semester Part 2";
    expect(slugify(part1, "aaaaaaaaaaa")).toBe(slugify(part2, "bbbbbbbbbbb"));

    const second = slugifyWithId(part2, "bbbbbbbbbbb");
    expect(second).not.toBe(slugify(part1, "aaaaaaaaaaa"));
    expect(second.endsWith("-bbbbbbbbbbb")).toBe(true);
  });

  it("does not repeat the id when the title slugs to nothing", () => {
    expect(slugifyWithId("", "abc12345678")).toBe("abc12345678");
  });

  it("always satisfies the dirName contract, even for ids that open or close with - or _", () => {
    for (const id of ["-abc1234567", "_abc1234567", "abc123456-_"]) {
      for (const title of ["Morning News", "", "CON"]) {
        expect(isValidDirName(slugifyWithId(title, id))).toBe(true);
      }
    }
  });
});
