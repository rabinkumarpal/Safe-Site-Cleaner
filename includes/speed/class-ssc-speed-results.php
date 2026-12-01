<?php
/** Which pages can be checked, and the latest result for each. */

defined( 'ABSPATH' ) || exit;

final class SSC_Speed_Results {

	const OPTION    = 'ssc_speed_results';
	const MAX_PAGES = 20;

	/** Turns a full address or a /path into a page on this site, or refuses. */
	public static function page_url( $input ) {
		$input = trim( (string) $input );
		if ( 0 === strpos( $input, '/' ) && 0 !== strpos( $input, '//' ) ) {
			$input = home_url( $input );
		}
		$parts = wp_parse_url( $input );
		$home  = wp_parse_url( home_url() );
		if ( empty( $parts['host'] ) || ! in_array( $parts['scheme'] ?? '', array( 'http', 'https' ), true )
			|| strtolower( $parts['host'] ) !== strtolower( $home['host'] ) || ( $parts['port'] ?? null ) !== ( $home['port'] ?? null ) ) {
			throw new InvalidArgumentException( 'Enter a page on this site.' );
		}
		return esc_url_raw( strtok( $input, '#' ) );
	}

	/**
	 * Page builders' own templates. They are public so the builder can preview them, but visitors never
	 * open one, so checking or testing on one says nothing about the site.
	 */
	const NOT_PAGES = array( 'attachment', 'bricks_template', 'elementor_library', 'ct_template', 'fl-builder-template', 'et_pb_layout', 'oxy_user_library', 'wp_block' );

	/** A sample to choose from: the home page, plus the newest item of each kind of content. */
	public static function pages() {
		$pages = array( array( 'url' => home_url( '/' ), 'label' => 'Home page' ) );
		$types = get_post_types( array( 'public' => true ), 'objects' );
		/** Filters the post types that are never offered as pages to check or test on. */
		foreach ( (array) apply_filters( 'ssc_speed_not_pages', self::NOT_PAGES ) as $skip ) {
			unset( $types[ $skip ] );
		}
		foreach ( $types as $type ) {
			// A few, because the newest page can be the static front page, which is already first on the list.
			$ids = get_posts( array( 'post_type' => $type->name, 'post_status' => 'publish', 'numberposts' => 3, 'fields' => 'ids', 'orderby' => 'modified' ) );
			foreach ( $ids as $id ) {
				$url = get_permalink( $id );
				if ( $url && ! in_array( $url, array_column( $pages, 'url' ), true ) ) {
					$pages[] = array( 'url' => $url, 'label' => $type->labels->singular_name . ': ' . wp_strip_all_tags( get_the_title( $id ) ) );
					break;
				}
			}
		}
		foreach ( self::all() as $url => $saved ) {
			if ( ! in_array( $url, array_column( $pages, 'url' ), true ) ) {
				$pages[] = array( 'url' => $url, 'label' => $url );
			}
		}
		return array_slice( $pages, 0, 40 );
	}

	public static function all() {
		$all = get_option( self::OPTION, array() );
		return is_array( $all ) ? $all : array();
	}

	public static function get( $url ) {
		$all = self::all();
		return $all[ $url ] ?? null;
	}

	public static function save_assets( $url, array $assets ) {
		return self::change(
			$url,
			static function ( array $page ) use ( $assets ) {
				$page['assets'] = $assets;
				return $page;
			}
		);
	}

	public static function save_psi( $url, $strategy, array $psi ) {
		return self::change(
			$url,
			static function ( array $page ) use ( $strategy, $psi ) {
				$page['psi'][ $strategy ] = $psi;
				return $page;
			}
		);
	}

	private static function change( $url, callable $fn ) {
		$all         = self::all();
		$page        = $fn( $all[ $url ] ?? array() );
		$page['at']  = time();
		$all[ $url ] = $page;
		if ( count( $all ) > self::MAX_PAGES ) {
			uasort(
				$all,
				static function ( $a, $b ) {
					return $b['at'] <=> $a['at'];
				}
			);
			$all = array_slice( $all, 0, self::MAX_PAGES, true );
		}
		// Kept out of autoload: a result can be large, and visitors never need one.
		update_option( self::OPTION, $all, false );
		return $page;
	}
}
