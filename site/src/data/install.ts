import { build } from "./build-version";
import { live, t, type Definition } from "./rich";
import { installCommand, site } from "./site";

export interface InstallLine {
  /** The step marker in the left gutter: a number, or `·` for an alternative. */
  readonly marker: string;
  /** What the copy button copies, and the visible command. */
  readonly command: string;
  /** A dimmed trailing comment, shown but not copied. */
  readonly comment?: string;
}

export const installLines: readonly InstallLine[] = [
  { marker: "1", command: installCommand },
  { marker: "·", command: `pnpm add -g ${site.npmPackage}` },
  { marker: "2", command: "brew install yt-dlp", comment: "# or: pipx install yt-dlp" },
  { marker: "3", command: "veta doctor" },
];

export const requirements: readonly Definition[] = [
  { term: "node", detail: [`${site.nodeVersion} or newer`] },
  { term: "yt-dlp", detail: ["on your PATH. ", t.code("veta doctor"), " shows which binary it will use."] },
  { term: "data", detail: [t.code("~/.veta"), ", or set ", t.code("VETA_DATA_DIR")] },
  { term: "license", detail: [`${site.license}. Free and open source.`] },
  {
    term: "status",
    detail: [
      live("beta", "beta ", "warn"),
      live("version", build.version),
      ".",
      live("beta", " Expect rough edges, report them on GitHub."),
    ],
  },
];
