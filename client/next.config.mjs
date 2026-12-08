/** @type {import('next').NextConfig} */
const config = {
  // Native builds continue to support the project's next start script.
  ...(process.env.DOCKER_STANDALONE === "1" && { output: "standalone" }),
  ...(process.env.DOCKER_WATCH_POLLING === "true" && {
    watchOptions: { pollIntervalMs: 1000 },
  }),
};

export default config;
