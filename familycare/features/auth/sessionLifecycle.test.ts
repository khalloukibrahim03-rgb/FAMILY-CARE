import { createSessionHydrationGuard } from "./sessionLifecycle";

describe("session hydration guard", () => {
  it("applies the stored session when no auth event has arrived", () => {
    const onSession = jest.fn();
    const onInitialized = jest.fn();
    const guard = createSessionHydrationGuard(onSession, onInitialized);

    guard.handleInitialSession(null);
    guard.finishInitialization();

    expect(onSession).toHaveBeenCalledTimes(1);
    expect(onSession).toHaveBeenCalledWith(null);
    expect(onInitialized).toHaveBeenCalledTimes(1);
  });

  it("does not let a late getSession result overwrite a newer auth event", () => {
    const onSession = jest.fn();
    const guard = createSessionHydrationGuard(onSession, jest.fn());
    const newerSession = { user: { id: "new-user" } } as never;

    guard.handleAuthEvent(newerSession);
    guard.handleInitialSession(null);

    expect(onSession).toHaveBeenCalledTimes(1);
    expect(onSession).toHaveBeenCalledWith(newerSession);
  });

  it("ignores callbacks after the provider has unmounted", () => {
    const onSession = jest.fn();
    const onInitialized = jest.fn();
    const guard = createSessionHydrationGuard(onSession, onInitialized);
    guard.dispose();

    guard.handleAuthEvent(null);
    guard.handleInitialSession(null);
    guard.finishInitialization();

    expect(onSession).not.toHaveBeenCalled();
    expect(onInitialized).not.toHaveBeenCalled();
  });
});
