# DTT App — Complete Windows development project

This folder contains the complete React + TypeScript + Vite source project, CSS, Capacitor configuration, and dependency manifest. No previous project folder is required.

## Start on Windows using VS Code PowerShell

1. Extract the ZIP to `D:\DTT App` and open that folder in VS Code.
2. Run `npm.cmd install` (requires internet for the initial dependency download).
3. Run `npm.cmd run dev` and open the local address displayed in the terminal.
4. Run `npm.cmd run build` to check the production build.

If `npm.cmd` is not found, install Node.js or use its existing location on your computer. You do not need to copy `node_modules` from the old project.

## iPad / Capacitor

The Capacitor packages and `capacitor.config.ts` are included. After the web build, run `npx.cmd cap add ios` **on a Mac with Xcode** to create the native iOS project, then `npx.cmd cap sync ios`. A Windows machine cannot compile/sign the native iPad app using Xcode. You can continue development and browser testing on Windows.

## Offline features and limitations

- Imported image/audio blobs are stored in IndexedDB. Saved programs and session history are in localStorage. The app does not need internet after dependencies are installed and the app is packaged; it does not use online sample images.
- Local browser data is scoped to the app origin; opening a different development URL or deleting app/browser data may make records unavailable. This is a **prototype**, not hardened native storage or a clinical record system.
- Data may be lost if app/browser storage is cleared or the app is uninstalled. No backup/restore, encryption, access control, or validated clinical safeguards are included. Do not enter identifiable learner information.
- Native Capacitor Filesystem and SQLite are **not implemented** in this build. Those can be added later.
