# Releasing plugins

Plugins are released by hand, one or several at a time, each to its own distribution repository `d-claassen/<slug>`. Sites install and update from there: Git Updater uses the release ZIP, Composer uses the git tag. Every plugin keeps its own version.

## How a release works

```
dc23-monorepo — "Release plugins" workflow (manual)
  1. Plan        tools/release-plan.mjs: the selected plugins, in publishing order
  2. Checks      the CI checks and tests for all selected plugins on main, in parallel
  3. Version     npm version <increment> in each plugins/<slug> (header, readme.txt, package.json)
  4. Build       tools/build-plugin.mjs → dist/<slug>/ (distribution tree) + dist/<slug>.zip, per plugin
  5. Monorepo    one commit "Release <slug> X.Y.Z, …" + a tag <slug>@X.Y.Z per plugin, pushed to main together
  6. Publish     tools/publish-plugin.mjs, per plugin in publishing order:
                   a. commit dist/<slug>/ on top of d-claassen/<slug> main, push it as tag vX.Y.Z only
                   b. wait for d-claassen/<slug>'s Release workflow (below), check the release ZIP
                   c. fast-forward d-claassen/<slug> main to vX.Y.Z

d-claassen/<slug> — "Release" workflow (on tag vX.Y.Z)
  checks header and readme.txt against the tag, adds the production autoloader (vendor/),
  zips everything except composer.json and .github/ as <slug>.zip, creates release vX.Y.Z
```

Git Updater reads the version from the plugin header on `main` of the distribution repository and downloads the ZIP of the newest release. Moving `main` last means a site never sees a version whose ZIP does not exist yet.

The distribution repository's workflow comes from `templates/release-workflow/release.yml`. It is added to every release commit, so change it there, never in a distribution repository. A tag push runs the workflow as it is in the tagged commit, so a changed workflow is used from the very next release on; `main` does not need to be updated first.

## One-time setup

1. **Token.** Create a [fine-grained personal access token](https://github.com/settings/personal-access-tokens/new):
   * Repository access: **Only select repositories** → the distribution repositories (not the monorepo).
   * Permissions: **Contents: Read and write**, **Workflows: Read and write** (the release commit contains `.github/workflows/release.yml`), **Actions: Read** (to follow the release run).
   * Expiration: your choice. Write the date down below.
2. **Secret.** In `d-claassen/dc23-monorepo` add secret `DIST_REPOS_TOKEN`, either as a repository secret, or in Settings → Environments → **release**. The environment variant is only available to the release job and can require your approval (required reviewer) before every real release.
3. **Distribution repository.** Actions must be enabled. Its `main` must not be protected against pushes from the token.

Token expires: _not set yet_.

## Releasing

Actions → **Release plugins** → Run workflow, from `main`:

| Input | Value |
|---|---|
| plugins | one or more directory names separated by spaces, e.g. `dc23-tea dc23-excessive-schema`, or `all` |
| increment | `patch`, `minor` or `major` for every selected plugin; `none` re-publishes the current versions (recovery) |
| publish | leave **unticked** first: a dry run builds everything and shows what would change, without pushing anything |

Then run it again with **publish** ticked. The run's summary lists every plugin with its version and release.

The order of the plugins in the input does not matter. A plugin is published before the plugins it refuses newer versions of (its Composer `conflict`), and after the plugins it needs (its Composer `require`), so Composer users never meet a combination that the published rules reject on the way. Before anything is pushed, the run checks the new versions against every plugin's published Composer rules and stops if one would reject them. For example, a new excessive-schema minor release while tea still refuses it. Move that rule on `main` first, and release that plugin in the same run.

Plugins with different increments need separate runs. Runs wait for each other, because each one moves `main`.

## What can go wrong, and how to recover

Every step checks what already exists, so re-running is safe. A release is never overwritten.

| Failure | State afterwards | Recovery |
|---|---|---|
| Checks or build fail, for any selected plugin | Nothing pushed, for none of them | Fix on `main`, run again; or re-run the failed jobs if the cause was outside the plugins. |
| Pushing to the monorepo fails (main moved during the run) | Nothing pushed | Run again. |
| Publishing fails after the monorepo push (token, network) | Monorepo has all `<slug>@X.Y.Z` tags. The plugins before the failing one are published (the summary marks them "released"); the failing one and those after it are not, or only have tag `vX.Y.Z` | Fix the cause, run again with the plugins that are **not published**, **increment `none`** and publish ticked. An existing `vX.Y.Z` with the same files is reused. |
| The distribution repository's Release workflow fails | Tag `vX.Y.Z` without a (complete) release; `main` not moved; sites see nothing | Fix the cause. Re-run that workflow run, or start it by hand with the tag as input **and the tag selected under "Use workflow from"** (otherwise GitHub runs the older workflow on `main`). Then run **Release plugins** for that plugin with increment `none` to check the ZIP and move `main`. |
| `vX.Y.Z` exists with different files | Publishing stops | Never reuse a version: release with a new increment. |
| A released version is broken | Sites may have updated | Release a fixed version, or revert on `main` and release a new **higher** version. Git Updater and Composer only move forward; deleting a release does not downgrade sites. To hide a broken release from new installs, delete the release and tag in the distribution repository and move its `main` back to the previous release commit, so the header shows the previous version again. |

## Before the first release from the monorepo

The first release replaces the source files on `main` of the distribution repository with the built plugin (its history stays). From then on that repository is publish-only: develop in the monorepo, and do not release from the old workflows.
