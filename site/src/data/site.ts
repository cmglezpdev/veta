/** Project facts shared by the menu bar, hero, install pane and footer. */
export const site = {
  name: "veta",
  npmPackage: "@cmglezpdev/veta",
  githubUrl: "https://github.com/cmglezpdev/veta",
  npmUrl: "https://www.npmjs.com/package/@cmglezpdev/veta",
  license: "MIT",
  nodeVersion: "24",
  meaning: "Spanish for a mineral vein",
} as const;

/** The command the hero copy button, the `c` key and install step 1 copy. */
export const installCommand = `npm install -g ${site.npmPackage}`;

/** Where the video in every sample comes from. */
export const sampleVideoUrl = "https://www.youtube.com/watch?v=Zdus-d4ehN0";
