// Shared Content Credentials UI logic for both frontend and admin/editor overlays
// Exports: ensureStyles, escapeHtml, formatDate, getBadgeLabel, getBadgeClass, getStatusLine, collectActionLabels, buildPopoverHtml, closeAllPopovers, createCredentialUi

const styleId = 'originvault-public-credentials-styles';

export function ensureStyles(globalDocument: Document): void {
    if (globalDocument.getElementById(styleId)) {
        return;
    }
    const style = globalDocument.createElement('style');
    style.id = styleId;
    style.textContent =
        '.ov-public-credentials-image-wrap{position:relative;display:inline-block;max-width:100%;}' +
        '.ov-public-credentials-image-wrap > img{display:block;}' +
        '.ov-public-credentials{position:absolute;top:10px;left:10px;z-index:30;display:flex;align-items:center;gap:8px;max-width:calc(100% - 20px);}' +
        '.ov-public-credentials-badge{display:inline-flex;align-items:center;justify-content:center;min-width:28px;height:28px;padding:0;border-radius:25px 25px 0 25px;border:1px solid rgba(255,255,255,.22);background:#0e151b;color:#fff;box-shadow:0 2px 8px rgba(0,0,0,.28);font:700 12px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;letter-spacing:.2px;cursor:pointer;}' +
        '.ov-public-credentials-badge--present{background:#0e151b;color:#fff;}' +
        '.ov-public-credentials-badge--none{background:#b32d2e;color:#fff;}' +
        '.ov-public-credentials-badge--pending{background:#4b5563;color:#fff;}' +
        '.ov-public-credentials-badge img{display:block;width:16px;height:16px;}' +
        '.ov-public-credentials-popover{display:none;position:absolute;top:36px;left:0;z-index:40;width:320px;max-width:min(320px,calc(100vw - 32px));background:#fff;border:1px solid #ddd;border-radius:8px;box-shadow:0 14px 40px rgba(0,0,0,.25);color:#1f2328;overflow:hidden;}' +
        '.ov-public-credentials-popover.is-open{display:block;}' +
        '.ov-public-credentials-title{font-size:22px;font-weight:700;line-height:1.2;margin:0;padding:12px 16px 0;}' +
        '.ov-public-credentials-sub{font-size:14px;color:#5e6772;margin:0;padding:2px 16px 10px;border-bottom:1px solid #e5e7eb;}' +
        '.ov-public-credentials-row{padding:10px 16px;border-bottom:1px solid #eceff3;font-size:14px;}' +
        '.ov-public-credentials-list{margin:0;padding-left:18px;}' +
        '.ov-public-credentials-list li{margin:0 0 4px;}' +
        '.ov-public-credentials-actions{padding:10px 16px;}' +
        '.ov-public-credentials-verify{display:inline-flex;align-items:center;justify-content:center;min-width:58px;height:32px;padding:0 12px;border-radius:999px;border:0;background:#e6c24f;color:#111827;text-decoration:none;font:700 13px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;}' +
        '.ov-public-credentials-verify:hover,.ov-public-credentials-verify:focus{background:#f0d574;color:#111827;}' +
        '.ov-public-credentials-note{padding:8px 16px 12px;font-size:12px;color:#5e6772;}';
    globalDocument.head.appendChild(style);
}

export function escapeHtml(value: string): string {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

export function formatDate(raw: string): string {
    if (!raw) return 'Unknown';
    const date = new Date(raw);
    if (isNaN(date.getTime())) return String(raw);
    return date.toLocaleString();
}

export interface CredentialSummary {
    claim_count?: number;
    ingredient_count?: number;
    claims?: Array<any>;
}

export interface Credentials {
    has_manifest?: boolean;
    valid?: boolean;
    signer?: { organization?: string };
    summary?: CredentialSummary;
    verify_url?: string;
    checked_at?: string;
}

export function getBadgeLabel(credentials?: Credentials): string {
    if (!credentials || typeof credentials.has_manifest === 'undefined') return 'CR';
    if (credentials.has_manifest) return credentials.valid ? 'CC' : 'CC?';
    return 'No CC';
}

export function getBadgeClass(credentials?: Credentials): string {
    if (!credentials || typeof credentials.has_manifest === 'undefined') return 'ov-public-credentials-badge--pending';
    return credentials.has_manifest ? 'ov-public-credentials-badge--present' : 'ov-public-credentials-badge--none';
}

export function getStatusLine(credentials?: Credentials): string {
    if (!credentials || typeof credentials.has_manifest === 'undefined') return 'Credential data is loading.';
    if (!credentials.has_manifest) return 'No manifest detected for this image.';
    return credentials.valid ? 'Manifest found and valid.' : 'Manifest found but invalid.';
}

export function collectActionLabels(credentials?: Credentials): string[] {
    const labels: string[] = [];
    const summary = credentials && credentials.summary ? credentials.summary : {};
    const claims = Array.isArray(summary.claims) ? summary.claims : [];
    claims.forEach(function(claim) {
        if (!claim || !claim.data || !Array.isArray(claim.data.actions)) return;
        claim.data.actions.forEach(function(action: any) {
            if (!action) return;
            const label = action.action || action.softwareAgent || action.digitalSourceType;
            if (label) labels.push(String(label));
        });
    });
    return labels.slice(0, 6);
}

export function buildPopoverHtml(credentials?: Credentials): string {
    const signer = credentials && credentials.signer ? credentials.signer : {};
    const summary = credentials && credentials.summary ? credentials.summary : {};
    const actionLabels = collectActionLabels(credentials);
    const actionsHtml = actionLabels.length
        ? '<div class="ov-public-credentials-row"><strong>Actions</strong><ul class="ov-public-credentials-list">' + actionLabels.map(function(label) {
            return '<li>' + escapeHtml(label) + '</li>';
        }).join('') + '</ul></div>'
        : '';
    return (
        '<div class="ov-public-credentials-popover" role="dialog" aria-label="Content Credentials">' +
        '<h3 class="ov-public-credentials-title">Content Credentials</h3>' +
        '<p class="ov-public-credentials-sub">' + escapeHtml(getStatusLine(credentials)) + '</p>' +
        '<div class="ov-public-credentials-row"><strong>Issuer:</strong> ' + escapeHtml(signer.organization || summary.signer || 'Unknown') + '</div>' +
        '<div class="ov-public-credentials-row"><strong>Claims:</strong> ' + escapeHtml(summary.claim_count || 0) + '</div>' +
        '<div class="ov-public-credentials-row"><strong>Ingredients:</strong> ' + escapeHtml(summary.ingredient_count || 0) + '</div>' +
        actionsHtml +
        '<div class="ov-public-credentials-actions"><a class="ov-public-credentials-verify" target="_blank" rel="noopener noreferrer" href="' + escapeHtml(credentials && credentials.verify_url ? credentials.verify_url : 'https://verify.contentauthenticity.org/') + '">Verifyme</a></div>' +
        '<div class="ov-public-credentials-note"><strong>Checked:</strong> ' + escapeHtml(formatDate(credentials && credentials.checked_at ? credentials.checked_at : '')) + '</div>' +
        '</div>'
    );
}

export function closeAllPopovers(globalDocument: Document): void {
    const popovers = globalDocument.querySelectorAll('.ov-public-credentials-popover.is-open');
    popovers.forEach(function(popover) {
        popover.classList.remove('is-open');
    });
}

export function createCredentialUi(credentials: Credentials | undefined, globalDocument: Document, iconUrl?: string): HTMLElement | null {
    if (credentials && typeof credentials.has_manifest !== 'undefined' && !credentials.has_manifest) {
        return null;
    }
    const container = globalDocument.createElement('div');
    container.className = 'ov-public-credentials';
    const badge = globalDocument.createElement('button');
    badge.type = 'button';
    badge.className = 'ov-public-credentials-badge ' + getBadgeClass(credentials);
    badge.setAttribute('aria-label', 'Content Credentials details');
    if (credentials && credentials.has_manifest && iconUrl) {
        const icon = globalDocument.createElement('img');
        icon.src = iconUrl;
        icon.alt = 'Content Credentials';
        badge.appendChild(icon);
    } else {
        badge.textContent = getBadgeLabel(credentials);
    }
    container.insertAdjacentHTML('beforeend', buildPopoverHtml(credentials));
    const popover = container.querySelector('.ov-public-credentials-popover');
    badge.addEventListener('click', function(event) {
        event.preventDefault();
        event.stopPropagation();
        closeAllPopovers(globalDocument);
        if (popover) {
            popover.classList.toggle('is-open');
        }
    });
    if (popover) {
        popover.addEventListener('click', function(event) {
            event.stopPropagation();
        });
    }
    container.appendChild(badge);
    return container;
}
