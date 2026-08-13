# Install

## Claude Code

Inside a session:

```
/plugin marketplace add chl03ks/shut-up-and-code
/plugin install shut-up-and-code@shut-up-and-code
```

Restart the session. `/shut-up-and-code` is now available.

To make it fire on every session automatically:

```bash
touch ~/.claude/.shut-up-and-code-always
```

## Without the plugin system

Copy the skill into your user skills directory:

```bash
mkdir -p ~/.claude/skills/shut-up-and-code
curl -o ~/.claude/skills/shut-up-and-code/SKILL.md \
  https://raw.githubusercontent.com/chl03ks/shut-up-and-code/main/skills/shut-up-and-code/SKILL.md
```

That gives you `/shut-up-and-code`. For always-on, add the hook yourself — clone the repo somewhere stable, then add to `~/.claude/settings.json`:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup|resume|clear|compact",
        "hooks": [
          {
            "type": "command",
            "command": "node",
            "args": ["/absolute/path/to/shut-up-and-code/hooks/always-on.mjs"],
            "timeout": 5
          }
        ]
      }
    ]
  }
}
```

Merge that into any existing `SessionStart` array rather than replacing it. If Node isn't available, `hooks/always-on.sh` (POSIX) and `hooks/always-on.ps1` (PowerShell) are drop-in equivalents.

The plugin also ships a `PreToolUse` hook (`hooks/audit-on-commit.mjs`) that re-injects the audit-point line whenever a `git commit` is about to run — long sessions push the ruleset far back in context, and the reminder lands at the moment it matters. For manual installs, merge this alongside the block above:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "node",
            "args": ["/absolute/path/to/shut-up-and-code/hooks/audit-on-commit.mjs"],
            "timeout": 5
          }
        ]
      }
    ]
  }
}
```

Both hooks respect the same flag file: no flag, no output.

## Verifying

With the flag set, a new session opens with:

```
SHUT UP AND CODE ACTIVE (always-on).
```

To test the hook without restarting:

```bash
touch ~/.claude/.shut-up-and-code-always
node hooks/always-on.mjs
```

It should print the banner followed by the ruleset. With the flag removed, it should print nothing and exit 0.

## Troubleshooting

| Symptom | Cause |
| --- | --- |
| No banner on session start | Flag file missing, or the plugin needs a restart to register its hook |
| Banner appears twice | An older hand-rolled copy is still in `~/.claude/settings.json` — remove it |
| Skill not in `/` menu | Plugin not installed, or session not restarted since install |
