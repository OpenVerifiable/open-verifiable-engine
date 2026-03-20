/**
 * OriginVault Gutenberg Sidebar Plugin
 *
 * Registers a plugin sidebar that displays trust evaluation results
 * for images attached to the current post.
 */

import { useSelect } from '@wordpress/data';
import { PluginSidebar, PluginSidebarMoreMenuItem } from '@wordpress/editor';
import { registerPlugin } from '@wordpress/plugins';

import TrustSidebar from './TrustSidebar';
import './ImageBlockCredentials';

type EditorStore = {
	getCurrentPostId: () => number | undefined;
};

registerPlugin( 'originvault-sidebar', {
	render: () => {
		const postId = useSelect(
			( select: ( storeName: string ) => EditorStore ) =>
				select( 'core/editor' ).getCurrentPostId(),
			[]
		) as number | undefined;

		return (
			<>
				<PluginSidebarMoreMenuItem target="originvault-sidebar">
					🔒 Trust Status
				</PluginSidebarMoreMenuItem>
				<PluginSidebar name="originvault-sidebar" title="🔒 Trust Status">
					<TrustSidebar postId={ postId ?? null } />
				</PluginSidebar>
			</>
		);
	},
} );