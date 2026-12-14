# Catppuccin Plus for Orca

Catppuccin Plus combines four Catppuccin application themes and two terminal themes with a compact project and workspace panel for Orca.

## Installation

In Orca, open **Settings → Plugins** and install from the GitHub repository `baize7815/orca-catppuccin-plus`, or use:

```sh
orca plugin install baize7815/orca-catppuccin-plus
```

Orca shows the requested permissions before installing. This is a trusted worker: it runs local code with the user's account permissions. Review the code and permissions before approving it.

## Features

- Four application themes (Mocha, Macchiato, Frappé and Latte) and two terminal themes (Macchiato and Frappé).
- A right-side **项目与对话** panel with collapsible Bots, projects, recent activity and a restore section. Orca's native left sidebar remains separate.
- A status-bar action to create a workspace and launch the configured agent, using the chat surface by default where supported.
- Optional automatic workspace naming based on the first substantive prompt. Settings also control whether it applies to workspaces created through Orca itself.
- Workspace pinning, renaming, panel-only archiving and restoration. Project hiding uses Orca's own hide action.
- Workspace removal and local project setup removal with confirmation. Git worktree removal can remove files in that worktree; review the prompt carefully. Removing a project setup can be refused while it has open terminals or saved workspace details.

Actions in a recent chat row apply to its **workspace**, not to an individual chat. Archiving in this panel does not archive the workspace in Orca's native sidebar. The panel cannot create or configure Bots, and its Bot icon is not the native avatar.

## Development

```sh
node --test test/auto-title.test.mjs
orca plugin validate .
```

The project is based on Catppuccin for Orca. See [LICENSE](LICENSE) for copyright and license terms.
