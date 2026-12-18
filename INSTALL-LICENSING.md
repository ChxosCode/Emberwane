# Maintaining Emberwane’s notices

Emberwane reserves rights in its original work and has no project-wide open-source license. The [visitor notice](THIRD_PARTY_NOTICES.md) identifies third-party works and the terms that apply to each. The automated checks verify inventory and file integrity. Redistribution decisions still require review.

## Check a clean installation

Use the Node version in `.nvmrc` and run these commands from the repository root.

```sh
npm ci
npm run licenses:check
```

The check compares the installed tree with the lockfile and [reviewed license manifest](tools/release/licenses.json), validates preserved text hashes and compares both generated files with their checked-in copies. It leaves tracked files unchanged. The production build runs the same check before bundling.

Each audit writes `inventory.json` and `development-notices.txt` under a new ignored `release-evidence/` folder. The inventory records installed packages and skipped optional development packages. The development text includes build helpers and installed platform-specific tools. Expect differences between Linux and macOS in that audit. The public notices should be identical.

The development audit includes axe-core 4.14.1 (MPL-2.0) with both `LICENSE` and `LICENSE-3RD-PARTY.txt`. The latter includes MIT and ISC notices. Its unmodified script runs only in the accessibility test browser. Keep it outside the visitor bundle and check both required notices on upgrade.

## Update dependencies or credits

1. Review added, changed and removed entries in `package-lock.json`. Compare names, versions, license identifiers, copyright notices and any bundled third-party material against the upstream packages. Check nested files and code copied into a bundle separately.
2. Update the reviewed manifest deliberately. Its `shared` group covers the non-development lock entries. Its `helpers` group includes Vite, the Vue plugin and Rolldown because they can contribute generated code to the app. The two groups currently cover 31 packages. Review new helpers even if they appear only in `devDependencies`. Reserve `development` and `optional` for the remaining tools.
3. If a package lacks a notice, locate its upstream license for the exact version. Preserve the text, note the reasoning and verify its SHA-256 before updating the manifest. Astronomy Engine uses its JavaScript header. Oxlint and Rolldown bindings use the parent package notices. A new binding, changed version or changed file needs a fresh review. Never approve a hash merely to make the check pass.
4. Edit [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for changes to authorship, source links, transformations or license terms. Keep existing public URLs stable. A new public file also needs explicit distribution approval in the release verifier.
5. Run `npm run licenses:generate` to write [the public summary](public/THIRD_PARTY_NOTICES.txt) and [software notices](public/licenses/npm-dependencies.txt). Inspect the diff, then repeat `npm run licenses:check`. The legacy `node tools/generate-license-notices.mjs --strict` also writes both files. Use `--check` for read-only validation.
6. Confirm that **Help → How the model works → Credits and licenses** opens the texts at the local root and under the Pages prefix. Follow the [verification guide](docs/gold/verification.md) for build checks. Publishing the tester site is a separate manual action.

## Attribution evidence

- The [HYG catalog](docs/catalog.md) and [Stellarium Modern figures](docs/sky-catalog.md) retain source and adaptation credits. The [pinned sky culture](https://github.com/Stellarium/stellarium/blob/b9c6058dcf7d28cf076b70e28a51a0cc9d7bb954/skycultures/modern/description.md#authors) credits Stellarium’s team and separates its CC BY-SA 4.0 data from its illustrations.
- The [CIE observer metadata](https://files.cie.co.at/Publications-datasets/CIE_xyz_1931_2deg.csv_metadata.json) lists CC BY-SA 4.0. The [401-sample extract](docs/emission-science.md#attribution) also carries Colour’s [BSD notice](public/colour-LICENSE.txt).
- The Global Meteor Network publishes [flux](https://globalmeteornetwork.org/flux/) and [trajectory](https://globalmeteornetwork.org/data/) data under CC BY 4.0. The [Henych dataset record](https://doi.org/10.5281/zenodo.17868508) and [DataCite metadata](https://api.datacite.org/dois/10.5281/zenodo.17868508) identify the 2025 authors and CC BY 4.0 terms for the [offline comparison](docs/observed-thermal.md).
- The [Outfit notice](public/licenses/OFL-1.1.txt) comes from the installed Fontsource package and includes its copyright line. The Creative Commons texts came from TeX Live’s doclicense distribution. The Apache and MPL reference texts came from Debian common licenses. Compare the [CC BY](https://creativecommons.org/licenses/by/4.0/legalcode.en) and [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en) texts with the canonical versions when replacing them.

## Remaining review for Gold D

- [ ] Confirm the intended uses of the [Milky Way](docs/milky-way.md) and [Moon](docs/moon-and-atmosphere.md) imagery against [NASA’s media guidance](https://www.nasa.gov/nasa-brand-center/images-and-media/), including NASA’s third-party material caveat. Record any separate ESA/Gaia/DPAC and LROC requirements.
- [ ] Review the [landscape source art](tools/landscapes/README.md), reference imagery, logo and branding. Record provenance and applicable rights before making broader ownership claims.
- [ ] Check offline Python dependencies, the [WiPT2 train study](docs/train-validation.md#reproducing-the-comparison), other research fixtures, copied code, reference tables and embedded notices in the final shipping bundles. Keep repository distribution and browser distribution distinct in that review.
- [ ] Verify credit links, downloaded text and served file hashes on the authorized hosted candidate. Record the reviewed revision, supporting evidence and disposition of remaining questions in [Gold D](docs/gold/gold-d.md).
