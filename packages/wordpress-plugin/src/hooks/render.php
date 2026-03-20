<?php
/**
 * Frontend rendering helpers for OriginVault.
 */

defined( 'ABSPATH' ) || exit;

/**
 * Normalize an asset URL for map lookups.
 *
 * @param string $url Asset URL.
 * @return string
 */
function originvault_normalize_asset_url( $url ) {
	$url = is_string( $url ) ? trim( $url ) : '';
	if ( '' === $url ) {
		return '';
	}

	$parts = wp_parse_url( $url );
	if ( ! is_array( $parts ) ) {
		return $url;
	}

	$normalized = '';
	if ( ! empty( $parts['scheme'] ) ) {
		$normalized .= strtolower( $parts['scheme'] ) . '://';
	}
	if ( ! empty( $parts['host'] ) ) {
		$normalized .= strtolower( $parts['host'] );
	}
	if ( ! empty( $parts['path'] ) ) {
		$normalized .= $parts['path'];
	}

	return $normalized;
}

/**
 * Collect candidate attachment IDs from post HTML.
 *
 * @param string $content Post content.
 * @return array<int>
 */
function originvault_collect_attachment_ids_from_content( $content ) {
	$ids = array();

	if ( ! is_string( $content ) || '' === $content ) {
		return $ids;
	}

	if ( preg_match_all( '/wp-image-(\d+)/', $content, $class_matches ) ) {
		foreach ( $class_matches[1] as $match ) {
			$ids[] = (int) $match;
		}
	}

	if ( preg_match_all( '/<img[^>]+src=["\']([^"\']+)["\']/i', $content, $src_matches ) ) {
		foreach ( $src_matches[1] as $image_url ) {
			$attachment_id = attachment_url_to_postid( (string) $image_url );
			if ( $attachment_id > 0 ) {
				$ids[] = (int) $attachment_id;
			}
		}
	}

	return array_values( array_unique( array_filter( $ids ) ) );
}

/**
 * Collect URLs for an attachment including generated image sizes.
 *
 * @param int $attachment_id Attachment post ID.
 * @return array<string>
 */
function originvault_collect_attachment_urls( $attachment_id ) {
	$attachment_id = (int) $attachment_id;
	if ( $attachment_id <= 0 ) {
		return array();
	}

	$urls         = array();
	$original_url = wp_get_attachment_url( $attachment_id );
	if ( is_string( $original_url ) && '' !== $original_url ) {
		$urls[] = $original_url;
	}

	$meta = wp_get_attachment_metadata( $attachment_id );
	if ( isset( $meta['sizes'] ) && is_array( $meta['sizes'] ) ) {
		foreach ( array_keys( $meta['sizes'] ) as $size_name ) {
			$size_url = wp_get_attachment_image_url( $attachment_id, $size_name );
			if ( is_string( $size_url ) && '' !== $size_url ) {
				$urls[] = $size_url;
			}
		}
	}

	return array_values( array_unique( $urls ) );
}

/**
 * Build per-post payload for frontend credential rendering.
 *
 * @param int    $post_id  Post ID.
 * @param string $content  Post content.
 * @return array<string,mixed>
 */
function originvault_build_frontend_credentials_payload( $post_id, $content ) {
	$post_id = (int) $post_id;
	if ( $post_id <= 0 ) {
		return array(
			'byAttachment' => array(),
			'byUrl'        => array(),
		);
	}

	$attachment_ids = originvault_collect_attachment_ids_from_content( $content );
	$featured_id    = (int) get_post_thumbnail_id( $post_id );
	if ( $featured_id > 0 ) {
		$attachment_ids[] = $featured_id;
	}

	$attachment_ids = array_values( array_unique( array_filter( array_map( 'intval', $attachment_ids ) ) ) );
	$by_attachment  = array();
	$by_url         = array();

	foreach ( $attachment_ids as $attachment_id ) {
		$public_payload = originvault_get_public_credentials_payload( $attachment_id );
		if ( ! is_array( $public_payload ) ) {
			continue;
		}

		$by_attachment[ (string) $attachment_id ] = $public_payload;

		foreach ( originvault_collect_attachment_urls( $attachment_id ) as $asset_url ) {
			$normalized = originvault_normalize_asset_url( $asset_url );
			if ( '' !== $normalized ) {
				$by_url[ $normalized ] = (string) $attachment_id;
			}
		}
	}

	return array(
		'byAttachment' => $by_attachment,
		'byUrl'        => $by_url,
	);
}

add_action(
	'wp_enqueue_scripts',
	function() {
		if ( ! is_singular() ) {
			return;
		}

		$post_id = (int) get_queried_object_id();
		$post    = get_post( $post_id );
		if ( ! $post || ! is_string( $post->post_content ) ) {
			return;
		}

		if ( false === stripos( $post->post_content, '<img' ) && ! has_post_thumbnail( $post_id ) ) {
			return;
		}

		$payload = originvault_build_frontend_credentials_payload( $post_id, $post->post_content );

		$script_path = ORIGINVAULT_PLUGIN_DIR . 'src/frontend/credentials-view.js';
		$script_ver  = file_exists( $script_path ) ? (string) filemtime( $script_path ) : ORIGINVAULT_VERSION;

		wp_enqueue_script(
			'originvault-frontend-credentials',
			ORIGINVAULT_PLUGIN_URL . 'src/frontend/credentials-view.js',
			array(),
			$script_ver,
			true
		);

		wp_localize_script(
			'originvault-frontend-credentials',
			'originvaultPublicCredentials',
			array(
				'credentialsByAttachment' => $payload['byAttachment'],
				'attachmentByUrl'         => $payload['byUrl'],
				'ccIconUrl'               => ORIGINVAULT_PLUGIN_URL . 'assets/cr-content-credentials-logo.svg',
				'credentialsByUrlEndpoint'=> rest_url( 'originvault/v1/public/credentials-by-url' ),
			)
		);
	}
);

add_filter(
	'the_content',
	function( $content ) {
		if ( ! is_singular() || ! in_the_loop() || ! is_main_query() ) {
			return $content;
		}

		$post_id    = get_the_ID();
		$receipt_vc = get_post_meta( $post_id, '_ov_receipt_vc', true );

		if ( empty( $receipt_vc ) ) {
			return $content;
		}

		$receipt = is_array( $receipt_vc ) ? $receipt_vc : json_decode( $receipt_vc, true );
		if ( ! is_array( $receipt ) ) {
			return $content;
		}

		$pid        = (int) $post_id;
		$logo_url   = 'https://gray-objective-tiglon-784.mypinata.cloud/ipfs/Qma7EjPPPfomzEKkYcJa2ctEFPUhHaMwiojTR1wTQPg2x8';
		$modal_id   = 'ov-receipt-modal-' . $pid;
		$close_id   = 'ov-receipt-close-' . $pid;
		$trigger_id = 'ov-receipt-trigger-' . $pid;

		// Date formatter (closure â€” safe to call multiple times per request).
		$fmt_date = function( $iso ) {
			if ( ! $iso ) {
				return '';
			}
			$ts = strtotime( $iso );
			return $ts ? gmdate( 'M j, Y g:i A', $ts ) . ' UTC' : $iso;
		};

		// ---- Extract schema fields ----
		$cs          = isset( $receipt['credentialSubject'] ) && is_array( $receipt['credentialSubject'] ) ? $receipt['credentialSubject'] : array();
		$article     = isset( $cs['article'] ) && is_array( $cs['article'] ) ? $cs['article'] : array();
		$publisher   = isset( $cs['publisher'] ) && is_array( $cs['publisher'] ) ? $cs['publisher'] : array();
		$eval_sum    = isset( $cs['evaluation_summary'] ) && is_array( $cs['evaluation_summary'] ) ? $cs['evaluation_summary'] : array();
		$components  = isset( $cs['components'] ) && is_array( $cs['components'] ) ? $cs['components'] : array();
		$flags       = isset( $eval_sum['remaining_flags'] ) && is_array( $eval_sum['remaining_flags'] ) ? $eval_sum['remaining_flags'] : array();

		$overall_status  = isset( $eval_sum['overall_status'] ) ? $eval_sum['overall_status'] : '';
		$issuer          = isset( $receipt['issuer'] ) ? $receipt['issuer'] : '';
		$issued_date     = isset( $receipt['issuanceDate'] ) ? $receipt['issuanceDate'] : '';
		$receipt_id      = isset( $receipt['id'] ) ? $receipt['id'] : '';
		$publisher_name  = isset( $publisher['name'] ) ? $publisher['name'] : '';
		$org_did         = isset( $publisher['org_did'] ) ? $publisher['org_did'] : '';
		$trust_framework = isset( $publisher['trust_framework'] ) ? $publisher['trust_framework'] : '';
		$art_title       = isset( $article['title'] ) ? $article['title'] : get_the_title( $pid );
		$art_url         = isset( $article['url'] ) ? $article['url'] : '';
		$art_did         = isset( $article['did'] ) ? $article['did'] : '';
		$art_published   = isset( $article['published_at'] ) ? $article['published_at'] : '';
		$eval_at         = isset( $eval_sum['evaluated_at'] ) ? $eval_sum['evaluated_at'] : '';
		$profile_id      = isset( $eval_sum['profile_ref']['profile_id'] ) ? $eval_sum['profile_ref']['profile_id'] : '';
		$proof           = isset( $receipt['proof'] ) && is_array( $receipt['proof'] ) ? $receipt['proof'] : array();
		$proof_type      = isset( $proof['type'] ) ? $proof['type'] : '';
		$proof_vm        = isset( $proof['verificationMethod'] ) ? $proof['verificationMethod'] : '';

		// Byline from WP author.
		$byline   = '';
		$post_obj = get_post( $pid );
		if ( $post_obj ) {
			$author_id = (int) $post_obj->post_author;
			$first     = get_user_meta( $author_id, 'first_name', true );
			$last      = get_user_meta( $author_id, 'last_name', true );
			$byline    = trim( $first . ' ' . $last ) ?: get_the_author_meta( 'display_name', $author_id );
		}

		// Receipt number.
		if ( $receipt_id ) {
			$receipt_num = 'OV-' . strtoupper( substr( md5( $receipt_id ), 0, 12 ) );
		} elseif ( $issued_date ) {
			$receipt_num = 'OV-' . gmdate( 'Y-md', strtotime( $issued_date ) ) . $pid;
		} else {
			$receipt_num = 'OV-' . $pid;
		}

		// Content type label from components.
		$ctypes = array();
		foreach ( $components as $c ) {
			$ct = isset( $c['content_type'] ) ? $c['content_type'] : '';
			if ( strpos( $ct, 'image/' ) === 0 ) {
				$ctypes['Image'] = true;
			} elseif ( strpos( $ct, 'video/' ) === 0 ) {
				$ctypes['Video'] = true;
			} elseif ( '' !== $ct ) {
				$ctypes['Text'] = true;
			}
		}
		$ctype_label = 'News Article' . ( ! empty( $ctypes ) ? ' / ' . implode( ' + ', array_keys( $ctypes ) ) : '' );

		// Status banner.
		if ( 'pass' === $overall_status ) {
			$banner_cls   = 'ovr-banner--pass';
			$banner_icon  = '&#10003;';
			$banner_label = 'VERIFIED &mdash; No flags at publish time. This content record is clean.';
		} elseif ( 'flagged' === $overall_status ) {
			$flag_count   = count( $flags );
			$banner_cls   = 'ovr-banner--flagged';
			$banner_icon  = '&#9679;';
			$banner_label = 'PARTIAL &mdash; ' . $flag_count . ' flag' . ( 1 !== $flag_count ? 's' : '' ) . ' require' . ( 1 === $flag_count ? 's' : '' ) . ' attention.';
		} else {
			$banner_cls   = 'ovr-banner--unknown';
			$banner_icon  = '&#9679;';
			$banner_label = 'EVALUATED';
		}

		// Chain of custody steps.
		$chain_steps = array();
		if ( $publisher_name ) {
			$chain_steps[] = array(
				'status' => 'verified',
				'actor'  => $publisher_name,
				'action' => 'Origin &mdash; authored &amp; signed',
				'time'   => $fmt_date( $art_published ?: $issued_date ),
			);
		}
		if ( $eval_at ) {
			$chain_steps[] = array(
				'status' => 'verified',
				'actor'  => 'OriginVault Engine',
				'action' => 'Evaluated &amp; receipt issued',
				'time'   => $fmt_date( $eval_at ),
			);
		}
		if ( $issued_date && $eval_at !== $issued_date ) {
			$chain_steps[] = array(
				'status' => 'verified',
				'actor'  => $issuer ?: 'OriginVault',
				'action' => 'Receipt credential signed',
				'time'   => $fmt_date( $issued_date ),
			);
		}

		// Verified signals.
		$c2pa_count = 0;
		foreach ( $components as $c ) {
			if ( ! empty( $c['c2pa_manifest_present'] ) ) {
				++$c2pa_count;
			}
		}
		$signals = array();
		if ( $c2pa_count > 0 ) {
			$comp_count = count( $components );
			$signals[]  = 'C2PA manifest present on ' . $c2pa_count . ' of ' . $comp_count . ' content component' . ( 1 !== $comp_count ? 's' : '' );
		}
		if ( $proof_type && 'mock' !== strtolower( $proof_type ) ) {
			$signals[] = 'Cryptographic proof &mdash; ' . esc_html( $proof_type );
		}
		if ( $org_did ) {
			$signals[] = 'Publisher identity anchored on-chain';
		}
		if ( $art_did ) {
			$signals[] = 'Article DID registered on cheqd';
		}

		// ---- Render ----
		ob_start();
		?>
<style id="ov-receipt-style-<?php echo $pid; ?>">
/* â”€â”€ Bar â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.ov-bar{display:flex;align-items:center;gap:12px;margin-top:32px;padding:14px 18px;background:#f7f8fa;border:1px solid #e3e6ea;border-radius:10px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
.ov-bar-logo{width:28px;height:28px;flex-shrink:0}
.ov-bar-text{flex:1;font-size:14px;color:#444;line-height:1.4}
.ov-bar-text strong{color:#0e151b}
.ov-bar-btn{flex-shrink:0;padding:7px 16px;background:#0e151b;color:#fff;border:0;border-radius:7px;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap}
.ov-bar-btn:hover{background:#1f2c38}
/* â”€â”€ Overlay â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.ov-overlay{position:fixed;inset:0;background:rgba(10,15,20,.6);backdrop-filter:blur(3px);z-index:99990;display:none;align-items:flex-start;justify-content:center;padding:40px 16px 16px;box-sizing:border-box}
.ov-overlay.is-open{display:flex}
/* â”€â”€ Panel â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.ovr-panel{width:min(620px,100%);max-height:calc(100vh - 72px);background:#fff;border-radius:12px;box-shadow:0 24px 64px rgba(0,0,0,.22);overflow:hidden;display:flex;flex-direction:column;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#111}
/* â”€â”€ Top bar â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.ovr-topbar{display:flex;align-items:center;gap:10px;padding:12px 16px;background:#0e151b;flex-shrink:0}
.ovr-topbar img{width:22px;height:22px;border-radius:4px}
.ovr-topbar-titles{flex:1}
.ovr-topbar-name{font-size:13px;font-weight:700;color:#fff;letter-spacing:.05em;text-transform:uppercase}
.ovr-topbar-sub{font-size:11px;color:#94a3b8;letter-spacing:.02em}
.ovr-topbar-badge{font-size:11px;color:#94a3b8;border:1px solid #334155;border-radius:4px;padding:2px 8px;white-space:nowrap}
.ovr-close{border:0;background:#1e293b;color:#94a3b8;border-radius:6px;padding:6px 12px;font-size:12px;cursor:pointer;flex-shrink:0}
/* â”€â”€ Scrollable body â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.ovr-body{overflow-y:auto;flex:1}
/* â”€â”€ Meta grid â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.ovr-meta{display:grid;grid-template-columns:1fr 1fr;border-bottom:2px solid #f0f2f4}
.ovr-mc{padding:10px 16px;border-right:1px solid #f0f2f4;border-bottom:1px solid #f0f2f4}
.ovr-mc:nth-child(even){border-right:0}
.ovr-mc--wide{grid-column:1/-1;border-right:0}
.ovr-ml{font-size:10px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#9ca3af;margin-bottom:3px}
.ovr-mv{font-size:13px;color:#0e151b;font-weight:500;line-height:1.35}
.ovr-mv--mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:#374151;word-break:break-all}
/* â”€â”€ Sections â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.ovr-section{padding:14px 16px;border-bottom:1px solid #f0f2f4}
.ovr-section--muted{background:#fafafa}
.ovr-section-title{font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#9ca3af;margin-bottom:10px}
/* â”€â”€ KV rows â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.ovr-kv{display:flex;gap:8px;font-size:12px;line-height:1.6;align-items:baseline;margin-bottom:2px}
.ovr-k{flex-shrink:0;width:120px;color:#9ca3af}
.ovr-v{color:#0e151b;word-break:break-all}
.ovr-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:#374151;word-break:break-all}
/* â”€â”€ Chain of custody â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.ovr-chain{padding:14px 16px;border-bottom:1px solid #f0f2f4}
.ovr-step{display:flex;gap:12px;position:relative;padding-bottom:18px}
.ovr-step:last-child{padding-bottom:0}
.ovr-step-spine{display:flex;flex-direction:column;align-items:center;flex-shrink:0;width:14px}
.ovr-dot{width:13px;height:13px;border-radius:50%;flex-shrink:0;margin-top:2px}
.ovr-dot--verified{background:#059669}
.ovr-dot--pending{background:#fff;border:2px solid #d1d5db}
.ovr-spine-line{flex:1;width:2px;background:#e5e7eb;margin-top:4px;min-height:12px}
.ovr-step:last-child .ovr-spine-line{display:none}
.ovr-step-body{flex:1;padding-bottom:2px}
.ovr-step-actor{font-size:13px;font-weight:600;color:#0e151b;display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.ovr-step-tag{font-size:10px;font-weight:700;padding:2px 7px;border-radius:10px;text-transform:uppercase;letter-spacing:.04em;flex-shrink:0}
.ovr-step-tag--verified{background:#d1fae5;color:#065f46}
.ovr-step-tag--pending{background:#f3f4f6;color:#6b7280}
.ovr-step-action{font-size:12px;color:#6b7280;margin-top:2px}
.ovr-step-time{font-size:11px;color:#9ca3af;margin-top:2px}
/* â”€â”€ Signals â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.ovr-signal{display:flex;align-items:baseline;gap:8px;font-size:13px;padding:3px 0;color:#111}
.ovr-signal-chk{color:#059669;font-size:14px;flex-shrink:0}
/* â”€â”€ Status banner â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.ovr-banner{display:flex;align-items:center;gap:10px;padding:11px 16px;font-size:13px;font-weight:700;margin:12px 16px;border-radius:8px}
.ovr-banner--pass{background:#d1fae5;color:#065f46}
.ovr-banner--flagged{background:#fef3c7;color:#92400e}
.ovr-banner--unknown{background:#f3f4f6;color:#374151}
/* â”€â”€ Flag cards â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
.ovr-flag{border:1px solid #e5e7eb;border-left-width:3px;border-radius:6px;padding:10px 12px;margin-bottom:8px}
.ovr-flag--critical,.ovr-flag--high{border-left-color:#ef4444}
.ovr-flag--medium{border-left-color:#f59e0b}
.ovr-flag--low{border-left-color:#d1d5db}
.ovr-flag-head{display:flex;align-items:center;gap:8px;margin-bottom:5px;flex-wrap:wrap}
.ovr-flag-icon{font-size:14px;flex-shrink:0}
.ovr-flag-icon--red{color:#ef4444}
.ovr-flag-icon--amber{color:#f59e0b}
.ovr-flag-type{font-size:13px;font-weight:600;color:#111;text-transform:capitalize;flex:1}
.ovr-flag-sev{font-size:10px;font-weight:700;padding:2px 7px;border-radius:4px;text-transform:uppercase;flex-shrink:0}
.ovr-flag-sev--critical{background:#fee2e2;color:#991b1b}
.ovr-flag-sev--high{background:#fed7aa;color:#9a3412}
.ovr-flag-sev--medium{background:#fef3c7;color:#92400e}
.ovr-flag-sev--low{background:#f3f4f6;color:#374151}
.ovr-flag-indicator{font-size:12px;color:#6b7280;margin-bottom:3px}
.ovr-flag-action{font-size:12px;color:#374151;line-height:1.45}
.ovr-flag-disp{display:inline-block;font-size:11px;font-weight:700;margin-top:5px;padding:2px 8px;border-radius:4px}
.ovr-flag-disp--ack{background:#d1fae5;color:#065f46}
.ovr-flag-disp--unack{background:#fef3c7;color:#92400e}
</style>

<div class="ov-bar">
	<img class="ov-bar-logo" src="<?php echo esc_url( $logo_url ); ?>" alt="OriginVault">
	<div class="ov-bar-text">This article has been <strong>evaluated with OriginVault</strong> &mdash; an evidence reliability receipt was issued at publish time.</div>
	<button id="<?php echo esc_attr( $trigger_id ); ?>" class="ov-bar-btn" type="button">View Receipt</button>
</div>

<div id="<?php echo esc_attr( $modal_id ); ?>" class="ov-overlay" aria-hidden="true">
<div class="ovr-panel" role="dialog" aria-modal="true" aria-label="Evidence Reliability Receipt">

	<div class="ovr-topbar">
		<img src="<?php echo esc_url( $logo_url ); ?>" alt="OriginVault">
		<div class="ovr-topbar-titles">
			<div class="ovr-topbar-name">OriginVault</div>
			<div class="ovr-topbar-sub">Content Provenance Receipt</div>
		</div>
		<span class="ovr-topbar-badge">Content Record</span>
		<button id="<?php echo esc_attr( $close_id ); ?>" class="ovr-close" type="button">Close</button>
	</div>

	<div class="ovr-body">

		<!-- Meta grid -->
		<div class="ovr-meta">
			<div class="ovr-mc">
				<div class="ovr-ml">Receipt #</div>
				<div class="ovr-mv"><?php echo esc_html( $receipt_num ); ?></div>
			</div>
			<div class="ovr-mc">
				<div class="ovr-ml">Date / Time</div>
				<div class="ovr-mv"><?php echo esc_html( $fmt_date( $issued_date ) ); ?></div>
			</div>
			<div class="ovr-mc">
				<div class="ovr-ml">Content Type</div>
				<div class="ovr-mv"><?php echo esc_html( $ctype_label ); ?></div>
			</div>
			<?php if ( $byline ) : ?>
			<div class="ovr-mc">
				<div class="ovr-ml">Byline</div>
				<div class="ovr-mv"><?php echo esc_html( $byline ); ?></div>
			</div>
			<?php endif; ?>
			<?php if ( $art_title ) : ?>
			<div class="ovr-mc ovr-mc--wide">
				<div class="ovr-ml">Headline</div>
				<div class="ovr-mv">&ldquo;<?php echo esc_html( $art_title ); ?>&rdquo;</div>
			</div>
			<?php endif; ?>
		</div>

		<!-- Issuing Organization -->
		<?php if ( $publisher_name || $org_did || $issuer || $proof_type ) : ?>
		<div class="ovr-section">
			<div class="ovr-section-title">Issuing Organization</div>
			<?php if ( $publisher_name ) : ?>
			<div class="ovr-kv"><span class="ovr-k">Publisher</span><span class="ovr-v"><?php echo esc_html( $publisher_name ); ?></span></div>
			<?php endif; ?>
			<?php if ( $org_did ) : ?>
			<div class="ovr-kv"><span class="ovr-k">Root DID</span><span class="ovr-v ovr-mono"><?php echo esc_html( $org_did ); ?></span></div>
			<?php endif; ?>
			<?php if ( $issuer ) : ?>
			<div class="ovr-kv"><span class="ovr-k">Issuer DID</span><span class="ovr-v ovr-mono"><?php echo esc_html( $issuer ); ?></span></div>
			<?php endif; ?>
			<?php if ( $proof_type ) : ?>
			<div class="ovr-kv"><span class="ovr-k">Standard</span><span class="ovr-v"><?php echo esc_html( $proof_type ); ?></span></div>
			<?php endif; ?>
			<?php if ( $trust_framework ) : ?>
			<div class="ovr-kv"><span class="ovr-k">Trust Framework</span><span class="ovr-v ovr-mono"><?php echo esc_html( $trust_framework ); ?></span></div>
			<?php endif; ?>
		</div>
		<?php endif; ?>

		<!-- Chain of Custody -->
		<?php if ( ! empty( $chain_steps ) ) : ?>
		<div class="ovr-chain">
			<div class="ovr-section-title">Chain of Custody</div>
			<?php foreach ( $chain_steps as $step ) : ?>
			<div class="ovr-step">
				<div class="ovr-step-spine">
					<div class="ovr-dot ovr-dot--<?php echo esc_attr( $step['status'] ); ?>"></div>
					<div class="ovr-spine-line"></div>
				</div>
				<div class="ovr-step-body">
					<div class="ovr-step-actor">
						<?php echo esc_html( $step['actor'] ); ?>
						<span class="ovr-step-tag ovr-step-tag--<?php echo esc_attr( $step['status'] ); ?>"><?php echo 'verified' === $step['status'] ? 'Verified' : 'Pending'; ?></span>
					</div>
					<div class="ovr-step-action"><?php echo $step['action']; // phpcs:ignore ?></div>
					<?php if ( $step['time'] ) : ?>
					<div class="ovr-step-time"><?php echo esc_html( $step['time'] ); ?></div>
					<?php endif; ?>
				</div>
			</div>
			<?php endforeach; ?>
		</div>
		<?php endif; ?>

		<!-- Trust Report -->
		<div class="ovr-section">
			<div class="ovr-section-title">Trust Report</div>
			<?php if ( $profile_id ) : ?>
			<div class="ovr-kv"><span class="ovr-k">Trust Profile</span><span class="ovr-v ovr-mono"><?php echo esc_html( $profile_id ); ?></span></div>
			<?php endif; ?>
			<?php if ( $eval_at ) : ?>
			<div class="ovr-kv"><span class="ovr-k">Evaluated</span><span class="ovr-v"><?php echo esc_html( $fmt_date( $eval_at ) ); ?></span></div>
			<?php endif; ?>
		</div>

		<!-- Verified signals -->
		<?php if ( ! empty( $signals ) ) : ?>
		<div class="ovr-section">
			<div class="ovr-section-title">Verified Signals</div>
			<?php foreach ( $signals as $sig ) : ?>
			<div class="ovr-signal"><span class="ovr-signal-chk">&#10003;</span><span><?php echo $sig; // phpcs:ignore ?></span></div>
			<?php endforeach; ?>
		</div>
		<?php endif; ?>

		<!-- Status banner -->
		<div class="ovr-banner <?php echo esc_attr( $banner_cls ); ?>">
			<?php echo $banner_icon; // phpcs:ignore ?>&nbsp;<?php echo $banner_label; // phpcs:ignore ?>
		</div>

		<!-- Flag cards -->
		<?php if ( ! empty( $flags ) ) : ?>
		<div class="ovr-section">
			<?php foreach ( $flags as $flag ) : ?>
			<?php
				$severity  = isset( $flag['severity'] ) ? $flag['severity'] : 'low';
				$disp      = isset( $flag['disposition'] ) ? $flag['disposition'] : '';
				$flag_type = isset( $flag['flag_type'] ) ? $flag['flag_type'] : '';
				$ind_id    = isset( $flag['indicator_id'] ) ? $flag['indicator_id'] : '';
				$ack_by    = isset( $flag['acknowledged_by'] ) && $flag['acknowledged_by'] ? $flag['acknowledged_by'] : '';
				$is_hot    = in_array( $severity, array( 'critical', 'high' ), true );
				$flag_icon = $is_hot
					? '<span class="ovr-flag-icon ovr-flag-icon--red">&#9747;</span>'
					: '<span class="ovr-flag-icon ovr-flag-icon--amber">&#9888;</span>';
				if ( 'acknowledged' === $disp ) {
					$action_text = $ack_by ? 'Acknowledged by ' . esc_html( $ack_by ) . '.' : 'Reviewed and accepted by the editorial team.';
				} else {
					$action_text = 'No editorial acknowledgment on record &mdash; requires review.';
				}
			?>
			<div class="ovr-flag ovr-flag--<?php echo esc_attr( $severity ); ?>">
				<div class="ovr-flag-head">
					<?php echo $flag_icon; // phpcs:ignore ?>
					<span class="ovr-flag-type"><?php echo esc_html( ucwords( str_replace( '_', ' ', $flag_type ) ) ); ?></span>
					<span class="ovr-flag-sev ovr-flag-sev--<?php echo esc_attr( $severity ); ?>"><?php echo esc_html( $severity ); ?></span>
				</div>
				<?php if ( $ind_id ) : ?>
				<div class="ovr-flag-indicator">Indicator: <?php echo esc_html( ucwords( str_replace( '_', ' ', $ind_id ) ) ); ?></div>
				<?php endif; ?>
				<div class="ovr-flag-action"><?php echo $action_text; // phpcs:ignore ?></div>
				<span class="ovr-flag-disp ovr-flag-disp--<?php echo 'acknowledged' === $disp ? 'ack' : 'unack'; ?>"><?php echo esc_html( ucfirst( $disp ) ); ?></span>
			</div>
			<?php endforeach; ?>
		</div>
		<?php elseif ( 'pass' === $overall_status ) : ?>
		<div class="ovr-section" style="color:#065f46;font-size:13px;padding:14px 16px;">
			All evaluated signals passed. No flags were raised at publish time.
		</div>
		<?php endif; ?>

		<!-- Article Identity footer -->
		<?php if ( $art_did || $art_url || $proof_vm ) : ?>
		<div class="ovr-section ovr-section--muted">
			<div class="ovr-section-title">Article Identity</div>
			<?php if ( $art_did ) : ?>
			<div class="ovr-kv"><span class="ovr-k">Article DID</span><span class="ovr-v ovr-mono"><?php echo esc_html( $art_did ); ?></span></div>
			<?php endif; ?>
			<?php if ( $art_url ) : ?>
			<div class="ovr-kv"><span class="ovr-k">Canonical URL</span><span class="ovr-v ovr-mono"><?php echo esc_html( $art_url ); ?></span></div>
			<?php endif; ?>
			<?php if ( $proof_vm ) : ?>
			<div class="ovr-kv"><span class="ovr-k">Verification Key</span><span class="ovr-v ovr-mono"><?php echo esc_html( $proof_vm ); ?></span></div>
			<?php endif; ?>
		</div>
		<?php endif; ?>

	</div><!-- .ovr-body -->
</div><!-- .ovr-panel -->
</div><!-- .ov-overlay -->

<script>
(function(){
	var trigger = document.getElementById(<?php echo wp_json_encode( $trigger_id ); ?>);
	var modal   = document.getElementById(<?php echo wp_json_encode( $modal_id ); ?>);
	var close   = document.getElementById(<?php echo wp_json_encode( $close_id ); ?>);
	if (!trigger || !modal || !close) { return; }
	function openModal()  { modal.classList.add("is-open");    modal.setAttribute("aria-hidden","false"); }
	function closeModal() { modal.classList.remove("is-open"); modal.setAttribute("aria-hidden","true");  }
	trigger.addEventListener("click", function(e){ e.preventDefault(); openModal(); });
	close.addEventListener("click", closeModal);
	modal.addEventListener("click", function(e){ if (e.target === modal) { closeModal(); } });
	document.addEventListener("keydown", function(e){ if (e.key === "Escape") { closeModal(); } });
})();
</script>
		<?php
		$widget = ob_get_clean();

		return $content . $widget;
	}
);
