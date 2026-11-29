# Changelog

What changed in each release of `jali-layout`. A change that needs code changed in an app is also in [docs/MIGRATION.md](docs/MIGRATION.md), with the steps.

A pull request that changes something people will notice adds a line under **Unreleased**. A release turns that section into `## <version> · <date>`, and its text becomes the GitHub Release's notes.

## Unreleased

- Added `jali-layout/base.css` for apps that only need core pane, tab, divider and strip styles (leaving out dialogs, the shelf, curated pages and pop-out styles). `jali-layout/styles.css` is unchanged.
- Stopped apps without `urlSync()` or `definePage` from shipping `page-prefs`, the layout codec (`encode`/`decode`), and curated-page announcements.

## 0.1.0 · 25 Nov 2026

The first release on npm, as `jali-layout`: the framework-free core, the React components and hooks (`jali-layout/react`), and the stylesheets.
