<?php
/**
 * REST Proxy Routes: Expose evaluation state to Gutenberg sidebar
 * 
 * GET /originvault/v1/evaluation/{post_id} - Fetch evaluation for post/attachment
 * POST /originvault/v1/evaluation/{post_id} - Persist editor context and re-run evaluation
 * POST /originvault/v1/flags/{flag_id}/acknowledge - Update flag acknowledge state
 */

/**
 * Resolve an attachment ID from a post or attachment ID.
 *
 * @param int $post_id Post or attachment ID.
 * @return int|WP_Error
 */
function originvault_resolve_attachment_id( $post_id ) {
    $post = get_post( $post_id );
    if ( ! $post ) {
        return new WP_Error( 'not_found', 'Post not found', array( 'status' => 404 ) );
    }

    if ( 'attachment' === $post->post_type ) {
        return (int) $post_id;
    }

    $attachments = get_posts(
        array(
            'post_parent'    => $post_id,
            'post_type'      => 'attachment',
            'post_mime_type' => array( 'image/jpeg', 'image/png', 'image/webp', 'image/avif' ),
            'numberposts'    => 1,
        )
    );

    if ( empty( $attachments ) ) {
        return new WP_Error( 'no_attachment', 'No attachment found', array( 'status' => 404 ) );
    }

    return (int) $attachments[0]->ID;
}

add_action( 'rest_api_init', function() {
    register_rest_route(
        'originvault/v1',
        '/public/credentials/(?P<attachment_id>\d+)',
        array(
            'methods'             => 'GET',
            'callback'            => function( WP_REST_Request $request ) {
                $attachment_id = (int) $request['attachment_id'];
                $payload       = originvault_get_public_credentials_payload( $attachment_id );

                if ( ! is_array( $payload ) ) {
                    return new WP_Error( 'credentials_not_available', 'Credentials are not available for this attachment.', array( 'status' => 404 ) );
                }

                return array(
                    'status'      => 'ok',
                    'credentials' => $payload,
                );
            },
            'permission_callback' => '__return_true',
        )
    );

    register_rest_route(
        'originvault/v1',
        '/public/credentials-by-url',
        array(
            'methods'             => 'GET',
            'callback'            => function( WP_REST_Request $request ) {
                $image_url = $request->get_param( 'url' );
                $payload   = originvault_get_public_credentials_payload_for_image_url( is_string( $image_url ) ? $image_url : '' );

                if ( is_wp_error( $payload ) ) {
                    return new WP_Error( 'credential_validation_failed', $payload->get_error_message(), array( 'status' => 400 ) );
                }

                if ( ! is_array( $payload ) ) {
                    return new WP_Error( 'credentials_not_available', 'Credentials are not available for this image URL.', array( 'status' => 404 ) );
                }

                return array(
                    'status'      => 'ok',
                    'credentials' => $payload,
                );
            },
            'permission_callback' => '__return_true',
            'args'                => array(
                'url' => array(
                    'required'          => true,
                    'sanitize_callback' => 'esc_url_raw',
                ),
            ),
        )
    );

    register_rest_route(
        'originvault/v1',
        '/credentials/(?P<attachment_id>\d+)',
        array(
            'methods'             => 'GET',
            'callback'            => function( WP_REST_Request $request ) {
                $attachment_id = (int) $request['attachment_id'];
                $attachment    = get_post( $attachment_id );

                if ( ! $attachment || 'attachment' !== $attachment->post_type ) {
                    return new WP_Error( 'not_found', 'Attachment not found', array( 'status' => 404 ) );
                }

                $credentials = originvault_validate_attachment_credentials( $attachment_id, false );
                if ( is_wp_error( $credentials ) ) {
                    $cached = originvault_get_cached_content_credentials( $attachment_id );
                    if ( is_array( $cached ) ) {
                        return array(
                            'status'      => 'cached',
                            'credentials' => $cached,
                            'error'       => $credentials->get_error_message(),
                        );
                    }

                    return new WP_Error( 'credential_validation_failed', $credentials->get_error_message(), array( 'status' => 500 ) );
                }

                return array(
                    'status'      => 'ok',
                    'credentials' => $credentials,
                );
            },
            'permission_callback' => function() {
                return current_user_can( 'edit_posts' );
            },
        )
    );

    register_rest_route(
        'originvault/v1',
        '/credentials/(?P<attachment_id>\d+)/refresh',
        array(
            'methods'             => 'POST',
            'callback'            => function( WP_REST_Request $request ) {
                $attachment_id = (int) $request['attachment_id'];
                $attachment    = get_post( $attachment_id );

                if ( ! $attachment || 'attachment' !== $attachment->post_type ) {
                    return new WP_Error( 'not_found', 'Attachment not found', array( 'status' => 404 ) );
                }

                $credentials = originvault_validate_attachment_credentials( $attachment_id, true );
                if ( is_wp_error( $credentials ) ) {
                    return new WP_Error( 'credential_validation_failed', $credentials->get_error_message(), array( 'status' => 500 ) );
                }

                return array(
                    'status'      => 'ok',
                    'credentials' => $credentials,
                );
            },
            'permission_callback' => function() {
                return current_user_can( 'edit_posts' );
            },
        )
    );

    register_rest_route(
        'originvault/v1',
        '/evaluation/(?P<post_id>\d+)',
        array(
            'methods'             => 'GET',
            'callback'            => function( WP_REST_Request $request ) {
                $post_id = $request['post_id'];

                // Get the post; could be article or attachment
                $post = get_post( $post_id );
                if ( ! $post ) {
                    return new WP_Error( 'not_found', 'Post not found', array( 'status' => 404 ) );
                }

                // If this is an attachment, use it directly; otherwise get first attachment
                if ( 'attachment' === $post->post_type ) {
                    $attachment_id = $post_id;
                } else {
                    // Get first attached image
                    $attachments = get_posts(
                        array(
                            'post_parent' => $post_id,
                            'post_type'   => 'attachment',
                            'post_mime_type' => array( 'image/jpeg', 'image/png', 'image/webp', 'image/avif' ),
                            'numberposts' => 1,
                        )
                    );
                    if ( empty( $attachments ) ) {
                        return array(
                            'evaluation' => null,
                            'flags'      => array(),
                            'status'     => 'no_image_attached',
                        );
                    }
                    $attachment_id = $attachments[0]->ID;
                }

                // Fetch post meta
                $evaluation = get_post_meta( $attachment_id, '_ov_evaluation_result', true );
                $flags = get_post_meta( $attachment_id, '_ov_flags', true );
                $indicators = get_post_meta( $attachment_id, '_ov_trust_indicators', true );

                $indicators_array = $indicators ? ( is_array( $indicators ) ? $indicators : json_decode( $indicators, true ) ) : null;

                return array(
                    'attachment_id' => $attachment_id,
                    'evaluation'    => $evaluation ? ( is_array( $evaluation ) ? $evaluation : json_decode( $evaluation, true ) ) : null,
                    'flags'         => $flags ? ( is_array( $flags ) ? $flags : json_decode( $flags, true ) ) : array(),
                    'indicators'    => originvault_redact_sensitive_indicators( $indicators_array ),
                    'status'        => $evaluation ? 'evaluated' : 'pending',
                );
            },
            'permission_callback' => function() {
                return current_user_can( 'edit_posts' );
            },
        )
    );

    register_rest_route(
        'originvault/v1',
        '/evaluation/(?P<post_id>\d+)',
        array(
            'methods'             => 'POST',
            'callback'            => function( WP_REST_Request $request ) {
                $post_id       = (int) $request['post_id'];
                $body          = $request->get_json_params();
                $editor_context = isset( $body['editor_context'] ) && is_array( $body['editor_context'] ) ? $body['editor_context'] : array();
                $attachment_id = originvault_resolve_attachment_id( $post_id );

                if ( is_wp_error( $attachment_id ) ) {
                    return $attachment_id;
                }

                $result = originvault_evaluate_attachment( $attachment_id, $editor_context );

                if ( is_wp_error( $result ) ) {
                    return new WP_Error( 'evaluation_failed', $result->get_error_message(), array( 'status' => 500 ) );
                }

                return $result;
            },
            'permission_callback' => function() {
                return current_user_can( 'edit_posts' );
            },
        )
    );

    // Acknowledge flag endpoint
    register_rest_route(
        'originvault/v1',
        '/flags/(?P<flag_id>[^/]+)/acknowledge',
        array(
            'methods'             => 'POST',
            'callback'            => function( WP_REST_Request $request ) {
                // Get post_id from request body (required context for updating post meta)
                $body = $request->get_json_params();
                if ( ! isset( $body['post_id'] ) ) {
                    return new WP_Error( 'missing_post_id', 'post_id is required', array( 'status' => 400 ) );
                }

                $post_id = $body['post_id'];
                $flag_id = $request['flag_id'];

                $attachment_id = originvault_resolve_attachment_id( $post_id );
                if ( is_wp_error( $attachment_id ) ) {
                    return $attachment_id;
                }

                $flags = get_post_meta( $attachment_id, '_ov_flags', true );
                if ( ! $flags ) {
                    return new WP_Error( 'no_flags', 'No flags found', array( 'status' => 404 ) );
                }

                // Parse flags
                $flags_array = is_array( $flags ) ? $flags : json_decode( $flags, true );

                // Find and update flag
                $updated = false;
                foreach ( $flags_array as &$flag ) {
                    if ( $flag['flag_id'] === $flag_id ) {
                        $flag['acknowledged'] = true;
                        $flag['status'] = 'acknowledged';
                        $flag['acknowledged_by'] = get_current_user_id();
                        $flag['acknowledged_at'] = current_time( 'c' );
                        $updated = true;
                        break;
                    }
                }

                if ( ! $updated ) {
                    return new WP_Error( 'flag_not_found', 'Flag not found', array( 'status' => 404 ) );
                }

                // Save updated flags
                update_post_meta( $attachment_id, '_ov_flags', wp_json_encode( $flags_array ) );

                return array(
                    'success' => true,
                    'flags'   => $flags_array,
                );
            },
            'permission_callback' => function() {
                return current_user_can( 'edit_posts' );
            },
        )
    );
} );
