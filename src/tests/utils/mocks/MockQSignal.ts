class MockQSignal<T extends unknown[]> {
    public readonly __brand = "QSignal";

    private readonly handlers = new Set<(...args: [...T]) => void>();

    public connect(handler: (...args: [...T]) => void) {
        this.handlers.add(handler);
    };

    public disconnect(handler: (...args: [...T]) => void) {
        this.handlers.delete(handler);
    };

    // Like Qt, a handler connected while the signal is being emitted is only called from the next
    // emission on, and one disconnected meanwhile is not called any more. Iterating the live set
    // would call a newly connected handler right away: restoring a minimized tiled window then
    // never finishes, as each state change connects a handler to `minimizedChanged`.
    public fire(...args: [...T]) {
        for (const handler of Array.from(this.handlers)) {
            if (this.handlers.has(handler)) {
                handler(...args);
            }
        }
    }
}
