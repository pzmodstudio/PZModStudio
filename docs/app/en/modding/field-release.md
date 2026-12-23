---
id: field-release
part: modding
version: 1
order: 16
aliases: actualizar un mod, update a mod, publish, workshop, git, rollback, migration, B41, B42, Update a mod safely
related: patch-another-mod, share-your-mod, builds
---
# Update a mod safely

Project Zomboid 42.23.0 · Test world

Keep a working revision and a separate Workshop staging folder. Record game build, mod ID, Workshop ID and dependencies. A local patch may contain material you cannot redistribute.

## Try it

Test alone with requirements, then with the conflicting mod and finally the patch. Repeat on the target build. Compare Contents/mods/StudioFieldLab against the working tree. Exclude logs, backups and editor files.

## What to check

Preview the files. Check the existing item ID before updating. Stop before upload in practice. Record expected and observed results, earliest error and fallback revision.

## Continue

- [Patch another mod](help:patch-another-mod)
- [Share your mod](help:share-your-mod)
- [Stable and pre-release](help:builds)
