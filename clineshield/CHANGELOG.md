# Changelog

## 2.0.1

- **Better at spotting two risky edits.** Removing, commenting out or skipping a test step in a CI file now asks
  you first, and so does rewriting most of a small (5 to 19 line) file. Nothing else in the scoring changed.
- **The install command is pinned to a release:** `cline plugin install https://github.com/HansChundekad/ClineShield@v2.0.1`. The sidebar's Copy button
  always gives the tag that matches this extension.
- **Updating the plugin:** Cline doesn't update plugins by itself. Remove the old copy, then install the new tag:

  ```sh
  cline plugin uninstall clineshield-cline-plugin
  cline plugin install https://github.com/HansChundekad/ClineShield@v2.0.1
  ```

  (`--force` doesn't do this: it only replaces an install of the same tag.) This extension updates on its own.

## 2.0.0

ClineShield 2.0 is a rewrite. The guarding moved into a **Cline plugin**
(`cline plugin install https://github.com/HansChundekad/ClineShield`); this extension is now the optional live
dashboard for it.

- **Sidebar:** what's waiting on you, every allow / ask / block as it happens, and session totals.
- **Change map:** every file Cline touched, coloured by its worst risk; files with a blocked attempt are marked.
- **Explanations on click** (optional): bring a Gemini API key (*ClineShield: Set Gemini API Key*) to get a
  plain-language explanation of a flagged action. Secrets are redacted before anything is sent. Without a key
  everything else works.
- **Setup help:** if the plugin isn't installed yet, the sidebar shows the install command with a Copy button.
- Reads your `~/.cline-shield.yml` (preset and rules) and shows it in the sidebar; *ClineShield: Reload Config*
  re-reads it.

In 50 real Cline runs the plugin caught 6 of 10 destructive actions, with 4 false alarms in 148 safe actions.
See the [evaluation report](https://github.com/HansChundekad/ClineShield/blob/main/eval/REPORT.md).

## 0.1.0

ClineShield 1.x pre-release (hook scripts plus extension). Superseded by 2.0.
