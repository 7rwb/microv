// Extends app.json. EXPO_BASE_URL is set by the GitHub Pages workflow so the site
// works under https://<user>.github.io/<repo>/ instead of the root of a domain.
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...config.experiments, baseUrl: process.env.EXPO_BASE_URL || '' },
});
