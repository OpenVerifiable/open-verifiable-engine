<?php
/**
 * WP-CLI test: big image scaling should be disabled for files with manifests.
 *
 * Run with:
 * wp eval-file /var/www/html/wp-content/plugins/originvault/tests/wp-cli/big-image-threshold-test.php --allow-root
 */

if ( ! defined( 'ABSPATH' ) ) {
    echo "This script must run via WP-CLI eval-file.\n";
    exit( 1 );
}

if ( ! function_exists( 'originvault_file_has_manifest' ) ) {
    echo "OriginVault upload hooks are not loaded. Ensure plugin is active.\n";
    exit( 1 );
}

/**
 * Assert helper.
 *
 * @param bool   $condition Assertion result.
 * @param string $message   Assertion description.
 * @return void
 */
function ov_assert_threshold( $condition, $message ) {
    if ( ! $condition ) {
        echo "FAIL: {$message}\n";
        exit( 1 );
    }

    echo "PASS: {$message}\n";
}

$tmp_file = wp_tempnam( 'ov-threshold-test.jpg' );
if ( ! $tmp_file ) {
    echo "Could not create temp file.\n";
    exit( 1 );
}
file_put_contents( $tmp_file, 'test-bytes' );

$previous_pre_http = has_filter( 'pre_http_request' );

// Mock coordinator /v1/validate with hasManifest=true.
add_filter(
    'pre_http_request',
    function( $preempt, $args, $url ) {
        if ( false !== strpos( (string) $url, '/v1/validate' ) ) {
            return array(
                'headers'  => array(),
                'body'     => wp_json_encode(
                    array(
                        'hasManifest' => true,
                        'valid'       => true,
                        'summary'     => array(),
                        'signer'      => array(),
                    )
                ),
                'response' => array( 'code' => 200, 'message' => 'OK' ),
                'cookies'  => array(),
                'filename' => null,
            );
        }

        return $preempt;
    },
    10,
    3
);

$threshold = apply_filters( 'big_image_size_threshold', 2560, array( 4000, 3000 ), $tmp_file, 999999 );
ov_assert_threshold( false === $threshold, 'big image scaling disabled when manifest exists' );

// Reset transient cache and mock as hasManifest=false.
$hash = hash_file( 'sha256', $tmp_file );
delete_transient( 'ov_manifest_probe_' . $hash );

remove_all_filters( 'pre_http_request' );
if ( $previous_pre_http ) {
    // Not restoring specific previous callbacks to keep this test self-contained.
}

add_filter(
    'pre_http_request',
    function( $preempt, $args, $url ) {
        if ( false !== strpos( (string) $url, '/v1/validate' ) ) {
            return array(
                'headers'  => array(),
                'body'     => wp_json_encode(
                    array(
                        'hasManifest' => false,
                        'valid'       => false,
                        'summary'     => array(),
                        'signer'      => array(),
                    )
                ),
                'response' => array( 'code' => 200, 'message' => 'OK' ),
                'cookies'  => array(),
                'filename' => null,
            );
        }

        return $preempt;
    },
    10,
    3
);

$threshold = apply_filters( 'big_image_size_threshold', 2560, array( 4000, 3000 ), $tmp_file, 999999 );
ov_assert_threshold( 2560 === $threshold, 'big image scaling remains enabled when no manifest exists' );

remove_all_filters( 'pre_http_request' );
@unlink( $tmp_file );

echo "All big image threshold checks passed.\n";
