(function () {
    const COOKIE_CONSENT_KEY = 'erp-cookie-consent';
    let lastFocusedElement = null;

    const LEGAL_DOCS = {
        privacy: {
            tabLabel: 'Privacy Policy',
            title: 'Privacy Policy (سياسة الخصوصية)',
            updated: 'Effective Date: December 15, 2026',
            bodyHtml: `
                <div class="space-y-4 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    <p class="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Enterprise Global SARL operates <strong>Enterprise-ERP</strong>, an inventory, profit analytics, and warehouse operations platform denominated in Moroccan Dirham (DH).
                    </p>
                    <section class="space-y-1.5">
                        <h4 class="font-bold text-slate-900 dark:text-white">1. Data Minimization &amp; Information We Collect</h4>
                        <p>We collect only the business and account data strictly necessary to provide the service:</p>
                        <ul class="list-disc pl-5 space-y-1 text-xs sm:text-sm">
                            <li><strong>Account Credentials:</strong> Your company email address and encrypted authentication credentials managed via Supabase Auth.</li>
                            <li><strong>Business &amp; Ledger Records:</strong> Product names, quantities, cost/selling prices, stock movements, expenses, branch names, and company invoice preferences.</li>
                            <li><strong>Client Credit Details:</strong> Client name and phone number only when you record a partial or unpaid credit sale for debt collection and receipt printing.</li>
                        </ul>
                        <p class="text-xs text-slate-600 dark:text-slate-300">We do not collect behavioral ad profiles, third-party analytics telemetry, or unrelated personal data.</p>
                    </section>
                    <section class="space-y-1.5">
                        <h4 class="font-bold text-slate-900 dark:text-white">2. How We Store &amp; Protect Your Data</h4>
                        <p>All business records are stored in Supabase PostgreSQL with Row-Level Security (RLS) policies ensuring each authenticated account can read, update, and delete only its own records. All traffic is encrypted in transit via HTTPS/TLS.</p>
                    </section>
                    <section class="space-y-1.5">
                        <h4 class="font-bold text-slate-900 dark:text-white">3. No Third-Party Tracking or Data Selling</h4>
                        <p>We never sell, rent, or trade your commercial inventory, sales, client credit, or contact data to advertisers, brokers, or third-party trackers.</p>
                    </section>
                    <section class="space-y-1.5">
                        <h4 class="font-bold text-slate-900 dark:text-white">4. Your Privacy Rights &amp; Controls</h4>
                        <ul class="list-disc pl-5 space-y-1 text-xs sm:text-sm">
                            <li><strong>Access &amp; Portability:</strong> Export your financial, stock movement, and client credit records anytime in CSV format from Profit Analytics, Stock Movements, and Client Credits.</li>
                            <li><strong>Email Opt-Out:</strong> Manage or unsubscribe from optional notification emails in Settings.</li>
                            <li><strong>Permanent Erasure:</strong> Use <em>Delete Account &amp; All My Data</em> in Settings to permanently erase your ERP records and request complete auth profile removal.</li>
                        </ul>
                    </section>
                    <section class="space-y-1.5">
                        <h4 class="font-bold text-slate-900 dark:text-white">5. Privacy Contact</h4>
                        <p class="text-xs sm:text-sm">For privacy or data protection requests, contact our Data Protection Officer at <span class="font-mono font-semibold">support@enterprise-erp.ma</span>.</p>
                    </section>
                </div>
            `
        },
        terms: {
            tabLabel: 'Terms of Service',
            title: 'Terms of Service (شروط الاستخدام)',
            updated: 'Effective Date: December 15, 2026',
            bodyHtml: `
                <div class="space-y-4 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    <section class="space-y-1.5">
                        <h4 class="font-bold text-slate-900 dark:text-white">1. Acceptance &amp; Eligibility</h4>
                        <p>By creating an account or accessing Enterprise-ERP, you confirm that you are at least 18 years old, have authority to represent your business entity, and agree to these Terms of Service and our Privacy Policy.</p>
                    </section>
                    <section class="space-y-1.5">
                        <h4 class="font-bold text-slate-900 dark:text-white">2. Authorized Business Use</h4>
                        <p>Enterprise-ERP provides tools for inventory tracking, margin calculations, warehouse stock movements, client credit tracking, expense logging, and printable receipts in Moroccan Dirham (DH). You retain full ownership of all business records you enter.</p>
                    </section>
                    <section class="space-y-1.5">
                        <h4 class="font-bold text-slate-900 dark:text-white">3. Account Security &amp; Acceptable Use</h4>
                        <p>You are responsible for safeguarding your login password and ensuring only authorized personnel access your company workspace. Automated abuse, unauthorized access attempts, or unlawful activity are strictly prohibited.</p>
                    </section>
                    <section class="space-y-1.5">
                        <h4 class="font-bold text-slate-900 dark:text-white">4. Financial &amp; Accounting Responsibility</h4>
                        <p>Enterprise-ERP assists with operational calculations (Gross Profit, Net Profit, remaining credit balances). You remain responsible for verifying statutory tax, VAT, and fiscal compliance under Moroccan commercial law before filing official financial statements.</p>
                    </section>
                    <section class="space-y-1.5">
                        <h4 class="font-bold text-slate-900 dark:text-white">5. Open-Source Assets &amp; Service Availability</h4>
                        <p>Our interface uses open-source Google Fonts (Plus Jakarta Sans, JetBrains Mono) and Lucide icons. Your data is automatically synced to Supabase, and you can also download CSV reports directly from Profit Analytics, Stock Movements, and Client Credits.</p>
                    </section>
                </div>
            `
        },
        refund: {
            tabLabel: 'Refund Policy',
            title: 'Refund Policy (سياسة الاسترجاع)',
            updated: 'Effective Date: December 15, 2026',
            bodyHtml: `
                <div class="space-y-4 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    <section class="space-y-1.5">
                        <h4 class="font-bold text-slate-900 dark:text-white">1. Transparent Pricing &amp; Zero Hidden Fees</h4>
                        <p>All Enterprise-ERP workspace plans are displayed transparently with exact pricing in Moroccan Dirham (DH) prior to any payment. There are zero hidden setup charges, surprise auto-upgrades, or cancellation penalty fees.</p>
                    </section>
                    <section class="space-y-1.5">
                        <h4 class="font-bold text-slate-900 dark:text-white">2. 14-Day Refund Guarantee</h4>
                        <p>For any paid Enterprise-ERP workspace subscription or license upgrade, you may request a full 100% refund within <strong>14 calendar days</strong> of your initial payment if the software does not meet your operational needs.</p>
                    </section>
                    <section class="space-y-1.5">
                        <h4 class="font-bold text-slate-900 dark:text-white">3. Straightforward Cancellation</h4>
                        <p>You may cancel any active paid plan at any time without friction. Upon cancellation, you will not be billed for subsequent periods and retain full ability to export your CSV reports.</p>
                    </section>
                    <section class="space-y-1.5">
                        <h4 class="font-bold text-slate-900 dark:text-white">4. How to Request a Refund</h4>
                        <p>Send your company account email and invoice reference to <span class="font-mono font-semibold">billing@enterprise-erp.ma</span>. Approved refunds are processed within 5–7 business days back to the original payment method.</p>
                    </section>
                </div>
            `
        },
        cookies: {
            tabLabel: 'Cookie Policy',
            title: 'Cookie Policy (سياسة ملفات تعريف الارتباط)',
            updated: 'Effective Date: December 15, 2026',
            bodyHtml: `
                <div class="space-y-4 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    <section class="space-y-1.5">
                        <h4 class="font-bold text-slate-900 dark:text-white">1. Strictly Necessary vs. Preference Storage</h4>
                        <p>Enterprise-ERP uses browser storage (<span class="font-mono">localStorage</span>) solely for security and optional interface ergonomics. We do <strong>not</strong> load third-party advertising cookies, tracking pixels, or cross-site profiling scripts.</p>
                    </section>
                    <div class="overflow-x-auto rounded-xl border border-slate-900/15 dark:border-white/15">
                        <table class="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr class="bg-slate-900/5 dark:bg-white/10 border-b border-slate-900/10 dark:border-white/10 font-semibold text-slate-900 dark:text-white">
                                    <th class="px-3.5 py-2.5">Storage Key</th>
                                    <th class="px-3.5 py-2.5">Category</th>
                                    <th class="px-3.5 py-2.5">Purpose</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-slate-900/10 dark:divide-white/10">
                                <tr>
                                    <td class="px-3.5 py-2.5 font-mono">sb-*-auth-token</td>
                                    <td class="px-3.5 py-2.5 font-semibold text-emerald-700 dark:text-emerald-300">Strictly Necessary</td>
                                    <td class="px-3.5 py-2.5">Maintains your authenticated Supabase user session securely.</td>
                                </tr>
                                <tr>
                                    <td class="px-3.5 py-2.5 font-mono">erp-cookie-consent</td>
                                    <td class="px-3.5 py-2.5 font-semibold text-emerald-700 dark:text-emerald-300">Strictly Necessary</td>
                                    <td class="px-3.5 py-2.5">Remembers your GDPR consent decision so we do not re-prompt unnecessarily.</td>
                                </tr>
                                <tr>
                                    <td class="px-3.5 py-2.5 font-mono">erp-theme / erp-sidebar-collapsed</td>
                                    <td class="px-3.5 py-2.5 font-semibold text-blue-700 dark:text-blue-300">Optional Preferences</td>
                                    <td class="px-3.5 py-2.5">Remembers Light/Dark appearance and desktop sidebar collapse state.</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                    <section class="space-y-1.5">
                        <h4 class="font-bold text-slate-900 dark:text-white">2. Managing Your Choice</h4>
                        <p>You can review or change your storage preferences at any time using the button below.</p>
                        <button type="button" onclick="openCookieSettingsFromLegal()" class="h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 bg-slate-900/5 hover:bg-slate-900/10 text-slate-900 border border-slate-900/15 dark:bg-white/10 dark:hover:bg-white/15 dark:text-white dark:border-white/15 transition-colors">
                            Update Cookie Preferences
                        </button>
                    </section>
                </div>
            `
        }
    };

    function getCookieConsent() {
        try {
            const raw = localStorage.getItem(COOKIE_CONSENT_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object' && parsed.essential === true) {
                return parsed;
            }
        } catch {
            // Ignore malformed storage values
        }
        return null;
    }

    function saveCookieConsent(allowPreferences, mode) {
        const payload = {
            version: 1,
            essential: true,
            preferences: Boolean(allowPreferences),
            mode: mode || (allowPreferences ? 'all' : 'essential'),
            updatedAt: new Date().toISOString()
        };
        try {
            localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(payload));
            if (!payload.preferences) {
                localStorage.removeItem('erp-sidebar-collapsed');
                localStorage.removeItem('erp-theme');
            }
        } catch {
            // Ignore storage quota errors
        }
        hideCookieBanner();
        window.dispatchEvent(new CustomEvent('erp:cookie-consent-updated', { detail: payload }));
        return payload;
    }

    function ensureLegalModal() {
        if (document.getElementById('erp-legal-modal')) return;
        const modal = document.createElement('div');
        modal.id = 'erp-legal-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-labelledby', 'erp-legal-modal-title');
        modal.className = 'erp-modal-backdrop fixed inset-0 bg-stone-950/75 dark:bg-[#1c1917]/85 backdrop-blur-md hidden flex items-center justify-center z-[70] p-4 overflow-y-auto no-print';
        modal.addEventListener('click', (event) => {
            if (event.target === modal) closeLegalModal();
        });

        modal.innerHTML = `
            <div class="erp-modal-dialog backdrop-blur-2xl bg-white dark:bg-stone-900/95 rounded-2xl shadow-lg w-[95%] max-w-2xl mx-auto p-6 max-h-[88vh] flex flex-col border border-slate-200/80 dark:border-white/10 text-[#0f172a] dark:text-[#fafaf9]">
                <div class="flex items-start justify-between gap-3 border-b border-slate-200/80 dark:border-white/10 pb-4 shrink-0">
                    <div>
                        <h3 id="erp-legal-modal-title" class="text-lg font-bold leading-snug text-[#0f172a] dark:text-[#fafaf9]">Legal &amp; Compliance</h3>
                        <p id="erp-legal-modal-updated" class="text-xs text-slate-500 dark:text-[#a8a29e] mt-0.5"></p>
                    </div>
                    <button id="erp-legal-close-btn" type="button" onclick="closeLegalModal()" class="h-9 w-9 -mr-1.5 rounded-xl inline-flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-900/5 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/10 transition-colors shrink-0" aria-label="Close legal policy modal">
                        <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
                    </button>
                </div>
                <div role="tablist" aria-label="Legal documents" class="flex flex-wrap gap-2 py-3 border-b border-slate-900/10 dark:border-white/10 shrink-0">
                    <button type="button" role="tab" data-legal-tab="privacy" onclick="openLegalModal('privacy')" class="h-8 px-3 rounded-lg text-xs font-semibold border transition-colors">Privacy Policy</button>
                    <button type="button" role="tab" data-legal-tab="terms" onclick="openLegalModal('terms')" class="h-8 px-3 rounded-lg text-xs font-semibold border transition-colors">Terms of Service</button>
                    <button type="button" role="tab" data-legal-tab="refund" onclick="openLegalModal('refund')" class="h-8 px-3 rounded-lg text-xs font-semibold border transition-colors">Refund Policy</button>
                    <button type="button" role="tab" data-legal-tab="cookies" onclick="openLegalModal('cookies')" class="h-8 px-3 rounded-lg text-xs font-semibold border transition-colors">Cookie Policy</button>
                </div>
                <div id="erp-legal-modal-body" class="py-4 overflow-y-auto flex-1 pr-1"></div>
                <div class="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-900/10 dark:border-white/10 shrink-0">
                    <button type="button" onclick="openCookieSettingsFromLegal()" class="h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 text-slate-700 hover:text-slate-900 bg-slate-900/5 hover:bg-slate-900/10 dark:text-slate-200 dark:hover:text-white dark:bg-white/10 dark:hover:bg-white/15 border border-slate-900/10 dark:border-white/10 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-95">
                        Cookie Preferences
                    </button>
                    <button type="button" onclick="closeLegalModal()" class="ios-liquid-btn ios-liquid-primary h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center">
                        Close
                    </button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        if (window.lucide) window.lucide.createIcons();
    }

    function openLegalModal(docKey = 'privacy') {
        ensureLegalModal();
        const modal = document.getElementById('erp-legal-modal');
        const key = LEGAL_DOCS[docKey] ? docKey : 'privacy';
        const doc = LEGAL_DOCS[key];

        if (modal.classList.contains('hidden')) {
            lastFocusedElement = document.activeElement;
        }

        const titleEl = document.getElementById('erp-legal-modal-title');
        const updatedEl = document.getElementById('erp-legal-modal-updated');
        const bodyEl = document.getElementById('erp-legal-modal-body');

        if (titleEl) titleEl.textContent = doc.title;
        if (updatedEl) updatedEl.textContent = doc.updated;
        if (bodyEl) {
            bodyEl.innerHTML = doc.bodyHtml;
            bodyEl.scrollTop = 0;
        }

        modal.querySelectorAll('[data-legal-tab]').forEach((tabBtn) => {
            const isActive = tabBtn.getAttribute('data-legal-tab') === key;
            tabBtn.setAttribute('aria-selected', isActive ? 'true' : 'false');
            tabBtn.className = isActive
                ? 'h-8 px-3 rounded-lg text-xs font-semibold border border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300 transition-colors'
                : 'h-8 px-3 rounded-lg text-xs font-semibold border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] text-slate-600 dark:text-[#a8a29e] hover:bg-slate-100 dark:hover:bg-white/10 transition-colors';
        });

        if (modal._closeTimer) {
            clearTimeout(modal._closeTimer);
            modal._closeTimer = null;
        }
        modal.classList.remove('hidden');
        requestAnimationFrame(() => modal.classList.add('is-open'));
        if (window.lucide) window.lucide.createIcons();
        const closeBtn = document.getElementById('erp-legal-close-btn');
        if (closeBtn) closeBtn.focus();
    }

    function closeLegalModal() {
        const modal = document.getElementById('erp-legal-modal');
        if (!modal || modal.classList.contains('hidden')) return;
        modal.classList.remove('is-open');
        const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const finishClose = () => {
            modal.classList.add('hidden');
            modal._closeTimer = null;
        };
        if (reduced) {
            finishClose();
        } else {
            if (modal._closeTimer) clearTimeout(modal._closeTimer);
            modal._closeTimer = setTimeout(finishClose, 200);
        }
        if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
            lastFocusedElement.focus();
            lastFocusedElement = null;
        }
    }

    function ensureCookieBanner() {
        if (document.getElementById('erp-cookie-banner')) return;
        const banner = document.createElement('section');
        banner.id = 'erp-cookie-banner';
        banner.setAttribute('role', 'region');
        banner.setAttribute('aria-label', 'Cookie and storage consent');
        banner.className = 'fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-3xl backdrop-blur-2xl bg-white dark:bg-stone-900/95 border border-slate-200/80 dark:border-white/10 rounded-2xl shadow-lg p-4 sm:p-5 text-[#0f172a] dark:text-[#fafaf9] hidden no-print';

        const existing = getCookieConsent();
        const prefChecked = existing ? Boolean(existing.preferences) : false;

        banner.innerHTML = `
            <div class="space-y-4">
                <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div class="space-y-1 flex-1 min-w-0">
                        <div class="flex items-center gap-2">
                            <i data-lucide="shield-check" class="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true"></i>
                            <h2 class="text-sm font-bold text-[#0f172a] dark:text-[#fafaf9]">Privacy &amp; Storage Preferences</h2>
                        </div>
                        <p class="text-xs leading-relaxed text-slate-600 dark:text-[#a8a29e]">
                            Enterprise-ERP uses strictly necessary storage for secure sign-in and optional preference storage for your theme and layout. Zero third-party ads or tracking cookies are used.
                            <button type="button" onclick="openLegalModal('cookies')" class="underline font-semibold text-amber-700 dark:text-amber-400 hover:opacity-80 ml-1">Cookie Policy</button>
                        </p>
                    </div>
                    <div class="flex flex-wrap items-center gap-2 shrink-0">
                        <button type="button" onclick="rejectOptionalCookies()" class="h-9 px-3.5 rounded-xl text-xs font-semibold border border-slate-900/15 dark:border-white/15 bg-slate-900/5 hover:bg-slate-900/10 dark:bg-white/10 dark:hover:bg-white/15 text-slate-800 dark:text-slate-100 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-95">
                            Essential Only
                        </button>
                        <button type="button" id="erp-cookie-customize-btn" onclick="toggleCookieCustomizePanel()" aria-expanded="false" aria-controls="erp-cookie-customize-panel" class="h-9 px-3.5 rounded-xl text-xs font-semibold border border-slate-900/15 dark:border-white/15 bg-transparent hover:bg-slate-900/5 dark:hover:bg-white/10 text-slate-800 dark:text-slate-100 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-95">
                            Customize
                        </button>
                        <button type="button" onclick="acceptAllCookies()" class="ios-liquid-btn ios-liquid-primary h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center">
                            Accept All
                        </button>
                    </div>
                </div>
                <div id="erp-cookie-customize-panel" class="hidden pt-3 border-t border-slate-900/10 dark:border-white/10 space-y-3">
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div class="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.04] p-3 flex items-start justify-between gap-3">
                            <div>
                                <div class="font-semibold text-slate-900 dark:text-white">Strictly Necessary Storage</div>
                                <p class="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">Authentication session and consent status.</p>
                            </div>
                            <span class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 shrink-0">Always On</span>
                        </div>
                        <label for="erp-cookie-pref-toggle" class="rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-900/[0.03] dark:bg-white/[0.04] p-3 flex items-start justify-between gap-3 cursor-pointer">
                            <div>
                                <div class="font-semibold text-slate-900 dark:text-white">Interface Preferences</div>
                                <p class="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">Remembers Light/Dark theme and sidebar state.</p>
                            </div>
                            <input id="erp-cookie-pref-toggle" type="checkbox" ${prefChecked ? 'checked' : ''} class="mt-0.5 h-4 w-4 rounded border-slate-400 text-blue-600 focus:ring-blue-500">
                        </label>
                    </div>
                    <div class="flex justify-end gap-2">
                        <button type="button" onclick="saveCustomCookieChoices()" class="ios-liquid-btn ios-liquid-emerald h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center">
                            Save Preferences
                        </button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(banner);
        if (window.lucide) window.lucide.createIcons();
    }

    function showCookieBanner(showCustomize = false) {
        ensureCookieBanner();
        const banner = document.getElementById('erp-cookie-banner');
        const panel = document.getElementById('erp-cookie-customize-panel');
        const btn = document.getElementById('erp-cookie-customize-btn');
        const toggle = document.getElementById('erp-cookie-pref-toggle');
        const existing = getCookieConsent();
        if (toggle && existing) {
            toggle.checked = Boolean(existing.preferences);
        }
        if (banner) banner.classList.remove('hidden');
        if (panel) panel.classList.toggle('hidden', !showCustomize);
        if (btn) btn.setAttribute('aria-expanded', showCustomize ? 'true' : 'false');
    }

    function hideCookieBanner() {
        const banner = document.getElementById('erp-cookie-banner');
        if (banner) banner.classList.add('hidden');
    }

    function toggleCookieCustomizePanel() {
        const panel = document.getElementById('erp-cookie-customize-panel');
        const btn = document.getElementById('erp-cookie-customize-btn');
        if (!panel) return;
        const willShow = panel.classList.contains('hidden');
        panel.classList.toggle('hidden', !willShow);
        if (btn) btn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
    }

    function acceptAllCookies() {
        saveCookieConsent(true, 'all');
    }

    function rejectOptionalCookies() {
        saveCookieConsent(false, 'essential');
    }

    function saveCustomCookieChoices() {
        const toggle = document.getElementById('erp-cookie-pref-toggle');
        saveCookieConsent(Boolean(toggle && toggle.checked), 'custom');
    }

    function openCookieSettings() {
        showCookieBanner(true);
    }

    function openCookieSettingsFromLegal() {
        closeLegalModal();
        showCookieBanner(true);
    }

    function initComplianceUI() {
        ensureLegalModal();
        if (!getCookieConsent()) {
            showCookieBanner(false);
        }
    }

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            const legalModal = document.getElementById('erp-legal-modal');
            if (legalModal && !legalModal.classList.contains('hidden')) {
                closeLegalModal();
            }
        }
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initComplianceUI);
    } else {
        initComplianceUI();
    }

    Object.assign(window, {
        getCookieConsent,
        openLegalModal,
        closeLegalModal,
        openCookieSettings,
        openCookieSettingsFromLegal,
        toggleCookieCustomizePanel,
        acceptAllCookies,
        rejectOptionalCookies,
        saveCustomCookieChoices
    });
})();
