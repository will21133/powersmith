# Using Powersmith with an AI assistant

In Powersmith, click **Connect AI**. It shows the exact configuration for your computer. For **Claude Desktop**, add it under *Settings → Developer → Edit Config*:

```json
{
  "mcpServers": {
    "powersmith": {
      "command": "/Applications/Powersmith.app/Contents/Resources/resources/node",
      "args": ["/Applications/Powersmith.app/Contents/Resources/resources/server/mcp.mjs"]
    }
  }
}
```

For **Claude Code**:

```bash
claude mcp add powersmith -- /Applications/Powersmith.app/Contents/Resources/resources/node /Applications/Powersmith.app/Contents/Resources/resources/server/mcp.mjs
```

Then ask, for example:

> I'm comparing two teaching methods; earlier studies found a mean difference of 5 points with SD 12. How many students do I need per group for 90% power? I expect 15% dropout.

| Tool | What it does |
|---|---|
| `list_tests` | The tests, their effect sizes, inputs and Cohen's conventions |
| `effect_size` | Effect size from means and SDs, paired data, a t value, group means, η², R², proportions, a contingency table, Cramér's V or an odds ratio |
| `calculate` | A priori, post hoc or sensitivity analysis, with dropout adjustment and the report paragraph (English or Chinese) |
| `power_table` | Power across sample sizes or effect sizes |
| `save_calculation`, `list_saved`, `get_saved`, `delete_saved` | Calculations the user sees and can check in the app |
