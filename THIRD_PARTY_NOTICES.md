# Third-party skill sources

Only skill material from repositories explicitly supplied by the user is included.

| Source | Pinned upstream revision | License | Included skills |
|---|---|---|---|
| [mattpocock/skills](https://github.com/mattpocock/skills) | `a4351dd7ce7ab86cc94a183efb05abaccbae2470` | MIT | code-review, codebase-design, diagnosing-bugs, domain-modeling, implement, research, tdd, grill-me, grilling, writing-for-agents |
| [vercel-labs/skills](https://github.com/vercel-labs/skills) | `cf40f6eb937e8ec9212250622e95d59b276f6802` | MIT | find-skills |
| [vercel-labs/agent-browser](https://github.com/vercel-labs/agent-browser) | `e461e8e92fc8b90d1952259f52b0351045ee6594` | Apache-2.0 | agent-browser, core, modern-web-guidance |

Upstream skill files are copied without project-specific rewrites. Their supporting reference files and templates are retained where required.

The `project-workflow` skill and root `AGENTS.md` are repository-specific instructions written solely to enforce the user's requested order: brainstorm and clarify → implement code → audits. They do not add product features or technical architecture.

License texts are preserved under `.agents/skills/LICENSES/`.
