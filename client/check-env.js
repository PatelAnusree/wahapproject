/**
 * Runs before "npm run build". On Render, stops a build that would ship a site
 * unable to reach its API. Local builds are not affected.
 */
const problem = (env) => {
  if (!env.RENDER) return null;
  const url = env.REACT_APP_API_URL || "";
  if (!url) return "REACT_APP_API_URL is not set. Set it to the backend's address, e.g. https://your-api.onrender.com";
  if (!/^https:\/\/[^/]+\/?$/.test(url)) return "REACT_APP_API_URL must be the backend's https address with nothing after it.";
  return null;
};

if (require.main === module) {
  const message = problem(process.env);
  if (message) {
    console.error(`❌ ${message}`);
    process.exit(1);
  }
}

module.exports = { problem };
