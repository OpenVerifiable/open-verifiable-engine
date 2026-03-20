<?php
/**
 * Upload Hook: Trigger evaluation when image is attached.
 *
 * Called when an image is uploaded and when editor context changes.
 */

/**
 * Build the coordinator payload for an attachment.
 *
 * @param int   $attachment_id Attachment post ID.
 * @param array $editor_context Editor-supplied overrides.
 * @return array<string, mixed>|WP_Error
 */
function originvault_build_evaluation_payload( $attachment_id, $editor_context = array() ) {
    $file_url  = wp_get_attachment_url( $attachment_id );
    $file_path = get_attached_file( $attachment_id );
    $mime_type = get_post_mime_type( $attachment_id );

    if ( ! $file_url || ! $file_path || ! file_exists( $file_path ) ) {
        return new WP_Error( 'missing_attachment_file', 'Attachment file is not available for evaluation.' );
    }

    return array(
        'asset'          => array(
            'attachment_id' => $attachment_id,
            'file_url'      => $file_url,
            'file_path'     => $file_path,
            'file_hash'     => 'sha256:' . hash_file( 'sha256', $file_path ),
            'mime_type'     => $mime_type,
        ),
        'file_url'       => $file_url,
        'file_path'      => $file_path,
        'file_hash'      => 'sha256:' . hash_file( 'sha256', $file_path ),
        'mime_type'      => $mime_type,
        'profile_id'     => 'default-trust-project-v0.1',
        'org_values'     => originvault_get_org_values(),
        'editor_context' => $editor_context,
    );
}

/**
 * Persist evaluation response into post meta.
 *
 * @param int   $attachment_id Attachment post ID.
 * @param array $response_data Coordinator response.
 * @param array $editor_context Editor-supplied overrides.
 * @return array<string, mixed>
 */
function originvault_store_evaluation_response( $attachment_id, $response_data, $editor_context = array() ) {
    $report = isset( $response_data['report'] ) ? $response_data['report'] : null;
    $flags  = isset( $response_data['flags'] ) ? $response_data['flags'] : array();

    // Preserve local lifecycle updates (acknowledged/resolved) across re-evaluation.
    $flags = originvault_merge_flag_lifecycle_state( $attachment_id, $flags );
    $report = originvault_sync_report_with_flags( $report, $flags );

    if ( isset( $response_data['indicators'] ) ) {
        update_post_meta( $attachment_id, '_ov_trust_indicators', wp_json_encode( $response_data['indicators'] ) );
    }

    if ( null !== $report ) {
        update_post_meta( $attachment_id, '_ov_evaluation_result', wp_json_encode( $report ) );
    }

    update_post_meta( $attachment_id, '_ov_flags', wp_json_encode( $flags ) );
    update_post_meta( $attachment_id, '_ov_editor_context', wp_json_encode( $editor_context ) );
    update_post_meta( $attachment_id, '_ov_evaluation_timestamp', current_time( 'c' ) );
    update_post_meta( $attachment_id, '_ov_manifest_status', 'evaluated' );

    return array(
        'attachment_id' => $attachment_id,
        'evaluation'    => $report,
        'flags'         => $flags,
        'indicators'    => isset( $response_data['indicators'] ) ? $response_data['indicators'] : null,
        'status'        => $report ? 'evaluated' : 'pending',
    );
}

/**
 * Parse an existing JSON-encoded meta value into an array.
 *
 * @param mixed $raw Raw meta value.
 * @return array
 */
function originvault_meta_json_array( $raw ) {
    if ( is_array( $raw ) ) {
        return $raw;
    }

    if ( ! is_string( $raw ) || '' === $raw ) {
        return array();
    }

    $decoded = json_decode( $raw, true );
    return is_array( $decoded ) ? $decoded : array();
}

/**
 * Preserve lifecycle fields from existing flags when re-evaluating the same flag type.
 *
 * @param int   $attachment_id Attachment post ID.
 * @param array $incoming_flags Fresh flags from coordinator.
 * @return array
 */
function originvault_merge_flag_lifecycle_state( $attachment_id, $incoming_flags ) {
    $existing_flags = originvault_meta_json_array( get_post_meta( $attachment_id, '_ov_flags', true ) );
    if ( empty( $existing_flags ) || ! is_array( $incoming_flags ) ) {
        return is_array( $incoming_flags ) ? $incoming_flags : array();
    }

    $existing_index = array();
    foreach ( $existing_flags as $existing_flag ) {
        if ( empty( $existing_flag['flag_type_id'] ) || empty( $existing_flag['indicator_id'] ) ) {
            continue;
        }
        $key = $existing_flag['flag_type_id'] . '|' . $existing_flag['indicator_id'];
        $existing_index[ $key ] = $existing_flag;
    }

    $merged = array();
    foreach ( $incoming_flags as $incoming_flag ) {
        if ( empty( $incoming_flag['flag_type_id'] ) || empty( $incoming_flag['indicator_id'] ) ) {
            $merged[] = $incoming_flag;
            continue;
        }

        $key = $incoming_flag['flag_type_id'] . '|' . $incoming_flag['indicator_id'];
        if ( ! isset( $existing_index[ $key ] ) ) {
            $merged[] = $incoming_flag;
            continue;
        }

        $existing = $existing_index[ $key ];
        foreach ( array( 'acknowledged', 'acknowledged_by', 'acknowledged_at', 'resolved_by', 'resolved_at', 'resolved_via' ) as $field ) {
            if ( array_key_exists( $field, $existing ) && null !== $existing[ $field ] && '' !== $existing[ $field ] ) {
                $incoming_flag[ $field ] = $existing[ $field ];
            }
        }

        if ( ! empty( $incoming_flag['resolved_at'] ) ) {
            $incoming_flag['status'] = 'resolved';
        } elseif ( ! empty( $incoming_flag['acknowledged'] ) ) {
            $incoming_flag['status'] = 'acknowledged';
        }

        $merged[] = $incoming_flag;
    }

    return $merged;
}

/**
 * Keep report-level counters aligned with merged flag lifecycle state.
 *
 * @param array|null $report Evaluation report.
 * @param array      $flags  Merged flags.
 * @return array|null
 */
function originvault_sync_report_with_flags( $report, $flags ) {
    if ( ! is_array( $report ) ) {
        return $report;
    }

    $ack_count = 0;
    $open_count = 0;
    foreach ( $flags as $flag ) {
        if ( ! empty( $flag['acknowledged'] ) || ( isset( $flag['status'] ) && 'acknowledged' === $flag['status'] ) ) {
            $ack_count++;
        }
        if ( isset( $flag['status'] ) && in_array( $flag['status'], array( 'open', 'acknowledged' ), true ) ) {
            $open_count++;
        }
    }

    $report['total_flags'] = count( $flags );
    $report['total_acknowledged'] = $ack_count;
    $report['all_flags_resolved'] = 0 === $open_count;

    return $report;
}

/**
 * Return cached evaluation state for offline/degraded operation.
 *
 * @param int    $attachment_id Attachment post ID.
 * @param string $status        Response status.
 * @param string $error_message Optional error context.
 * @return array<string, mixed>
 */
function originvault_get_cached_evaluation_state( $attachment_id, $status, $error_message = '' ) {
    $evaluation = get_post_meta( $attachment_id, '_ov_evaluation_result', true );
    $flags      = get_post_meta( $attachment_id, '_ov_flags', true );
    $indicators = get_post_meta( $attachment_id, '_ov_trust_indicators', true );

    $indicators_array = $indicators ? ( is_array( $indicators ) ? $indicators : json_decode( $indicators, true ) ) : null;

    return array(
        'attachment_id' => $attachment_id,
        'evaluation'    => $evaluation ? ( is_array( $evaluation ) ? $evaluation : json_decode( $evaluation, true ) ) : null,
        'flags'         => $flags ? ( is_array( $flags ) ? $flags : json_decode( $flags, true ) ) : array(),
        'indicators'    => originvault_redact_sensitive_indicators( $indicators_array ),
        'status'        => $status,
        'error'         => $error_message,
    );
}

/**
 * Redact internal-only indicator fields from API-facing responses.
 *
 * @param mixed $indicators Indicator set payload.
 * @return mixed
 */
function originvault_redact_sensitive_indicators( $indicators ) {
    if ( ! is_array( $indicators ) ) {
        return $indicators;
    }

    if ( isset( $indicators['indicators']['locally_sourced'] ) && is_array( $indicators['indicators']['locally_sourced'] ) ) {
        $indicators['indicators']['locally_sourced']['capture_latitude'] = null;
        $indicators['indicators']['locally_sourced']['capture_longitude'] = null;
    }

    return $indicators;
}

/**
 * Call coordinator /evaluate and persist results.
 *
 * @param int   $attachment_id Attachment post ID.
 * @param array $editor_context Editor-supplied overrides.
 * @return array<string, mixed>|WP_Error
 */
function originvault_evaluate_attachment( $attachment_id, $editor_context = array() ) {
    $payload = originvault_build_evaluation_payload( $attachment_id, $editor_context );

    if ( is_wp_error( $payload ) ) {
        update_post_meta( $attachment_id, '_ov_manifest_status', 'evaluation_failed' );
        return $payload;
    }

    $response = wp_remote_post(
        originvault_get_coordinator_url() . '/evaluate',
        array(
            'blocking'  => true,
            'timeout'   => 15,
            'sslverify' => false,
            'headers'   => originvault_get_request_headers(),
            'body'      => wp_json_encode( $payload ),
        )
    );

    if ( is_wp_error( $response ) ) {
        $cached = originvault_get_cached_evaluation_state( $attachment_id, 'offline_cached', $response->get_error_message() );
        if ( ! empty( $cached['evaluation'] ) || ! empty( $cached['flags'] ) || ! empty( $cached['indicators'] ) ) {
            update_post_meta( $attachment_id, '_ov_manifest_status', 'evaluation_offline_cached' );
            update_post_meta( $attachment_id, '_ov_evaluation_timestamp', current_time( 'c' ) );
            return $cached;
        }

        update_post_meta( $attachment_id, '_ov_manifest_status', 'evaluation_offline_unavailable' );
        return originvault_get_cached_evaluation_state( $attachment_id, 'offline_unavailable', $response->get_error_message() );
    }

    $body          = wp_remote_retrieve_body( $response );
    $response_data = json_decode( $body, true );

    if ( 200 !== wp_remote_retrieve_response_code( $response ) || ! is_array( $response_data ) ) {
        $cached = originvault_get_cached_evaluation_state( $attachment_id, 'offline_cached', 'Coordinator returned an invalid evaluation response.' );
        if ( ! empty( $cached['evaluation'] ) || ! empty( $cached['flags'] ) || ! empty( $cached['indicators'] ) ) {
            update_post_meta( $attachment_id, '_ov_manifest_status', 'evaluation_offline_cached' );
            update_post_meta( $attachment_id, '_ov_evaluation_timestamp', current_time( 'c' ) );
            return $cached;
        }

        update_post_meta( $attachment_id, '_ov_manifest_status', 'evaluation_offline_unavailable' );
        return originvault_get_cached_evaluation_state( $attachment_id, 'offline_unavailable', 'Coordinator returned an invalid evaluation response.' );
    }

    return originvault_store_evaluation_response( $attachment_id, $response_data, $editor_context );
}

/**
 * Build multipart body for validation endpoint upload.
 *
 * @param string $file_path Absolute file path.
 * @param string $mime_type Attachment mime type.
 * @param string $boundary Multipart boundary.
 * @return string|WP_Error
 */
function originvault_build_validate_multipart_body( $file_path, $mime_type, $boundary ) {
    $file_name = basename( $file_path );
    $contents  = file_get_contents( $file_path );

    if ( false === $contents ) {
        return new WP_Error( 'file_read_failed', 'Unable to read attachment file for credential validation.' );
    }

    $eol  = "\r\n";
    $body = '--' . $boundary . $eol;
    $body .= 'Content-Disposition: form-data; name="file"; filename="' . $file_name . '"' . $eol;
    $body .= 'Content-Type: ' . $mime_type . $eol . $eol;
    $body .= $contents . $eol;
    $body .= '--' . $boundary . '--' . $eol;

    return $body;
}

/**
 * Validate a raw file path against coordinator /v1/validate.
 *
 * @param string $file_path Absolute file path.
 * @param string $mime_type Mime type.
 * @return array<string,mixed>|WP_Error
 */
function originvault_validate_file_credentials_payload( $file_path, $mime_type ) {
    if ( ! $file_path || ! file_exists( $file_path ) ) {
        return new WP_Error( 'missing_file', 'File is not available for credential validation.' );
    }

    if ( ! is_string( $mime_type ) || '' === $mime_type ) {
        $mime_type = wp_check_filetype( $file_path )['type'];
    }
    if ( ! is_string( $mime_type ) || '' === $mime_type ) {
        $mime_type = 'application/octet-stream';
    }

    $boundary = 'originvault-' . wp_generate_password( 24, false, false );
    $body     = originvault_build_validate_multipart_body( $file_path, $mime_type, $boundary );
    if ( is_wp_error( $body ) ) {
        return $body;
    }

    $response = wp_remote_post(
        originvault_get_coordinator_url() . '/v1/validate',
        array(
            'blocking'  => true,
            'timeout'   => 20,
            'sslverify' => false,
            'headers'   => array_merge(
                originvault_get_request_headers(),
                array(
                    'Content-Type' => 'multipart/form-data; boundary=' . $boundary,
                )
            ),
            'body'      => $body,
        )
    );

    if ( is_wp_error( $response ) ) {
        return $response;
    }

    $data = json_decode( wp_remote_retrieve_body( $response ), true );
    if ( 200 !== wp_remote_retrieve_response_code( $response ) || ! is_array( $data ) ) {
        return new WP_Error( 'credential_validation_failed', 'Coordinator returned an invalid credential validation response.' );
    }

    return $data;
}

/**
 * Check whether a file has a C2PA manifest, with short-lived cache.
 *
 * @param string $file_path Absolute file path.
 * @param string $mime_type Mime type.
 * @return bool
 */
function originvault_file_has_manifest( $file_path, $mime_type = '' ) {
    if ( ! $file_path || ! file_exists( $file_path ) ) {
        return false;
    }

    $hash = @hash_file( 'sha256', $file_path );
    if ( ! is_string( $hash ) || '' === $hash ) {
        return false;
    }

    $cache_key = 'ov_manifest_probe_' . $hash;
    $cached    = get_transient( $cache_key );
    if ( is_array( $cached ) && isset( $cached['has_manifest'] ) ) {
        return (bool) $cached['has_manifest'];
    }

    $validated = originvault_validate_file_credentials_payload( $file_path, $mime_type );
    if ( is_wp_error( $validated ) ) {
        return false;
    }

    $has_manifest = ! empty( $validated['hasManifest'] );
    set_transient(
        $cache_key,
        array(
            'has_manifest' => $has_manifest,
        ),
        15 * MINUTE_IN_SECONDS
    );

    return $has_manifest;
}

/**
 * Normalize /v1/validate response into a UI-friendly shape.
 *
 * @param int   $attachment_id Attachment post ID.
 * @param array $validate_data Validate endpoint response.
 * @return array<string,mixed>
 */
function originvault_normalize_validate_response( $attachment_id, $validate_data ) {
    $summary         = isset( $validate_data['summary'] ) && is_array( $validate_data['summary'] ) ? $validate_data['summary'] : array();
    $signer          = isset( $validate_data['signer'] ) && is_array( $validate_data['signer'] ) ? $validate_data['signer'] : array();
    $claims          = isset( $summary['claims'] ) && is_array( $summary['claims'] ) ? $summary['claims'] : array();
    $history         = isset( $summary['history'] ) && is_array( $summary['history'] ) ? $summary['history'] : array();
    $manifest_status = get_post_meta( $attachment_id, '_ov_manifest_status', true );

    return array(
        'attachment_id'   => (int) $attachment_id,
        'has_manifest'    => ! empty( $validate_data['hasManifest'] ),
        'valid'           => ! empty( $validate_data['valid'] ),
        'manifest_status' => is_string( $manifest_status ) ? $manifest_status : '',
        'signer'          => array(
            'organization' => isset( $signer['organization'] ) ? $signer['organization'] : null,
            'common_name'  => isset( $signer['commonName'] ) ? $signer['commonName'] : null,
        ),
        'summary'         => array(
            'signer'            => isset( $summary['signer'] ) ? $summary['signer'] : null,
            'hash'              => isset( $summary['hash'] ) ? $summary['hash'] : null,
            'claim_count'       => count( $claims ),
            'ingredient_count'  => count( $history ),
            'claims'            => $claims,
            'history'           => $history,
            'manifest_actions'  => originvault_get_stored_manifest_actions( $attachment_id ),
        ),
        'checked_at'      => current_time( 'c' ),
    );
}

/**
 * Parse stored manifest actions from attachment meta.
 *
 * @param int $attachment_id Attachment post ID.
 * @return array<int,array<string,string>>
 */
function originvault_get_stored_manifest_actions( $attachment_id ) {
    $stored = get_post_meta( $attachment_id, '_ov_manifest_actions', true );

    if ( is_array( $stored ) ) {
        return $stored;
    }

    if ( is_string( $stored ) && '' !== $stored ) {
        $decoded = json_decode( $stored, true );
        if ( is_array( $decoded ) ) {
            return $decoded;
        }
    }

    return array();
}

/**
 * Persist new manifest action entries on an attachment.
 *
 * @param int      $attachment_id Attachment post ID.
 * @param string[] $actions       Action names.
 * @param string   $source        Source of edit actions.
 * @return array<int,array<string,string>>
 */
function originvault_append_manifest_actions( $attachment_id, $actions, $source = 'wp_media_editor' ) {
    $existing = originvault_get_stored_manifest_actions( $attachment_id );
    $timestamp = current_time( 'c' );

    foreach ( $actions as $action ) {
        if ( ! is_string( $action ) || '' === $action ) {
            continue;
        }

        $existing[] = array(
            'action'    => sanitize_key( $action ),
            'source'    => sanitize_key( $source ),
            'timestamp' => $timestamp,
        );
    }

    // Keep a bounded action history for attachment payload size.
    if ( count( $existing ) > 20 ) {
        $existing = array_slice( $existing, -20 );
    }

    update_post_meta( $attachment_id, '_ov_manifest_actions', wp_json_encode( $existing ) );

    return $existing;
}

/**
 * Infer media editor actions from current request payload.
 *
 * @return string[]
 */
function originvault_collect_media_editor_actions_from_request() {
    $actions = array();

    if ( isset( $_REQUEST['do'] ) && is_string( $_REQUEST['do'] ) ) {
        $do = sanitize_key( wp_unslash( $_REQUEST['do'] ) );
        if ( in_array( $do, array( 'rotate', 'crop', 'scale', 'save' ), true ) ) {
            $actions[] = $do;
        }
    }

    if ( isset( $_REQUEST['target'] ) && is_string( $_REQUEST['target'] ) ) {
        $target = sanitize_key( wp_unslash( $_REQUEST['target'] ) );
        if ( 'scale' === $target ) {
            $actions[] = 'scale';
        }
    }

    if ( isset( $_REQUEST['history'] ) ) {
        $history_raw = wp_unslash( $_REQUEST['history'] );
        $history = is_array( $history_raw ) ? $history_raw : json_decode( (string) $history_raw, true );

        if ( is_array( $history ) ) {
            foreach ( $history as $entry ) {
                if ( is_array( $entry ) && isset( $entry['type'] ) && is_string( $entry['type'] ) ) {
                    $entry_type = sanitize_key( $entry['type'] );
                    if ( in_array( $entry_type, array( 'crop', 'scale', 'rotate' ), true ) ) {
                        $actions[] = $entry_type;
                    }
                }
            }
        }
    }

    if ( empty( $actions ) && ( isset( $_REQUEST['fwidth'] ) || isset( $_REQUEST['fheight'] ) ) ) {
        $actions[] = 'scale';
    }

    if ( empty( $actions ) && ( isset( $_REQUEST['x1'] ) || isset( $_REQUEST['y1'] ) ) ) {
        $actions[] = 'crop';
    }

    if ( empty( $actions ) && isset( $_REQUEST['angle'] ) ) {
        $actions[] = 'rotate';
    }

    if ( empty( $actions ) ) {
        return array();
    }

    return array_values( array_unique( $actions ) );
}

/**
 * Re-run trust evaluation and credential validation after image edits.
 *
 * @param int      $attachment_id Attachment post ID.
 * @param string[] $actions       Edit action names.
 * @return void
 */
function originvault_revalidate_after_media_edit( $attachment_id, $actions ) {
    if ( empty( $actions ) ) {
        return;
    }

    // Guard against duplicate processing when multiple hooks fire in one request.
    static $processed = array();
    if ( isset( $processed[ $attachment_id ] ) ) {
        return;
    }
    $processed[ $attachment_id ] = true;

    originvault_append_manifest_actions( $attachment_id, $actions, 'wp_media_editor' );
    update_post_meta( $attachment_id, '_ov_manifest_status', 'edited_pending_revalidation' );

    $sign_result = originvault_sign_attachment_file( $attachment_id );
    if ( is_wp_error( $sign_result ) ) {
        update_post_meta( $attachment_id, '_ov_manifest_status', 'edited_signing_failed' );
        update_post_meta( $attachment_id, '_ov_content_credentials_error', $sign_result->get_error_message() );
        delete_post_meta( $attachment_id, '_ov_content_credentials' );
        delete_post_meta( $attachment_id, '_ov_content_credentials_checked_at' );
        return;
    } else {
        update_post_meta( $attachment_id, '_ov_manifest_status', 'edited_signed' );
        update_post_meta( $attachment_id, '_ov_last_signed_at', current_time( 'c' ) );
        delete_post_meta( $attachment_id, '_ov_content_credentials' );
        delete_post_meta( $attachment_id, '_ov_content_credentials_checked_at' );
        delete_post_meta( $attachment_id, '_ov_content_credentials_error' );
    }

    $editor_context = array(
        'manifest_actions' => $actions,
        'edit_source'      => 'wp_media_editor',
        'edited_at'        => current_time( 'c' ),
        'edited_resigned'  => ! is_wp_error( $sign_result ),
    );

    $evaluation = originvault_evaluate_attachment( $attachment_id, $editor_context );
    if ( is_wp_error( $evaluation ) ) {
        update_post_meta( $attachment_id, '_ov_manifest_status', 'evaluation_failed' );
        update_post_meta( $attachment_id, '_ov_content_credentials_error', 'Evaluation failed: ' . $evaluation->get_error_message() );
        delete_post_meta( $attachment_id, '_ov_evaluation_result' );
        delete_post_meta( $attachment_id, '_ov_trust_indicators' );
        delete_post_meta( $attachment_id, '_ov_flags' );
    }

    $credentials = originvault_validate_attachment_credentials( $attachment_id, true );
    if ( is_wp_error( $credentials ) ) {
        update_post_meta( $attachment_id, '_ov_content_credentials_error', $credentials->get_error_message() );
        delete_post_meta( $attachment_id, '_ov_content_credentials' );
        delete_post_meta( $attachment_id, '_ov_content_credentials_checked_at' );
    }
}

/**
 * Build transient key used to queue media edit actions.
 *
 * @param int $attachment_id Attachment post ID.
 * @return string
 */
function originvault_media_edit_actions_transient_key( $attachment_id ) {
    return 'ov_media_edit_actions_' . (int) $attachment_id;
}

/**
 * Sign an attachment in-place using the engine /v1/sign endpoint.
 *
 * @param int $attachment_id Attachment post ID.
 * @return true|WP_Error
 */
function originvault_sign_attachment_file( $attachment_id ) {
    $attachment_id = (int) $attachment_id;
    if ( $attachment_id <= 0 ) {
        return new WP_Error( 'invalid_attachment', 'Invalid attachment id.' );
    }

    $file_path = get_attached_file( $attachment_id );
    $mime_type = get_post_mime_type( $attachment_id );

    if ( ! $file_path || ! file_exists( $file_path ) ) {
        return new WP_Error( 'missing_attachment_file', 'Attachment file is not available for signing.' );
    }

    if ( ! is_string( $mime_type ) || '' === $mime_type ) {
        $mime_type = wp_check_filetype( $file_path )['type'];
    }
    if ( ! is_string( $mime_type ) || '' === $mime_type ) {
        $mime_type = 'application/octet-stream';
    }

    $allowed_types = array( 'image/jpeg', 'image/png', 'image/webp', 'image/avif' );
    if ( ! in_array( $mime_type, $allowed_types, true ) ) {
        return new WP_Error( 'unsupported_mime_type', 'Attachment mime type is not supported for signing.' );
    }

    $boundary = 'originvault-' . wp_generate_password( 24, false, false );
    $body     = originvault_build_validate_multipart_body( $file_path, $mime_type, $boundary );
    if ( is_wp_error( $body ) ) {
        return $body;
    }

    try {
        $response = wp_remote_post(
            originvault_get_coordinator_url() . '/v1/sign',
            array(
                'blocking'  => true,
                'timeout'   => 30,
                'sslverify' => false,
                'headers'   => array_merge(
                    originvault_get_request_headers(),
                    array(
                        'Content-Type' => 'multipart/form-data; boundary=' . $boundary,
                    )
                ),
                'body'      => $body,
            )
        );
    } catch ( Throwable $t ) {
        return new WP_Error( 'sign_exception', 'Coordinator signing threw an exception: ' . $t->getMessage() );
    }

    if ( is_wp_error( $response ) ) {
        return $response;
    }

    $code = wp_remote_retrieve_response_code( $response );
    if ( 200 !== $code ) {
        $message = wp_remote_retrieve_body( $response );
        if ( ! is_string( $message ) || '' === trim( $message ) ) {
            $message = 'Coordinator signing failed with status ' . $code . '.';
        }
        return new WP_Error( 'sign_failed', $message );
    }

    $signed_asset = wp_remote_retrieve_body( $response );
    if ( ! is_string( $signed_asset ) || '' === $signed_asset ) {
        return new WP_Error( 'sign_failed_empty', 'Coordinator returned an empty signed asset.' );
    }

    $bytes_written = file_put_contents( $file_path, $signed_asset, LOCK_EX );
    if ( false === $bytes_written || $bytes_written <= 0 ) {
        return new WP_Error( 'sign_write_failed', 'Could not write signed content back to attachment file.' );
    }

    clearstatcache( true, $file_path );

    return true;
}

/**
 * Read cached content credentials for an attachment.
 *
 * @param int $attachment_id Attachment post ID.
 * @return array<string,mixed>|null
 */
function originvault_get_cached_content_credentials( $attachment_id ) {
    $cached = get_post_meta( $attachment_id, '_ov_content_credentials', true );

    if ( is_array( $cached ) ) {
        return $cached;
    }

    if ( ! is_string( $cached ) || '' === $cached ) {
        return null;
    }

    $decoded = json_decode( $cached, true );
    return is_array( $decoded ) ? $decoded : null;
}

/**
 * Persist normalized credential validation response.
 *
 * @param int   $attachment_id Attachment post ID.
 * @param array $credentials   Normalized credentials payload.
 * @return void
 */
function originvault_store_content_credentials( $attachment_id, $credentials ) {
    update_post_meta( $attachment_id, '_ov_content_credentials', wp_json_encode( $credentials ) );
    update_post_meta( $attachment_id, '_ov_content_credentials_checked_at', current_time( 'c' ) );
    delete_post_meta( $attachment_id, '_ov_content_credentials_error' );
}

/**
 * Build a public verify URL for an image.
 *
 * @param string $image_url Attachment URL.
 * @return string
 */
function originvault_get_verify_url( $image_url ) {
    if ( ! is_string( $image_url ) || '' === $image_url ) {
        return 'https://verify.contentauthenticity.org/';
    }

    return 'https://verify.contentauthenticity.org/inspect?source=' . rawurlencode( $image_url );
}

/**
 * Return a reader-safe, public credential payload for one attachment.
 *
 * @param int $attachment_id Attachment post ID.
 * @return array<string,mixed>|null
 */
function originvault_get_public_credentials_payload( $attachment_id ) {
    $attachment_id = (int) $attachment_id;
    if ( $attachment_id <= 0 ) {
        return null;
    }

    $attachment = get_post( $attachment_id );
    if ( ! $attachment || 'attachment' !== $attachment->post_type ) {
        return null;
    }

    $credentials = originvault_get_cached_content_credentials( $attachment_id );
    if ( ! is_array( $credentials ) ) {
        return null;
    }

    $summary  = isset( $credentials['summary'] ) && is_array( $credentials['summary'] ) ? $credentials['summary'] : array();
    $signer   = isset( $credentials['signer'] ) && is_array( $credentials['signer'] ) ? $credentials['signer'] : array();
    $claims   = isset( $summary['claims'] ) && is_array( $summary['claims'] ) ? $summary['claims'] : array();
    $history  = isset( $summary['history'] ) && is_array( $summary['history'] ) ? $summary['history'] : array();
    $image_url = wp_get_attachment_url( $attachment_id );

    return array(
        'attachment_id'   => $attachment_id,
        'image_url'       => is_string( $image_url ) ? $image_url : '',
        'verify_url'      => originvault_get_verify_url( is_string( $image_url ) ? $image_url : '' ),
        'has_manifest'    => ! empty( $credentials['has_manifest'] ),
        'valid'           => ! empty( $credentials['valid'] ),
        'manifest_status' => isset( $credentials['manifest_status'] ) ? (string) $credentials['manifest_status'] : '',
        'checked_at'      => isset( $credentials['checked_at'] ) ? (string) $credentials['checked_at'] : '',
        'signer'          => array(
            'organization' => isset( $signer['organization'] ) ? $signer['organization'] : null,
            'common_name'  => isset( $signer['common_name'] ) ? $signer['common_name'] : null,
        ),
        'summary'         => array(
            'signer'           => isset( $summary['signer'] ) ? $summary['signer'] : null,
            'hash'             => isset( $summary['hash'] ) ? $summary['hash'] : null,
            'claim_count'      => isset( $summary['claim_count'] ) ? (int) $summary['claim_count'] : count( $claims ),
            'ingredient_count' => isset( $summary['ingredient_count'] ) ? (int) $summary['ingredient_count'] : count( $history ),
            'claims'           => $claims,
            'history'          => $history,
        ),
    );
}

/**
 * Return a reader-safe, public credential payload for one image URL.
 *
 * Supports media-library URLs via attachment lookup and direct image URLs by
 * downloading the file to a temp location and validating it against the engine.
 *
 * @param string $image_url Image URL.
 * @return array<string,mixed>|WP_Error|null
 */
function originvault_get_public_credentials_payload_for_image_url( $image_url ) {
    $image_url = is_string( $image_url ) ? trim( $image_url ) : '';
    if ( '' === $image_url ) {
        return null;
    }

    $parts = wp_parse_url( $image_url );
    if ( ! is_array( $parts ) || empty( $parts['scheme'] ) || ! in_array( strtolower( (string) $parts['scheme'] ), array( 'http', 'https' ), true ) ) {
        return new WP_Error( 'invalid_image_url', 'Only http and https image URLs can be validated.' );
    }

    $attachment_id = attachment_url_to_postid( $image_url );
    if ( $attachment_id > 0 ) {
        $payload = originvault_get_public_credentials_payload( (int) $attachment_id );
        return is_array( $payload ) ? $payload : null;
    }

    $transient_key = 'ov_public_url_' . md5( originvault_normalize_asset_url( $image_url ) );
    $cached        = get_transient( $transient_key );
    if ( is_array( $cached ) ) {
        return $cached;
    }

    if ( ! function_exists( 'download_url' ) ) {
        require_once ABSPATH . 'wp-admin/includes/file.php';
    }

    $tmp_file = download_url( $image_url, 20 );
    if ( is_wp_error( $tmp_file ) ) {
        return $tmp_file;
    }

    $mime_data = wp_check_filetype_and_ext( $tmp_file, wp_basename( $image_url ) );
    $mime_type = isset( $mime_data['type'] ) && is_string( $mime_data['type'] ) && '' !== $mime_data['type'] ? $mime_data['type'] : 'application/octet-stream';
    $allowed   = array( 'image/jpeg', 'image/png', 'image/webp', 'image/avif' );

    if ( ! in_array( $mime_type, $allowed, true ) ) {
        @unlink( $tmp_file );
        return new WP_Error( 'unsupported_image_type', 'Only JPEG, PNG, WebP, and AVIF images can be validated.' );
    }

    $validated = originvault_validate_file_credentials_payload( $tmp_file, $mime_type );
    @unlink( $tmp_file );

    if ( is_wp_error( $validated ) ) {
        return $validated;
    }

    $normalized = originvault_normalize_validate_response( 0, $validated );
    $payload    = array(
        'attachment_id'   => 0,
        'image_url'       => $image_url,
        'verify_url'      => originvault_get_verify_url( $image_url ),
        'has_manifest'    => ! empty( $normalized['has_manifest'] ),
        'valid'           => ! empty( $normalized['valid'] ),
        'manifest_status' => isset( $normalized['manifest_status'] ) ? (string) $normalized['manifest_status'] : '',
        'checked_at'      => isset( $normalized['checked_at'] ) ? (string) $normalized['checked_at'] : current_time( 'c' ),
        'signer'          => isset( $normalized['signer'] ) && is_array( $normalized['signer'] ) ? $normalized['signer'] : array(),
        'summary'         => isset( $normalized['summary'] ) && is_array( $normalized['summary'] ) ? $normalized['summary'] : array(),
    );

    set_transient( $transient_key, $payload, 15 * MINUTE_IN_SECONDS );

    return $payload;
}

/**
 * Validate attachment against engine /v1/validate and cache results.
 *
 * @param int  $attachment_id Attachment post ID.
 * @param bool $force_refresh Force bypassing cache.
 * @return array<string,mixed>|WP_Error
 */
function originvault_validate_attachment_credentials( $attachment_id, $force_refresh = false ) {
    if ( ! $force_refresh ) {
        $cached = originvault_get_cached_content_credentials( $attachment_id );
        if ( is_array( $cached ) ) {
            return $cached;
        }
    }

    $file_path = get_attached_file( $attachment_id );
    $mime_type = get_post_mime_type( $attachment_id );

    if ( ! $file_path || ! file_exists( $file_path ) ) {
        return new WP_Error( 'missing_attachment_file', 'Attachment file is not available for credential validation.' );
    }

    if ( ! is_string( $mime_type ) || '' === $mime_type ) {
        $mime_type = 'application/octet-stream';
    }

    $boundary = 'originvault-' . wp_generate_password( 24, false, false );
    $body     = originvault_build_validate_multipart_body( $file_path, $mime_type, $boundary );
    if ( is_wp_error( $body ) ) {
        return $body;
    }

    $response = wp_remote_post(
        originvault_get_coordinator_url() . '/v1/validate',
        array(
            'blocking'  => true,
            'timeout'   => 20,
            'sslverify' => false,
            'headers'   => array_merge(
                originvault_get_request_headers(),
                array(
                    'Content-Type' => 'multipart/form-data; boundary=' . $boundary,
                )
            ),
            'body'      => $body,
        )
    );

    if ( is_wp_error( $response ) ) {
        update_post_meta( $attachment_id, '_ov_content_credentials_error', $response->get_error_message() );
        return $response;
    }

    $data = json_decode( wp_remote_retrieve_body( $response ), true );
    if ( 200 !== wp_remote_retrieve_response_code( $response ) || ! is_array( $data ) ) {
        $error = new WP_Error( 'credential_validation_failed', 'Coordinator returned an invalid credential validation response.' );
        update_post_meta( $attachment_id, '_ov_content_credentials_error', $error->get_error_message() );
        return $error;
    }

    $normalized = originvault_normalize_validate_response( $attachment_id, $data );
    originvault_store_content_credentials( $attachment_id, $normalized );

    return $normalized;
}

add_filter(
    'big_image_size_threshold',
    function( $threshold, $imagesize, $file, $attachment_id ) {
        if ( ! is_string( $file ) || '' === $file || ! file_exists( $file ) ) {
            return $threshold;
        }

        $mime_type = wp_check_filetype( $file )['type'];
        $allowed_types = array( 'image/jpeg', 'image/png', 'image/webp', 'image/avif' );
        if ( ! in_array( $mime_type, $allowed_types, true ) ) {
            return $threshold;
        }

        if ( originvault_file_has_manifest( $file, $mime_type ) ) {
            // Keep original bytes for signed content so credentials survive download.
            return false;
        }

        return $threshold;
    },
    10,
    4
);

add_filter(
    'wp_prepare_attachment_for_js',
    function( $response, $attachment, $meta ) {
        if ( ! is_array( $response ) || ! isset( $attachment->ID ) ) {
            return $response;
        }

        $credentials = originvault_get_cached_content_credentials( (int) $attachment->ID );
        if ( $credentials ) {
            $response['originvaultCredentials'] = $credentials;
        }

        $checked_at = get_post_meta( $attachment->ID, '_ov_content_credentials_checked_at', true );
        if ( $checked_at ) {
            $response['originvaultCredentialsCheckedAt'] = $checked_at;
        }

        $error = get_post_meta( $attachment->ID, '_ov_content_credentials_error', true );
        if ( $error ) {
            $response['originvaultCredentialsError'] = $error;
        }

        return $response;
    },
    10,
    3
);

add_filter( 'wp_handle_upload', function( $upload ) {
    if ( isset( $upload['error'] ) ) {
        return $upload;
    }

    // Only process images
    $allowed_types = array( 'image/jpeg', 'image/png', 'image/webp', 'image/avif' );
    if ( ! in_array( $upload['type'], $allowed_types, true ) ) {
        return $upload;
    }

    // Get attachment ID (will be set after insert, but fire async anyway)
    $file_url = $upload['url'];
    $file_path = $upload['file'];
    $file_hash = 'sha256:' . hash_file( 'sha256', $file_path );
    // Store interim state so add_attachment can perform a post-ID aware evaluation.
    set_transient(
        'ov_eval_' . md5( $file_url ),
        array(
            'status'        => 'pending',
            'timestamp'     => current_time( 'mysql' ),
            'file_hash'     => $file_hash,
            'file_url'      => $file_url,
        ),
        HOUR_IN_SECONDS
    );

    return $upload;
} );

/**
 * When attachment post is inserted, move evaluation from transient to post meta
 */
add_action( 'add_attachment', function( $attachment_id ) {
    $attachment = get_post( $attachment_id );
    if ( ! $attachment ) {
        return;
    }

    $file_url = wp_get_attachment_url( $attachment_id );
    $transient_key = 'ov_eval_' . md5( $file_url );
    $cached = get_transient( $transient_key );

    if ( ! $cached ) {
        // No evaluation yet; set placeholder
        update_post_meta( $attachment_id, '_ov_manifest_status', 'pending_evaluation' );
        return;
    }

    update_post_meta( $attachment_id, '_ov_profile_id', 'default-trust-project-v0.1' );

    $evaluation = originvault_evaluate_attachment( $attachment_id, array() );
    if ( is_wp_error( $evaluation ) ) {
        update_post_meta( $attachment_id, '_ov_manifest_status', 'evaluation_failed' );
    }

    originvault_validate_attachment_credentials( $attachment_id, true );

    delete_transient( $transient_key );
} );

add_filter(
    'wp_save_image_editor_file',
    function( $override, $filename, $image, $mime_type, $post_id ) {
        $attachment_id = (int) $post_id;
        if ( $attachment_id <= 0 ) {
            return $override;
        }

        $actions = originvault_collect_media_editor_actions_from_request();
        if ( empty( $actions ) ) {
            $actions = array( 'edited' );
        }

        // Queue actions now; re-sign after WordPress has finished writing edited bytes.
        set_transient( originvault_media_edit_actions_transient_key( $attachment_id ), $actions, 5 * MINUTE_IN_SECONDS );

        return $override;
    },
    10,
    5
);

add_filter(
    'wp_update_attachment_metadata',
    function( $data, $attachment_id ) {
        $attachment_id = (int) $attachment_id;
        if ( $attachment_id <= 0 ) {
            return $data;
        }

        $actions = get_transient( originvault_media_edit_actions_transient_key( $attachment_id ) );
        if ( ! is_array( $actions ) || empty( $actions ) ) {
            $actions = originvault_collect_media_editor_actions_from_request();
        }
        if ( empty( $actions ) ) {
            return $data;
        }

        originvault_revalidate_after_media_edit( $attachment_id, $actions );
        delete_transient( originvault_media_edit_actions_transient_key( $attachment_id ) );

        return $data;
    },
    10,
    2
);
