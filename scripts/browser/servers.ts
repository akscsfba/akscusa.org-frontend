const host = "127.0.0.1";
const previewPort = 8791;
const pagesPort = 8792;

export const previewURL = `http://${host}:${previewPort}`;
export const pagesURL = `http://${host}:${pagesPort}`;

// Keep parallel asset requests off Wrangler. Only redirects and Functions
// need the Pages runtime; both servers read the same production build.
export const servers = [
  {
    command: `astro preview --host ${host} --port ${previewPort}`,
    url: `${previewURL}/sitemap-index.xml`,
    timeout: 60_000,
  },
  {
    command: `wrangler pages dev dist --ip ${host} --port ${pagesPort}`,
    url: pagesURL,
    timeout: 60_000,
    env: { WRANGLER_SEND_METRICS: "false" },
  },
];
