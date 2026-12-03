<?php
/**
 * Test reports: what went wrong when a speed rule was tested, kept so it isn't lost when the page
 * closes, so the plugin can say a rule failed here before, and so the owner can share it with the
 * plugin's author. Kept on this site only; sharing is a copy or download the owner makes.
 */

defined( 'ABSPATH' ) || exit;

final class SSC_Speed_Reports {

	const OPTION   = 'ssc_speed_reports';
	const KEEP     = 50;
	const OUTCOMES = array(
		'problems_found'      => 'Problems found',
		'left_off'            => 'Left off',
		'turned_on_anyway'    => 'Turned on anyway',
		'undone_automatically' => 'Undone automatically',
		'stopped'             => 'Test stopped',
	);
	/** Outcomes that say the rule hurt this site, so it shouldn't be offered again as if nothing happened. */
	const FAILED = array( 'problems_found', 'left_off', 'undone_automatically' );

	private static function all() {
		$r = get_option( self::OPTION );
		return is_array( $r ) ? $r : array();
	}

	private static function save( array $reports ) {
		update_option( self::OPTION, array_slice( array_values( $reports ), 0, self::KEEP ), false );
	}

	/**
	 * Records a test, or updates one it recorded before, such as when the owner chooses "Leave it off".
	 * Everything comes from the admin screen, so every field is checked and capped here.
	 *
	 * @return string The report's ID.
	 */
	public static function record( array $in ) {
		$reports = self::all();
		$id      = preg_match( '~^[a-f0-9]{12}$~', (string) ( $in['id'] ?? '' ) ) ? $in['id'] : '';
		$outcome = isset( self::OUTCOMES[ $in['outcome'] ?? '' ] ) ? $in['outcome'] : 'problems_found';
		foreach ( $reports as &$r ) {
			if ( '' !== $id && $id === $r['id'] ) {
				if ( isset( self::OUTCOMES[ $in['outcome'] ?? '' ] ) ) {
					$r['outcome'] = $in['outcome'];
				}
				if ( isset( $in['culprits'] ) ) {
					$r['culprits'] = self::culprits( $in['culprits'] );
				}
				unset( $r );
				self::save( $reports );
				return $id;
			}
		}
		unset( $r );
		$ids   = array_values( array_filter( array_map( 'strval', (array) ( $in['ids'] ?? array() ) ), static function ( $x ) { return (bool) preg_match( '~^r[a-f0-9]{10}$~', $x ); } ) );
		$rules = array_values(
			array_map(
				static function ( $r ) {
					unset( $r['enabled'] );
					return $r;
				},
				array_filter( SSC_Speed_Rules::all(), static function ( $r ) use ( $ids ) { return in_array( $r['id'], $ids, true ); } )
			)
		);
		if ( ! $rules && isset( $in['rules'] ) ) {
			// A test of a rule that is already gone, such as a part of one being tried alone.
			foreach ( array_slice( (array) $in['rules'], 0, 5 ) as $row ) {
				try {
					$rule = SSC_Speed_Rules::clean( is_array( $row ) ? $row : array() );
					unset( $rule['enabled'] );
					$rules[] = $rule;
				} catch ( InvalidArgumentException $e ) {
					continue;
				}
			}
		}
		$id = substr( md5( uniqid( '', true ) . wp_rand() ), 0, 12 );
		array_unshift(
			$reports,
			array(
				'id'       => $id,
				'at'       => time(),
				'by'       => wp_get_current_user()->display_name,
				'outcome'  => $outcome,
				'label'    => sanitize_text_field( substr( (string) ( $in['label'] ?? '' ), 0, 200 ) ),
				'rules'    => $rules,
				'device'   => in_array( $in['device'] ?? '', array( 'phone', 'desktop' ), true ) ? $in['device'] : '',
				'problems' => self::lines( $in['problems'] ?? array(), 30 ),
				'notes'    => self::lines( $in['notes'] ?? array(), 10 ),
				'pages'    => self::pages( $in['pages'] ?? array() ),
				'culprits' => self::culprits( $in['culprits'] ?? array() ),
				'site'     => self::environment(),
			)
		);
		self::save( $reports );
		return $id;
	}

	private static function lines( $list, $max ) {
		return array_slice( array_values( array_filter( array_map( static function ( $l ) { return sanitize_text_field( substr( (string) $l, 0, 400 ) ); }, (array) $list ) ) ), 0, $max );
	}

	/** Each page: its address and the numbers measured without and with the rule. */
	private static function pages( $list ) {
		$keys = array( 'lcp', 'cls', 'blocking', 'requests', 'bytes', 'forms', 'text', 'height', 'broken' );
		$out  = array();
		foreach ( array_slice( (array) $list, 0, 5 ) as $p ) {
			if ( ! is_array( $p ) ) {
				continue;
			}
			$page = array( 'path' => '/' . ltrim( (string) wp_parse_url( esc_url_raw( (string) ( $p['path'] ?? '/' ) ), PHP_URL_PATH ), '/' ) );
			foreach ( array( 'before', 'after' ) as $side ) {
				$m             = is_array( $p[ $side ] ?? null ) ? $p[ $side ] : array();
				$page[ $side ] = array();
				foreach ( $keys as $k ) {
					if ( isset( $m[ $k ] ) && is_numeric( $m[ $k ] ) ) {
						$page[ $side ][ $k ] = 0 + $m[ $k ];
					}
				}
				$page[ $side ]['errors'] = isset( $m['errors'] ) ? count( (array) $m['errors'] ) : null;
			}
			$out[] = $page;
		}
		return $out;
	}

	/** What trying each part of a rule alone found: a target, and the problems it caused. */
	private static function culprits( $list ) {
		$out = array();
		foreach ( array_slice( (array) $list, 0, 20 ) as $c ) {
			if ( is_array( $c ) ) {
				$out[] = array( 'target' => sanitize_text_field( substr( (string) ( $c['target'] ?? '' ), 0, 200 ) ), 'problems' => self::lines( $c['problems'] ?? array(), 5 ), 'unmeasured' => ! empty( $c['unmeasured'] ) );
			}
		}
		return $out;
	}

	/** What the site runs: what an author needs to reproduce a problem. */
	private static function environment() {
		if ( ! function_exists( 'get_plugins' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}
		$all     = get_plugins();
		$plugins = array();
		foreach ( (array) get_option( 'active_plugins', array() ) as $file ) {
			$slug      = dirname( $file );
			$plugins[] = ( '.' === $slug ? basename( $file, '.php' ) : $slug ) . ( isset( $all[ $file ]['Version'] ) ? '@' . $all[ $file ]['Version'] : '' );
		}
		$theme = wp_get_theme();
		return array(
			'plugin'        => SSC_VERSION,
			'wordpress'     => get_bloginfo( 'version' ),
			'php'           => PHP_VERSION,
			'server'        => (string) preg_replace( '~/.*$~', '', (string) ( $_SERVER['SERVER_SOFTWARE'] ?? '' ) ),
			'theme'         => $theme->get( 'Name' ) . '@' . $theme->get( 'Version' ) . ( $theme->parent() ? ' (child of ' . $theme->parent()->get( 'Name' ) . '@' . $theme->parent()->get( 'Version' ) . ')' : '' ),
			'plugins'       => $plugins,
			'speed_plugins' => array_column( SSC_Speed_Others::active(), 'name' ),
			'page_cache'    => SSC_Speed_Others::cache_plugin(),
			'address'       => home_url( '/' ),
		);
	}

	/** Newest first, for this site's own screen. */
	public static function view() {
		return array_map(
			static function ( $r ) {
				$r['outcome_text'] = self::OUTCOMES[ $r['outcome'] ] ?? $r['outcome'];
				return $r;
			},
			self::all()
		);
	}

	public static function delete( $id ) {
		self::save( array_filter( self::all(), static function ( $r ) use ( $id ) { return $id !== $r['id']; } ) );
	}

	public static function clear() {
		delete_option( self::OPTION );
	}

	/** The latest report saying a rule hurt this site, or null. */
	public static function last_failure( $rule_id ) {
		foreach ( self::all() as $r ) {
			if ( in_array( $r['outcome'], self::FAILED, true ) && in_array( $rule_id, array_column( $r['rules'], 'id' ), true ) ) {
				return array( 'at' => $r['at'], 'outcome' => $r['outcome'], 'problem' => $r['problems'][0] ?? '', 'report' => $r['id'] );
			}
		}
		return null;
	}

	/**
	 * Notes on a suggested fix that it failed here before. Such a fix is no longer low risk on this site,
	 * so it is never turned on by itself after a test again.
	 */
	public static function mark( array $fix ) {
		if ( empty( $fix['rule'] ) ) {
			return $fix;
		}
		try {
			$failed = self::last_failure( SSC_Speed_Rules::clean( $fix['rule'] )['id'] );
		} catch ( InvalidArgumentException $e ) {
			$failed = null;
		}
		if ( $failed ) {
			$fix['failed'] = $failed;
			$fix['level']  = 'test';
		}
		return $fix;
	}

	/**
	 * A report as the owner shares it. Unless they choose to include it, this site's address, page
	 * addresses and who ran the test are left out: pages become "page 1", "page 2" and the site "{site}".
	 */
	public static function share( $id, $with_site ) {
		$r = null;
		foreach ( self::all() as $x ) {
			if ( $id === $x['id'] ) {
				$r = $x;
			}
		}
		if ( ! $r ) {
			throw new InvalidArgumentException( 'Unknown report.' );
		}
		$names = array();
		foreach ( $r['pages'] as $i => $p ) {
			$names[ $p['path'] ] = '/' === $p['path'] ? 'home page' : 'page ' . ( $i + 1 );
		}
		$hide = static function ( $text ) use ( $names, $with_site ) {
			if ( $with_site ) {
				return $text;
			}
			$host = (string) wp_parse_url( home_url(), PHP_URL_HOST );
			$port = wp_parse_url( home_url(), PHP_URL_PORT );
			$text = (string) preg_replace( '~(?:https?:)?(?://)?' . preg_quote( $host, '~' ) . '(?::\d+)?~i', '{site}', (string) $text ); // The port too: it can identify a site.
			uksort( $names, static function ( $a, $b ) { return strlen( $b ) - strlen( $a ); } );
			foreach ( $names as $path => $name ) {
				if ( 0 === strpos( $text, $path . ':' ) ) {
					$text = $name . substr( $text, strlen( $path ) );
				}
			}
			// A page the report has no numbers for, such as when a test stopped early.
			$text = (string) preg_replace( array( '~^/:~', '~^/[^\s:]+:~' ), array( 'home page:', 'a page:' ), $text );
			return (string) preg_replace( '~(\{site\}[^\s?#"\']*)\?[^\s#"\']*~', '$1', $text ); // No query strings: they can carry IDs.
		};
		$site = $r['site'];
		if ( ! $with_site ) {
			unset( $site['address'] );
		}
		return array(
			'format'   => 'safe-site-cleaner-test-report/1',
			'made'     => gmdate( 'c', $r['at'] ),
			'outcome'  => $r['outcome'],
			'rule'     => array_map(
				static function ( $rule ) use ( $with_site ) {
					unset( $rule['id'] );
					if ( ! $with_site ) {
						unset( $rule['except_pages'] );
					}
					return $rule;
				},
				$r['rules']
			),
			'device'   => $r['device'],
			'problems' => array_map( $hide, $r['problems'] ),
			'notes'    => array_map( $hide, $r['notes'] ),
			'pages'    => array_map(
				static function ( $p ) use ( $names, $with_site ) {
					$p['page'] = $with_site ? $p['path'] : $names[ $p['path'] ];
					unset( $p['path'] );
					return $p;
				},
				$r['pages']
			),
			'culprits' => array_map(
				static function ( $c ) use ( $hide ) {
					$c['problems'] = array_map( $hide, $c['problems'] );
					return $c;
				},
				$r['culprits']
			),
			'site'     => $site,
		);
	}
}
