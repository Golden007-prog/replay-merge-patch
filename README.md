# Replay Merge Patch

A client leaves a key out of a PATCH request. Another sends `null`. Did both keep the old setting? This portable Agent Skill creates exact before-and-after fixtures for services that use **RFC 7396 JSON Merge Patch**.

## Install for your coding agents

With Git and Node.js 22.20 or later, install this skill for your user account across projects.

```sh
npx --yes skills@1.10.1 add Golden007-prog/replay-merge-patch --skill replay-merge-patch -g -a codex claude-code antigravity gemini-cli cursor --copy
```

Use `$replay-merge-patch` in Codex or `/replay-merge-patch` in Claude Code and Antigravity CLI. You can also describe the task in a new session. Omit `-g` for a project-only install. Local user installs apply to that machine. [Browse the ten skills and setup guide](https://golden007-prog.github.io/one-fact-flip/toolbox/skills/).

## Try it

```sh
git clone https://github.com/Golden007-prog/replay-merge-patch.git
cd replay-merge-patch
node skills/replay-merge-patch/scripts/replay.mjs skills/replay-merge-patch/examples/project.json skills/replay-merge-patch/examples/rename.json
node skills/replay-merge-patch/scripts/replay.mjs skills/replay-merge-patch/examples/project.json skills/replay-merge-patch/examples/rename.json --matrix /settings/reminder
node --test
```

The second command keeps the rename and theme change in all five results. For the original reminder `"weekly"`, the focused field produces this matrix.

| Patch member | Resulting reminder |
| --- | --- |
| Omitted | `"weekly"` |
| `null` | Member removed |
| `false` | `false` |
| `0` | `0` |
| `[]` | `[]` |

The CLI writes JSON to stdout. Each matrix case includes its full patch, final document, and field presence. A plain replay prints just the resulting document. Arrays and scalar values replace their entire target. A root null is a valid replacement. Run the checker from any directory using absolute script and input paths. It needs Node.js 22 or newer and uses no external packages.

## Scope

The resource and patch each have a 256 KiB limit. The CLI rejects duplicate names within an object, including equivalent escaped names. Numbers use JavaScript's binary64 representation. The CLI rejects nonfinite numbers and integers outside its safe range.

Matrix paths use [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901) syntax. A path may select an entire array field such as `/records`. The checker rejects a path through an array in either input, such as `/records/0/title`, because JSON Merge Patch replaces arrays as a whole. A missing parent object may be created for variants that assign a nested member. Read the full result as well as the focused field.

## References and related work

The [RFC 7396 algorithm and Appendix A test cases](https://www.rfc-editor.org/rfc/rfc7396) define this behavior. [evanphx/json-patch](https://github.com/evanphx/json-patch) provides patch operations in Go. The [API Contract Validator skill](https://www.skills.sh/pramoddutta/qaskills/api-contract-validator) checks contracts. This checker generates a reusable set of contrasting payloads for one field in a concrete resource.

## Contribute

Add a synthetic resource and request body in `skills/replay-merge-patch/examples/`, then add a test in `test/replay.test.mjs` that asserts the complete expected document or member matrix. Explain which RFC rule the case illustrates and run `node --test`. Two [evaluation prompts](evals/evals.json) use the bundled notebook fixtures.
