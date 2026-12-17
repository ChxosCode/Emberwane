# Installation and review

1. Merge the archive contents into the Emberwane repository root. Keep the existing public/colour-LICENSE.txt unchanged. No root LICENSE is supplied because the project license has not been chosen.
2. Run npm ci, then node tools/generate-license-notices.mjs. Review any missing notices; inspect embedded and nested license material manually. The included npm-dependencies.txt is intentionally a placeholder, not a complete notice. The OFL text is generic; the generator must capture the actual Outfit copyright and any reserved font names.
3. Review the source-specific items in THIRD_PARTY_NOTICES.md: Stellarium named contributors, NASA/ESA/Gaia terms, CIE data, landscape and branding provenance, offline Python and other copied material. Verify GMN and Henych licenses upstream. Do not interpret the notices as a clearance of these items.
4. Add a README link to THIRD_PARTY_NOTICES.md and an in-app Credits & Licenses link to `${import.meta.env.BASE_URL}THIRD_PARTY_NOTICES.txt` and `${import.meta.env.BASE_URL}licenses/npm-dependencies.txt`. Preserve the existing credits and provide access to the CC texts and Colour notice as appropriate.
5. Run npm run build and inspect dist/ for all notices. Test the hosted links. Commit only after review. Regenerate notices when the lockfile changes; consider adding the generator to CI after resolving warnings.

The CC license texts are copied from the installed TeX Live doclicense distribution; the generic OFL text from noVNC's installed documentation; Apache and MPL texts from Debian common licenses. These are standard texts, not package-specific copyright notices. Canonical CC terms: https://creativecommons.org/licenses/by/4.0/legalcode.en and https://creativecommons.org/licenses/by-sa/4.0/legalcode.en .
