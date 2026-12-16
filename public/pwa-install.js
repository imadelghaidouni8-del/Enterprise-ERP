(function () {
    let deferredPrompt = null;
    let isInstalled = false;
    const ua = (typeof navigator !== 'undefined' ? navigator.userAgent : '').toLowerCase();
    const isIOS = /iphone|ipad|ipod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const inIframe = (() => {
        try {
            return window.self !== window.top;
        } catch {
            return true;
        }
    })();

    function checkInstalled() {
        return (
            (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
            window.navigator.standalone === true
        );
    }

    function registerServiceWorker() {
        if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((err) => {
                console.warn('Service worker registration skipped:', err && err.message ? err.message : err);
            });
        });
    }

    function ensureInstallGuideModal() {
        if (document.getElementById('erp-pwa-guide-modal')) return;
        const modal = document.createElement('div');
        modal.id = 'erp-pwa-guide-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-labelledby', 'erp-pwa-guide-title');
        modal.className = 'erp-modal-backdrop fixed inset-0 bg-[#020612]/85 backdrop-blur-md hidden items-center justify-center z-[90] p-4 overflow-y-auto no-print';
        modal.addEventListener('click', (event) => {
            if (event.target === modal) closePWAGuideModal();
        });

        modal.innerHTML = `
            <div class="erp-modal-dialog backdrop-blur-2xl bg-[#0a1226]/95 border border-blue-400/25 rounded-2xl shadow-2xl w-[95%] max-w-md mx-auto p-6 space-y-5 text-white">
                <div class="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
                    <div class="flex items-center gap-2.5">
                        <div class="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-400/30 text-blue-300 flex items-center justify-center shrink-0">
                            <i data-lucide="smartphone" class="w-5 h-5" aria-hidden="true"></i>
                        </div>
                        <h3 id="erp-pwa-guide-title" class="text-base font-bold text-white">Install Enterprise-ERP App</h3>
                    </div>
                    <button type="button" onclick="closePWAGuideModal()" class="h-9 w-9 -mr-1.5 rounded-xl inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors" aria-label="Close install instructions">
                        <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
                    </button>
                </div>
                <div id="erp-pwa-guide-body" class="space-y-3 text-xs sm:text-sm text-slate-200 leading-relaxed"></div>
                <div class="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/10">
                    <button type="button" onclick="closePWAGuideModal()" class="h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-all duration-200 active:scale-95">
                        Got it
                    </button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        if (window.lucide) window.lucide.createIcons();
    }

    function openPWAGuideModal() {
        ensureInstallGuideModal();
        const modal = document.getElementById('erp-pwa-guide-modal');
        const body = document.getElementById('erp-pwa-guide-body');
        if (!modal || !body) return;

        if (isIOS) {
            body.innerHTML = `
                <p class="text-slate-200">Install Enterprise-ERP directly on your iPhone or iPad home screen:</p>
                <ol class="space-y-2 rounded-xl border border-white/10 bg-white/[0.04] p-4 text-xs text-slate-200 list-decimal list-inside">
                    <li>Tap the <strong class="text-white">Share</strong> icon in the Safari toolbar.</li>
                    <li>Scroll down and choose <strong class="text-white">Add to Home Screen</strong>.</li>
                    <li>Tap <strong class="text-white">Add</strong> to launch Enterprise-ERP as a standalone app.</li>
                </ol>
            `;
        } else if (inIframe) {
            body.innerHTML = `
                <p class="text-slate-200">Browser security blocks direct one-click app installation while inside an embedded preview frame.</p>
                <ol class="space-y-2 rounded-xl border border-white/10 bg-white/[0.04] p-4 text-xs text-slate-200 list-decimal list-inside">
                    <li>Open the app URL directly in a standalone Chrome, Edge, or Safari browser tab.</li>
                    <li>Click <strong class="text-white">Install App</strong> or select the install icon in your browser's address bar.</li>
                </ol>
            `;
        } else {
            body.innerHTML = `
                <p class="text-slate-200">You can install Enterprise-ERP as a dedicated desktop or mobile app:</p>
                <ol class="space-y-2 rounded-xl border border-white/10 bg-white/[0.04] p-4 text-xs text-slate-200 list-decimal list-inside">
                    <li>In <strong class="text-white">Chrome or Edge</strong>, click the install monitor icon in the right side of the address bar or open browser menu &rarr; <strong class="text-white">Install Enterprise-ERP</strong>.</li>
                    <li>On <strong class="text-white">Android</strong>, tap the browser menu &rarr; <strong class="text-white">Add to Home screen</strong> / <strong class="text-white">Install app</strong>.</li>
                </ol>
            `;
        }

        if (modal._closeTimer) {
            clearTimeout(modal._closeTimer);
            modal._closeTimer = null;
        }
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        requestAnimationFrame(() => modal.classList.add('is-open'));
        if (window.lucide) window.lucide.createIcons();
    }

    function closePWAGuideModal() {
        const modal = document.getElementById('erp-pwa-guide-modal');
        if (!modal || modal.classList.contains('hidden')) return;
        modal.classList.remove('is-open');
        const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        modal._closeTimer = setTimeout(() => {
            modal.classList.remove('flex');
            modal.classList.add('hidden');
            modal._closeTimer = null;
        }, reduced ? 0 : 200);
    }

    function syncInstallButtons() {
        isInstalled = checkInstalled();
        const buttons = document.querySelectorAll('[data-pwa-install-btn]');
        buttons.forEach((btn) => {
            if (isInstalled) {
                btn.classList.add('hidden');
                return;
            }
            btn.classList.remove('hidden');
            const label = btn.querySelector('[data-pwa-install-label]');
            if (label) {
                if (deferredPrompt) {
                    label.textContent = 'Install App';
                } else if (isIOS) {
                    label.textContent = 'Install on iOS';
                } else {
                    label.textContent = 'Install App';
                }
            }
        });
    }

    async function triggerPWAInstall() {
        if (checkInstalled()) {
            syncInstallButtons();
            return false;
        }
        if (deferredPrompt) {
            try {
                await deferredPrompt.prompt();
                const choice = await deferredPrompt.userChoice;
                if (choice && choice.outcome === 'accepted') {
                    isInstalled = true;
                    deferredPrompt = null;
                    syncInstallButtons();
                    return true;
                }
            } catch (err) {
                console.warn('PWA install prompt error:', err && err.message ? err.message : err);
            }
            return false;
        }
        openPWAGuideModal();
        return false;
    }

    function ensureOfflineIndicator() {
        let badge = document.getElementById('erp-offline-indicator');
        if (!badge) {
            badge = document.createElement('div');
            badge.id = 'erp-offline-indicator';
            badge.setAttribute('role', 'status');
            badge.setAttribute('aria-live', 'polite');
            badge.className = 'fixed bottom-4 left-4 z-[85] hidden items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/95 px-3.5 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur-md no-print';
            badge.innerHTML = '<i data-lucide="wifi-off" class="w-3.5 h-3.5 shrink-0" aria-hidden="true"></i><span>Offline Mode — Cached app shell active</span>';
            document.body.appendChild(badge);
            if (window.lucide) window.lucide.createIcons();
        }
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
        badge.classList.toggle('hidden', !offline);
        badge.classList.toggle('flex', offline);
    }

    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();
        deferredPrompt = event;
        syncInstallButtons();
    });

    window.addEventListener('appinstalled', () => {
        isInstalled = true;
        deferredPrompt = null;
        syncInstallButtons();
        closePWAGuideModal();
    });

    window.addEventListener('online', ensureOfflineIndicator);
    window.addEventListener('offline', ensureOfflineIndicator);
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') closePWAGuideModal();
    });

    registerServiceWorker();

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            syncInstallButtons();
            ensureOfflineIndicator();
        });
    } else {
        syncInstallButtons();
        ensureOfflineIndicator();
    }

    Object.assign(window, {
        triggerPWAInstall,
        openPWAGuideModal,
        closePWAGuideModal,
        syncPWAInstallButtons: syncInstallButtons
    });
})();
