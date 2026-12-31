# Security policy

## Supported versions

Security fixes ship in a new release of the latest 2.x version of `@master/ui`. Earlier minor versions do not
receive them, so upgrade to the latest release to get a fix. A component you copied into your project is yours:
compare it with the new release and take the change yourself.

## Report a vulnerability

Please report it privately, not in a public issue, a discussion or on Discord.

1. Open the [Security tab](https://github.com/master-co/ui/security) of this repository and choose
   **Report a vulnerability**.
2. If that button is not there, email [support@master.co](mailto:support@master.co) with `Security: Master UI` in
   the subject.

Include the version, the component or behavior, what an attacker controls and what they gain, and the smallest
markup or data that shows it.

English and Chinese are welcome. 可使用中文回報。

## What happens next

- We aim to answer within 14 days, and to say then whether we can reproduce the problem.
- We fix a confirmed vulnerability in a new release, and name it in the
  [release notes](https://github.com/master-co/ui/releases) and a
  [security advisory](https://github.com/master-co/ui/security/advisories) with credit to you, unless you would
  rather not be named.
- Please keep the details private until that release is out, or for 90 days after your report, whichever comes
  first. If you need to disclose earlier, tell us so we can warn users in time.

There is no bug bounty.

## What counts

Reports of these are welcome:

- Data given to a behavior, such as the labels of a chart or the names in a list, that becomes markup or runs a
  script.
- A behavior that needs a looser Content Security Policy than the
  [security guide](https://ui.master.co/guide/security) says.
- The `master-ui` command or the checker reading or writing files outside the project, or using the network.
- A published package that differs from what this repository builds.

These are not vulnerabilities in Master UI:

- Markup your application writes from untrusted data without escaping it. Components are plain HTML, and your
  framework or template escapes their content.
- A form that trusts what the browser checked. Validate on the server too.
- An advisory for a development dependency. `@master/ui` installs no runtime dependency.

## Verify a release

`@master/ui` is published from [GitHub Actions](https://github.com/master-co/ui/actions/workflows/release.yml) with
[npm provenance](https://docs.npmjs.com/generating-provenance-statements), which links it to the commit and workflow
that built it. In a project that installed it:

```bash
npm audit signatures
```
