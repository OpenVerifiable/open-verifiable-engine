<?php
/**
 * WP-CLI integration checks for OriginVault media edit action handling.
 *
 * Run with:
 * wp eval-file /var/www/html/wp-content/plugins/originvault/tests/wp-cli/media-edit-actions-test.php --allow-root
 */

if ( ! defined( 'ABSPATH' ) ) {
    echo "This script must run via WP-CLI eval-file.\n";
    exit( 1 );
}

if ( ! function_exists( 'originvault_collect_media_editor_actions_from_request' ) ) {
    echo "OriginVault hooks are not loaded. Ensure plugin is active.\n";
    exit( 1 );
}

/**
 * Assert helper.
 *
 * @param bool   $condition Assertion result.
 * @param string $message   Assertion description.
 * @return void
 */
function ov_assert( $condition, $message ) {
    if ( ! $condition ) {
        echo "FAIL: {$message}\n";
        exit( 1 );
    }

    echo "PASS: {$message}\n";
}

$attachment_id = wp_insert_post(
    array(
        'post_title'     => 'OV Media Edit Test Attachment',
        'post_type'      => 'attachment',
        'post_mime_type' => 'image/jpeg',
        'post_status'    => 'inherit',
    ),
    true
);

if ( is_wp_error( $attachment_id ) || ! $attachment_id ) {
    echo "Could not create test attachment.\n";
    exit( 1 );
}

// 1) Direct action detection via `do`.
$_REQUEST = array( 'do' => 'rotate' );
$actions = originvault_collect_media_editor_actions_from_request();
ov_assert( in_array( 'rotate', $actions, true ), 'detects rotate action from request' );

// 2) Target-based scale detection.
$_REQUEST = array( 'target' => 'scale' );
$actions = originvault_collect_media_editor_actions_from_request();
ov_assert( in_array( 'scale', $actions, true ), 'detects scale target from request' );

// 3) History payload detection.
$_REQUEST = array(
    'history' => wp_json_encode(
        array(
            array( 'type' => 'crop' ),
            array( 'type' => 'rotate' ),
        )
    ),
);
$actions = originvault_collect_media_editor_actions_from_request();
ov_assert( in_array( 'crop', $actions, true ) && in_array( 'rotate', $actions, true ), 'detects crop/rotate from history payload' );

// 4) Persistence and bounded history behavior.
delete_post_meta( $attachment_id, '_ov_manifest_actions' );
for ( $i = 1; $i <= 22; $i++ ) {
    originvault_append_manifest_actions( $attachment_id, array( 'edited_' . $i ), 'wp_media_editor' );
}

$stored = originvault_get_stored_manifest_actions( $attachment_id );
ov_assert( count( $stored ) === 20, 'keeps manifest action history bounded to 20 entries' );
ov_assert( isset( $stored[ count( $stored ) - 1 ]['action'] ) && 'edited_22' === $stored[ count( $stored ) - 1 ]['action'], 'retains latest manifest action entry' );

// 5) Normalized response includes stored manifest actions.
$normalized = originvault_normalize_validate_response(
    $attachment_id,
    array(
        'hasManifest' => true,
        'valid'       => true,
        'summary'     => array(
            'signer'  => 'Test Signer',
            'claims'  => array(),
            'history' => array(),
        ),
        'signer'      => array(
            'organization' => 'Test Org',
            'commonName'   => 'Test CN',
        ),
    )
);

ov_assert(
    isset( $normalized['summary']['manifest_actions'] ) && is_array( $normalized['summary']['manifest_actions'] ) && count( $normalized['summary']['manifest_actions'] ) > 0,
    'normalized credentials include stored manifest actions'
);

wp_delete_post( $attachment_id, true );
echo "All OriginVault media edit action checks passed.\n";
