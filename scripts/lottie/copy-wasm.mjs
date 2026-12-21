// Copies the dotLottie player's wasm into public/ so the pull-to-refresh cat
// loads from our own origin instead of a public CDN (a slow or blocked CDN
// left the refresh without its cat). Runs before `dev` and `build`; the copy
// is gitignored so it always matches the installed player version.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const reactEntry = require.resolve("@lottiefiles/dotlottie-react");
// dotlottie-web exports no package.json; its main entry sits in dist/.
const webEntry = createRequire(reactEntry).resolve("@lottiefiles/dotlottie-web");
const src = join(dirname(webEntry), "dotlottie-player.wasm");
const dest = join(process.cwd(), "public", "lottie", "dotlottie-player.wasm");
mkdirSync(dirname(dest), { recursive: true });
copyFileSync(src, dest);
