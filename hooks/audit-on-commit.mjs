// PreToolUse hook: when a Bash call is about to run `git commit`, re-inject the
// audit-point line so the comment audit fires even when SKILL.md sits far back
// in a long session's context. Opt-in via the same always-on flag file.
// Never blocks the commit: any failure exits 0.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

try {
  const claudeDir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
  const flagPath = path.join(claudeDir, ".shut-up-and-code-always");
  if (!fs.existsSync(flagPath)) process.exit(0);

  const input = JSON.parse(fs.readFileSync(0, "utf8"));
  const command = input?.tool_input?.command ?? "";
  if (!/\bgit\b[\s\S]*?\bcommit\b/.test(command)) process.exit(0);

  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "allow",
        additionalContext:
          "shut-up-and-code audit point: account for every comment in this diff — per sentence, test names included — before this commit lands.",
      },
    }),
  );
} catch {
  // Never block the commit.
  process.exit(0);
}
