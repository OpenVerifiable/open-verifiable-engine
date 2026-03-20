// TypeScript version of media/credentials.js
import * as CredentialsUI from '../shared/credentials-ui';


(function (globalWindow: any, globalDocument: Document) {
    if (!globalWindow || !globalDocument || !globalWindow.wp || !globalWindow.jQuery) {
        return;
    }

    const jQueryRef = globalWindow.jQuery;
    const iconUrl = globalWindow.originvaultPublicCredentials && globalWindow.originvaultPublicCredentials.ccIconUrl;
    const credentialsByUrlEndpoint: string = globalWindow.originvaultPublicCredentials && globalWindow.originvaultPublicCredentials.credentialsByUrlEndpoint || '';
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

    function renderCornerBadge(view: any, credentials: CredentialsUI.Credentials | null, imageUrl?: string) {
        CredentialsUI.ensureStyles(globalDocument);
        if (!jQueryRef) {
            return;
        }
        let container = null;
        if (view && view.$el) {
            container = view.$el.find('.attachment-preview, .details-image, .thumbnail').first();
        }
        if (!container || !container.length) {
            return;
        }
        container.find('.ov-public-credentials').remove();
        // If credentials found and has manifest, render badge
        if (credentials && (typeof credentials.has_manifest === 'undefined' || credentials.has_manifest)) {
            if (container.css('position') === 'static') {
                container.css('position', 'relative');
            }
            const tempDiv = globalDocument.createElement('div');
            const badgeUi = CredentialsUI.createCredentialUi(credentials, globalDocument, iconUrl);
            if (badgeUi) {
                tempDiv.appendChild(badgeUi);
                container.append(jQueryRef(tempDiv).children());
            }
            jQueryRef(globalDocument).off('click.originvaultPopover').on('click.originvaultPopover', function () {
                CredentialsUI.closeAllPopovers(globalDocument);
            });
            return;
        }
        // If not found, try to fetch by URL if available
        if (imageUrl) {
            fetchCredentialsForImageUrl(imageUrl).then((fetchedCredentials) => {
                if (!fetchedCredentials || (typeof fetchedCredentials.has_manifest !== 'undefined' && !fetchedCredentials.has_manifest)) {
                    return;
                }
                if (container.css('position') === 'static') {
                    container.css('position', 'relative');
                }
                const tempDiv = globalDocument.createElement('div');
                const badgeUi = CredentialsUI.createCredentialUi(fetchedCredentials, globalDocument, iconUrl);
                if (badgeUi) {
                    tempDiv.appendChild(badgeUi);
                    container.append(jQueryRef(tempDiv).children());
                }
                jQueryRef(globalDocument).off('click.originvaultPopover').on('click.originvaultPopover', function () {
                    CredentialsUI.closeAllPopovers(globalDocument);
                });
            });
        }
    }

    // Integration with WordPress media modal
    const BaseView = globalWindow.wp.media.view.Attachment.Details.__super__ || globalWindow.wp.media.view.Attachment.Details.__proto__;
    globalWindow.wp.media.view.Attachment.Details = BaseView.extend({
        render: function () {
            BaseView.prototype.render.apply(this, arguments);
            this.originvaultRenderCredentialsPanel();
            return this;
        },
        originvaultRenderCredentialsPanel: function () {
            const modelCredentials = this.model && this.model.get ? this.model.get('originvaultCredentials') : null;
            // Try to get the image URL from the model if available
            let imageUrl = '';
            if (this.model && this.model.get) {
                imageUrl = this.model.get('url') || '';
            }
            renderCornerBadge(this, modelCredentials || null, imageUrl);
        },
    });
    globalWindow.wp.media.view.Attachment.Details.__originvaultPatched = true;

})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
