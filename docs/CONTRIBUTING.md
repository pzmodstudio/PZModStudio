# Contributing to Project Zomboid Mod Studio

Thank you for your interest in contributing to **Project Zomboid Mod Studio (PZ Mod Studio)**! 

PZ Mod Studio is a free, open-source community suite designed to solve mod conflicts, manage load orders, and diagnose runtime errors across Project Zomboid builds. We welcome contributions of all kinds: bug reports, polyfill rules, documentation, translations, and code improvements.

---

## 🛠️ Development Setup

### Prerequisites
Make sure you have the following installed on your machine:
- **Node.js**: v22 or newer ([nodejs.org](https://nodejs.org/))
- **Rust Toolchain**: Stable release ([rustup.rs](https://rustup.rs/))
- **Git**: ([git-scm.com](https://git-scm.com/))
- **Microsoft Edge WebView2**: Pre-installed on modern Windows 10/11.

### 1. Clone the Repository
```bash
git clone https://github.com/pzmodstudio/PZModStudio.git
cd PZModStudio
```

### 2. Install Frontend Dependencies
```bash
npm install --prefix app/code
```
The root `package.json` only forwards the usual commands (`npm run tauri dev`, `npm test`, `npm run build:portable`) to `app/code`.

### 3. Run in Development Mode
Launch the application with live hot-reloading for both the React frontend and Tauri Rust backend:
```bash
npm run tauri dev
```

### 4. Build Standalone Binaries
To compile the standalone release:
```bash
# Build production frontend and compile portable bundle
npm run build:portable
```

To compile only the standalone MCP Server (faster, no GUI):
```bash
cargo build --release --bin pz-mcp-server --manifest-path "app/code/src-tauri/Cargo.toml"
```

---

## 📂 Project Architecture

```
Project-Zomboid-Mod-Studio/
├── app/
│   ├── code/                          # The app: package.json, Vite, tests, build scripts
│   │   ├── src/                       # React 19 Frontend (TypeScript + Tailwind CSS 4)
│   │   │   ├── components/            # One folder per screen (load_order, merger, sandbox, server, settings...)
│   │   │   ├── services/tauri.ts      # Typed Rust IPC bridge bindings
│   │   │   └── types/index.ts         # Shared TypeScript types & interfaces
│   │   ├── src-tauri/                 # Rust Backend (Tauri 2.0)
│   │   │   ├── src/                   # diff_engine, load_order, mcp, patch_generator, sandbox, vfs...
│   │   │   └── Cargo.toml
│   │   ├── public/                    # Kits, sounds, music, splash film
│   │   └── scripts/                   # Build, release, site, kit and Workshop scripts
│   ├── mods/                          # Studio Link, Bridge, Profiler, Agent mod, Workshop page
│   ├── art/                           # Images
│   ├── engine/                        # The kit engine copy (Forge) and the Studio's kits
│   └── release/                       # Website, mod index and rules, signing key
├── docs/                              # Technical Knowledge Base on PZ internals
├── work/ops/                          # Board, queue, feedback
├── AGENTS.md                          # Master integration guide for AI agents & MCP
└── .github/workflows/                 # CI checks and release pipeline
```

---

## 🎯 How You Can Contribute

### 1. 🛡️ Polyfill Rules for Build 42 Compatibility
If you encounter a specific API break between B41 and B42 (e.g., changed function signatures, moved require paths, or uninitialized global tables), you can contribute a new rule in `src/data/default_rules.ts`.

### 2. 🔀 Merge Engine & AST Improvements
Help refine the 3-way merge (`app/code/src-tauri/src/diff_engine/lua.rs`): it merges by lines and checks Lua syntax with `full_moon`; merging by syntax tree is still to do.

### 3. 🌐 Internationalization / Translations
Help translate the UI into other languages (Spanish, French, German, Russian, Portuguese, Chinese, etc.).

### 4. 🐧 Linux / Steam Deck Support
Help test and optimize path resolution and dedicated server tools on Linux and Proton.

---

## 🚀 Submitting a Pull Request (PR)

1. **Fork** the repository on GitHub.
2. Create a **feature branch**:
   ```bash
   git checkout -b feature/your-feature-name
   ```
3. Commit your changes with clear, descriptive commit messages:
   ```bash
   git commit -m "Add polyfill rule for B42 item container API"
   ```
4. Push your branch:
   ```bash
   git push origin feature/your-feature-name
   ```
5. Open a **Pull Request** on the `main` branch with a summary of changes and testing instructions.

---

## ⚖️ License
By contributing to Project Zomboid Mod Studio, you agree that your contributions will be licensed under the **MIT License**.
