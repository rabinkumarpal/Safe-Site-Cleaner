<?php
/** REST API for the admin screen. Every route needs an administrator and a valid nonce. */

defined( 'ABSPATH' ) || exit;

final class SSC_Rest {

	const NS = 'safe-site-cleaner/v1';

	public static function register() {
		$routes = array(
			array( 'status', 'GET', 'status' ),
			array( 'scan', 'POST', 'scan' ),
			array( 'tick', 'POST', 'tick' ),
			array( 'report', 'GET', 'report' ),
			array( 'apply', 'POST', 'apply' ),
			array( 'restore', 'POST', 'restore' ),
			array( 'purge', 'POST', 'purge' ),
			array( 'speed', 'GET', 'speed' ),
			array( 'speed/toggle', 'POST', 'speed_toggle' ),
			array( 'speed/delete', 'POST', 'speed_delete' ),
			array( 'speed/import', 'POST', 'speed_import' ),
			array( 'speed/pages', 'GET', 'speed_pages' ),
			array( 'speed/result', 'GET', 'speed_result' ),
			array( 'speed/scan', 'POST', 'speed_scan' ),
			array( 'speed/psi', 'POST', 'speed_psi' ),
			array( 'speed/key', 'POST', 'speed_key' ),
			array( 'speed/key-test', 'POST', 'speed_key_test' ),
			array( 'speed/profile', 'GET', 'speed_profile' ),
			array( 'speed/profile-check', 'POST', 'speed_profile_check' ),
			array( 'speed/profile-import', 'POST', 'speed_profile_import' ),
			array( 'speed/preview', 'POST', 'speed_preview' ),
			array( 'speed/where', 'POST', 'speed_where' ),
			array( 'speed/test-pages', 'POST', 'speed_test_pages' ),
			array( 'speed/trial', 'POST', 'speed_trial' ),
			array( 'speed/keep', 'POST', 'speed_keep' ),
			array( 'speed/undo', 'POST', 'speed_undo' ),
			array( 'speed/library', 'GET', 'speed_library' ),
			array( 'speed/report', 'POST', 'speed_report' ),
			array( 'speed/reports', 'GET', 'speed_reports' ),
			array( 'speed/report-share', 'GET', 'speed_report_share' ),
			array( 'speed/report-delete', 'POST', 'speed_report_delete' ),
			array( 'speed/history', 'GET', 'speed_history' ),
			array( 'speed/history-restore', 'POST', 'speed_history_restore' ),
			array( 'seen-version', 'POST', 'seen_version' ),
			array( 'security', 'GET', 'security' ),
			array( 'security/save', 'POST', 'security_save' ),
			array( 'security/clear-log', 'POST', 'security_clear_log' ),
		);
		// These only ever run for this API, so visitors' page loads don't pay for them.
		require_once SSC_DIR . 'includes/speed/class-ssc-speed-assets.php';
		require_once SSC_DIR . 'includes/speed/class-ssc-speed-psi.php';
		require_once SSC_DIR . 'includes/speed/class-ssc-speed-results.php';
		require_once SSC_DIR . 'includes/speed/class-ssc-speed-catalog.php';
		require_once SSC_DIR . 'includes/speed/class-ssc-speed-reports.php';
		require_once SSC_DIR . 'includes/speed/class-ssc-speed-suggest.php';
		require_once SSC_DIR . 'includes/speed/class-ssc-speed-profile.php';
		require_once SSC_DIR . 'includes/speed/class-ssc-speed-others.php';
		foreach ( $routes as $r ) {
			register_rest_route(
				self::NS,
				'/' . $r[0],
				array(
					'methods'             => $r[1],
					'callback'            => array( __CLASS__, 'guarded_' . $r[2] ),
					'permission_callback' => array( __CLASS__, 'allowed' ),
				)
			);
		}
	}

	public static function allowed() {
		return current_user_can( 'manage_options' );
	}

	public static function __callStatic( $name, $args ) {
		$fn = substr( $name, 8 );
		try {
			nocache_headers();
			return rest_ensure_response( self::$fn( $args[0] ) );
		} catch ( Throwable $e ) {
			return new WP_Error( 'ssc_error', $e->getMessage(), array( 'status' => 400 ) );
		}
	}

	private static function run_id( WP_REST_Request $r ) {
		$id = (string) $r->get_param( 'run' );
		if ( ! SSC_Store::valid_id( $id ) || ! in_array( $id, SSC_Store::runs(), true ) ) {
			throw new InvalidArgumentException( 'Unknown run.' );
		}
		return $id;
	}

	private static function status( WP_REST_Request $r ) {
		$runs = array();
		foreach ( SSC_Store::runs() as $id ) {
			$runs[] = SSC_Engine::view( $id );
		}
		return array(
			'active'   => SSC_Engine::active_run(),
			'runs'     => $runs,
			'web_root' => SSC_Store::in_web_root(),
		);
	}

	private static function scan( WP_REST_Request $r ) {
		$keep = (int) $r->get_param( 'keep' );
		return SSC_Engine::view( SSC_Engine::start_scan( $keep ?: 3 ) );
	}

	private static function tick( WP_REST_Request $r ) {
		return SSC_Engine::tick( self::run_id( $r ) );
	}

	private static function report( WP_REST_Request $r ) {
		return SSC_Engine::report( self::run_id( $r ) );
	}

	private static function apply( WP_REST_Request $r ) {
		$ids = $r->get_param( 'ids' );
		if ( ! is_array( $ids ) ) {
			throw new InvalidArgumentException( 'No selection.' );
		}
		return SSC_Engine::view( SSC_Engine::start_apply( self::run_id( $r ), array_map( 'strval', $ids ) ) );
	}

	private static function restore( WP_REST_Request $r ) {
		$with_db = (bool) $r->get_param( 'with_db' );
		if ( $with_db && 'RESTORE' !== $r->get_param( 'phrase' ) ) {
			throw new InvalidArgumentException( 'Type RESTORE to confirm. This replaces the database with the backup.' );
		}
		return SSC_Engine::view( SSC_Engine::start_restore( self::run_id( $r ), $with_db ) );
	}

	private static function purge( WP_REST_Request $r ) {
		$run   = self::run_id( $r );
		$freed = SSC_Engine::purge( $run, (string) $r->get_param( 'phrase' ), (bool) $r->get_param( 'include_backup' ) );
		return array( 'freed' => $freed, 'run' => SSC_Engine::view( $run ) );
	}

	private static function speed( WP_REST_Request $r ) {
		$trial = SSC_Speed_Rules::trial();
		return array(
			'rules'     => SSC_Speed_Rules::view(),
			'trial'     => (bool) $trial,
			'trial_ids' => $trial ? array_keys( $trial['was'] ) : array(),
			'others'    => SSC_Speed_Others::view(),
			'overlaps'  => SSC_Speed_Others::overlaps(),
			'cleared'   => SSC_Store::$cleared,
			'types'     => SSC_Speed_Where::type_options(),
			'reports'   => count( SSC_Speed_Reports::view() ),
		);
	}

	/** A rule changing mid-cleanup would show up in the before-and-after check as damage. */
	private static function assert_no_cleanup() {
		if ( SSC_Engine::active_run() ) {
			throw new RuntimeException( 'A cleanup job is running. Wait for it to finish, then change speed rules.' );
		}
	}

	private static function assert_no_trial() {
		if ( SSC_Speed_Rules::trial() ) {
			throw new RuntimeException( 'A speed test is still running. Keep or undo it first.' );
		}
	}

	private static function rule_ids( WP_REST_Request $r ) {
		$ids = $r->get_param( 'ids' );
		$ids = is_array( $ids ) ? array_values( array_unique( array_map( 'strval', $ids ) ) ) : array();
		if ( ! SSC_Speed_Rules::has( $ids ) ) {
			throw new InvalidArgumentException( 'Unknown rule.' );
		}
		return $ids;
	}

	private static function speed_profile( WP_REST_Request $r ) {
		return SSC_Speed_Profile::export();
	}

	private static function speed_profile_check( WP_REST_Request $r ) {
		return array( 'rows' => SSC_Speed_Profile::check( $r->get_param( 'profile' ) ) );
	}

	/** Imported rules stay off unless asked, because they haven't been tested on this site. */
	private static function speed_profile_import( WP_REST_Request $r ) {
		self::assert_no_cleanup();
		self::assert_no_trial();
		$rows = SSC_Speed_Profile::rows( $r->get_param( 'profile' ) );
		$keep = true === $r->get_param( 'keep_on' );
		foreach ( $rows as &$row ) {
			if ( is_array( $row ) && ! $keep ) {
				$row['enabled'] = false;
			}
		}
		unset( $row );
		$done = SSC_Speed_Rules::import( $rows, 'Imported %2$d rule(s) from a profile: %1$s' );
		return array( 'imported' => count( $done['ids'] ), 'rules' => SSC_Speed_Rules::view() );
	}

	private static function speed_preview( WP_REST_Request $r ) {
		$url    = SSC_Speed_Results::page_url( $r->get_param( 'url' ) );
		$ids    = self::rule_ids( $r );
		$device = in_array( $r->get_param( 'device' ), array( 'phone', 'desktop' ), true ) ? $r->get_param( 'device' ) : null;
		return array(
			'before' => SSC_Speed::preview_url( $url, array(), $ids, $device ),
			'after'  => SSC_Speed::preview_url( $url, $ids, array(), $device ),
			'live'   => SSC_Speed::preview_url( $url, array(), array(), $device ),
		);
	}

	private static function speed_where( WP_REST_Request $r ) {
		self::assert_no_cleanup();
		self::assert_no_trial();
		SSC_Speed_Rules::set_where( (string) $r->get_param( 'id' ), $r->get_param( 'where' ) );
		return self::speed( $r );
	}

	/**
	 * Up to 3 pages a rule may apply to, chosen page last, plus the device to test as. A rule only for
	 * logged-in users can't be tested, because tests load pages as a logged-out visitor.
	 */
	private static function speed_test_pages( WP_REST_Request $r ) {
		$ids   = self::rule_ids( $r );
		$rules = array_values( array_filter( SSC_Speed_Rules::all(), static function ( $x ) use ( $ids ) { return in_array( $x['id'], $ids, true ); } ) );
		$where = array_column( $rules, 'where' );
		foreach ( $where as $w ) {
			if ( 'logged_in' === ( $w['visitor'] ?? 'all' ) ) {
				return array( 'pages' => array(), 'device' => null, 'reason' => 'This rule is for logged-in users only, and tests load pages as a logged-out visitor, so it can\'t be tested here.' );
			}
		}
		$chosen = (string) $r->get_param( 'chosen' );
		$urls   = array_column( SSC_Speed_Results::pages(), 'url' );
		if ( $chosen ) {
			$urls = array_merge( array_diff( $urls, array( $chosen ) ), array( $chosen ) );
		}
		$fits = array_values(
			array_filter(
				$urls,
				static function ( $url ) use ( $rules ) {
					foreach ( $rules as $rule ) {
						if ( ! SSC_Speed_Where::may_match_url( $rule['where'] ?? null, $url ) ) {
							return false;
						}
					}
					return true;
				}
			)
		);
		$devices = array_unique( array_filter( array_map( static function ( $w ) { return 'all' !== ( $w['device'] ?? 'all' ) ? $w['device'] : null; }, $where ) ) );
		return array(
			'pages'  => array_slice( $fits, -3 ),
			'device' => 1 === count( $devices ) ? reset( $devices ) : null,
			'reason' => $fits ? '' : 'None of the pages on the list matches where this rule applies. Check a matching page above first, so it is on the list.',
		);
	}

	private static function speed_trial( WP_REST_Request $r ) {
		self::assert_no_cleanup();
		$url = SSC_Speed_Results::page_url( $r->get_param( 'url' ) );
		return array( 'problems' => SSC_Speed_Rules::start_trial( self::rule_ids( $r ), $url ) );
	}

	private static function speed_keep( WP_REST_Request $r ) {
		SSC_Speed_Rules::keep_trial();
		return array( 'ok' => true );
	}

	private static function speed_undo( WP_REST_Request $r ) {
		SSC_Speed_Rules::undo_trial();
		return array( 'ok' => true );
	}

	private static function speed_toggle( WP_REST_Request $r ) {
		self::assert_no_cleanup();
		self::assert_no_trial();
		SSC_Speed_Rules::set_enabled( (string) $r->get_param( 'id' ), (bool) $r->get_param( 'enabled' ) );
		return self::speed( $r );
	}

	private static function speed_delete( WP_REST_Request $r ) {
		self::assert_no_cleanup();
		self::assert_no_trial();
		SSC_Speed_Rules::delete( (string) $r->get_param( 'id' ) );
		return self::speed( $r );
	}

	private static function speed_import( WP_REST_Request $r ) {
		self::assert_no_cleanup();
		$rows = $r->get_param( 'rules' );
		if ( ! is_array( $rows ) ) {
			throw new InvalidArgumentException( 'No rules to import.' );
		}
		// A test adds rules this way, off, and removes them again if the test isn't kept. The library
		// can also add a rule switched off, to be tried later.
		// A rule the site already has is tested as it is, never replaced, so a test can't switch it off.
		$done = SSC_Speed_Rules::import( $rows, 'library' === $r->get_param( 'from' ) ? 'Added from the library, off: %1$s' : 'Added for testing, off: %1$s', false );
		return array( 'imported' => count( $done['ids'] ), 'ids' => $done['ids'], 'created' => $done['created'], 'rules' => SSC_Speed_Rules::view() );
	}

	private static function speed_library( WP_REST_Request $r ) {
		return SSC_Speed_Catalog::view();
	}

	/** Records a test that found problems, or updates how it ended. */
	private static function speed_report( WP_REST_Request $r ) {
		$in = (array) $r->get_json_params();
		return array( 'id' => SSC_Speed_Reports::record( $in ), 'count' => count( SSC_Speed_Reports::view() ) );
	}

	private static function speed_reports( WP_REST_Request $r ) {
		return array( 'reports' => SSC_Speed_Reports::view(), 'keep' => SSC_Speed_Reports::KEEP );
	}

	/** The report as it would be shared. Only the owner copies or downloads it; nothing is sent anywhere. */
	private static function speed_report_share( WP_REST_Request $r ) {
		return SSC_Speed_Reports::share( (string) $r->get_param( 'id' ), '1' === (string) $r->get_param( 'site' ) );
	}

	private static function speed_report_delete( WP_REST_Request $r ) {
		if ( 'all' === $r->get_param( 'id' ) ) {
			SSC_Speed_Reports::clear();
		} else {
			SSC_Speed_Reports::delete( (string) $r->get_param( 'id' ) );
		}
		return self::speed_reports( $r );
	}

	private static function speed_history( WP_REST_Request $r ) {
		return array( 'versions' => SSC_Speed_History::view(), 'keep' => SSC_Speed_History::KEEP );
	}

	private static function speed_history_restore( WP_REST_Request $r ) {
		self::assert_no_cleanup();
		self::assert_no_trial();
		SSC_Speed_Rules::restore( (int) $r->get_param( 'version' ) );
		return self::speed( $r );
	}

	private static function security( WP_REST_Request $r ) {
		return SSC_Security::view();
	}

	/** Saving clears page caches, so cached comment forms pick up the check's fields at once. */
	private static function security_save( WP_REST_Request $r ) {
		SSC_Security::save( array( 'forms' => (array) $r->get_param( 'forms' ), 'style' => (string) $r->get_param( 'style' ) ) );
		$view            = SSC_Security::view();
		$view['cleared'] = SSC_Store::flush_caches();
		return $view;
	}

	private static function security_clear_log( WP_REST_Request $r ) {
		SSC_Security::clear_log();
		return SSC_Security::view();
	}

	/** The person has seen what's new in this version, so the badge stops pointing it out. */
	private static function seen_version( WP_REST_Request $r ) {
		update_user_meta( get_current_user_id(), 'ssc_seen_version', SSC_VERSION );
		return array( 'ok' => true );
	}

	private static function with_fixes( $url, $page ) {
		return array(
			'url'   => $url,
			'page'  => $page,
			'fixes' => ! empty( $page['assets'] ) ? array_map( array( 'SSC_Speed_Reports', 'mark' ), SSC_Speed_Suggest::build( $page['assets'], $page['psi']['mobile']['lcp'] ?? ( $page['psi']['desktop']['lcp'] ?? null ) ) ) : array(),
		);
	}

	private static function speed_pages( WP_REST_Request $r ) {
		$home = home_url( '/' );
		return array(
			'pages'     => SSC_Speed_Results::pages(),
			'has_key'   => SSC_Speed_Psi::has_key(),
			'reachable' => SSC_Speed_Psi::reachable( $home ),
		);
	}

	private static function speed_result( WP_REST_Request $r ) {
		$url = SSC_Speed_Results::page_url( $r->get_param( 'url' ) );
		return self::with_fixes( $url, SSC_Speed_Results::get( $url ) );
	}

	private static function speed_scan( WP_REST_Request $r ) {
		$url = SSC_Speed_Results::page_url( $r->get_param( 'url' ) );
		return self::with_fixes( $url, SSC_Speed_Results::save_assets( $url, SSC_Speed_Assets::scan( $url ) ) );
	}

	private static function speed_psi( WP_REST_Request $r ) {
		$url      = SSC_Speed_Results::page_url( $r->get_param( 'url' ) );
		$strategy = 'desktop' === $r->get_param( 'strategy' ) ? 'desktop' : 'mobile';
		return self::with_fixes( $url, SSC_Speed_Results::save_psi( $url, $strategy, SSC_Speed_Psi::run( $url, $strategy ) ) );
	}

	private static function speed_key( WP_REST_Request $r ) {
		SSC_Speed_Psi::save_key( $r->get_param( 'key' ) );
		return array( 'has_key' => SSC_Speed_Psi::has_key() );
	}

	private static function speed_key_test( WP_REST_Request $r ) {
		SSC_Speed_Psi::test_key();
		return array( 'ok' => true );
	}
}
