---
name: replay-merge-patch
description: Replay RFC 7396 JSON Merge Patch against a supplied resource or generate missing-versus-null fixtures for a nested object field. Use when debugging a PATCH payload that clears a field, replaces a list, or changes behavior between SDKs.
compatibility: Node.js 22 or newer. Offline, two explicit local JSON inputs.
---

# Replay a JSON Merge Patch

Confirm the API uses `application/merge-patch+json` or otherwise explicitly promises RFC 7396 semantics. JSON Patch operations, strategic merge, and endpoint-specific PATCH conventions use other rules.

1. Obtain the resource before the request and the patch body. Use only supplied fixtures. The output reproduces their values, so ask for a synthetic example when the originals contain private data.
2. Locate [the checker](scripts/replay.mjs) relative to this SKILL.md. Resolve the two supplied file paths against the user's workspace first. Pass their absolute paths explicitly.
3. Run a replay for the whole result. To compare one field across representations, add `--matrix` with a JSON Pointer to an object member. Quote the pointer for the user's shell.
4. Read `field.present` before interpreting `field.value`. Report changes to the focused field and mention unrelated changes retained from the supplied patch. Include the exact fixture or result requested.

```text
node "<skill-dir>/scripts/replay.mjs" "/absolute/path/resource.json" "/absolute/path/patch.json"
node "<skill-dir>/scripts/replay.mjs" "/absolute/path/resource.json" "/absolute/path/patch.json" --matrix "/settings/reminder"
```

A non-object patch replaces the entire target, including arrays and root null. An object patch merges object members recursively. A null member removes that member, an omitted member preserves it, and an array replaces a whole value. An object patch applied to a scalar or array starts with an empty object. These rules describe the replayed JSON document. A live API may also validate input or run application logic.

The matrix keeps sibling edits and emits five alternative patches with full results. It supports nested object-member pointers and RFC 6901 `~0` and `~1` escapes. Arrays are atomic. Select `/records` to replace the whole array. A pointer such as `/records/0/title` fails when the resource or patch holds an array at `/records`. If either JSON file has duplicate names within an object, the CLI exits without producing a result. Escaped and unescaped spellings of the same name count as duplicates.

Use [the notebook resource](examples/project.json), [rename patch](examples/rename.json), and [root replacement](examples/replace.json) to reproduce the documented examples.
