# First use in a project's material

A project with a material of its own designs each component once, the first time it uses it, and then uses it like any other. This is the step that makes a component look as if the project drew it. It applies when `master-ui.json` has `material`; `npx master-ui check` then reports a component used before it was adopted (`first-use`) and an adopted one no sample shows (`unsampled`), and both are errors. A project that has cleared its rules that redraw components runs `npx master-ui check --strict`, so a new one fails too.

1. Read the contract (`npx master-ui read <name>`): its parts, its states, its public custom properties, and the stylesheet's own rules for what it draws in each state.
2. Decide its face in the project's terms: which of the project's surfaces, inks, radii, type and spacing it takes, at rest and in every state the contract lists. Write it with the lower steps of [customizing](customizing.md): a token set in a scope, a public property on the component's class or a class of the project's own beside it, a theme recipe. Put it in the files `material.stylesheets` names.
3. When a part of that face cannot be reached through tokens and public properties, stop and choose: own the component (`npx master-ui own <name>`) and change its copy, or keep the library's face for that part and report the token or property Master UI lacks. Never redraw it from outside.
4. Show it in the samples (`material.samples`) with the project's real implementation: every state its contract lists, in light and dark, at a narrow width.
5. Add its name to `material.adopted`, then use it in the screen.

Later uses read the samples and use the component as it is; the face is already there. Layouts own no material and are never adopted. A component the project wrote with a contract of its own is its material already.
