<br>
<div align="center">

<p align="center">
  <a href="https://ui.master.co">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/master-co/ui/main/assets/brand/master-ui-github-dark.png">
      <img alt="Master UI" src="https://raw.githubusercontent.com/master-co/ui/main/assets/brand/master-ui-github-light.png" width="100%">
    </picture>
  </a>
</p>

<p align="center">
  <a aria-label="Star Master UI on GitHub" href="https://github.com/master-co/ui">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://img.shields.io/github/stars/master-co/ui?color=212022&labelColor=212022&label=star&logo=github&style=for-the-badge&logoColor=fff">
      <source media="(prefers-color-scheme: light)" srcset="https://img.shields.io/github/stars/master-co/ui?color=f6f7f8&labelColor=f6f7f8&label=star&logo=github&style=for-the-badge&logoColor=%23000">
      <img alt="GitHub stars" src="https://img.shields.io/github/stars/master-co/ui?color=f6f7f8&labelColor=f6f7f8&label=star&logo=github&style=for-the-badge&logoColor=%23000">
    </picture>
  </a>
  <a aria-label="Latest release of Master UI" href="https://github.com/master-co/ui/releases">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://img.shields.io/github/v/release/master-co/ui?color=212022&label=&logo=github&style=for-the-badge&logoColor=fff">
      <source media="(prefers-color-scheme: light)" srcset="https://img.shields.io/github/v/release/master-co/ui?color=f6f7f8&label=&logo=github&style=for-the-badge&logoColor=%23000">
      <img alt="GitHub release" src="https://img.shields.io/github/v/release/master-co/ui?color=f6f7f8&label=&logo=github&style=for-the-badge&logoColor=%23000">
    </picture>
  </a>
  <a aria-label="Master UI on npm" href="https://www.npmjs.com/package/@master/ui">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://img.shields.io/npm/dm/@master/ui?color=212022&label=%20&logo=npm&style=for-the-badge&logoColor=fff">
      <source media="(prefers-color-scheme: light)" srcset="https://img.shields.io/npm/dm/@master/ui?color=f6f7f8&label=%20&logo=npm&style=for-the-badge&logoColor=%23000">
      <img alt="npm downloads per month" src="https://img.shields.io/npm/dm/@master/ui?color=f6f7f8&label=%20&logo=npm&style=for-the-badge&logoColor=%23000">
    </picture>
  </a>
  <a aria-label="Master UI on jsDelivr" href="https://www.jsdelivr.com/package/npm/@master/ui">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://img.shields.io/jsdelivr/npm/hm/@master/ui?color=212022&label=%20&logo=jsdelivr&style=for-the-badge&logoColor=fff">
      <source media="(prefers-color-scheme: light)" srcset="https://img.shields.io/jsdelivr/npm/hm/@master/ui?color=f6f7f8&label=%20&logo=jsdelivr&style=for-the-badge&logoColor=%23000">
      <img alt="jsDelivr hits per month" src="https://img.shields.io/jsdelivr/npm/hm/@master/ui?color=f6f7f8&label=%20&logo=jsdelivr&style=for-the-badge&logoColor=%23000">
    </picture>
  </a>
  <a aria-label="Follow @mastercorg" href="https://twitter.com/mastercorg">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://img.shields.io/static/v1?label=%20&message=twitter&color=212022&logo=twitter&style=for-the-badge&logoColor=fff">
      <source media="(prefers-color-scheme: light)" srcset="https://img.shields.io/static/v1?label=%20&message=twitter&color=f6f7f8&logo=twitter&style=for-the-badge&logoColor=%23000">
      <img alt="Follow @mastercorg" src="https://img.shields.io/static/v1?label=%20&message=twitter&color=f6f7f8&logo=twitter&style=for-the-badge&logoColor=%23000">
    </picture>
  </a>
  <a aria-label="Release workflow on GitHub Actions" href="https://github.com/master-co/ui/actions/workflows/release.yml">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://img.shields.io/github/actions/workflow/status/master-co/ui/release.yml?branch=main&color=212022&label=%20&logo=githubactions&style=for-the-badge&logoColor=fff">
      <source media="(prefers-color-scheme: light)" srcset="https://img.shields.io/github/actions/workflow/status/master-co/ui/release.yml?branch=main&color=f6f7f8&label=%20&logo=githubactions&style=for-the-badge&logoColor=%23000">
      <img alt="Release workflow status" src="https://img.shields.io/github/actions/workflow/status/master-co/ui/release.yml?branch=main&color=f6f7f8&label=%20&logo=githubactions&style=for-the-badge&logoColor=%23000">
    </picture>
  </a>
</p>

</div>

**Master UI is an open-source library of native HTML and CSS interface components, built with [Master CSS](https://css.master.co).** Put a class on a native element, and use the same markup in plain HTML, React, Svelte or Vue.

```html
<button type="button" class="btn btn-primary">Save changes</button>
```

`btn` draws the button and its states, and `btn-primary` makes it the main action. It is still a `<button>`, so the browser keeps its keyboard, form and accessibility behavior.

## Getting started

```sh
npm install @master/ui --save-exact
```

Import it after Master CSS in your app stylesheet:

```css
@import '@master/css';
@import '@master/ui';
```

- Set up your project, with or without Master CSS, with the [installation guide](https://ui.master.co/guide/installation).
- Browse the [components](https://ui.master.co/components), and copy whole [blocks](https://ui.master.co/blocks) and [pages](https://ui.master.co/pages).
- Make it yours with [tokens, a theme or your own copy of a component](https://ui.master.co/guide/customization).
- See how it [compares with shadcn/ui](https://ui.master.co/guide/comparison).

Public names follow semantic versioning, but a minor or patch release can change how a component looks. Pin the version and [review each upgrade](https://ui.master.co/guide/stability#upgrades).

## Coding agents

Every component has a contract: a JSON file that lists its classes, elements and states, with one correct example. Your agent reads it instead of guessing, and the checker reports markup that breaks it.

```sh
npx skills add master-co/ui --skill master-ui  # teach your agent the library
npx master-ui contract dialog                  # read one contract
npx master-ui check                            # find markup that breaks one
```

The last two run in a project that has `@master/ui` installed. See [Working with AI](https://ui.master.co/guide/ai) for the full setup.

## Community

- [Documentation](https://ui.master.co/guide/introduction) — Learn what Master UI does and look up every component.
- [GitHub Discussions](https://github.com/master-co/ui/discussions) — Ask questions, discuss ideas, and share your work.
- [GitHub Issues](https://github.com/master-co/ui/issues) — Report reproducible bugs and request components.
- [Releases](https://github.com/master-co/ui/releases) — Follow version changes and release notes.

Our [Code of Conduct](https://github.com/master-co/ui/blob/main/.github/CODE_OF_CONDUCT.md) applies to all Master UI community channels.

## Security

`@master/ui` installs no runtime dependency, runs no install script and is published from GitHub Actions with npm provenance, which `npm audit signatures` checks. The [security guide](https://ui.master.co/guide/security) covers Content Security Policy, Trusted Types and the supply chain. Report a vulnerability privately, as the [security policy](https://github.com/master-co/ui/blob/main/.github/SECURITY.md) says.

## Contributing

With [Bun](https://bun.sh) 1.5 and Node.js 24 or later:

```sh
bun install
bun run dev   # documentation site on http://localhost:3300
bun run test  # stylesheets, contracts, checker and behaviors
```

See [CONTRIBUTING](https://github.com/master-co/ui/blob/main/.github/CONTRIBUTING.md) for how to propose and test a change.

## License

The [Master UI library](https://github.com/master-co/ui/blob/main/packages/ui/LICENSE), the public skill, and reusable documentation examples are MIT licensed. The [website notice](https://github.com/master-co/ui/blob/main/site/LICENSE) covers the site implementation, original prose, and artwork. See the [repository license](https://github.com/master-co/ui/blob/main/LICENSE) for the full scope.
