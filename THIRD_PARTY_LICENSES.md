# Third-Party Licenses & Attribution

Hold'em Edge is licensed under **GNU Affero General Public License v3.0 or later (`AGPL-3.0-or-later`)**.
In accordance with GNU AGPL-3.0-or-later (including §13), the complete license text is included in [`LICENSE`](./LICENSE), and the complete corresponding source for both the web application (`src/`) and the WebAssembly solver module (`wasm-solver/`) is available in this repository.

## Rebuilding the WebAssembly Solver (`public/solver/postflop_wasm.wasm`)

The compiled WebAssembly module can be reproducibly rebuilt from source with Rust (`wasm-solver/rust-toolchain.toml` pins the exact toolchain and `wasm32-unknown-unknown` target):

```bash
npm run build:wasm
```

## Bundled Third-Party Dependencies

### 1. `b-inary/postflop-solver`
- **Author:** Wataru Inariba (`b-inary`)
- **Repository:** https://github.com/b-inary/postflop-solver (pinned commit `9d1509fe5077d019825f833eed04b16d342dfda1`)
- **License:** GNU Affero General Public License v3.0 or later (`AGPL-3.0-or-later`)
- **Usage:** Compiled into `public/solver/postflop_wasm.wasm` via `wasm-solver/` to run Discounted-CFR solves for eligible HU SRP River and Turn spots inside a Web Worker.

### 2. `serde` & `serde_json`
- **Authors:** Erick Tryzelaar & David Tolnay
- **Repository:** https://github.com/serde-rs/serde, https://github.com/serde-rs/json
- **License:** Dual-licensed under MIT OR Apache-2.0
- **Usage:** JSON request/response serialization across the `wasm-solver` FFI boundary.

### 3. `once_cell` & `regex` (transitive Rust dependencies of `postflop-solver`)
- **Authors:** Aleksey Kladov (`once_cell`), The Rust Project Developers (`regex`)
- **License:** Dual-licensed under MIT OR Apache-2.0

### 4. `react` & `react-dom`
- **Author:** Meta Platforms, Inc. and affiliates
- **Repository:** https://github.com/facebook/react
- **License:** MIT License

### 5. `lucide-react`
- **Authors:** Lucide Contributors (derived from Feather Icons)
- **Repository:** https://github.com/lucide-icons/lucide
- **License:** ISC License

### 6. `tailwindcss` & `@tailwindcss/vite`
- **Author:** Tailwind Labs, Inc.
- **Repository:** https://github.com/tailwindlabs/tailwindcss
- **License:** MIT License
