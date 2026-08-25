// Every screen is laid out on the desktop it shows, and key bindings act on the screen of the
// focused window.
//
// KWin 6.7's "Switch desktops independently for each screen" lets the screens show different
// desktops; `Workspace.currentDesktop` is then only that of the active screen. And KWin's active
// screen follows the mouse pointer, not the keyboard focus.

tests.register("Per-screen desktops: a screen showing another desktop is still laid out", 10, () => {
    const config = getDefaultConfig();
    const { workspaceMock } = init(config, stackedScreens());
    const [screen0, screen1] = screens;
    workspaceMock.enablePerScreenDesktops();
    const [desktop1, desktop2] = workspaceMock.desktops;

    const [clientA, clientB] = [
        createClientOnScreen(workspaceMock, screen0),
        createClientOnScreen(workspaceMock, screen0),
    ];

    // screen 2 switches to desktop 2 and the user works there
    workspaceMock.setCurrentDesktopForScreen(desktop2, workspaceMock.screens[1]);
    const clientC = createClientOnScreen(workspaceMock, screen1);
    Assert.equalArrays(clientC.desktops, [desktop2], { message: "window opened on screen 2 is not on the desktop screen 2 shows" });
    Assert.equal(workspaceMock.currentDesktop, desktop2, { message: "the test should be working on screen 2" });
    Assert.equalArrays(clientA.desktops, [desktop1]);

    // a window on screen 1 closes while the user is on screen 2: screen 1 must close the gap
    workspaceMock.removeWindow(clientB);
    Assert.centered(config, tilingAreas[0], clientA, { message: "screen 1 was not laid out again" });
    assertOnScreen(clientC, screen1, "window on screen 2");
});

tests.register("Key bindings act on the screen of the focused window, not the one under the pointer", 10, () => {
    const config = getDefaultConfig();
    const { qtMock, workspaceMock } = init(config, stackedScreens());
    const [screen0, screen1] = screens;
    const desktop2 = workspaceMock.desktops[1];

    const [clientA, clientB] = [
        createClientOnScreen(workspaceMock, screen0),
        createClientOnScreen(workspaceMock, screen0),
    ];
    const clientC = createClientOnScreen(workspaceMock, screen1);

    function focusWithPointerOnOtherScreen(client: MockKwinClient) {
        workspaceMock.activeWindow = client;
        workspaceMock.activeScreen = workspaceMock.screens[1]; // the pointer rests on screen 2
    }

    focusWithPointerOnOtherScreen(clientB);
    qtMock.fireShortcut("karousel-focus-start");
    Assert.equal(workspaceMock.activeWindow, clientA, { message: "focus-start did not act on the focused window's screen" });

    focusWithPointerOnOtherScreen(clientB);
    qtMock.fireShortcut("karousel-column-move-to-desktop-2");
    Assert.equalArrays(clientB.desktops, [desktop2]);
    // on desktop 2 the column must still be on screen 1, the screen it was moved from
    workspaceMock.currentDesktop = desktop2;
    assertOnScreen(clientB, screen0, "column moved to desktop 2");
    assertOnScreen(clientC, screen1, "window on screen 2 after the move");
});

tests.register("Per-screen desktops: a window on all desktops is tiled on the desktop its screen shows", 10, () => {
    const config = getDefaultConfig();
    const { qtMock, workspaceMock } = init(config, stackedScreens());
    const [screen0, screen1] = screens;
    workspaceMock.enablePerScreenDesktops();
    const desktop2 = workspaceMock.desktops[1];

    createClientOnScreen(workspaceMock, screen0);
    workspaceMock.setCurrentDesktopForScreen(desktop2, workspaceMock.screens[1]);
    const client = createClientOnScreen(workspaceMock, screen1);

    client.desktops = []; // on all desktops: not tileable, so Karousel lets it float
    workspaceMock.activeWindow = client;
    workspaceMock.activeScreen = workspaceMock.screens[0]; // the pointer rests on screen 1

    qtMock.fireShortcut("karousel-window-toggle-floating");
    Assert.equalArrays(client.desktops, [desktop2], { message: "tiled onto a desktop its screen does not show" });
    assertOnScreen(client, screen1, "re-tiled window");
});
