# Contributing to Master UI

Ask questions and discuss ideas in [GitHub Discussions](https://github.com/master-co/ui/discussions), and report
reproducible bugs in [Issues](https://github.com/master-co/ui/issues/new/choose). Found a vulnerability? Report it
privately, as the [security policy](./SECURITY.md) says.

## Set up

With [Bun](https://bun.sh) 1.5 and Node.js 24 or later:

```sh
bun install
bun run dev   # documentation site on http://localhost:3300
```

[AGENTS.md](../AGENTS.md) describes how the repository is laid out, how a component is designed, and what each kind of
change must keep.

## Make a change

- Start from an issue or a discussion for a new component or a change to a public name, so the design is agreed first.
- A change in behavior comes with an automated test that fails without it, and so does a bug fix. Tests live in
  `packages/ui/tests`. A behavior that writes data into the page also gets hostile input:
  [`fuzz.test.ts`](../packages/ui/tests/behaviors/fuzz.test.ts) shows how to generate it.
- Update the component's contract and documentation in the same pull request.
- Write commit headers as `Type(Scope): Summary`, by the
  [Aronrepo commit policy](https://github.com/1aron/aronrepo/tree/main/packages/aronrepo).

## Before you open a pull request

```sh
bun run check
```

It checks the commit header, the skill, the release configuration, the tests and the types. CI runs the same checks and
the browser tests in Chromium, Firefox and WebKit.

By contributing, you agree that your contribution is licensed under the [license](../LICENSE) of the files it changes.
All channels follow the [Code of Conduct](./CODE_OF_CONDUCT.md).
