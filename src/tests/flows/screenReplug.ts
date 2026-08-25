// A screen that is disconnected hands its windows to a screen that remains; when it is connected
// again (docking, or a monitor that drops out during sleep) it gets them back.

tests.register("A screen that is connected again gets its windows back", 10, () => {
    const config = getDefaultConfig();
    const { workspaceMock } = init(config, stackedScreens());
    const [screen0, screen1] = screens;

    const clientA = createClientOnScreen(workspaceMock, screen0);
    const clientB = createClientOnScreen(workspaceMock, screen1);
    const clientC = createClientOnScreen(workspaceMock, screen1);
    workspaceMock.activeWindow = clientB;

    workspaceMock.setScreens([screen0]);
    assertOnScreen(clientB, screen0, "window taken over from the disconnected screen");
    assertOnScreen(clientC, screen0, "window taken over from the disconnected screen");
    Assert.equal(workspaceMock.activeWindow, clientB, { message: "the focused window lost focus when its screen went" });

    workspaceMock.setScreens([screen0, screen1]);
    assertOnScreen(clientA, screen0, "window that never left screen 1");
    Assert.centered(config, tilingAreas[0], clientA, { message: "screen 1 kept the space of the windows that left" });
    assertOnScreen(clientB, screen1, "window given back to screen 2");
    assertOnScreen(clientC, screen1, "window given back to screen 2");
    Assert.equal(workspaceMock.activeWindow, clientB, { message: "the focused window lost focus on its way back" });

    // the clip2output effect must be told the window belongs to screen 2 again
    const announcements = clipOwnerLog.filter(entry => entry.startsWith(String(clientB.internalId) + " ->"));
    Assert.assert(
        announcements.length >= 1 && announcements[announcements.length - 1].endsWith(" -> " + workspaceMock.screens[1].name),
        { message: `clip ownership was not given back to screen 2: ${JSON.stringify(clipOwnerLog)}` },
    );
});

tests.register("Windows go back to their own screen after several screens come and go", 10, () => {
    const config = getDefaultConfig();
    const threeScreens = [
        new MockQmlRect(0, 0, 800, 600),
        new MockQmlRect(0, 600, 800, 600),
        new MockQmlRect(0, 1200, 800, 600),
    ];
    const { workspaceMock } = init(config, threeScreens);
    const [screen0, screen1, screen2] = screens;

    const clientA = createClientOnScreen(workspaceMock, screen1);
    const clientB = createClientOnScreen(workspaceMock, screen2);

    // screen 3 goes first while the user works on screen 2, so screen 2 takes its window...
    workspaceMock.activeWindow = clientA;
    workspaceMock.setScreens([screen0, screen1]);
    assertOnScreen(clientB, screen1, "window taken over by screen 2");

    // ...then screen 2 goes too, and screen 1 takes everything
    workspaceMock.setScreens([screen0]);
    assertOnScreen(clientA, screen0, "window taken over by screen 1");
    assertOnScreen(clientB, screen0, "window taken over by screen 1");

    // each window goes back to the screen it originally came from
    workspaceMock.setScreens([screen0, screen1, screen2]);
    assertOnScreen(clientA, screen1, "window given back to screen 2");
    assertOnScreen(clientB, screen2, "window given back to screen 3");
    // nothing on screen 3 has focus, which must not leave its row unscrolled
    Assert.centered(config, tilingAreas[2], clientB, { message: "the unfocused window given back to screen 3" });
});

tests.register("A window moved to another desktop while its screen was away goes back on that desktop", 10, () => {
    const config = getDefaultConfig();
    const { qtMock, workspaceMock } = init(config, stackedScreens());
    const [screen0, screen1] = screens;
    const desktop2 = workspaceMock.desktops[1];

    createClientOnScreen(workspaceMock, screen0);
    const client = createClientOnScreen(workspaceMock, screen1);

    workspaceMock.setScreens([screen0]);
    workspaceMock.activeWindow = client;
    qtMock.fireShortcut("karousel-column-move-to-desktop-2");
    Assert.equalArrays(client.desktops, [desktop2]);

    workspaceMock.setScreens([screen0, screen1]);
    workspaceMock.currentDesktop = desktop2;
    Assert.equalArrays(client.desktops, [desktop2], { message: "the window lost the desktop it was moved to" });
    assertOnScreen(client, screen1, "window given back to screen 2 on desktop 2");
});
