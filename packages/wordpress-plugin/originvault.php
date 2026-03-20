<?php
/**
 * Plugin Name: OriginVault
 * Plugin URI: https://originvault.com
 * Description: Content provenance and trust evaluation for Newspack newsrooms. Displays trust indicators for images in the editor and embeds evaluation receipts at publish time.
 * Version: 0.1.0
 * Author: OriginVault Team
 * License: Apache-2.0
 * Text Domain: originvault
 * Domain Path: /languages
 *
 * @package OriginVault
 */

defined( 'ABSPATH' ) || exit;

define( 'ORIGINVAULT_VERSION', '0.1.0' );
define( 'ORIGINVAULT_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( 'ORIGINVAULT_PLUGIN_URL', plugin_dir_url( __FILE__ ) );
define( 'ORIGINVAULT_DEFAULT_COORDINATOR_URL', getenv( 'ORIGINVAULT_COORDINATOR_URL' ) ?: 'http://localhost:3000' );

// Load hooks
require_once ORIGINVAULT_PLUGIN_DIR . 'src/hooks/settings.php';
require_once ORIGINVAULT_PLUGIN_DIR . 'src/hooks/upload.php';
require_once ORIGINVAULT_PLUGIN_DIR . 'src/hooks/publish.php';
require_once ORIGINVAULT_PLUGIN_DIR . 'src/hooks/render.php';
require_once ORIGINVAULT_PLUGIN_DIR . 'src/hooks/rest.php';

/**
 * Enqueue Gutenberg block editor assets
 */
add_action( 'enqueue_block_editor_assets', function() {
    // Sidebar component
    wp_enqueue_script(
        'originvault-sidebar',
        ORIGINVAULT_PLUGIN_URL . 'build/index.js',
        array( 'wp-blocks', 'wp-element', 'wp-editor', 'wp-components', 'wp-data', 'wp-api-fetch' ),
        ORIGINVAULT_VERSION,
        true
    );

    // Pass coordinator URL to JS
    wp_localize_script(
        'originvault-sidebar',
        'originvaultSettings',
        array(
            'coordinatorUrl' => originvault_get_coordinator_url(),
            'mockMode'       => getenv( 'MOCK_MODE' ) === 'true' || getenv( 'MOCK_MODE' ) === '1',
        )
    );
} );

/**
 * Enqueue Media Library credentials panel script in admin.
 */
add_action( 'admin_enqueue_scripts', function( $hook ) {
    if ( ! in_array( $hook, array( 'upload.php', 'post.php', 'post-new.php' ), true ) ) {
        return;
    }

    $media_script_path = ORIGINVAULT_PLUGIN_DIR . 'src/media/credentials.js';
    $media_script_ver  = file_exists( $media_script_path ) ? (string) filemtime( $media_script_path ) : ORIGINVAULT_VERSION;

    wp_enqueue_script(
        'originvault-media-credentials',
        ORIGINVAULT_PLUGIN_URL . 'src/media/credentials.js',
        array( 'media-views', 'wp-api-fetch' ),
        $media_script_ver,
        true
    );

    wp_localize_script(
        'originvault-media-credentials',
        'originvaultMediaSettings',
        array(
            'ccIconUrl' => ORIGINVAULT_PLUGIN_URL . 'assets/cr-content-credentials-logo.svg',
        )
    );
} );

/**
 * Activation hook
 */
register_activation_hook( __FILE__, function() {
    // Verify engine is reachable
    $response = wp_remote_get( originvault_get_coordinator_url() . '/health' );
    if ( is_wp_error( $response ) ) {
        wp_die( 'OriginVault engine not reachable at ' . originvault_get_coordinator_url() );
    }
} );

/**
 * Render credentials summary on the standalone Edit Media screen.
 */
add_action( 'add_meta_boxes_attachment', function() {
    add_meta_box(
        'originvault-credentials-metabox',
        'OriginVault Content Credentials',
        function( $post ) {
            $attachment_id = (int) $post->ID;
            $credentials   = originvault_get_cached_content_credentials( $attachment_id );
            $error         = get_post_meta( $attachment_id, '_ov_content_credentials_error', true );
            $checked_at    = get_post_meta( $attachment_id, '_ov_content_credentials_checked_at', true );

            if ( ! is_array( $credentials ) ) {
                echo '<p>No credential summary is cached for this media item yet.</p>';
                if ( is_string( $error ) && '' !== $error ) {
                    echo '<p style="color:#b32d2e;"><strong>Last error:</strong> ' . esc_html( $error ) . '</p>';
                }
                echo '<p><a class="button" href="' . esc_url( rest_url( 'originvault/v1/credentials/' . $attachment_id . '/refresh' ) ) . '" target="_blank" rel="noopener noreferrer">Refresh Credentials (REST)</a></p>';
                return;
            }

            $has_manifest = ! empty( $credentials['has_manifest'] );
            $valid        = ! empty( $credentials['valid'] );
            $signer       = isset( $credentials['signer'] ) && is_array( $credentials['signer'] ) ? $credentials['signer'] : array();
            $summary      = isset( $credentials['summary'] ) && is_array( $credentials['summary'] ) ? $credentials['summary'] : array();
            $actions      = isset( $summary['manifest_actions'] ) && is_array( $summary['manifest_actions'] ) ? $summary['manifest_actions'] : array();

            $status_label = $has_manifest
                ? ( $valid ? 'Manifest detected' : 'Manifest detected (validation warning)' )
                : 'No manifest detected';
            $status_color = $has_manifest ? ( $valid ? '#0a7b28' : '#8a6d1f' ) : '#b32d2e';

            echo '<p><strong style="color:' . esc_attr( $status_color ) . ';">' . esc_html( $status_label ) . '</strong></p>';
            echo '<p><strong>Signer:</strong> ' . esc_html( isset( $signer['organization'] ) ? (string) $signer['organization'] : 'Unknown' ) . '</p>';
            echo '<p><strong>Claims:</strong> ' . esc_html( (string) ( isset( $summary['claim_count'] ) ? (int) $summary['claim_count'] : 0 ) ) . '</p>';
            echo '<p><strong>Ingredients:</strong> ' . esc_html( (string) ( isset( $summary['ingredient_count'] ) ? (int) $summary['ingredient_count'] : 0 ) ) . '</p>';

            if ( ! empty( $actions ) ) {
                echo '<p><strong>WordPress edits captured:</strong></p><ul style="margin-left:18px;">';
                foreach ( $actions as $action_row ) {
                    if ( is_array( $action_row ) && isset( $action_row['action'] ) ) {
                        echo '<li>' . esc_html( (string) $action_row['action'] ) . '</li>';
                    }
                }
                echo '</ul>';
            }

            if ( is_string( $checked_at ) && '' !== $checked_at ) {
                echo '<p><strong>Last checked:</strong> ' . esc_html( $checked_at ) . '</p>';
            }

            if ( is_string( $error ) && '' !== $error ) {
                echo '<p style="color:#b32d2e;"><strong>Last error:</strong> ' . esc_html( $error ) . '</p>';
            }

            echo '<p><a class="button" href="' . esc_url( rest_url( 'originvault/v1/credentials/' . $attachment_id . '/refresh' ) ) . '" target="_blank" rel="noopener noreferrer">Refresh Credentials (REST)</a></p>';
        },
        'attachment',
        'side',
        'high'
    );
} );
