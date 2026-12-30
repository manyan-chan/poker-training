# Third-Party Licenses & Attribution

This application integrates the following open-source GTO solver compiled to WebAssembly (`public/solver/postflop_wasm.wasm`, wrapper source in `wasm-solver/`):

## `b-inary/postflop-solver`
- **Author:** Wataru Inariba (`b-inary`)
- **Repository:** https://github.com/b-inary/postflop-solver
- **License:** GNU Affero General Public License v3.0 or later (`AGPL-3.0-or-later`)
- **Usage:** Used in `wasm-solver/` to run exact Discounted-CFR Nash Equilibrium solves for River and Turn spots directly in the browser via WebAssembly (inside a dedicated Web Worker).

In accordance with GNU AGPL-3.0-or-later, the complete license text is included in the repository root [`LICENSE`](./LICENSE), and the complete corresponding source for the WebAssembly module is provided in [`wasm-solver/`](./wasm-solver/).
