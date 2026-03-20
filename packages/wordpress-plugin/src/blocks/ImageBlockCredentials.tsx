import apiFetch from '@wordpress/api-fetch';
import { InspectorControls } from '@wordpress/block-editor';
import { Button, PanelBody } from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import { addFilter } from '@wordpress/hooks';

type CredentialsSummary = {
	signer?: string | null;
	hash?: string | null;
	claim_count?: number;
	ingredient_count?: number;
	claims?: Array< {
		label?: string;
		data?: {
			actions?: Array< {
				action?: string;
				softwareAgent?: string;
				digitalSourceType?: string;
			} >;
		};
	} >;
};

type CredentialsView = {
	has_manifest?: boolean;
	valid?: boolean;
	manifest_status?: string;
	checked_at?: string;
	error?: string;
	verify_url?: string;
	signer?: {
		organization?: string | null;
		common_name?: string | null;
	};
	summary?: CredentialsSummary;
};

type CredentialsApiResponse = {
	status?: 'ok' | 'cached';
	credentials?: CredentialsView;
	error?: string;
};

type ImageBlockProps = {
	name?: string;
	attributes?: {
		id?: number;
		url?: string;
	};
	isSelected?: boolean;
};

function formatDate( raw?: string ) {
	if ( ! raw ) {
		return 'Unknown';
	}

	const date = new Date( raw );
	if ( Number.isNaN( date.getTime() ) ) {
		return raw;
	}

	return date.toLocaleString();
}

function getActionLabels( credentials: CredentialsView | null ) {
	const claims = Array.isArray( credentials?.summary?.claims ) ? credentials?.summary?.claims : [];
	const labels: string[] = [];

	claims.forEach( ( claim ) => {
		const actions = Array.isArray( claim?.data?.actions ) ? claim.data.actions : [];
		actions.forEach( ( action ) => {
			const label = action?.action || action?.softwareAgent || action?.digitalSourceType;
			if ( label ) {
				labels.push( String( label ) );
			}
		} );
	} );

	return labels.slice( 0, 5 );
}

function useAttachmentCredentials( attachmentId: number | null ) {
	const [ credentials, setCredentials ] = useState( null as CredentialsView | null );
	const [ isLoading, setIsLoading ] = useState( false );

	const loadCredentials = ( forceRefresh = false ) => {
		if ( ! attachmentId ) {
			setCredentials( null );
			return;
		}

		setIsLoading( true );
		apiFetch( {
			path: `/originvault/v1/credentials/${ attachmentId }${ forceRefresh ? '/refresh' : '' }`,
			method: forceRefresh ? 'POST' : 'GET',
		} )
			.then( ( payload: CredentialsApiResponse ) => {
				setCredentials( payload?.credentials || null );
			} )
			.catch( () => {
				setCredentials( null );
			} )
			.finally( () => setIsLoading( false ) );
	};

	useEffect( () => {
		loadCredentials( false );
	}, [ attachmentId ] );

	return {
		credentials,
		isLoading,
		reload: () => loadCredentials( true ),
	};
}

function CredentialOverlay( { credentials, isLoading }: { credentials: CredentialsView | null; isLoading: boolean } ) {
	const [ isOpen, setIsOpen ] = useState( false );
	const actionLabels = getActionLabels( credentials );
	const signer = credentials?.signer?.organization || credentials?.summary?.signer || 'Unknown';
	const verifyUrl = credentials?.verify_url || 'https://verify.contentauthenticity.org/';
	const hasManifest = Boolean( credentials?.has_manifest );

	return (
		<div style={ { position: 'absolute', top: 12, left: 12, zIndex: 30, pointerEvents: 'auto' } }>
			<button
				type="button"
				onClick={ () => setIsOpen( ( current ) => ! current ) }
				style={ {
					display: 'inline-flex',
					alignItems: 'center',
					justifyContent: 'center',
					minWidth: 38,
					height: 30,
					padding: '0 10px',
					borderRadius: '25px 25px 0 25px',
					border: '1px solid rgba(255,255,255,.24)',
					background: hasManifest ? 'rgba(14,21,27,.92)' : 'rgba(179,45,46,.94)',
					color: '#fff',
					boxShadow: '0 3px 10px rgba(0,0,0,.3)',
					font: '700 12px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
					cursor: 'pointer',
				} }
			>
				{ isLoading ? 'CR' : hasManifest ? 'CC' : 'No CC' }
			</button>
			{ isOpen && (
				<div
					onClick={ ( event: MouseEvent ) => event.stopPropagation() }
					style={ {
						position: 'absolute',
						top: 38,
						left: 0,
						width: 320,
						maxWidth: 'min(320px, calc(100vw - 48px))',
						background: '#fff',
						border: '1px solid #ddd',
						borderRadius: 8,
						boxShadow: '0 18px 60px rgba(0,0,0,.28)',
						color: '#1f2328',
						overflow: 'hidden',
					} }
				>
					<h3 style={ { fontSize: 22, lineHeight: 1.2, margin: 0, padding: '12px 16px 0' } }>Content Credentials</h3>
					<p style={ { fontSize: 13, color: '#5e6772', margin: 0, padding: '2px 16px 10px', borderBottom: '1px solid #e5e7eb' } }>
						{ isLoading
							? 'Loading credential data...'
							: hasManifest
							? credentials?.valid
								? 'Manifest found and valid.'
								: 'Manifest found but invalid.'
							: 'No manifest detected for this image.' }
					</p>
					<div style={ { padding: '10px 16px', borderBottom: '1px solid #eceff3', fontSize: 13 } }>
						<strong>Issuer:</strong> { signer }
					</div>
					<div style={ { padding: '10px 16px', borderBottom: '1px solid #eceff3', fontSize: 13 } }>
						<strong>Claims:</strong> { credentials?.summary?.claim_count || 0 }
					</div>
					{ actionLabels.length > 0 && (
						<div style={ { padding: '10px 16px', borderBottom: '1px solid #eceff3', fontSize: 13 } }>
							<strong>Actions</strong>
							<ul style={ { margin: '8px 0 0', paddingLeft: 18 } }>
								{ actionLabels.map( ( label ) => (
									<li key={ label } style={ { marginBottom: 4 } }>
										{ label }
									</li>
								) ) }
							</ul>
						</div>
					) }
					<div style={ { padding: '10px 16px' } }>
						<a
							href={ verifyUrl }
							target="_blank"
							rel="noopener noreferrer"
							style={ {
								display: 'inline-flex',
								alignItems: 'center',
								justifyContent: 'center',
								minWidth: 64,
								height: 32,
								padding: '0 12px',
								borderRadius: 999,
								background: '#e6c24f',
								color: '#111827',
								fontWeight: 700,
								textDecoration: 'none',
							} }
						>
							Verify It
						</a>
					</div>
					<div style={ { padding: '0 16px 12px', fontSize: 12, color: '#5e6772' } }>
						<strong>Checked:</strong> { formatDate( credentials?.checked_at ) }
					</div>
				</div>
			) }
		</div>
	);
}

function CredentialsInspectorPanel( { attachmentId }: { attachmentId: number | null } ) {
	const { credentials, isLoading, reload } = useAttachmentCredentials( attachmentId );
	const actionLabels = getActionLabels( credentials );
	const verifyUrl = credentials?.verify_url || 'https://verify.contentauthenticity.org/';

	return (
		<InspectorControls>
			<PanelBody title="Content Credentials" initialOpen={ true }>
				{ ! attachmentId && <p style={ { margin: 0, fontSize: 12 } }>No media attachment selected for this block.</p> }
				{ attachmentId && (
					<>
						<p style={ { marginTop: 0, fontSize: 12 } }>Attachment ID: { attachmentId }</p>
						<p style={ { fontSize: 12, margin: '4px 0' } }>
							Manifest present: <strong>{ credentials?.has_manifest ? 'Yes' : 'No' }</strong>
						</p>
						<p style={ { fontSize: 12, margin: '4px 0' } }>
							Valid: <strong>{ credentials?.valid ? 'Yes' : 'No' }</strong>
						</p>
						<p style={ { fontSize: 12, margin: '4px 0' } }>
							Manifest status: <strong>{ credentials?.manifest_status || 'unknown' }</strong>
						</p>
						{ credentials?.signer?.organization && (
							<p style={ { fontSize: 12, margin: '4px 0' } }>Signer org: { credentials.signer.organization }</p>
						) }
						{ credentials?.summary?.claim_count !== undefined && (
							<p style={ { fontSize: 12, margin: '4px 0' } }>
								Claims: { credentials.summary.claim_count } | Ingredients: { credentials.summary.ingredient_count || 0 }
							</p>
						) }
						{ actionLabels.length > 0 && (
							<div style={ { fontSize: 12, margin: '8px 0' } }>
								<strong>Actions</strong>
								<ul style={ { margin: '6px 0 0', paddingLeft: 18 } }>
									{ actionLabels.map( ( label ) => (
										<li key={ label }>{ label }</li>
									) ) }
								</ul>
							</div>
						) }
						{ credentials?.checked_at && <p style={ { fontSize: 12, margin: '4px 0' } }>Checked: { formatDate( credentials.checked_at ) }</p> }
						{ credentials?.error && <p style={ { fontSize: 12, color: '#b32d2e', margin: '4px 0' } }>{ credentials.error }</p> }
						<div style={ { display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' } }>
							<Button variant="secondary" onClick={ reload } disabled={ isLoading }>
								{ isLoading ? 'Refreshing...' : 'Refresh manifest details' }
							</Button>
							<a
								href={ verifyUrl }
								target="_blank"
								rel="noopener noreferrer"
								style={ {
									display: 'inline-flex',
									alignItems: 'center',
									justifyContent: 'center',
									minHeight: 36,
									padding: '0 12px',
									borderRadius: 4,
									background: '#f6f7f7',
									color: '#1d2327',
									textDecoration: 'none',
									border: '1px solid #dcdcde',
								} }
							>
								Open verifier
							</a>
						</div>
					</>
				) }
			</PanelBody>
		</InspectorControls>
	);
}

function withOriginVaultImageCredentials( BlockEdit: any ) {
	return function OriginVaultImageCredentialsWrapper( props: ImageBlockProps ) {
		if ( props.name !== 'core/image' ) {
			return <BlockEdit { ...props } />;
		}

		const attachmentId = props.attributes?.id ? Number( props.attributes.id ) : null;
		const { credentials, isLoading } = useAttachmentCredentials( attachmentId );

		return (
			<>
				<CredentialsInspectorPanel attachmentId={ attachmentId } />
				<div style={ { position: 'relative' } }>
					<BlockEdit { ...props } />
					{ props.isSelected && attachmentId && <CredentialOverlay credentials={ credentials } isLoading={ isLoading } /> }
				</div>
			</>
		);
	};
}

addFilter( 'editor.BlockEdit', 'originvault/image-credentials', withOriginVaultImageCredentials );
