<?php
/**
 * Recipes: plugin-specific knowledge a plain rule can't express, because what is safe to drop depends
 * on how the site uses that plugin.
 */

defined( 'ABSPATH' ) || exit;

final class SSC_Speed_Recipes {

	const SUREFORMS_CACHE = 'ssc_speed_sureforms_unused';

	/** Scripts and styles behind each SureForms Pro feature. */
	const SUREFORMS_ASSETS = array(
		'signature'         => array( array( 'srfm-pro-signature-pad-lib', 'sureforms-pro-signature-frontend' ), array( 'sureforms-pro-signature' ) ),
		'repeater'          => array( array( 'sureforms-pro-repeater-frontend' ), array( 'sureforms-pro-repeater' ) ),
		'user-registration' => array( array( 'sureforms-pro-user-registration-frontend', 'srfm-pro-zxcvbn' ), array( 'sureforms-pro-user-registration', 'sureforms-pro-password' ) ),
		'conditional-logic' => array( array( 'sureforms-pro-conditional-logic' ), array() ),
	);

	const LIST = array(
		'sureforms_unused'   => 'Drops SureForms Pro files for field types no published form uses. They come back if a form starts using them.',
		'wp_emoji'           => 'Removes the script WordPress adds to draw emoji on old browsers. Current browsers show emoji without it.',
		'jquery_migrate'     => 'Stops loading jQuery Migrate, which only helps code written for old versions of jQuery.',
		'dashicons_visitors' => 'Stops loading the Dashicons icon font for logged-out visitors, unless another stylesheet needs it. Logged-in users keep it for the admin bar.',
		'block_css'          => 'Drops the block editor\'s stylesheets on pages whose content has no blocks, such as pages built with a page builder.',
		'wp_embed'           => 'Removes the script WordPress adds so other WordPress sites\' posts can be embedded in yours.',
		'head_cleanup'       => 'Removes links in the page head that visitors never use: the editing-app address, the generator tag, the short link and the API and embed discovery links.',
	);

	/** Stylesheets the block editor adds to every page. */
	const BLOCK_STYLES = array( 'wp-block-library', 'wp-block-library-theme', 'global-styles', 'classic-theme-styles', 'core-block-supports' );

	public static function exists( $name ) {
		return isset( self::LIST[ $name ] );
	}

	public static function what( $name ) {
		return self::LIST[ $name ] ?? '';
	}

	/** False when the plugin a recipe is for isn't active. WordPress's own recipes always apply. */
	public static function available( $name ) {
		return self::exists( $name ) && ( 'sureforms_unused' !== $name || defined( 'SRFM_PRO_VER' ) );
	}

	/** Runs on every request type. Forms are saved from the admin and REST, where no rule runs. */
	public static function watch() {
		add_action( 'save_post_sureforms_form', array( __CLASS__, 'forget_sureforms' ) );
	}

	public static function forget_sureforms() {
		delete_transient( self::SUREFORMS_CACHE );
	}

	/** Hooks an enabled recipe into the front end. */
	public static function start( $name ) {
		if ( 'sureforms_unused' === $name ) {
			// Forms render inside page content, the footer and popups, so check again before each print.
			add_action( 'wp_print_styles', array( __CLASS__, 'drop_sureforms' ), 1 );
			add_action( 'wp_print_scripts', array( __CLASS__, 'drop_sureforms' ), 1 );
			add_action( 'wp_print_footer_scripts', array( __CLASS__, 'drop_sureforms' ), 1 );
		} elseif ( 'wp_emoji' === $name ) {
			add_action( 'wp', array( __CLASS__, 'drop_emoji' ) );
		} elseif ( 'jquery_migrate' === $name ) {
			add_action( 'wp', array( __CLASS__, 'drop_migrate' ) );
		} elseif ( 'dashicons_visitors' === $name ) {
			add_action( 'wp_print_styles', array( __CLASS__, 'drop_dashicons' ), 1 );
			add_action( 'wp_print_footer_scripts', array( __CLASS__, 'drop_dashicons' ), 1 );
		} elseif ( 'block_css' === $name ) {
			add_action( 'wp_enqueue_scripts', array( __CLASS__, 'drop_block_css' ), PHP_INT_MAX );
			add_action( 'wp_print_styles', array( __CLASS__, 'drop_block_css' ), 1 );
			add_action( 'wp_print_footer_scripts', array( __CLASS__, 'drop_block_css' ), 1 );
		} elseif ( 'wp_embed' === $name ) {
			add_action( 'wp_print_footer_scripts', array( __CLASS__, 'drop_embed' ), 1 );
		} elseif ( 'head_cleanup' === $name ) {
			add_action( 'wp', array( __CLASS__, 'tidy_head' ) );
		}
	}

	/* These wait for 'wp' because the page builder check isn't reliable until the theme has loaded. */

	public static function drop_emoji() {
		if ( SSC_Speed::skip() || ! SSC_Speed::recipe_here( 'wp_emoji' ) ) {
			return;
		}
		remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
		remove_action( 'wp_enqueue_scripts', 'wp_enqueue_emoji_styles' );
		remove_action( 'wp_print_styles', 'print_emoji_styles' );
	}

	public static function drop_migrate() {
		if ( SSC_Speed::skip() || ! SSC_Speed::recipe_here( 'jquery_migrate' ) ) {
			return;
		}
		$jquery = wp_scripts()->registered['jquery'] ?? null;
		if ( $jquery ) {
			$jquery->deps = array_values( array_diff( $jquery->deps, array( 'jquery-migrate' ) ) );
		}
	}

	public static function drop_dashicons() {
		if ( ! is_user_logged_in() && ! SSC_Speed::skip() && SSC_Speed::recipe_here( 'dashicons_visitors' ) ) {
			wp_dequeue_style( 'dashicons' );
		}
	}

	/** Only on a single post or page whose own content has no blocks. Lists and archives keep them. */
	public static function drop_block_css() {
		if ( SSC_Speed::skip() || ! SSC_Speed::recipe_here( 'block_css' ) || ! is_singular() ) {
			return;
		}
		$post = get_queried_object();
		if ( $post instanceof WP_Post && ! has_blocks( $post ) ) {
			array_map( 'wp_dequeue_style', self::BLOCK_STYLES );
		}
	}

	public static function drop_embed() {
		if ( ! SSC_Speed::skip() && SSC_Speed::recipe_here( 'wp_embed' ) ) {
			wp_dequeue_script( 'wp-embed' );
		}
	}

	public static function tidy_head() {
		if ( SSC_Speed::skip() || ! SSC_Speed::recipe_here( 'head_cleanup' ) ) {
			return;
		}
		remove_action( 'wp_head', 'rsd_link' );
		remove_action( 'wp_head', 'wlwmanifest_link' );
		remove_action( 'wp_head', 'wp_generator' );
		remove_action( 'wp_head', 'wp_shortlink_wp_head', 10 );
		remove_action( 'wp_head', 'rest_output_link_wp_head', 10 );
		remove_action( 'wp_head', 'wp_oembed_add_discovery_links' );
	}

	public static function drop_sureforms() {
		if ( ! defined( 'SRFM_PRO_VER' ) || SSC_Speed::skip() || ! SSC_Speed::recipe_here( 'sureforms_unused' ) ) {
			return;
		}
		foreach ( self::sureforms_unused() as $feature ) {
			list( $scripts, $styles ) = self::SUREFORMS_ASSETS[ $feature ];
			array_map( 'wp_dequeue_script', $scripts );
			array_map( 'wp_dequeue_style', $styles );
		}
	}

	/**
	 * SureForms Pro features no published form uses. SureForms loads every Pro field's scripts for any
	 * form placed with a page builder. Saving a form clears the cache, so adding such a field to a form
	 * brings its assets back.
	 */
	private static function sureforms_unused() {
		$cached = get_transient( self::SUREFORMS_CACHE );
		if ( is_array( $cached ) ) {
			return $cached;
		}
		global $wpdb;
		$forms   = $wpdb->get_col( "SELECT ID FROM {$wpdb->posts} WHERE post_type = 'sureforms_form' AND post_status = 'publish'" );
		$content = implode(
			"\n",
			array_map(
				static function ( $id ) {
					return get_post_field( 'post_content', $id );
				},
				$forms
			)
		);
		$logic   = array_filter(
			$forms,
			static function ( $id ) {
				return ! empty( array_filter( (array) get_post_meta( $id, '_srfm_conditional_logic', true ) ) );
			}
		);

		$unused = array();
		foreach ( array(
			'signature'         => '#wp:srfm/signature\b#',
			'repeater'          => '#wp:srfm/repeater\b#',
			'user-registration' => '#wp:srfm/(password|login|register|lost-password|reset-password|link)\b#',
		) as $feature => $pattern ) {
			if ( ! preg_match( $pattern, $content ) ) {
				$unused[] = $feature;
			}
		}
		if ( ! $logic ) {
			$unused[] = 'conditional-logic';
		}
		set_transient( self::SUREFORMS_CACHE, $unused, DAY_IN_SECONDS );
		return $unused;
	}
}
