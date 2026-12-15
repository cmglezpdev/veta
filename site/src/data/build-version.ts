import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { channel, npmLatestUrl, releaseUrl, versionOf, type Version } from "./version";

/**
 * The version the static HTML shows before (or without) JavaScript. It comes
 * from the CLI's package.json, which release-please bumps, one folder above
 * the site. Node-only: client scripts import `./version` instead.
 */
async function readBuildVersion(): Promise<Version> {
  const packageJson = resolve(process.cwd(), "..", "package.json");
  try {
    const local = versionOf(JSON.parse(readFileSync(packageJson, "utf8")));
    if (local) return local;
  } catch {
    // No readable CLI package.json (e.g. the site built on its own): ask npm.
  }
  const response = await fetch(npmLatestUrl, { signal: AbortSignal.timeout(10_000) });
  const published = response.ok ? versionOf(await response.json()) : undefined;
  if (!published) {
    throw new Error(`No CLI version: ${packageJson} has none and ${npmLatestUrl} answered ${response.status}.`);
  }
  return published;
}

const version = await readBuildVersion();

/** What the static HTML renders; `scripts/version.ts` may replace each after load. */
export const build = { version, channel: channel(version), releaseUrl: releaseUrl(version) } as const;
