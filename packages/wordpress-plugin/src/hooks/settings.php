<?php
/**
 * Admin Settings and payload helpers for OriginVault.
 *
 * Stores org-level values in wp_options and exposes helpers used by upload,
 * publish, and editor flows.
 */

defined( 'ABSPATH' ) || exit;

/**
 * Get settings field definitions.
 *
 * @return array<string, array<string, mixed>>
 */
function originvault_get_settings_fields() {
	return array(
		'organization'      => array(
			'title'  => 'Organization',
			'fields' => array(
				'ov_org_name'      => array(
					'label'    => 'Organization name',
					'type'     => 'text',
					'sanitize' => 'sanitize_text_field',
				),
				'ov_org_mission'   => array(
					'label'    => 'Mission statement',
					'type'     => 'textarea',
					'sanitize' => 'sanitize_textarea_field',
				),
				'ov_org_funding'   => array(
					'label'    => 'Funding sources',
					'type'     => 'textarea',
					'help'     => 'One entry per line or comma-separated.',
					'sanitize' => 'sanitize_textarea_field',
				),
				'ov_org_ownership' => array(
					'label'    => 'Ownership structure',
					'type'     => 'text',
					'sanitize' => 'sanitize_text_field',
				),
			),
		),
		'editorial'         => array(
			'title'  => 'Editorial Standards',
			'fields' => array(
				'ov_ethics_policy_url'       => array(
					'label'    => 'Ethics policy URL',
					'type'     => 'url',
					'sanitize' => 'esc_url_raw',
				),
				'ov_editorial_standards_url' => array(
					'label'    => 'Editorial standards URL',
					'type'     => 'url',
					'sanitize' => 'esc_url_raw',
				),
				'ov_corrections_policy_url'  => array(
					'label'    => 'Corrections policy URL',
					'type'     => 'url',
					'sanitize' => 'esc_url_raw',
				),
				'ov_conflict_policy'         => array(
					'label'    => 'Conflict of interest policy',
					'type'     => 'textarea',
					'sanitize' => 'sanitize_textarea_field',
				),
			),
		),
		'diversity'         => array(
			'title'  => 'Diversity',
			'fields' => array(
				'ov_diversity_commitment_url' => array(
					'label'    => 'Diversity commitment URL',
					'type'     => 'url',
					'sanitize' => 'esc_url_raw',
				),
				'ov_diversity_report_url'     => array(
					'label'    => 'Diversity report URL',
					'type'     => 'url',
					'sanitize' => 'esc_url_raw',
				),
			),
		),
		'reader_engagement' => array(
			'title'  => 'Reader Engagement',
			'fields' => array(
				'ov_feedback_url'          => array(
					'label'    => 'Feedback mechanism URL',
					'type'     => 'url',
					'sanitize' => 'esc_url_raw',
				),
				'ov_feedback_type'         => array(
					'label'    => 'Feedback mechanism type',
					'type'     => 'select',
					'options'  => array(
						''         => 'Select a mechanism',
						'email'    => 'Email',
						'form'     => 'Form',
						'comments' => 'Comments',
						'tip_line' => 'Tip line',
						'other'    => 'Other',
					),
					'sanitize' => 'sanitize_text_field',
				),
				'ov_corrections_url'       => array(
					'label'    => 'Corrections process URL',
					'type'     => 'url',
					'sanitize' => 'esc_url_raw',
				),
				'ov_engagement_policy_url' => array(
					'label'    => 'Reader engagement policy URL',
					'type'     => 'url',
					'sanitize' => 'esc_url_raw',
				),
			),
		),
		'connection'        => array(
			'title'  => 'Connection',
			'fields' => array(
				'ov_coordinator_url' => array(
					'label'    => 'Coordinator API URL',
					'type'     => 'url',
					'sanitize' => 'esc_url_raw',
				),
				'ov_api_key'         => array(
					'label'    => 'API authentication key',
					'type'     => 'password',
					'sanitize' => 'sanitize_text_field',
				),
			),
		),
		'publishing'        => array(
			'title'  => 'Publishing',
			'fields' => array(
				'ov_sign_on_publish' => array(
					'label'    => 'Sign content credentials on publish',
					'type'     => 'checkbox',
					'help'     => 'When enabled, publish requests are sent to the engine /sign-and-publish endpoint.',
					'sanitize' => 'originvault_sanitize_checkbox',
				),
			),
		),
	);
}

/**
 * Sanitize checkbox values as "1" or "0".
 *
 * @param mixed $value Raw option value.
 * @return string
 */
function originvault_sanitize_checkbox( $value ) {
	return ! empty( $value ) ? '1' : '0';
}

add_action(
	'admin_menu',
	function() {
		add_options_page(
			'OriginVault Settings',
			'OriginVault',
			'manage_options',
			'originvault-settings',
			'originvault_render_settings_page'
		);
	}
);

add_action(
	'admin_init',
	function() {
		$sections = originvault_get_settings_fields();

		foreach ( $sections as $section_id => $section ) {
			add_settings_section(
				'originvault_' . $section_id,
				$section['title'],
				'__return_false',
				'originvault-settings'
			);

			foreach ( $section['fields'] as $option_key => $field ) {
				register_setting(
					'originvault_settings',
					$option_key,
					array(
						'type'              => 'string',
						'sanitize_callback' => $field['sanitize'],
						'default'           => '',
					)
				);

				add_settings_field(
					$option_key,
					$field['label'],
					'originvault_render_settings_field',
					'originvault-settings',
					'originvault_' . $section_id,
					array(
						'option_key' => $option_key,
						'field'      => $field,
					)
				);
			}
		}
	}
);

/**
 * Render a settings field.
 *
 * @param array<string, mixed> $args Field args.
 */
function originvault_render_settings_field( $args ) {
	$option_key = $args['option_key'];
	$field      = $args['field'];
	$value      = get_option( $option_key, '' );

	if ( 'textarea' === $field['type'] ) {
		printf(
			'<textarea class="large-text" rows="4" name="%1$s" id="%1$s">%2$s</textarea>',
			esc_attr( $option_key ),
			esc_textarea( $value )
		);
	} elseif ( 'checkbox' === $field['type'] ) {
		printf(
			'<label><input type="checkbox" name="%1$s" id="%1$s" value="1" %2$s /> Enable</label>',
			esc_attr( $option_key ),
			checked( '1', (string) $value, false )
		);
	} elseif ( 'select' === $field['type'] ) {
		printf( '<select name="%1$s" id="%1$s">', esc_attr( $option_key ) );
		foreach ( $field['options'] as $option_value => $label ) {
			printf(
				'<option value="%1$s" %2$s>%3$s</option>',
				esc_attr( $option_value ),
				selected( $value, $option_value, false ),
				esc_html( $label )
			);
		}
		echo '</select>';
	} else {
		printf(
			'<input class="regular-text" type="%1$s" name="%2$s" id="%2$s" value="%3$s" />',
			esc_attr( $field['type'] ),
			esc_attr( $option_key ),
			esc_attr( $value )
		);
	}

	if ( ! empty( $field['help'] ) ) {
		printf( '<p class="description">%s</p>', esc_html( $field['help'] ) );
	}
}

/**
 * Render the settings page.
 */
function originvault_render_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}

	$coordinator_url = originvault_get_coordinator_url();
	$health_status   = null;

	if ( $coordinator_url ) {
		$response = wp_remote_get(
			$coordinator_url . '/health',
			array(
				'timeout'   => 5,
				'sslverify' => false,
			)
		);
		$health_status = is_wp_error( $response ) ? $response->get_error_message() : wp_remote_retrieve_response_code( $response );
	}
	?>
	<div class="wrap">
		<h1>OriginVault Settings</h1>
		<p>Configure organization-level values and coordinator connectivity.</p>
		<?php if ( $coordinator_url ) : ?>
			<p><strong>Coordinator health:</strong> <?php echo esc_html( (string) $health_status ); ?></p>
		<?php endif; ?>
		<form method="post" action="options.php">
			<?php
			settings_fields( 'originvault_settings' );
			do_settings_sections( 'originvault-settings' );
			submit_button( 'Save OriginVault Settings' );
			?>
		</form>
	</div>
	<?php
}

/**
 * Resolve the coordinator URL from option or env fallback.
 *
 * @return string
 */
function originvault_get_coordinator_url() {
	$option_value = get_option( 'ov_coordinator_url', '' );
	$env_value    = defined( 'ORIGINVAULT_DEFAULT_COORDINATOR_URL' ) ? ORIGINVAULT_DEFAULT_COORDINATOR_URL : 'http://localhost:3000';
	$value        = $option_value ?: $env_value;

	return untrailingslashit( trim( (string) $value ) );
}

/**
 * Build request headers for coordinator calls.
 *
 * @return array<string, string>
 */
function originvault_get_request_headers() {
	$headers = array(
		'Content-Type' => 'application/json',
	);

	$api_key = trim( (string) get_option( 'ov_api_key', '' ) );
	if ( '' !== $api_key ) {
		$headers['X-OriginVault-Api-Key'] = $api_key;
	}

	return $headers;
}

/**
 * Map wp_options into ERD org_values payload shape.
 *
 * @return array<string, mixed>
 */
function originvault_get_org_values() {
	$funding_sources = preg_split( '/[\r\n,]+/', (string) get_option( 'ov_org_funding', '' ) );
	$funding_sources = array_values( array_filter( array_map( 'trim', is_array( $funding_sources ) ? $funding_sources : array() ) ) );

	return array(
		'organization_name'            => originvault_null_if_empty( get_option( 'ov_org_name', '' ) ),
		'mission_statement'            => originvault_null_if_empty( get_option( 'ov_org_mission', '' ) ),
		'funding_sources'              => $funding_sources,
		'ownership_structure'          => originvault_null_if_empty( get_option( 'ov_org_ownership', '' ) ),
		'ethics_policy_url'            => originvault_null_if_empty( get_option( 'ov_ethics_policy_url', '' ) ),
		'editorial_standards_url'      => originvault_null_if_empty( get_option( 'ov_editorial_standards_url', '' ) ),
		'corrections_policy_url'       => originvault_null_if_empty( get_option( 'ov_corrections_policy_url', '' ) ),
		'conflict_of_interest_policy'  => originvault_null_if_empty( get_option( 'ov_conflict_policy', '' ) ),
		'diversity_commitment_url'     => originvault_null_if_empty( get_option( 'ov_diversity_commitment_url', '' ) ),
		'diversity_report_url'         => originvault_null_if_empty( get_option( 'ov_diversity_report_url', '' ) ),
		'feedback_mechanism_url'       => originvault_null_if_empty( get_option( 'ov_feedback_url', '' ) ),
		'feedback_mechanism_type'      => originvault_null_if_empty( get_option( 'ov_feedback_type', '' ) ),
		'corrections_process_url'      => originvault_null_if_empty( get_option( 'ov_corrections_url', '' ) ),
		'reader_engagement_policy_url' => originvault_null_if_empty( get_option( 'ov_engagement_policy_url', '' ) ),
	);
}

/**
 * Normalize empty strings to null.
 *
 * @param mixed $value Raw value.
 * @return mixed
 */
function originvault_null_if_empty( $value ) {
	if ( is_string( $value ) ) {
		$value = trim( $value );
	}

	return '' === $value ? null : $value;
}

/**
 * Whether publish flow should call engine sign-and-publish.
 *
 * @return bool
 */
function originvault_should_sign_on_publish() {
	$raw_value = get_option( 'ov_sign_on_publish', '1' );
	return '0' !== (string) $raw_value;
}