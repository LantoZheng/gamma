# Gamma fork releases

The fork frontend workflow checks upstream's latest stable release daily.
It applies the PDF theme commit to the exact upstream release, runs the
settings and theme tests, and publishes a version-specific frontend bundle.
If the patch conflicts, update the feature commit and the matching server
helper before publishing a new bundle.

The Azure updater verifies the official image and requires a fork bundle for
that version and commit. It checks the release asset digest and the theme UI
before building the candidate. A missing or broken bundle leaves the current
server running. The existing backup, isolated restore, and rollback steps
still apply to each deployment.

For installable clients, run the **desktop** workflow with the version to
build and publishing disabled. It builds Windows, macOS, Linux, Android, and
the browser extension. The **ipad** workflow tests on a simulator and
uploads an unsigned device build. A device install requires Apple signing.

Custom desktop builds check this fork for updates. A separate stable client
release with the desktop installers and their update metadata is needed
before those clients can update automatically. The scheduled frontend
bundles do not serve as client releases.
