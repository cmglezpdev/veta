/**
 * Swaps the build-time CLI version for npm's latest. One request, no retries:
 * on any failure the page keeps the version it was built with.
 */
import { channel, npmLatestUrl, releaseUrl, versionOf } from "../data/version";

async function showLatest(): Promise<void> {
  const response = await fetch(npmLatestUrl, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) return;
  const latest = versionOf(await response.json());
  if (!latest) return;
  for (const el of document.querySelectorAll("[data-version]")) el.textContent = latest;
  for (const el of document.querySelectorAll("[data-channel]")) el.textContent = channel(latest);
  for (const el of document.querySelectorAll<HTMLAnchorElement>("a[data-release-link]")) el.href = releaseUrl(latest);
}

showLatest().catch(() => {});
