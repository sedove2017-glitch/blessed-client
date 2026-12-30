// Site-wide settings. Downloads and API go through the Cloudflare Worker mirror,
// so the site keeps working where github.com / github.io are blocked.
window.BLESSED_CONFIG = {
  apiBase: "https://blessed-auth.blessedsedov44.workers.dev",
  assetBase: "https://blessed-auth.blessedsedov44.workers.dev/dl/",
  repo: "sedove2017-glitch/blessed-client",
  releaseZip: "Blessed-26.3-beta.zip",
  version: "26.3 beta"
};
