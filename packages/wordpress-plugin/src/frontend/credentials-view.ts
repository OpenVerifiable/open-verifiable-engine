// TypeScript version of frontend/credentials-view.js
import * as CredentialsUI from '../shared/credentials-ui';

(function (globalWindow: any, globalDocument: Document) {
    if (!globalWindow || !globalDocument || !globalWindow.originvaultPublicCredentials) {
        return;
    }

    const settings = globalWindow.originvaultPublicCredentials;
    const byAttachment: Record<string, any> = settings.credentialsByAttachment || {};
    const attachmentByUrl: Record<string, any> = settings.attachmentByUrl || {};
    const credentialsByUrlEndpoint: string = settings.credentialsByUrlEndpoint || '';
    const urlCredentialCache: Record<string, any> = {};
    const pendingUrlRequests: Record<string, Promise<any>> = {};

    function normalizeUrl(rawUrl: string): string {
        if (!rawUrl) {
            return '';
        }
        const anchor = globalDocument.createElement('a');
        anchor.href = String(rawUrl);
        if (anchor.protocol && anchor.host) {
            return (anchor.protocol + '//' + anchor.host + anchor.pathname).toLowerCase();
        }
        return String(rawUrl || '').split('?')[0].split('#')[0];
    }

    function extractAttachmentId(imageEl: HTMLElement): string {
        if (!imageEl || !('className' in imageEl)) {
            return '';
        }
        const className = String((imageEl as HTMLElement).className);
        const match = className.match(/wp-image-(\d+)/);
        return match && match[1] ? String(match[1]) : '';
    }

    function resolveCredentials(imageEl: HTMLElement): any {
        const attachmentId = extractAttachmentId(imageEl);
        if (attachmentId && byAttachment[attachmentId]) {
            return byAttachment[attachmentId];
        }
        const src = imageEl && (imageEl as HTMLImageElement).getAttribute ? (imageEl as HTMLImageElement).getAttribute('src') : '';
        const normalized = normalizeUrl(src || '');
        if (normalized && attachmentByUrl[normalized]) {
            const mappedId = String(attachmentByUrl[normalized]);
            if (byAttachment[mappedId]) {
                return byAttachment[mappedId];
            }
        }
        return null;
    }

    function fetchCredentialsForImageUrl(rawUrl: string): Promise<any> {
        const normalized = normalizeUrl(rawUrl);
        if (!normalized || !credentialsByUrlEndpoint) {
            return Promise.resolve(null);
        }
        if (Object.prototype.hasOwnProperty.call(urlCredentialCache, normalized)) {
            return Promise.resolve(urlCredentialCache[normalized]);
        }
        if (pendingUrlRequests[normalized]) {
            return pendingUrlRequests[normalized];
        }
        const requestUrl = credentialsByUrlEndpoint + '?url=' + encodeURIComponent(rawUrl);
        pendingUrlRequests[normalized] = globalWindow.fetch(requestUrl, { credentials: 'same-origin' })
            .then((response: Response) => {
                if (!response.ok) {
                    return null;
                }
                return response.json();
            })
            .then((payload: any) => {
                const credentials = payload && payload.credentials ? payload.credentials : null;
                urlCredentialCache[normalized] = credentials;
                return credentials;
            })
            .catch(() => {
                urlCredentialCache[normalized] = null;
                return null;
            })
            .finally(() => {
                delete pendingUrlRequests[normalized];
            });
        return pendingUrlRequests[normalized];
    }

    function ensureImageWrapper(imageEl: HTMLElement): HTMLElement {
        const parent = imageEl.parentNode;
        if (parent && parent.nodeType === 1 && (parent as HTMLElement).classList && (parent as HTMLElement).classList.contains('ov-public-credentials-image-wrap')) {
            return parent as HTMLElement;
        }
        const wrapper = globalDocument.createElement('span');
        wrapper.className = 'ov-public-credentials-image-wrap';
        if (parent) {
            parent.insertBefore(wrapper, imageEl);
        }
        wrapper.appendChild(imageEl);
        return wrapper;
    }

    function renderForImage(imageEl: HTMLElement) {
        if (!imageEl || (imageEl as any).dataset.ovCredentialsRendered === '1') {
            return;
        }
        // Try to resolve credentials by attachment or mapping first
        const credentials = resolveCredentials(imageEl);
        const src = imageEl && (imageEl as HTMLImageElement).getAttribute ? (imageEl as HTMLImageElement).getAttribute('src') : '';
        // If credentials found by mapping and has manifest, render badge
        if (credentials && (typeof credentials.has_manifest === 'undefined' || credentials.has_manifest)) {
            const wrapper = ensureImageWrapper(imageEl);
            const ui = CredentialsUI.createCredentialUi(credentials, globalDocument, settings.ccIconUrl);
            if (ui) {
                wrapper.appendChild(ui);
            }
            (imageEl as any).dataset.ovCredentialsRendered = '1';
            return;
        }
        // If not found by mapping, or mapping has no manifest, always try to fetch by URL
        (imageEl as any).dataset.ovCredentialsRendered = 'pending';
        fetchCredentialsForImageUrl(src || '').then((fetchedCredentials) => {
            if (!imageEl || (imageEl as any).dataset.ovCredentialsRendered === '1') {
                return;
            }
            if (!fetchedCredentials || (typeof fetchedCredentials.has_manifest !== 'undefined' && !fetchedCredentials.has_manifest)) {
                (imageEl as any).dataset.ovCredentialsRendered = '1';
                return;
            }
            const fetchedWrapper = ensureImageWrapper(imageEl);
            const fetchedUi = CredentialsUI.createCredentialUi(fetchedCredentials, globalDocument, settings.ccIconUrl);
            if (fetchedUi) {
                fetchedWrapper.appendChild(fetchedUi);
            }
            (imageEl as any).dataset.ovCredentialsRendered = '1';
        });
    }

    function scanImages() {
        CredentialsUI.ensureStyles(globalDocument);
        const images = globalDocument.querySelectorAll('.entry-content img, .wp-block-post-content img, img.wp-post-image, article img');
        images.forEach((img) => renderForImage(img as HTMLElement));
    }

    globalDocument.addEventListener('click', function () {
        CredentialsUI.closeAllPopovers(globalDocument);
    });

    if (globalDocument.readyState === 'loading') {
        globalDocument.addEventListener('DOMContentLoaded', scanImages);
    } else {
        scanImages();
    }

})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
