<?php
/**
 * Publish Hook: Trigger sign-and-publish when post is published
 * 
 * Called when post transitions to 'publish' status.
 * Collects evaluation state and flags from attached image(s).
 * Sends to coordinator /sign-and-publish endpoint.
 * Stores receipt VC in post meta.
 */

add_action( 'transition_post_status', function( $new_status, $old_status, $post ) {
    // Only handle transition to published
    if ( 'publish' !== $new_status || 'publish' === $old_status ) {
        return;
    }

    $post_id = $post->ID;

    // Collect all attached images and their evaluation state
    $args = array(
        'post_parent'    => $post_id,
        'post_type'      => 'attachment',
        'post_mime_type' => array( 'image/jpeg', 'image/png', 'image/webp', 'image/avif' ),
        'numberposts'    => -1,
    );
    $attachments = get_posts( $args );

    if ( empty( $attachments ) ) {
        // No images; nothing to do
        return;
    }

    // Build evaluation payload from first image (Phase 1 simplification)
    $attachment_id = $attachments[0]->ID;
    $evaluation = get_post_meta( $attachment_id, '_ov_evaluation_result', true );
    $flags = get_post_meta( $attachment_id, '_ov_flags', true );

    if ( ! $evaluation ) {
        // No evaluation result yet
        update_post_meta( $post_id, '_ov_manifest_status', 'no_evaluation' );
        return;
    }

    if ( ! originvault_should_sign_on_publish() ) {
        update_post_meta( $post_id, '_ov_manifest_status', 'signing_disabled' );
        return;
    }

    // Fire sign-and-publish request to coordinator and persist result for demo reliability.
    $response = wp_remote_post(
        originvault_get_coordinator_url() . '/sign-and-publish',
        array(
            'blocking'  => true,
            'timeout'   => 20,
            'sslverify' => false,
            'headers'   => originvault_get_request_headers(),
            'body'      => wp_json_encode(
                array(
                    'post_id'        => $post_id,
                    'attachment_ids' => array_map( 'intval', wp_list_pluck( $attachments, 'ID' ) ),
                    'evaluation'     => is_array( $evaluation ) ? $evaluation : json_decode( $evaluation, true ),
                    'flags'          => is_array( $flags ) ? $flags : json_decode( $flags, true ),
                    'org_values'     => originvault_get_org_values(),
                )
            ),
        )
    );

    if ( is_wp_error( $response ) ) {
        $offline_receipt = originvault_build_offline_receipt_vc( $post_id, $attachment_id, $evaluation, $flags, $response->get_error_message() );
        originvault_store_receipt_vc( $post_id, $offline_receipt );
        update_post_meta( $post_id, '_ov_manifest_status', 'signed_offline_cached' );
        return;
    }

    $response_body = json_decode( wp_remote_retrieve_body( $response ), true );
    if ( 200 !== wp_remote_retrieve_response_code( $response ) || ! is_array( $response_body ) ) {
        $offline_receipt = originvault_build_offline_receipt_vc( $post_id, $attachment_id, $evaluation, $flags, 'Invalid or non-200 response from coordinator.' );
        originvault_store_receipt_vc( $post_id, $offline_receipt );
        update_post_meta( $post_id, '_ov_manifest_status', 'signed_offline_cached' );
        return;
    }

    if ( isset( $response_body['receipt_vc'] ) ) {
        originvault_store_receipt_vc( $post_id, $response_body['receipt_vc'] );
    }

    if ( isset( $response_body['manifest_status'] ) ) {
        update_post_meta( $post_id, '_ov_manifest_status', sanitize_text_field( $response_body['manifest_status'] ) );
    }
} , 10, 3 );

/**
 * Handle webhook or polling callback from coordinator (async receipt arrival)
 * Future: Implement webhook endpoint that coordinator calls with receipt VC
 */
function originvault_store_receipt_vc( $post_id, $receipt_vc ) {
    if ( ! is_array( $receipt_vc ) ) {
        $receipt_vc = json_decode( $receipt_vc, true );
    }

    update_post_meta( $post_id, '_ov_receipt_vc', wp_json_encode( $receipt_vc ) );
    update_post_meta( $post_id, '_ov_manifest_status', 'signed' );
}

/**
 * Build a local fallback receipt VC when coordinator signing is unavailable.
 *
 * @param int         $post_id        WordPress post ID.
 * @param int         $attachment_id  Attachment post ID.
 * @param array|mixed $evaluation     Evaluation payload from meta.
 * @param array|mixed $flags          Flags payload from meta.
 * @param string      $error_message  Coordinator error context.
 * @return array<string,mixed>
 */
function originvault_build_offline_receipt_vc( $post_id, $attachment_id, $evaluation, $flags, $error_message ) {
    $evaluation_array = is_array( $evaluation ) ? $evaluation : json_decode( (string) $evaluation, true );
    $flags_array      = is_array( $flags ) ? $flags : json_decode( (string) $flags, true );
    $file_path        = get_attached_file( $attachment_id );
    $file_type        = get_post_mime_type( $attachment_id );
    $file_hash        = $file_path && file_exists( $file_path ) ? 'sha256:' . hash_file( 'sha256', $file_path ) : null;

    return array(
        '@context'     => array(
            'https://www.w3.org/ns/credentials/v2',
            'https://originvault.org/schemas/receipt/v0.1',
        ),
        'type'         => array( 'VerifiableCredential', 'EvidenceReliabilityReceipt' ),
        'issuer'       => 'did:originvault:offline-local',
        'issuanceDate' => gmdate( 'c' ),
        'credentialSubject' => array(
            'post_id'    => (int) $post_id,
            'asset_ref'  => array(
                'attachment_id' => (int) $attachment_id,
                'file_hash'     => $file_hash,
                'file_type'     => $file_type,
            ),
            'evaluation' => $evaluation_array,
            'flags'      => is_array( $flags_array ) ? $flags_array : array(),
            'disposition' => array(
                'mode'          => 'offline_cached',
                'engine_status' => 'unreachable',
                'error'         => (string) $error_message,
            ),
        ),
        'proof' => array(
            'type'              => 'DataIntegrityProof',
            'cryptosuite'       => 'offline-placeholder',
            'created'           => gmdate( 'c' ),
            'verificationMethod'=> 'did:originvault:offline-local#key-1',
            'proofPurpose'      => 'assertionMethod',
            'proofValue'        => 'offline-not-cryptographically-signed',
        ),
    );
}
