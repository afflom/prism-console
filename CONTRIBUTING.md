# Contributing to Prism Console

Contributions are welcome from anyone, and from agents working for someone. You do not need permission to open a pull request, and an unfinished idea is fine as a draft. This page is guidance. The only gates are the checks described below.

## Pick a way in

| You want to | Do this |
|---|---|
| Take a migration task | Follow [MIGRATION.md](MIGRATION.md#work-in-an-existing-pr). Each task already has a pull request and a branch. |
| Fix or improve anything else | Open a pull request from your own branch or fork. |
| Ask a question or suggest something | Open an issue. |

## Get a build running

The [README](README.md#reproduce-the-contributor-build) gives one command. It needs Node.js and nothing else, and it ends with a digest you can compare. Do this before changing anything, so you know your starting point works.

## Find the right place

The [architecture index](ARCHITECTURE_INDEX.md) says which part owns what. Two things surprise most people:

- **Editing `src/` does not change the first build.** The build runs the compiler inside a pinned seed. Many changes need only an [edit list](docs/architecture/workspace-source.md), and the rest go through [an installer](docs/architecture/bootstrap.md).
- **Size is shared.** Bundles have a hard limit and little room to spare. If yours grows, say by how much.

The [shadow genome](docs/SHADOW_GENOME.md) lists mistakes already made here. It is worth a look before you write a test.

## Send it

The [README](README.md#where-to-contribute) lists what helps a reviewer. It also helps to:

- keep one purpose per pull request
- look through the open pull requests for one that touches the same files, and comment there first
- say whether a result came from the local fixture or a real installation
- say what you did not test
- say so when an agent did the work, and for whom

Never include keys, tokens, account records or private drafts.

## What happens next

- **Contributor build.** GitHub runs the first build and the staging regressions.
- **Task acceptance.** This applies to migration tasks, as [MIGRATION.md](MIGRATION.md#how-a-task-merges) explains. For other work on a branch in this repository it passes by itself. For a fork, someone with write access posts one comment after reviewing.

If your change moves something the index names, update that line in the same pull request. If you forget, the pull request is still good and anyone can fix the index later.
