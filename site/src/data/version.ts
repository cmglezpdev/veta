/**
 * The CLI's published version. The build bakes one in (`build-version.ts`)
 * and the page swaps in npm's latest on load (`scripts/version.ts`), so a
 * release shows up without a site rebuild. Shared by both, so no Node APIs here.
 */

declare const semverBrand: unique symbol;
/** A string that passed `parseVersion`. */
export type Version = string & { readonly [semverBrand]: true };

/** The registry's `latest` dist-tag document. It sends `access-control-allow-origin: *`. */
export const npmLatestUrl = "https://registry.npmjs.org/@cmglezpdev%2Fveta/latest";

const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/** The one gate for version strings from package.json or the registry. */
export function parseVersion(value: unknown): Version | undefined {
  return typeof value === "string" && semver.test(value) ? (value as Version) : undefined;
}

/** Pulls `version` out of a package.json or registry document. */
export function versionOf(json: unknown): Version | undefined {
  return typeof json === "object" && json !== null && "version" in json ? parseVersion(json.version) : undefined;
}

/** Pre-1.0 releases are beta. The page shows its beta labels only then. */
export function isBeta(v: Version): boolean {
  return v.startsWith("0.");
}

/** release-please tags each CLI release `veta-v<version>`. */
export function releaseUrl(v: Version): string {
  return `https://github.com/cmglezpdev/veta/releases/tag/veta-v${v}`;
}
