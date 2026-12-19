// Installed apps use the manifest. In a tab, request fullscreen from a real
// tap, once per foreground session so the user can still exit deliberately.
export function enablePhoneFullscreen() {
    const root = document.documentElement;
    if (!document.fullscreenEnabled || !root.requestFullscreen) return;

    const phone = matchMedia('(pointer: coarse) and (max-width: 767px), (pointer: coarse) and (max-height: 540px) and (orientation: landscape)');
    const fullscreen = matchMedia('(display-mode: fullscreen)');
    let attempted = false;

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) attempted = false;
    });

    document.addEventListener('click', event => {
        if (attempted || !phone.matches || !event.isTrusted || document.hidden) return;
        if (document.fullscreenElement || fullscreen.matches) {
            attempted = true;
            return;
        }
        if (event.target.closest('input, textarea, select, [contenteditable], a, label')) return;
        if (navigator.userActivation && !navigator.userActivation.isActive) return;

        attempted = true;
        // Browsers can decline fullscreen, e.g. inside a restricted webview.
        root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    }, { capture: true });
}
