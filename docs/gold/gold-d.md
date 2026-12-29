# Gold D — Release engineering and hosted launch

[Gold MVP release plan and progress](README.md)

**Deferred · December 19, 2026.** Resume when the owner decides to prepare a production release. Start by discussing the proposed scope below and reviewing the [outstanding checks](README.md#deferred-checks) against the intended candidate. The [launch criteria](README.md#launch-decision) still apply.

**Objective.** Select a production host, publish the reviewed Emberwane build, verify what visitors receive and prepare a way to recover if a release fails.

The [public testing build](verification.md#github-pages-testing) runs on GitHub Pages. Gold D will evaluate Firebase Hosting against the required delivery controls, preview isolation and rollback options. No Firebase project is linked. Production deployment requires separate approval.

## D.1 Production configuration

**Critical.** Use the reproducible build from Gold A. Record the source revision, release version, tool versions and file hashes. Keep build, preview and public promotion separate. Limit the published files to the reviewed contents of `dist/`. Exclude test routes, research archives and local configuration.

Configure the selected host (see [Firebase Hosting configuration](https://firebase.google.com/docs/hosting/full-config) if selected) so browsers revalidate entry HTML and can cache fingerprinted assets for longer. Check the actual response headers and content types for scripts, styles, module workers, fonts, catalogs, binary sky data, landscape images and downloadable guides. Verify missing assets return a genuine 404. Exercise both the default opening and `?demo`.

**Deferred from [Comets F](../comet-qualification.md).** Recheck the five-second cold desktop target at 4 Mbps on the release candidate. Measure the full preloaded JavaScript set, the panorama request and time to the first camera change. Investigate deferring historical trajectory data if the opening is still over budget. Preserve the selected landscape quality, offline operation and first comet visit. The local measurement does not establish hosted load time.

## D.2 Security and privacy

**High.** Review locked dependencies and current advisories, including build tooling. Record the impact and disposition of each material finding. Inspect the final files for secrets, development artifacts and unintended source exposure.

Test a restrictive [Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP) and related response headers in preview. Allow the exact production startup script and style hashes or an equivalent restricted policy. Verify that pre-mount recovery, module workers, local fonts, survey data and blob-backed lunar and horizon imagery still load. Check input handling and inspect network requests during startup, settings changes, inspection and error recovery.

Keep calculations local and leave analytics and external monitoring off by default. Explain what happens to location inputs and experimental work, including what reloading discards. Verify disclosures against both the application and hosting configuration.

## D.3 Licensing and attribution

**High.** Complete the [outstanding provenance checks](../../INSTALL-LICENSING.md#remaining-review-for-gold-d) and inventory the material distributed with the release. Record each source, version, license, modifications, credit text and where visitors can find the notice. Resolve outstanding redistribution questions before publication.

- Review the [stellar catalog](../catalog.md), [constellation data](../sky-catalog.md), [Milky Way](../milky-way.md), [Moon](../moon-and-atmosphere.md) and [landscapes](../panorama-production.md).
- Check the observational datasets and calibration sources for [both showers](../showers.md).
- Verify bundled software, Outfit fonts, Lucide icons and third-party notices. Compare existing Help credits with the files actually served.

## D.4 Public presentation

**Medium.** Check the browser title, description, favicon and social sharing image at the intended URL. Keep the sky free of additional branding. Carry forward Gold B's user guides and Gold C's verified device coverage. Provide a concise compatibility statement, scientific limitations, a way to report problems and release notes identifying the version.

## D.5 Release candidate and launch rehearsal

**Critical.** Use the following sequence for the release decision.

1. Run Gold A's release checks on a clean build. With preview authorization, deploy that exact candidate and record its preview URL and version.
2. Verify the hosted workflows from Gold B and repeat Gold C's critical device checks. Exercise graphics recovery, downloads and interrupted calculations. Keep an older tab open across an update, then open Flight, Train and Recovery. Confirm users can return safely or make an informed choice about reloading.
3. Rehearse recovery with two versions in an isolated environment. Before the first production launch, prepare and test a minimal fallback page in case no previous live version exists. For later launches, record the known working live version and follow the selected host’s recovery procedure. For Firebase, see [release and rollback guidance](https://firebase.google.com/docs/hosting/manage-hosting-resources).
4. Present test results, remaining limitations and the recovery procedure to the owner. Wait for explicit approval before promoting the verified version to the public site.
5. After approval and promotion, check the public URL in a fresh browser. Verify startup, both guided showers and inspection. If a critical workflow fails, follow the rehearsed recovery procedure and repeat the checks.

### Completion criteria

- [ ] A versioned candidate passes hosted checks on supported browsers and devices.
- [ ] Security, privacy, licensing, credits and public materials have been reviewed.
- [ ] Update and recovery rehearsals are documented, including the first-launch fallback.
- [ ] No critical or high-severity release defects remain open.
- [ ] The owner approves the exact release and the live verification results are recorded.
