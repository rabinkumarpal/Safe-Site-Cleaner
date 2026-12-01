<?php
/**
 * Optional spam and bot protection for WordPress's own log-in, lost-password, registration and comment
 * forms. Everything is off until the site owner turns a form on, and nothing is loaded for a form that is off.
 *
 * Three layers, all on this server, with no third-party service:
 * - a hidden trap field that people never see and bots fill in;
 * - for comments, a check that the form wasn't sent seconds after the page was made;
 * - a human check: by default the browser solves a small proof-of-work puzzle (about a second, nothing
 *   to click). If that can't run, for example with JavaScript off, a simple sum is asked instead. The
 *   site can also choose to always ask the sum.
 *
 * Logged-in users are never checked. Define SSC_SECURITY_OFF as true in wp-config.php, or run
 * `wp ssc security off`, to turn everything off at once.
 */

defined( 'ABSPATH' ) || exit;

final class SSC_Security {

	const OPTION  = 'ssc_security';
	const LOG     = 'ssc_security_log';
	const FORMS   = array( 'login', 'lostpassword', 'register', 'comments' );
	const STYLES  = array( 'invisible', 'question' );
	const LIFE    = 7200;     // A puzzle is good for two hours.
	const Q_LIFE  = 172800;   // A sum is printed in the page, which may be cached, so it lasts two days.
	const MAX     = 40000;    // The puzzle's search space. Half of it, on average, is tried.
	const TOO_FAST = 3;       // Seconds. Comments sent quicker than this were not typed by a person.

	private static $printed = false;

	/* ---------- Settings ---------- */

	public static function settings() {
		$s = get_option( self::OPTION );
		$s = is_array( $s ) ? $s : array();
		return array(
			'forms' => array_values( array_intersect( self::FORMS, (array) ( $s['forms'] ?? array() ) ) ),
			'style' => in_array( $s['style'] ?? '', self::STYLES, true ) ? $s['style'] : 'invisible',
		);
	}

	public static function save( array $input ) {
		$s = array(
			'forms' => array_values( array_intersect( self::FORMS, array_map( 'strval', (array) ( $input['forms'] ?? array() ) ) ) ),
			'style' => in_array( $input['style'] ?? '', self::STYLES, true ) ? $input['style'] : 'invisible',
		);
		update_option( self::OPTION, $s, true );
		return $s;
	}

	/** True when the wp-config.php switch has turned everything off. */
	public static function killed() {
		return defined( 'SSC_SECURITY_OFF' ) && SSC_SECURITY_OFF;
	}

	public static function on( $form ) {
		return ! self::killed() && in_array( $form, self::settings()['forms'], true );
	}

	/* ---------- Hooks, only for forms that are on ---------- */

	public static function boot() {
		if ( self::killed() ) {
			return;
		}
		$forms = self::settings()['forms'];
		if ( ! $forms ) {
			return;
		}
		add_action( 'rest_api_init', array( __CLASS__, 'rest' ) );
		if ( in_array( 'login', $forms, true ) ) {
			add_action( 'login_form', array( __CLASS__, 'print_login' ) );
			// After WordPress checks the password, so its answer can't overwrite this one.
			add_filter( 'authenticate', array( __CLASS__, 'check_login' ), 100 );
		}
		if ( in_array( 'lostpassword', $forms, true ) ) {
			add_action( 'lostpassword_form', array( __CLASS__, 'print_lostpassword' ) );
			add_action( 'lostpassword_post', array( __CLASS__, 'check_lostpassword' ) );
		}
		if ( in_array( 'register', $forms, true ) ) {
			add_action( 'register_form', array( __CLASS__, 'print_register' ) );
			add_filter( 'registration_errors', array( __CLASS__, 'check_register' ) );
		}
		if ( array_intersect( array( 'login', 'lostpassword', 'register' ), $forms ) ) {
			add_action( 'login_enqueue_scripts', array( __CLASS__, 'assets' ) );
			add_filter( 'shake_error_codes', array( __CLASS__, 'shake' ) );
		}
		if ( in_array( 'comments', $forms, true ) ) {
			add_filter( 'comment_form_submit_field', array( __CLASS__, 'print_comments' ), 10, 2 );
			add_filter( 'preprocess_comment', array( __CLASS__, 'check_comment' ), 1 );
		}
	}

	/** The page asks for a fresh puzzle or sum, so a cached page never hands out an expired one. */
	public static function rest() {
		register_rest_route(
			SSC_Rest::NS,
			'/human-check',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'callback'            => array( __CLASS__, 'challenge_route' ),
			)
		);
	}

	public static function challenge_route( WP_REST_Request $r ) {
		$form = (string) $r->get_param( 'form' );
		if ( ! self::on( $form ) ) {
			return new WP_Error( 'ssc_human_off', 'This form has no check.', array( 'status' => 404 ) );
		}
		nocache_headers();
		return 'question' === self::settings()['style'] ? self::question( $form ) : self::puzzle( $form );
	}

	/* ---------- Signing ---------- */

	private static function sign( $data ) {
		return hash_hmac( 'sha256', $data, wp_salt( 'auth' ) . '|ssc-human' );
	}

	/** Each answer works once. */
	private static function used( $key, $life ) {
		$name = 'ssc_hc_' . substr( hash( 'sha256', $key ), 0, 32 );
		if ( get_transient( $name ) ) {
			return true;
		}
		set_transient( $name, 1, max( 60, $life ) );
		return false;
	}

	/* ---------- The puzzle: find the number whose hash the server gave ---------- */

	public static function puzzle( $form ) {
		$expires = time() + self::LIFE;
		$salt    = bin2hex( random_bytes( 12 ) ) . '.' . $form . '.' . $expires;
		$hash    = hash( 'sha256', $salt . random_int( 0, self::MAX ) );
		return array( 'salt' => $salt, 'challenge' => $hash, 'max' => self::MAX, 'signature' => self::sign( $hash ) );
	}

	private static function puzzle_ok( $raw, $form ) {
		$data = json_decode( (string) base64_decode( (string) $raw, true ), true );
		if ( ! is_array( $data ) || ! isset( $data['salt'], $data['number'], $data['challenge'], $data['signature'] ) ) {
			return false;
		}
		$parts = explode( '.', (string) $data['salt'] );
		if ( 3 !== count( $parts ) || $form !== $parts[1] || (int) $parts[2] < time() ) {
			return false;
		}
		$number = $data['number'];
		if ( ! is_int( $number ) || $number < 0 || $number > self::MAX ) {
			return false;
		}
		if ( ! hash_equals( self::sign( (string) $data['challenge'] ), (string) $data['signature'] )
			|| ! hash_equals( (string) $data['challenge'], hash( 'sha256', $data['salt'] . $number ) ) ) {
			return false;
		}
		return ! self::used( $data['challenge'], (int) $parts[2] - time() );
	}

	/* ---------- The sum: asked when the site chooses it, or when the puzzle can't run ---------- */

	public static function question( $form ) {
		$a       = random_int( 1, 9 );
		$b       = random_int( 1, 9 );
		$expires = time() + self::Q_LIFE;
		$nonce   = bin2hex( random_bytes( 6 ) );
		return array(
			'question' => sprintf( /* translators: 1, 2: small numbers */ __( 'What is %1$d + %2$d?', 'safe-site-cleaner' ), $a, $b ),
			'token'    => $nonce . '.' . $form . '.' . $expires . '.' . self::sign( ( $a + $b ) . '|' . $nonce . '|' . $form . '|' . $expires ),
		);
	}

	private static function question_ok( $answer, $token, $form ) {
		$parts  = explode( '.', (string) $token );
		$answer = trim( (string) $answer );
		if ( 4 !== count( $parts ) || $form !== $parts[1] || (int) $parts[2] < time() || ! preg_match( '/^\d{1,2}$/', $answer ) ) {
			return false;
		}
		if ( ! hash_equals( self::sign( (int) $answer . '|' . $parts[0] . '|' . $form . '|' . $parts[2] ), $parts[3] ) ) {
			return false;
		}
		return ! self::used( $token, (int) $parts[2] - time() );
	}

	/* ---------- What goes in a form ---------- */

	public static function print_login() {
		echo self::widget( 'login' ); // phpcs:ignore WordPress.Security.EscapeOutput -- escaped as built.
	}

	public static function print_lostpassword() {
		echo self::widget( 'lostpassword' ); // phpcs:ignore WordPress.Security.EscapeOutput -- escaped as built.
	}

	public static function print_register() {
		echo self::widget( 'register' ); // phpcs:ignore WordPress.Security.EscapeOutput -- escaped as built.
	}

	/** Before the submit button. People who are logged in aren't asked. */
	public static function print_comments( $field ) {
		if ( is_user_logged_in() ) {
			return $field;
		}
		self::assets();
		$now = time();
		return self::widget( 'comments' ) . '<input type="hidden" name="ssc_ht" value="' . esc_attr( $now . '.' . self::sign( 'time|' . $now ) ) . '">' . $field;
	}

	private static function widget( $form ) {
		$style = self::settings()['style'];
		$q     = self::question( $form );
		$html  = '';
		if ( ! self::$printed ) {
			self::$printed = true;
			$html .= '<style>.ssc-hp{position:absolute!important;left:-9999px!important;width:1px;height:1px;overflow:hidden}'
				. '.ssc-hc{margin:0 0 16px;font-size:13px;line-height:1.4}'
				. '.ssc-hc-status{display:flex;align-items:center;gap:8px;padding:9px 12px;border:1px solid rgba(127,127,127,.35);border-radius:6px}'
				. '.ssc-hc-status svg{flex:none}.ssc-hc-status[data-state=ok]{border-color:rgba(21,127,61,.45)}'
				. '.ssc-hc-status[data-state=ok] svg{color:#157f3d}.ssc-hc-ask label{display:block;margin-bottom:4px}'
				. '.ssc-hc-ask input{width:100%;max-width:8em}.ssc-hc [hidden]{display:none!important}</style>'
				. '<noscript><style>.ssc-hc .ssc-hc-ask{display:block!important}.ssc-hc .ssc-hc-status{display:none!important}</style></noscript>';
		}
		$id    = 'ssc-hq-' . $form;
		$html .= '<p class="ssc-hp" aria-hidden="true"><label>' . esc_html__( 'Leave this empty', 'safe-site-cleaner' ) . ' <input type="text" name="ssc_hp" value="" tabindex="-1" autocomplete="off"></label></p>';
		$html .= '<div class="ssc-hc" data-form="' . esc_attr( $form ) . '" data-style="' . esc_attr( $style ) . '">';
		$html .= '<input type="hidden" name="ssc_hc" value="">';
		$html .= '<div class="ssc-hc-status" role="status" aria-live="polite" data-state="wait"' . ( 'question' === $style ? ' hidden' : '' ) . '>'
			. '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>'
			. '<span>' . esc_html__( 'Checking you are human…', 'safe-site-cleaner' ) . '</span></div>';
		$html .= '<div class="ssc-hc-ask"' . ( 'question' === $style ? '' : ' hidden' ) . '>'
			. '<label for="' . esc_attr( $id ) . '">' . esc_html__( 'Spam check:', 'safe-site-cleaner' ) . ' <span class="ssc-hc-q">' . esc_html( $q['question'] ) . '</span></label>'
			. '<input type="text" id="' . esc_attr( $id ) . '" name="ssc_hq" inputmode="numeric" autocomplete="off" maxlength="2" size="4">'
			. '<input type="hidden" name="ssc_hq_t" value="' . esc_attr( $q['token'] ) . '"></div>';
		return $html . '</div>';
	}

	public static function assets() {
		$handle = 'ssc-human-check';
		if ( wp_script_is( $handle, 'enqueued' ) ) {
			return;
		}
		wp_enqueue_script( $handle, plugins_url( 'assets/human-check.js', SSC_FILE ), array(), SSC_VERSION, array( 'in_footer' => true, 'strategy' => 'defer' ) );
		wp_add_inline_script(
			$handle,
			'window.SSCHuman=' . wp_json_encode(
				array(
					'endpoint' => rest_url( SSC_Rest::NS . '/human-check' ),
					'checking' => __( 'Checking you are human…', 'safe-site-cleaner' ),
					'verified' => __( 'Verified', 'safe-site-cleaner' ),
					'wait'     => __( 'One moment, finishing the check…', 'safe-site-cleaner' ),
				)
			) . ';',
			'before'
		);
	}

	public static function shake( $codes ) {
		$codes[] = 'ssc_human';
		return $codes;
	}

	/* ---------- Checking what was sent ---------- */

	/**
	 * @return string Empty when the request passes, otherwise why it didn't, for the log.
	 */
	private static function verdict( $form ) {
		// phpcs:disable WordPress.Security.NonceVerification -- these forms carry no nonce; this check stands in for one.
		if ( '' !== trim( (string) wp_unslash( $_POST['ssc_hp'] ?? '' ) ) ) {
			return 'trap field filled in';
		}
		if ( 'comments' === $form ) {
			$t     = explode( '.', (string) wp_unslash( $_POST['ssc_ht'] ?? '' ) );
			$valid = 2 === count( $t ) && hash_equals( self::sign( 'time|' . (int) $t[0] ), $t[1] );
			if ( ! $valid ) {
				return 'form not from this site';
			}
			if ( time() - (int) $t[0] < self::TOO_FAST ) {
				return 'sent too fast';
			}
		}
		$puzzle = (string) wp_unslash( $_POST['ssc_hc'] ?? '' );
		if ( '' !== $puzzle && self::puzzle_ok( $puzzle, $form ) ) {
			return '';
		}
		$answer = (string) wp_unslash( $_POST['ssc_hq'] ?? '' );
		if ( '' !== trim( $answer ) ) {
			return self::question_ok( $answer, (string) wp_unslash( $_POST['ssc_hq_t'] ?? '' ), $form ) ? '' : 'wrong answer to the sum';
		}
		// phpcs:enable
		return '' !== $puzzle ? 'puzzle answer not valid' : 'no human check sent';
	}

	private static function message( $reason ) {
		return 'wrong answer to the sum' === $reason
			? __( 'The answer to the spam check was wrong. Please try again.', 'safe-site-cleaner' )
			: __( 'We could not confirm you are human. Please reload the page and try again.', 'safe-site-cleaner' );
	}

	private static function on_login_screen() {
		return 'wp-login.php' === ( $GLOBALS['pagenow'] ?? '' ) && 'POST' === ( $_SERVER['REQUEST_METHOD'] ?? '' );
	}

	/** Only the wp-login.php form. Apps that sign in another way, such as XML-RPC or REST, are left alone. */
	public static function check_login( $user ) {
		if ( ! self::on_login_screen() || ! isset( $_POST['log'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification
			return $user;
		}
		$reason = self::verdict( 'login' );
		if ( '' === $reason ) {
			return $user;
		}
		self::record( 'login', $reason );
		return new WP_Error( 'ssc_human', '<strong>' . esc_html__( 'Error:', 'safe-site-cleaner' ) . '</strong> ' . esc_html( self::message( $reason ) ) );
	}

	public static function check_lostpassword( $errors ) {
		if ( ! self::on_login_screen() ) {
			return;
		}
		$reason = self::verdict( 'lostpassword' );
		if ( '' !== $reason ) {
			self::record( 'lostpassword', $reason );
			$errors->add( 'ssc_human', self::message( $reason ) );
		}
	}

	public static function check_register( $errors ) {
		if ( self::on_login_screen() ) {
			$reason = self::verdict( 'register' );
			if ( '' !== $reason ) {
				self::record( 'register', $reason );
				$errors->add( 'ssc_human', self::message( $reason ) );
			}
		}
		return $errors;
	}

	/** Comments sent through the site's comment form by someone not logged in. Pingbacks and trackbacks pass. */
	public static function check_comment( $data ) {
		$type = $data['comment_type'] ?? '';
		if ( is_user_logged_in() || ! in_array( $type, array( '', 'comment' ), true ) || 'wp-comments-post.php' !== basename( (string) ( $_SERVER['SCRIPT_NAME'] ?? '' ) ) ) {
			return $data;
		}
		$reason = self::verdict( 'comments' );
		if ( '' === $reason ) {
			return $data;
		}
		self::record( 'comments', $reason );
		wp_die( esc_html( self::message( $reason ) ), esc_html__( 'Comment not sent', 'safe-site-cleaner' ), array( 'response' => 403, 'back_link' => true ) );
	}

	/* ---------- What was blocked ---------- */

	/** Counts per form, and the last 50 blocks with the address partly hidden. Never autoloaded. */
	private static function record( $form, $reason ) {
		$log = self::log();
		$log['counts'][ $form ] = ( $log['counts'][ $form ] ?? 0 ) + 1;
		array_unshift( $log['recent'], array( 'at' => time(), 'form' => $form, 'reason' => $reason, 'from' => self::masked_ip() ) );
		$log['recent'] = array_slice( $log['recent'], 0, 50 );
		update_option( self::LOG, $log, false );
	}

	public static function log() {
		$log = get_option( self::LOG );
		return is_array( $log ) && isset( $log['counts'], $log['recent'] ) ? $log : array( 'counts' => array(), 'recent' => array(), 'since' => time() );
	}

	public static function clear_log() {
		delete_option( self::LOG );
	}

	private static function masked_ip() {
		$ip = (string) ( $_SERVER['REMOTE_ADDR'] ?? '' );
		if ( filter_var( $ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 ) ) {
			return preg_replace( '/\.\d+$/', '.x', $ip );
		}
		if ( filter_var( $ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6 ) ) {
			return implode( ':', array_slice( explode( ':', $ip ), 0, 3 ) ) . ':…';
		}
		return '';
	}

	/* ---------- For the admin screen ---------- */

	/** Other plugins that already guard these forms, so the owner can avoid asking people twice. */
	const OTHERS = array(
		'akismet/akismet.php'                                   => 'Akismet',
		'antispam-bee/antispam_bee.php'                         => 'Antispam Bee',
		'honeypot/wp-armour.php'                                => 'WP Armour Honeypot',
		'wordfence/wordfence.php'                               => 'Wordfence',
		'limit-login-attempts-reloaded/limit-login-attempts-reloaded.php' => 'Limit Login Attempts Reloaded',
		'cleantalk-spam-protect/cleantalk.php'                  => 'CleanTalk',
		'advanced-google-recaptcha/advanced-google-recaptcha.php' => 'Advanced Google reCAPTCHA',
		'simple-cloudflare-turnstile/simple-cloudflare-turnstile.php' => 'Simple Cloudflare Turnstile',
		'all-in-one-wp-security-and-firewall/wp-security.php'   => 'All-In-One Security',
		'better-wp-security/better-wp-security.php'            => 'Solid Security',
	);

	public static function view() {
		if ( ! function_exists( 'is_plugin_active' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}
		$others = array();
		foreach ( self::OTHERS as $file => $name ) {
			if ( is_plugin_active( $file ) ) {
				$others[] = $name;
			}
		}
		global $wpdb;
		$open = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$wpdb->posts} WHERE comment_status = 'open' AND post_status = 'publish'" ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
		return array(
			'settings'      => self::settings(),
			'killed'        => self::killed(),
			'log'           => self::log(),
			'others'        => $others,
			'open_comments' => $open,
			'comments_new'  => 'open' === get_option( 'default_comment_status' ),
			'can_register'  => (bool) get_option( 'users_can_register' ),
			'login_url'     => wp_login_url(),
			'lost_url'      => wp_lostpassword_url(),
		);
	}
}
