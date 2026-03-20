declare module '@wordpress/plugins' {
	export const registerPlugin: any;
}

declare module '@wordpress/editor' {
	export const PluginSidebar: any;
	export const PluginSidebarMoreMenuItem: any;
}

declare module '@wordpress/block-editor' {
	export const InspectorControls: any;
}

declare module '@wordpress/data' {
	export const useSelect: any;
}

declare module '@wordpress/element' {
	export const useEffect: any;
	export const useState: any;
}

declare module '@wordpress/components' {
	export const Button: any;
	export const PanelBody: any;
}

declare module '@wordpress/api-fetch' {
	const apiFetch: any;
	export default apiFetch;
}

declare namespace JSX {
	interface Element {}
	interface IntrinsicElements {
		[elemName: string]: any;
	}
	interface IntrinsicAttributes {
		[attrName: string]: any;
	}
}