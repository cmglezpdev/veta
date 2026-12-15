import type { APIRoute } from "astro";

/** The site is one page. Add a `<url>` here when it grows. */
export const GET: APIRoute = ({ site }) =>
  new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${new URL("/", site).href}</loc></url>
</urlset>
`,
    { headers: { "content-type": "application/xml; charset=utf-8" } },
  );
