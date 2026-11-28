# Changelog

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
