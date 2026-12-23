# Pull-to-refresh cat animation

`cat-loading-lottie.json` is the pull-to-refresh cat (`components/PullToRefresh.tsx`).
It is the only refresh cat: keep it.

`dotlottie-player.wasm` is the Lottie player engine, copied here from
`node_modules` by `scripts/lottie/copy-wasm.mjs` before `dev` and `build`
(gitignored), so the cat never depends on a public CDN.
