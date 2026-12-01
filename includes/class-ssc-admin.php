<?php
/** The Tools > Safe Site Cleaner & Performance screen. */

defined( 'ABSPATH' ) || exit;

final class SSC_Admin {

	/** Line icons on a 24px grid. Fixed markup, never built from data. */
	const ICONS = array(
		'clean'    => '<path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8z"/><path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z"/>',
		'speed'    => '<path d="M12 14l4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/>',
		'settings' => '<path d="M4 6h9"/><path d="M17 6h3"/><circle cx="15" cy="6" r="2"/><path d="M4 12h3"/><path d="M11 12h9"/><circle cx="9" cy="12" r="2"/><path d="M4 18h11"/><path d="M19 18h1"/><circle cx="17" cy="18" r="2"/>',
		'lock'     => '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
		'pulse'    => '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
		'security' => '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
	);

	public static function icon( $name ) {
		return '<svg class="ssc-ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' . self::ICONS[ $name ] . '</svg>';
	}

	public static function menu() {
		$hook = add_management_page(
			__( 'Safe Site Cleaner & Performance', 'safe-site-cleaner' ),
			__( 'Safe Site Cleaner & Performance', 'safe-site-cleaner' ),
			'manage_options',
			SSC_SLUG,
			array( __CLASS__, 'render' )
		);
		add_action(
			'admin_enqueue_scripts',
			static function ( $current ) use ( $hook ) {
				if ( $current !== $hook ) {
					return;
				}
				wp_enqueue_style( SSC_SLUG, plugins_url( 'assets/admin.css', SSC_FILE ), array(), SSC_VERSION );
				wp_enqueue_script( SSC_SLUG, plugins_url( 'assets/admin.js', SSC_FILE ), array(), SSC_VERSION, true );
				wp_localize_script(
					SSC_SLUG,
					'SSC',
					array(
						'root'  => esc_url_raw( rest_url( SSC_Rest::NS . '/' ) ),
						'nonce' => wp_create_nonce( 'wp_rest' ),
						'tab'   => self::tab(),
						'page'  => admin_url( 'tools.php?page=' . SSC_SLUG ),
					)
				);
				if ( 'speed' === self::tab() ) {
					wp_enqueue_script( SSC_SLUG . '-speed-try', plugins_url( 'assets/speed-try.js', SSC_FILE ), array( SSC_SLUG ), SSC_VERSION, true );
					wp_enqueue_script( SSC_SLUG . '-speed-check', plugins_url( 'assets/speed-check.js', SSC_FILE ), array( SSC_SLUG . '-speed-try' ), SSC_VERSION, true );
					wp_enqueue_script( SSC_SLUG . '-speed', plugins_url( 'assets/speed.js', SSC_FILE ), array( SSC_SLUG . '-speed-check' ), SSC_VERSION, true );
				}
				if ( 'security' === self::tab() ) {
					wp_enqueue_script( SSC_SLUG . '-security', plugins_url( 'assets/security.js', SSC_FILE ), array( SSC_SLUG ), SSC_VERSION, true );
				}
				if ( 'settings' === self::tab() ) {
					wp_enqueue_script( SSC_SLUG . '-settings', plugins_url( 'assets/settings.js', SSC_FILE ), array( SSC_SLUG ), SSC_VERSION, true );
				}
			}
		);
	}

	private static function tab() {
		$tab = isset( $_GET['tab'] ) ? sanitize_key( $_GET['tab'] ) : ''; // phpcs:ignore WordPress.Security.NonceVerification
		return in_array( $tab, array( 'speed', 'security', 'settings' ), true ) ? $tab : 'clean';
	}

	/**
	 * Releases from readme.txt's changelog, newest first, as version => changes. The readme is the one
	 * place release notes are written, so the screen and the plugin directory always agree.
	 */
	public static function changelog() {
		$text = (string) file_get_contents( SSC_DIR . 'readme.txt' ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		$at   = strpos( $text, '== Changelog ==' );
		if ( false === $at ) {
			return array();
		}
		$out     = array();
		$version = null;
		foreach ( preg_split( '/\R/', substr( $text, $at + 15 ) ) as $line ) {
			$line = trim( $line );
			if ( 0 === strpos( $line, '== ' ) ) {
				break;
			}
			if ( preg_match( '/^=\s*([0-9][0-9.]*)\s*=$/', $line, $m ) ) {
				$version         = $m[1];
				$out[ $version ] = array();
			} elseif ( $version && preg_match( '/^\*\s+(.+)$/', $line, $m ) ) {
				$out[ $version ][] = $m[1];
			} elseif ( $version && '' !== $line && $out[ $version ] ) {
				$out[ $version ][ count( $out[ $version ] ) - 1 ] .= ' ' . $line; // A wrapped line.
			}
		}
		return $out;
	}

	/** The version badge. It opens to show what changed, and marks a version the person hasn't looked at yet. */
	private static function whats_new() {
		$log    = self::changelog();
		$unseen = SSC_VERSION !== get_user_meta( get_current_user_id(), 'ssc_seen_version', true ) && isset( $log[ SSC_VERSION ] );
		$list   = static function ( array $items ) {
			return '<ul>' . implode( '', array_map( static function ( $item ) { return '<li>' . esc_html( $item ) . '</li>'; }, $items ) ) . '</ul>';
		};
		$html  = '<details class="ssc-whatsnew" id="ssc-whatsnew"' . ( $unseen ? ' data-unseen' : '' ) . '><summary>';
		$html .= ( $unseen ? '<span class="ssc-dot" title="' . esc_attr__( 'New in this version', 'safe-site-cleaner' ) . '"></span>' : '' );
		/* translators: %s: plugin version */
		$html .= esc_html( sprintf( __( 'v%s · What\'s new', 'safe-site-cleaner' ), SSC_VERSION ) ) . '</summary><div class="ssc-whatsnew-panel">';
		$first = true;
		foreach ( $log as $version => $items ) {
			if ( $first ) {
				/* translators: %s: plugin version */
				$html .= '<h3>' . esc_html( sprintf( __( 'What\'s new in %s', 'safe-site-cleaner' ), $version ) ) . '</h3>' . $list( $items );
				$html .= count( $log ) > 1 ? '<details class="ssc-earlier"><summary>' . esc_html__( 'Earlier versions', 'safe-site-cleaner' ) . '</summary>' : '';
				$first = false;
				continue;
			}
			$html .= '<h4>' . esc_html( $version ) . '</h4>' . $list( $items );
		}
		$html .= count( $log ) > 1 ? '</details>' : '';
		$html .= $log ? '' : '<p>' . esc_html__( 'No release notes found.', 'safe-site-cleaner' ) . '</p>';
		return $html . '</div></details>';
	}

	public static function render() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$url  = admin_url( 'tools.php?page=' . SSC_SLUG );
		$on      = count( SSC_Speed_Rules::enabled() );
		$guarded = ! SSC_Security::killed() && SSC_Security::settings()['forms'];
		$tabs    = array(
			'clean'    => array( $url, __( 'Clean', 'safe-site-cleaner' ) ),
			'speed'    => array( $url . '&tab=speed', __( 'Speed', 'safe-site-cleaner' ) ),
			'security' => array( $url . '&tab=security', __( 'Security', 'safe-site-cleaner' ) ),
			'settings' => array( $url . '&tab=settings', __( 'Settings', 'safe-site-cleaner' ) ),
		);
		echo '<div class="wrap ssc">';
		echo '<div class="ssc-head"><div><h1>' . esc_html__( 'Safe Site Cleaner & Performance', 'safe-site-cleaner' ) . '</h1>';
		echo '<p class="ssc-sub">' . esc_html__( 'Finds what your site no longer uses and makes its pages faster. Every change is checked on real pages and can be undone.', 'safe-site-cleaner' ) . '</p></div>';
		echo self::whats_new() . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput -- escaped as it is built.
		echo '<div class="ssc-shell"><nav class="ssc-tabs" aria-label="' . esc_attr__( 'Sections', 'safe-site-cleaner' ) . '">';
		foreach ( $tabs as $key => $tab ) {
			$active = $key === self::tab();
			printf(
				'<a class="ssc-tab%s" href="%s"%s>%s<span>%s</span>%s</a>',
				$active ? ' is-active' : '',
				esc_url( $tab[0] ),
				$active ? ' aria-current="page"' : '',
				self::icon( $key ), // phpcs:ignore WordPress.Security.EscapeOutput -- fixed markup.
				esc_html( $tab[1] ),
				'speed' === $key ? '<span class="ssc-count" id="ssc-count-speed"' . ( $on ? '' : ' hidden' ) . ' title="' . esc_attr__( 'Speed rules on', 'safe-site-cleaner' ) . '">' . (int) $on . '</span>'
					: ( 'security' === $key ? '<span class="ssc-count is-ok" id="ssc-count-security"' . ( $guarded ? '' : ' hidden' ) . ' title="' . esc_attr__( 'Spam protection on', 'safe-site-cleaner' ) . '">' . esc_html__( 'On', 'safe-site-cleaner' ) . '</span>' : '' )
			);
		}
		// What visitors get from this plugin right now. The Speed tab keeps it current as rules change.
		printf(
			'<span class="ssc-status%s" id="ssc-status">%s<span>%s</span></span>',
			$on ? ' is-on' : '',
			self::icon( $on ? 'pulse' : 'lock' ), // phpcs:ignore WordPress.Security.EscapeOutput -- fixed markup.
			/* translators: %d: number of speed rules switched on */
			esc_html( $on ? sprintf( _n( '%d speed rule on for visitors', '%d speed rules on for visitors', $on, 'safe-site-cleaner' ), $on ) : __( 'Visitors see no changes', 'safe-site-cleaner' ) )
		);
		echo '</nav><div id="ssc-app" class="ssc-body"><p class="ssc-loading">' . esc_html__( 'Loading…', 'safe-site-cleaner' ) . '</p></div></div></div>';
	}
}
