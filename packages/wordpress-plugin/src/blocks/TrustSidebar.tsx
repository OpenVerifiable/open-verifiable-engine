/**
 * OriginVault Trust Sidebar Component
 *
 * Displays trust evaluation status for image blocks.
 * Shows indicators, flags with remediation guidance, and re-evaluation flow.
 */

import apiFetch from '@wordpress/api-fetch';
import { Button, PanelBody } from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';

type IndicatorStatus = 'pass' | 'flagged' | 'fail' | 'pending' | 'not_evaluable';
type FlagSeverity = 'high' | 'medium' | 'low' | 'info';

type IndicatorView = {
	id: string;
	label: string;
	status: IndicatorStatus;
};

type FlagView = {
	id: string;
	label: string;
	severity: FlagSeverity;
	remediation: string;
	acknowledged: boolean;
};

type EvaluationState = {
	attachmentId: number | null;
	status: IndicatorStatus;
	indicators: IndicatorView[];
	flags: FlagView[];
};

type CredentialsSummary = {
	signer?: string | null;
	hash?: string | null;
	claim_count?: number;
	ingredient_count?: number;
};

type CredentialsView = {
	has_manifest: boolean;
	valid: boolean;
	manifest_status: string;
	checked_at: string;
	error?: string;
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

type IndicatorResultApi = {
	indicator_id: string;
	status: IndicatorStatus;
};

type EvaluationApi = {
	overall_status?: IndicatorStatus;
	indicator_results?: IndicatorResultApi[];
};

type FlagApi = {
	flag_id: string;
	flag_type_id?: string;
	indicator_id?: string;
	severity: FlagSeverity;
	message?: string;
	remediation_guidance?: string;
	acknowledged?: boolean;
	status?: string;
};

type EvaluationApiResponse = {
	attachment_id?: number;
	status?: string;
	evaluation?: EvaluationApi | null;
	flags?: FlagApi[];
};

type TrustSidebarProps = {
	postId: number | null;
};

type FlagCardProps = {
	flag: FlagView;
	onAcknowledge: () => void;
};

type StatusBadgeProps = {
	status: string;
};

type IndicatorGridProps = {
	indicators: IndicatorView[];
};

const EMPTY_EVALUATION: EvaluationState = {
	attachmentId: null,
	status: 'pending',
	indicators: [
		{ id: 'best_practices', label: 'Best Practices', status: 'pending' },
		{ id: 'journalist_expertise', label: 'Journalist Expertise', status: 'pending' },
		{ id: 'type_of_work', label: 'Type of Work', status: 'pending' },
		{ id: 'references', label: 'References', status: 'pending' },
		{ id: 'methods', label: 'Methods', status: 'pending' },
		{ id: 'locally_sourced', label: 'Locally Sourced', status: 'pending' },
		{ id: 'diverse_voices', label: 'Diverse Voices', status: 'pending' },
		{ id: 'actionable_feedback', label: 'Actionable Feedback', status: 'pending' },
	],
	flags: [],
};

const INDICATOR_LABELS: Record<string, string> = {
	best_practices: 'Best Practices',
	journalist_expertise: 'Journalist Expertise',
	type_of_work: 'Type of Work',
	references: 'References',
	methods: 'Methods',
	locally_sourced: 'Locally Sourced',
	diverse_voices: 'Diverse Voices',
	actionable_feedback: 'Actionable Feedback',
};

function normalizeEvaluationResponse( payload: EvaluationApiResponse ): EvaluationState {
	const evaluation = payload?.evaluation || null;
	const flags = Array.isArray( payload?.flags ) ? payload.flags : [];
	const indicatorResults = Array.isArray( evaluation?.indicator_results )
		? evaluation.indicator_results
		: [];

	return {
		attachmentId: payload?.attachment_id || null,
		status: evaluation?.overall_status || ( payload?.status as IndicatorStatus ) || 'pending',
		indicators:
			indicatorResults.length > 0
				? indicatorResults.map( ( result ) => ( {
					id: result.indicator_id,
					label: INDICATOR_LABELS[ result.indicator_id ] || result.indicator_id,
					status: result.status,
				} ) )
				: EMPTY_EVALUATION.indicators,
		flags: flags.map( ( flag ) => ( {
			id: flag.flag_id,
			label:
				INDICATOR_LABELS[ flag.indicator_id || '' ] ||
				flag.indicator_id ||
				flag.flag_type_id ||
				flag.flag_id,
			severity: flag.severity,
			remediation: flag.remediation_guidance || flag.message || 'Review this trust flag.',
			acknowledged: Boolean( flag.acknowledged ) || flag.status === 'acknowledged',
		} ) ),
	};
}

export default function TrustSidebar( { postId }: TrustSidebarProps ) {
	const [ evaluation, setEvaluation ] = useState( EMPTY_EVALUATION as EvaluationState );
	const [ credentials, setCredentials ] = useState( null as CredentialsView | null );
	const [ creatorName, setCreatorName ] = useState( '' );
	const [ methodologyNote, setMethodologyNote ] = useState( '' );
	const [ contentType, setContentType ] = useState( '' );
	const [ onSceneClaimed, setOnSceneClaimed ] = useState( false );
	const [ isLoading, setIsLoading ] = useState( false );
	const [ isSaving, setIsSaving ] = useState( false );
	const [ isCredentialLoading, setIsCredentialLoading ] = useState( false );

	const loadCredentials = ( attachmentId: number, forceRefresh = false ) => {
		setIsCredentialLoading( true );
		const method = forceRefresh ? 'POST' : 'GET';
		const suffix = forceRefresh ? '/refresh' : '';

		apiFetch( {
			path: `/originvault/v1/credentials/${ attachmentId }${ suffix }`,
			method,
		} )
			.then( ( payload: CredentialsApiResponse ) => {
				setCredentials( payload?.credentials || null );
			} )
			.catch( () => {
				setCredentials( null );
			} )
			.finally( () => setIsCredentialLoading( false ) );
	};

	useEffect( () => {
		if ( ! postId ) {
			return;
		}

		setIsLoading( true );
		apiFetch( { path: `/originvault/v1/evaluation/${ postId }` } )
			.then( ( data: EvaluationApiResponse ) => {
				const normalized = normalizeEvaluationResponse( data );
				setEvaluation( normalized );
				if ( normalized.attachmentId ) {
					loadCredentials( normalized.attachmentId );
				}
			} )
			.catch( () => {
				setEvaluation( EMPTY_EVALUATION );
				setCredentials( null );
			} )
			.finally( () => setIsLoading( false ) );
	}, [ postId ] );

	const rerunEvaluation = () => {
		if ( ! postId ) {
			return;
		}

		setIsSaving( true );
		apiFetch( {
			path: `/originvault/v1/evaluation/${ postId }`,
			method: 'POST',
			data: {
				editor_context: {
					creator_name: creatorName || null,
					capture_method: contentType || null,
					methodology_note: methodologyNote || null,
					on_scene_claimed: onSceneClaimed,
				},
			},
		} )
			.then( ( data: EvaluationApiResponse ) => {
				const normalized = normalizeEvaluationResponse( data );
				setEvaluation( normalized );
				if ( normalized.attachmentId ) {
					loadCredentials( normalized.attachmentId, true );
				}
			} )
			.finally( () => setIsSaving( false ) );
	};

	const acknowledge = ( flagId: string ) => {
		const previous = evaluation;

		setEvaluation( ( prev: EvaluationState ) => ( {
			...prev,
			flags: prev.flags.map( ( flag ) =>
				flag.id === flagId
					? {
						...flag,
						acknowledged: true,
					}
					: flag
			),
		} ) );

		apiFetch( {
			path: `/originvault/v1/flags/${ flagId }/acknowledge`,
			method: 'POST',
			data: { post_id: postId },
		} ).catch( () => {
			setEvaluation( previous );
		} );
	};

	const activeFlags = evaluation.flags.filter( ( flag ) => ! flag.acknowledged );
	const acknowledgedFlags = evaluation.flags.filter( ( flag ) => flag.acknowledged );

	return (
		<div style={ { padding: '12px' } }>
			<PanelBody title="Evaluation Status" initialOpen={ true }>
				<div
					style={ {
						display: 'flex',
						alignItems: 'center',
						gap: 8,
						marginBottom: 12,
					} }
				>
					<StatusBadge status={ evaluation.status } />
					<span style={ { fontSize: 13, color: '#757575' } }>
						{ isLoading ? 'Loading evaluation...' : null }
						{ ! isLoading && activeFlags.length === 0 ? 'No active flags' : null }
						{ ! isLoading && activeFlags.length > 0
							? `${ activeFlags.length } active flag${ activeFlags.length !== 1 ? 's' : '' }`
							: null }
					</span>
				</div>
				<IndicatorGrid indicators={ evaluation.indicators } />
			</PanelBody>

			{ activeFlags.length > 0 && (
				<PanelBody title={ `Flags (${ activeFlags.length })` } initialOpen={ true }>
					{ activeFlags.map( ( flag ) => (
						<FlagCard key={ flag.id } flag={ flag } onAcknowledge={ () => acknowledge( flag.id ) } />
					) ) }
				</PanelBody>
			) }

			<PanelBody title="Attestations" initialOpen={ false }>
				<div style={ { marginBottom: 12 } }>
					<label
						style={ {
							fontSize: 12,
							fontWeight: 500,
							display: 'block',
							marginBottom: 4,
						} }
					>
						Creator name
					</label>
					<input
						value={ creatorName }
						onChange={ ( event: { target: { value: string } } ) => setCreatorName( event.target.value ) }
						style={ { width: '100%', fontSize: 13 } }
					/>
				</div>
				<div style={ { marginBottom: 12 } }>
					<label
						style={ {
							fontSize: 12,
							fontWeight: 500,
							display: 'block',
							marginBottom: 4,
						} }
					>
						Capture method
					</label>
					<select
						value={ contentType }
						onChange={ ( event: { target: { value: string } } ) => setContentType( event.target.value ) }
						style={ { width: '100%', fontSize: 13 } }
					>
						<option value="">Select capture method...</option>
						<option value="camera">Camera</option>
						<option value="screenshot">Screenshot</option>
						<option value="scan">Scan</option>
						<option value="ai_generated">AI generated</option>
						<option value="ai_modified">AI modified</option>
						<option value="composite">Composite</option>
						<option value="unknown">Unknown</option>
					</select>
				</div>
				<div style={ { marginBottom: 12 } }>
					<label
						style={ {
							fontSize: 12,
							fontWeight: 500,
							display: 'block',
							marginBottom: 4,
						} }
					>
						Methodology note
					</label>
					<textarea
						rows={ 3 }
						placeholder="Describe how this image was obtained..."
						value={ methodologyNote }
						onChange={ ( event: { target: { value: string } } ) => setMethodologyNote( event.target.value ) }
						style={ {
							width: '100%',
							fontSize: 13,
							resize: 'vertical',
						} }
					/>
				</div>
				<label
					style={ {
						display: 'flex',
						alignItems: 'center',
						gap: 8,
						fontSize: 13,
					} }
				>
					<input
						type="checkbox"
						checked={ onSceneClaimed }
						onChange={ ( event: { target: { checked: boolean } } ) => setOnSceneClaimed( event.target.checked ) }
					/>
					Journalist was on scene
				</label>
				<div style={ { marginTop: 12 } }>
					<Button variant="secondary" onClick={ rerunEvaluation } disabled={ isSaving || ! postId }>
						{ isSaving ? 'Re-evaluating...' : 'Re-run evaluation' }
					</Button>
				</div>
			</PanelBody>

			{ acknowledgedFlags.length > 0 && (
				<PanelBody title={ `Acknowledged (${ acknowledgedFlags.length })` } initialOpen={ false }>
					{ acknowledgedFlags.map( ( flag ) => (
						<div
							key={ flag.id }
							style={ {
								fontSize: 12,
								color: '#757575',
								padding: '6px 0',
								borderBottom: '1px solid #f0f0f0',
							} }
						>
							{ flag.label } acknowledged gap
						</div>
					) ) }
				</PanelBody>
			) }

			<PanelBody title="Content Credential Inspector" initialOpen={ false }>
				{ ! evaluation.attachmentId && <p style={ { fontSize: 12, margin: 0 } }>No image attachment selected.</p> }
				{ evaluation.attachmentId && (
					<>
						<p style={ { fontSize: 12, marginTop: 0 } }>
							Attachment ID: { evaluation.attachmentId }
						</p>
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
							<p style={ { fontSize: 12, margin: '4px 0' } }>
								Signer org: { credentials.signer.organization }
							</p>
						) }
						{ credentials?.summary?.claim_count !== undefined && (
							<p style={ { fontSize: 12, margin: '4px 0' } }>
								Claims: { credentials.summary.claim_count } | Ingredients: { credentials.summary.ingredient_count || 0 }
							</p>
						) }
						{ credentials?.checked_at && (
							<p style={ { fontSize: 12, margin: '4px 0' } }>Checked: { credentials.checked_at }</p>
						) }
						{ credentials?.error && (
							<p style={ { fontSize: 12, color: '#b32d2e', margin: '4px 0' } }>{ credentials.error }</p>
						) }
						<Button
							variant="secondary"
							onClick={ () => loadCredentials( evaluation.attachmentId as number, true ) }
							disabled={ isCredentialLoading }
						>
							{ isCredentialLoading ? 'Refreshing...' : 'Refresh manifest details' }
						</Button>
					</>
				) }
			</PanelBody>

			<div style={ { padding: '12px 0' } }>
				<Button
					variant="primary"
					style={ { width: '100%', justifyContent: 'center' } }
					disabled={ activeFlags.length > 0 }
				>
					{ activeFlags.length > 0
						? `${ activeFlags.length } flag${ activeFlags.length !== 1 ? 's' : '' } remaining`
						: 'Sign & Publish' }
				</Button>
				{ activeFlags.length > 0 && (
					<p
						style={ {
							fontSize: 11,
							color: '#757575',
							marginTop: 6,
							textAlign: 'center',
						} }
					>
						Remediate or acknowledge all flags to publish.
					</p>
				) }
			</div>
		</div>
	);
}

function StatusBadge( { status }: StatusBadgeProps ) {
	const colors: Record<string, { bg: string; color: string }> = {
		pass: { bg: '#d4edda', color: '#155724' },
		flagged: { bg: '#fff3cd', color: '#856404' },
		fail: { bg: '#f8d7da', color: '#721c24' },
		pending: { bg: '#e2e3e5', color: '#495057' },
		not_evaluable: { bg: '#e2e3e5', color: '#495057' },
	};
	const style = colors[ status ] || colors.flagged;

	return (
		<span
			style={ {
				...style,
				fontSize: 11,
				fontWeight: 600,
				padding: '2px 8px',
				borderRadius: 4,
			} }
		>
			{ status.toUpperCase() }
		</span>
	);
}

function IndicatorGrid( { indicators }: IndicatorGridProps ) {
	return (
		<div style={ { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 } }>
			{ indicators.map( ( indicator ) => (
				<div
					key={ indicator.id }
					style={ {
						display: 'flex',
						alignItems: 'center',
						gap: 4,
						fontSize: 11,
					} }
				>
					<span
						style={ {
							color:
								indicator.status === 'pass'
									? '#28a745'
									: indicator.status === 'pending' || indicator.status === 'not_evaluable'
									? '#6c757d'
									: '#ffc107',
						} }
					>
						{ indicator.status === 'pass'
							? '✓'
							: indicator.status === 'pending' || indicator.status === 'not_evaluable'
							? '…'
							: '⚑' }
					</span>
					<span style={ { color: '#555' } }>{ indicator.label }</span>
				</div>
			) ) }
		</div>
	);
}

function FlagCard( { flag, onAcknowledge }: FlagCardProps ) {
	const severityColor = {
		high: '#dc3545',
		medium: '#fd7e14',
		low: '#ffc107',
		info: '#17a2b8',
	}[ flag.severity ] || '#ffc107';

	return (
		<div
			style={ {
				border: `1px solid ${ severityColor }30`,
				borderLeft: `3px solid ${ severityColor }`,
				borderRadius: 4,
				padding: '8px 10px',
				marginBottom: 8,
			} }
		>
			<div
				style={ {
					display: 'flex',
					justifyContent: 'space-between',
					alignItems: 'center',
					marginBottom: 4,
				} }
			>
				<span style={ { fontSize: 12, fontWeight: 600 } }>{ flag.label }</span>
				<span
					style={ {
						fontSize: 10,
						color: severityColor,
						fontWeight: 600,
						textTransform: 'uppercase',
					} }
				>
					{ flag.severity }
				</span>
			</div>
			<p
				style={ {
					fontSize: 11,
					color: '#555',
					marginBottom: 8,
					lineHeight: 1.4,
				} }
			>
				{ flag.remediation }
			</p>
			<button
				onClick={ onAcknowledge }
				style={ {
					fontSize: 11,
					color: '#757575',
					background: 'none',
					border: '1px solid #ddd',
					borderRadius: 3,
					padding: '2px 8px',
					cursor: 'pointer',
				} }
			>
				Acknowledge gap
			</button>
		</div>
	);
}