# Releasing Hunch

Pushing a `v*.*.*` tag builds every file and creates a **draft** GitHub release. Nothing is public until you publish the draft.

## Before the tag

- [ ] Every pull request meant for this release is merged into `main`, and the **Tests** workflow is green there.
- [ ] The version is set everywhere: `node tools/set-version.mjs 2.1.0`. It must be higher than the last tag. Commit the result.
- [ ] `docs/release-notes/v<version>.md` describes what is actually in `main`.
- [ ] In `CHANGELOG.md`, `[Unreleased]` is renamed to the version and date.
- [ ] `docs/USER_GUIDE.md` names the right version.
- [ ] The repository has the secrets `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`. The Windows signing secrets `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD` are optional. Without them SmartScreen warns people.
- [ ] A dry run passes: **Actions**, **Release Hunch**, **Run workflow** on `main`. It builds everything and publishes nothing.

## Tag

```bash
git checkout main && git pull
git tag v2.1.0
git push origin v2.1.0
```

For a pre-release, use a version such as `2.1.0-beta.1`.

## Test the draft, then publish

Download the files from the draft release and check them on a real machine.

- [ ] Windows: the installer runs, the app opens, a focus session starts and ends, and Insights loads.
- [ ] Mac, if you have one: the `.dmg` for its chip installs and opens. The Mac app has only been run on GitHub's build machines.
- [ ] Android: the APK installs, a test alert is held during a session, and **Bring all back** returns it.
- [ ] Phone and laptop pair on the same Wi-Fi.
- [ ] VS Code and browser extensions connect to the app.
- [ ] Paste the release notes into the draft and publish it.

## After publishing

- [ ] Point the website at the release: `node tools/site/set-release.mjs 2.1.0`, check the "What's in this release" list by hand, and merge to `main`.
- [ ] Download each file once from the website.
