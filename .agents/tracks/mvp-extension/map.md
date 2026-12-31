# Track: MVP Chrome Extension (`mvp-extension`)

## Archetype
software

## Destination
A private, unpacked Chrome Manifest V3 extension that runs strictly on `gemini.google.com/app*`, reliably detects confirmation prompt boxes with an "Approve" button, auto-clicks Approve when toggled ON via a 1-click toolbar button, and provides an easy in-Chrome reload mechanism for testing and troubleshooting.

## Notes
- Private personal extension — no Chrome Web Store packaging needed.
- Must run only on `gemini.google.com/app*`.
- Budget mode: `plenty`.
- Follow `../.agents/coding-style.md` and `../.agents/testing.md`.

## Decisions so far
- [01 - Toolbar Toggle and Reload UX](./01-toolbar-toggle-and-reload-ux.md): 1-click toolbar icon toggles ON/OFF directly; right-click context menu on the toolbar icon + keyboard shortcut trigger extension reload.

## Not yet specified
- Exact live DOM markup, attributes, and shadow DOM nesting of Gemini's confirmation prompt box and "Approve" button on `gemini.google.com/app*` (to be verified against a real DOM snippet or built with resilient heuristics + a DOM capture helper).
- Toolbar icon artwork / dynamic ON vs. OFF badge styling.

## Out of scope
- Chrome Web Store publishing, multi-browser (Firefox/Safari) support, or auto-clicking on sites outside `gemini.google.com/app*`.
