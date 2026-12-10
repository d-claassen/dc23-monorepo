# Development

## Requirements

* Node.js and npm (each plugin pins its version in `plugins/<slug>/.nvmrc`).
* PHP and Composer.
* Docker, for `wp-env`.
* A my.yoast.com token, for plugins that test against Yoast SEO Premium (below).

## Working on a plugin

All plugin commands run inside the plugin directory, exactly as they did in the plugin's own repository:

```sh
cd plugins/<slug>
npm ci
composer install
npm run build            # production build of the blocks into build/
npm start                # rebuild on change
npm run wp-env start     # WordPress with this plugin at http://localhost:8888
```

Tests:

```sh
npm run wp-env run -- --env-cwd=wp-content/plugins/<slug> tests-wordpress composer test
npm run test:e2e         # Playwright, where the plugin has specs
composer phplint
composer phpcs
composer phpstan         # where the plugin configures PHPStan
npm run lint:js
npm run lint:css
```

The `--env-cwd` path ends in the directory name. wp-env names the plugin folder after the directory, which is why plugin directories are named exactly after the plugin slug.

## Plugins the tests run against

The WordPress plugins a plugin integrates with, such as Yoast SEO, are development dependencies in its `composer.json`. They are installed into `vendor/` and loaded into the test sites by `.wp-env.json`.

* **Version ranges.** Each one is allowed from the oldest version the plugin supports up to the newest version it has been tested with. CI tests the lowest, the locked and the highest versions in that range, so raising the oldest supported version is a deliberate change to the plugin's requirements.
* **Same source everywhere.** Yoast SEO comes from Packagist as `yoast/wordpress-seo` in every plugin. Its premium add-ons require that package, so the WPackagist copy cannot be used next to them.
* **Premium plugins** come from my.yoast.com. Give Composer a token before installing:

  ```sh
  composer config --global http-basic.my.yoast.com token <your-token>
  ```

  CI uses the `MYYOAST_TOKEN` secret. It must exist both as an Actions secret and as a Dependabot secret, because Dependabot's pull requests cannot read Actions secrets.

## Dependency updates

Dependabot opens a weekly pull request per package manager with all development tooling, for all plugins at once. Plugins the tests run against stay out of it, because moving them changes what is tested: Yoast SEO and its premium add-ons are updated together in one pull request, and other plugins each get their own. Plugins from this repository are never updated by Dependabot; they are always tested at their current state.

## Troubleshooting

**A test site does not start, or a required plugin stays inactive.** WP-CLI can run plugin commands as if they were dashboard requests. Plugins that redirect or check their own installation on such requests then end the command early or deactivate themselves. Every plugin's `.wp-env.json` maps the shared `tools/wp-env/wp-cli.yml`, which runs WP-CLI outside the dashboard. Keep that mapping in every plugin, including new ones.

**Yoast SEO only works once the tested plugin is active.** Packages installed with Composer, such as Yoast SEO from Packagist and the plugins in this repository, have no autoloader of their own; the Composer project provides it. On the test sites that is the tested plugin's development autoloader, which WordPress loads before Yoast SEO. Sites are not affected: the WordPress.org build of Yoast SEO and the release ZIPs of these plugins bundle their own autoloader.

**wp-env hides the output of its lifecycle scripts.** It only shows it when a script fails, and only what was written to stderr.

## Testing the plugins together

`suite/` runs all plugins on one site, as their release ZIPs deliver them, next to the plugins they integrate with and a default theme. It checks what visitors and search engines get: pages load without PHP problems caused by these plugins, the structured data on each kind of page holds together, and the blocks show their content.

```sh
cd suite
composer install
npm ci
npm run plugins          # installs the release ZIPs, building plugins that have none yet
npm run wp-env start     # http://localhost:8890
npm test
```

Run `npm run plugins -- --rebuild` after changing a plugin. Without a my.yoast.com token, leave Yoast SEO Premium out with a `.wp-env.override.json` that lists the other plugins.

## Building a plugin

```sh
node tools/build-plugin.mjs <slug>              # runs npm ci and npm run build first
node tools/build-plugin.mjs <slug> --skip-npm   # when build/ is already up to date
```

This produces two things in `dist/`:

| Output | Contents | Used for |
|---|---|---|
| `dist/<slug>/` | The plugin files selected by its `package.json#files`, plus what the distribution repository needs to publish releases. **No `vendor/`.** | The distribution repository `d-claassen/<slug>`, which Composer installs from. |
| `dist/<slug>.zip` | The installable plugin, **including its own autoloader**. | Git Updater and manual installation. |

The build stops when the result would reach sites broken or with an inconsistent version.

## Continuous integration

`.github/workflows/ci.yml` runs on pull requests and pushes to `main`:

1. **Affected plugins** – `tools/changed-plugins.mjs` lists the plugins changed since the base commit, plus plugins that depend on them (from `composer.json`). A change outside `plugins/` affects every plugin.
2. **Quality Control** (per affected plugin) – lint, coding standards, build, `tools/build-plugin.mjs`; uploads the ZIP and the distribution tree as artifacts.
3. **Tests** (per affected plugin × PHP, WordPress and dependency versions) – runs the plugin's tests in wp-env, with the lowest, the locked or the highest allowed dependencies.
4. **Plugins together** (when any plugin is affected) – builds every plugin and runs `suite/` against them.

CI never publishes or releases anything.

The workflows expect each plugin to provide these scripts: `composer phplint`, `composer phpcs`, `composer test`, optionally `composer phpstan`, and `npm run build`, `lint:pkg-json`, `lint:js`, `lint:css`, `packages-update`, `wp-env`.

## Adding blocks

Run the **Create a new block** workflow with the plugin directory name, or locally:

```sh
cd plugins/<slug>/src
npx @wordpress/create-block@latest <block> --namespace <slug> --no-plugin --variant dynamic
```

## Releases

See [release.md](release.md). Plugins that live here are released only from the monorepo, never from their old repository's workflows.
