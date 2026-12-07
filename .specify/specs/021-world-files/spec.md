# Local World files

The Modeller opens portable AI Workspace World JSON and saves an independent World copy. The File menu retains legacy imports. World is the save format for the modelling session.

The hamburger menu shows **Open World File…**, **Save World as File…**, and **Mimris Templates**. **Project Tools** holds GitHub project commands, **Open Local File…** for Project files, older file imports, and remote Universe commands. OSDU import remains available in the toolbar.

Open validates the file before replacing the current editor state. The original snapshot stays separate from Redux. Redux owns the edited model and focus. Save As flushes pending diagram dispatches, reads Redux, and writes the edited model into a copy of the snapshot. Retain the source World identity inside the file so bundled documents and saved Preview runs resolve when AI Workspace imports the copy. Opening or editing a file does not replace the browser recovery for the previous project.

Support the plain portable export and the compact World Library envelope. Route protected versioned files to their existing preservation workflow. Use a separate filename for every save. A local file session lasts until the page closes or another World or project is opened. Live sync belongs to a later change.

Verify a disposable AI Workspace export with documents and saved Preview data. Open it, move and rename a node and edit a relationship path, then save and reopen the copy in AI Workspace. Compare the edited data and preserved content, and check that the source file is untouched. Check compact exports, legacy imports, malformed files, and saving immediately after a diagram edit.
