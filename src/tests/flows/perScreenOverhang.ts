// Side by side, a column scrolled past its screen's edge lies over the neighbouring screen, and KWin
// attributes it to that screen. Changes that are not moves to another screen must keep it in its
// own grid all the same.

// Fills screen 1 until its last column is parked over screen 2 and KWin has re-attributed it there.
function parkColumnOverNeighbour(workspaceMock: MockWorkspace) {
    const [screen0] = screens;
    const clients = [];
    for (let i = 0; i < 4; i++) {
        clients.push(createClientOnScreen(workspaceMock, screen0, 300));
    }
    const parked = clients[clients.length - 1];
    parked.deferOutputUpdate = true;
    workspaceMock.activeWindow = clients[0]; // scrolls the last columns off screen 1's right edge
    parked.settleOutput();
    Assert.equal(parked.output.name, workspaceMock.screens[1].name,
        { message: `the parked column at ${parked.getActualFrameGeometry()} was not re-attributed to screen 2` });
    return parked;
}

function getGridScreenName(world: World, client: MockKwinClient) {
    const window = getClientManager(world).findTiledWindow(client);
    Assert.assert(window !== null, { message: `${client} is not tiled` });
    return window!.column.grid.desktop.getScreen().name;
}

tests.register("Side by side: a column parked over the neighbour moved to another desktop stays on its screen", 10, () => {
    const config = getDefaultConfig();
    const { workspaceMock, world } = init(config, sideBySideScreens());
    const parked = parkColumnOverNeighbour(workspaceMock);

    parked.desktops = [workspaceMock.desktops[1]]; // e.g. KWin's "Window to Desktop 2"
    Assert.equal(getGridScreenName(world, parked), workspaceMock.screens[0].name,
        { message: "the column moved to desktop 2 was handed to the neighbouring screen" });
});

tests.register("Side by side: a column parked over the neighbour comes back from minimized on its screen", 10, () => {
    const config = getDefaultConfig();
    const { workspaceMock, world } = init(config, sideBySideScreens());
    const parked = parkColumnOverNeighbour(workspaceMock);

    // leaving the grid pulls the window back onto its own screen, so KWin attributes it there
    // again before it is restored
    parked.minimized = true;
    parked.minimized = false;
    Assert.equal(getGridScreenName(world, parked), workspaceMock.screens[0].name,
        { message: "the restored window was handed to the neighbouring screen" });
});
