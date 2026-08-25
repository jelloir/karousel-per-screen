class MockWorkspace {
    public readonly __brand = "Workspace";

    public activities = ["test-activity"];
    public desktops: KwinDesktop[] = [
        { __brand: "KwinDesktop", id: "desktop1", name: "Desktop 1" },
        { __brand: "KwinDesktop", id: "desktop2", name: "Desktop 2" },
    ];
    public currentActivity = this.activities[0];
    public screens: Output[];
    // Real KWin's active screen follows the mouse pointer. This mock moves it with the focused
    // window instead; tests about the difference set it directly, as if the pointer had moved.
    public activeScreen: Output;
    public readonly windows: MockKwinClient[] = [];
    public cursorPos = new MockQmlPoint(0, 0);

    private _currentDesktop = this.desktops[0];
    private _activeWindow: KwinClient|null = null;
    // the desktop each screen shows, once `enablePerScreenDesktops` has been called
    private shownDesktops: Map<string, KwinDesktop>|null = null;

    // KWin 6.7+ only; left undefined to stand in for older KWin
    public currentDesktopForScreen?: (output: Output) => KwinDesktop|null;

    // Stands in for KWin 6.7 with "Switch desktops independently for each screen" enabled.
    public enablePerScreenDesktops() {
        this.shownDesktops = new Map(this.screens.map(s => [s.name, this._currentDesktop]));
        this.currentDesktopForScreen = (output: Output) => this.shownDesktops!.get(output.name) ?? null;
    }

    // switches one screen's desktop, like the Pager or "Switch to Desktop N" on that screen
    public setCurrentDesktopForScreen(desktop: KwinDesktop, output: Output) {
        console.assert(this.shownDesktops !== null, "per-screen desktops are not enabled");
        this.shownDesktops!.set(output.name, desktop);
        this.currentDesktopChanged.fire();
    }

    constructor(screenGeometries: MockQmlRect[] = [screen]) {
        this.screens = MockWorkspace.makeScreens(screenGeometries);
        this.activeScreen = this.screens[0];
    }

    private static makeScreens(screenGeometries: MockQmlRect[]): Output[] {
        return screenGeometries.map((geometry, index) => ({
            __brand: "Output" as const,
            name: `screen${index + 1}`,
            geometry: geometry,
        }));
    }

    public readonly currentDesktopChanged = new MockQSignal<[]>();
    public readonly windowAdded = new MockQSignal<[KwinClient]>();
    public readonly windowRemoved = new MockQSignal<[KwinClient]>();
    public readonly windowActivated = new MockQSignal<[KwinClient|null]>();
    public readonly screensChanged = new MockQSignal<[]>();
    public readonly activitiesChanged = new MockQSignal<[]>();
    public readonly desktopsChanged = new MockQSignal<[]>();
    public readonly currentActivityChanged = new MockQSignal<[]>();
    public readonly virtualScreenSizeChanged = new MockQSignal<[]>();

    public clientArea(option: ClientAreaOption, output: Output, kwinDesktop: KwinDesktop) {
        return this.getKnownOutput(output).geometry;
    }

    // Resolves an `Output` to the one this mock owns, so a stale object can't leak through.
    private getKnownOutput(output: Output|null|undefined) {
        if (output === null || output === undefined) {
            return this.activeScreen;
        }
        return this.screens.find(s => s.name === output.name) ?? this.activeScreen;
    }

    // The screen showing the biggest part of `frame`, or null if it is outside all of them,
    // e.g. a column scrolled out of view.
    public getOutputForGeometry(frame: QmlRect): Output|null {
        let bestOutput: Output|null = null;
        let bestArea = 0;
        for (const output of this.screens) {
            const area = rectIntersectionArea(frame, output.geometry);
            if (area > bestArea) {
                bestArea = area;
                bestOutput = output;
            }
        }
        return bestOutput;
    }

    // where KWin moved each window from when its screen was disconnected, to move it back
    private readonly evacuatedFrames = new Map<MockKwinClient, { screenName: string, frame: MockQmlRect }>();

    // Simulates plugging or unplugging monitors. Screens keep their `screenN` name.
    //
    // Like KWin, this moves the windows of a disconnected screen onto a remaining one, and back
    // when the screen is connected again, before announcing the change with `screensChanged`.
    public setScreens(screenGeometries: MockQmlRect[]) {
        this.screens = MockWorkspace.makeScreens(screenGeometries);
        this.activeScreen = this.screens.find(s => s.name === this.activeScreen.name) ?? this.screens[0];
        for (const window of this.windows) {
            const evacuated = this.evacuatedFrames.get(window);
            if (evacuated !== undefined && this.screens.some(s => s.name === evacuated.screenName)) {
                this.evacuatedFrames.delete(window);
                window.frameGeometry = evacuated.frame;
            } else if (!this.screens.some(s => s.name === window.output.name)) {
                const oldScreen = window.output.geometry;
                const newScreen = this.activeScreen.geometry;
                const frame = window.getActualFrameGeometry();
                if (evacuated === undefined) {
                    this.evacuatedFrames.set(window, { screenName: window.output.name, frame: frame.clone() });
                }
                window.frameGeometry = new MockQmlRect(
                    frame.x - oldScreen.x + newScreen.x,
                    frame.y - oldScreen.y + newScreen.y,
                    frame.width,
                    frame.height,
                );
            }
        }
        if (this.shownDesktops !== null) {
            for (const output of this.screens) {
                if (!this.shownDesktops.has(output.name)) {
                    this.shownDesktops.set(output.name, this.currentDesktop);
                }
            }
        }
        this.screensChanged.fire();
    }

    public raiseWindow(kwinClient: KwinClient) {}

    public createWindows(...kwinClients: MockKwinClient[]) {
        for (const kwinClient of kwinClients) {
            this.windows.push(kwinClient);
            this.windowAdded.fire(kwinClient);
            this.activeWindow = kwinClient;
        }
    }

    public createClients(n: number) {
        return this.createClientsWithWidths(...Array(n).fill(100));
    }

    public createClientsWithFrames(...frames: MockQmlRect[]) {
        const clients = frames.map(rect => new MockKwinClient(rect));
        clients.forEach((client, index) => client.caption = `Client ${index}`);
        this.createWindows(...clients);
        return clients;
    }

    public createClientsWithWidths(...widths: number[]) {
        return this.createClientsWithFrames(...widths.map(width => new MockQmlRect(randomInt(100), randomInt(100), width, 100+randomInt(400))));
    }

    public removeWindow(window: MockKwinClient) {
        this.activeWindow = null;
        runReorder(
            () => this.windows.splice(this.windows.indexOf(window), 1),
            () => this.windowRemoved.fire(window),
        );
        if (this.activeWindow === null) {
            activateRandomWindowOnDesktop(this.currentDesktop);
        };
    }

    public moveWindow(window: MockKwinClient, ...deltas: QmlPoint[]) {
        const frame = window.getFrameGeometryCopy();
        window.move = true;
        window.interactiveMoveResizeStarted.fire();

        for (const delta of deltas) {
            if (delta.x !== 0) {
                frame.x += delta.x;
            }
            if (delta.y !== 0) {
                frame.y += delta.y;
            }
            runOneOf(
                () => window.getActualFrameGeometry().set(frame),
                () => window.frameGeometry = frame,
            );
        }

        window.move = false;
        window.interactiveMoveResizeFinished.fire();
    }

    public resizeWindow(window: MockKwinClient, edgeResize: boolean, leftEdge: boolean, topEdge: boolean, ...deltas: QmlSize[]) {
        const frame = window.getFrameGeometryCopy();
        if (edgeResize) {
            this.cursorPos = new MockQmlPoint(
                leftEdge ? frame.x : rectRight(frame),
                topEdge ? frame.y : rectBottom(frame),
            );
        } else {
            this.cursorPos = new MockQmlPoint(
                Math.round(frame.x + frame.width/2),
                Math.round(frame.y + frame.height/2),
            );
        }
        window.resize = true;
        window.interactiveMoveResizeStarted.fire();

        for (const delta of deltas) {
            if (delta.width !== 0) {
                frame.width += delta.width;
                if (leftEdge) {
                    frame.x -= delta.width;
                }
            }
            if (delta.height !== 0) {
                frame.height += delta.height;
                if (topEdge) {
                    frame.y -= delta.height;
                }
            }
            runOneOf(
                () => window.getActualFrameGeometry().set(frame),
                () => window.frameGeometry = frame,
            );
        }

        window.resize = false;
        window.interactiveMoveResizeFinished.fire();
    }

    // with per-screen desktops, the desktop of the active screen, which is also the one a plain
    // "Switch to Desktop N" changes
    public get currentDesktop() {
        if (this.shownDesktops !== null) {
            return this.shownDesktops.get(this.activeScreen.name) ?? this._currentDesktop;
        }
        return this._currentDesktop;
    }

    public set currentDesktop(currentDesktop: KwinDesktop) {
        if (this.shownDesktops !== null) {
            this.shownDesktops.set(this.activeScreen.name, currentDesktop);
        } else {
            this._currentDesktop = currentDesktop;
        }
        this.currentDesktopChanged.fire();
    }

    public get activeWindow() {
        return this._activeWindow;
    }

    public set activeWindow(activeWindow: KwinClient|null) {
        this._activeWindow = activeWindow;
        if (activeWindow !== null) {
            // the screen the user is working on is the one holding the focused window
            this.activeScreen = this.getKnownOutput(activeWindow.output);
        }
        this.windowActivated.fire(activeWindow);
    }
}
