// The virtual desktop a screen is showing. With KWin 6.7's "Switch desktops independently for each
// screen", every screen shows a desktop of its own and `Workspace.currentDesktop` is only that of
// the active screen, which follows the mouse pointer. Older KWin cannot be asked per screen, and
// there every screen shows the current desktop.
function getShownDesktop(screen: Output|null|undefined): KwinDesktop {
    if (screen !== null && screen !== undefined && typeof Workspace.currentDesktopForScreen === "function") {
        return Workspace.currentDesktopForScreen(screen) ?? Workspace.currentDesktop;
    }
    return Workspace.currentDesktop;
}
