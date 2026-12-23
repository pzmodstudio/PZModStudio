# Releases: how they are made, and how to check one

PZ Mod Studio offers a portable ZIP for Windows and can include Linux packages in [GitHub Releases](https://github.com/pzmodstudio/PZModStudio/releases). The maintainer builds releases locally with the scripts in `app/code/scripts/`.

## What a release holds

- The Windows ZIP includes Studio, the MCP server, the portable readme, the license, privacy information and third-party notices.
- Linux releases include an x86-64 AppImage, an amd64 Debian package and a standalone MCP server.
- `SHA256SUMS.txt` lists SHA-256 hashes of the distributed binaries and archives.
- `SHA256SUMS.txt.sig`: the project's ed25519 signature of that list (base64). The public key is `app/release/keys/release-signing.pub.pem`, and the same key is built into the app.

## How one is made (maintainer)

1. Raise the version in `app/code/package.json`, `app/code/src-tauri/Cargo.toml`, `app/code/src-tauri/Cargo.lock`, `app/code/src-tauri/tauri.conf.json` and `app/code/package-lock.json`, and check it with `node app/code/scripts/check-release-version.cjs v<version>`.
2. `npm run build:portable` builds both executables.
3. `node app/code/scripts/sync-public.cjs "message"` checks and rebuilds the community index, mirrors the sources into the public repository and publishes the website branch.
4. `node app/code/scripts/publish-release.cjs` packs the zip, writes and signs the sums, checks the signature, and creates the GitHub release (or `--recreate` to make it again from the pushed sources).

## Checking a download

With Node.js, put the zip, `SHA256SUMS.txt` and `SHA256SUMS.txt.sig` in one folder and run:

```
node app/code/scripts/verify-release.cjs <folder>
```

It says whether the sums are signed by the project key and whether the file matches its sum. The app's **Update now** does the same before it replaces anything: it takes only what the signed list proves, and stops before touching a file otherwise.

## The signing key (maintainer)

- The private key never goes in the repository (`.gitignore` refuses `*.pem` except `app/release/keys/*.pub.pem`). `publish-release.cjs` reads it from `~/pz-release-signing-key-2026.pem`, or from the file named by `RELEASE_SIGNING_KEY_FILE`, and never prints it.
- To replace the key, generate a new ed25519 pair and put the public half in `app/release/keys/release-signing.pub.pem`. Apps built before the change keep verifying against the old public key, so they cannot update to a release signed with the new one: make that release by hand (download the zip) and say so in the notes.

## Not done

- **The Windows build is not Authenticode code-signed.** That needs a code-signing certificate, which costs money, so SmartScreen may warn about the exe.
