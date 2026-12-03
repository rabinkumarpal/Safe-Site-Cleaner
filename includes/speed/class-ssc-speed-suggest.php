<?php
/**
 * Turns a page scan into fixes to try. Only well-known cases become rules. Everything else stays
 * advice, because guessing which CSS or JavaScript a site can spare is how sites get broken.
 */

defined( 'ABSPATH' ) || exit;

final class SSC_Speed_Suggest {

	const ICON_CSS = '~font-?awesome|ionicons|themify-icons|bootstrap-icons|material-?icons|fonts\.googleapis\.com~i';

	const WAIT_JS = '~google\.com/recaptcha|gstatic\.com/recaptcha|hcaptcha\.com|embed\.tawk\.to|client\.crisp\.chat|widget\.intercom\.io|static\.zdassets\.com~i';

	/**
	 * @param array $scan A result from SSC_Speed_Assets::scan().
	 * @return array Fixes and advice.
	 */
	public static function build( array $scan, $lcp = null ) {
		$covered = self::covered();
		$rows    = $scan['assets'] ?? array();
		$hints   = $scan['hints'] ?? array();
		$out     = array();
		$others  = SSC_Speed_Others::active( $rows );
		$taken   = array();
		// A fix another plugin already does is left out and named instead, so two plugins don't fight.
		$offer = static function ( array $fix ) use ( &$out, &$taken, $others ) {
			$job   = SSC_Speed_Others::job_for( $fix['rule'] );
			$other = $job ? SSC_Speed_Others::doing( $job, $others ) : '';
			if ( $other && 'lazy_images' !== $job ) {
				$taken[ $other ][] = SSC_Speed_Others::JOBS[ $job ];
				return;
			}
			$out[] = $fix;
		};

		if ( ! empty( $hints['priority_lazy'] ) && ! $covered['eager_first_image'] ) {
			$offer( self::fix( 'Stop lazy-loading the main image', 'The image this page marks as most important waits for a script before it loads, which delays what visitors see first.', array( 'type' => 'eager_first_image', 'label' => 'Do not lazy-load the main image' ) ) );
		}
		$pro = array_filter(
			$rows,
			static function ( $r ) {
				return (bool) preg_match( '~^(sureforms-pro|srfm-pro)~', $r['handle'] );
			}
		);
		if ( $pro && defined( 'SRFM_PRO_VER' ) && ! in_array( 'sureforms_unused', $covered['recipes'], true ) ) {
			$offer( self::recipe( 'Drop unused SureForms Pro files', 'sureforms_unused' ) );
		}
		if ( ! empty( $hints['emoji'] ) && ! in_array( 'wp_emoji', $covered['recipes'], true ) ) {
			$offer( self::recipe( 'Remove the emoji script', 'wp_emoji' ) );
		}
		$handles = array_column( $rows, 'handle' );
		if ( in_array( 'jquery-migrate', $handles, true ) && ! in_array( 'jquery_migrate', $covered['recipes'], true ) ) {
			$offer( self::recipe( 'Stop loading jQuery Migrate', 'jquery_migrate' ) );
		}
		if ( in_array( 'dashicons', $handles, true ) && ! in_array( 'dashicons_visitors', $covered['recipes'], true ) ) {
			$offer( self::recipe( 'Stop loading Dashicons for visitors', 'dashicons_visitors' ) );
		}

		$icons = self::handles( $rows, 'css', self::ICON_CSS, array( 'blocking' ), $covered['handles'] );
		if ( $icons ) {
			$offer( self::fix( 'Load icon and web fonts without holding up the page', 'These stylesheets block the first paint. Text can show before they arrive, though it may flash or shift, so compare before applying.', array( 'type' => 'defer_style', 'label' => 'Defer icon and web font CSS', 'handles' => $icons ) ) );
		}
		// Stylesheets from other sites that block the first paint, such as review or booking widgets.
		$third = array();
		foreach ( $rows as $r ) {
			if ( 'css' === $r['kind'] && $r['third_party'] && 'blocking' === $r['state'] && $r['handle'] && ! in_array( $r['handle'], $covered['handles'], true ) && ! in_array( $r['handle'], $icons, true )
				&& preg_match( '~^[A-Za-z0-9_.-]{1,100}$~', $r['handle'] ) ) {
				$third[ $r['handle'] ] = $r['owner'];
			}
		}
		if ( $third ) {
			$offer( self::fix( 'Load stylesheets from ' . implode( ', ', array_unique( $third ) ) . ' without holding up the page', 'Another site\'s stylesheet blocks the first paint, and every visitor waits for that site\'s server. If what it styles is further down the page, it can load later. If the plugin that adds it changes its settings, the stylesheet\'s name can change and this rule then stops matching.', array( 'type' => 'defer_style', 'label' => 'Defer stylesheets from other sites', 'handles' => array_keys( $third ) ) ) );
		}
		$wait = self::handles( $rows, 'js', self::WAIT_JS, array( 'blocking', 'during_load', 'deferred' ), $covered['handles'] );
		if ( $wait ) {
			$offer( self::fix( 'Load captcha and chat scripts on first interaction', 'These third-party scripts are heavy and nobody needs them until they start using the page.', array( 'type' => 'delay_script', 'label' => 'Delay captcha and chat scripts', 'handles' => $wait ) ) );
		}
		// The hero: the element Google measured as largest if it has a background image, else the first one.
		$heroes = $hints['hero'] ?? array();
		$hero = null;
		$sure = false;
		$sel  = (string) ( $lcp['selector'] ?? '' );
		foreach ( $heroes as $h ) {
			if ( '' !== $sel && preg_match( '~#' . preg_quote( $h['id'], '~' ) . '(?![\w-])~', $sel ) ) {
				$hero = $h;
				$sure = true;
				break;
			}
		}
		// Without Google's answer only the first background counts. Anything after it is further down the page.
		$hero = $hero ?: ( $heroes[0] ?? null );
		if ( $hero && '' !== $hero['file'] && empty( $hero['preloaded'] ) && ! $covered['preload_image'] ) {
			$size = null !== $hero['bytes'] ? ' It is ' . size_format( $hero['bytes'] ) . ( $hero['bytes'] > 200 * KB_IN_BYTES ? ', which is heavy for phones, so a smaller version would also help.' : '.' ) : '';
			$offer( self::fix( 'Start loading the main image straight away', ( $sure ? 'Google measured this section as the largest element on the page. ' : 'This looks like the page\'s main image, as the first section with a background image. ' ) . 'Its image (' . basename( $hero['file'] ) . ') only starts downloading after the stylesheets that name it, which delays what visitors see first.' . $size, array( 'type' => 'preload_image', 'label' => 'Preload main image: ' . basename( $hero['file'] ), 'file' => $hero['file'] ) ) );
		}
		$embeds = $hints['embeds'] ?? array();
		$videos = $hints['videos'] ?? array();
		$found  = array_filter( array( 'youtube' => $embeds['youtube'] ?? 0, 'vimeo' => $embeds['vimeo'] ?? 0, 'maps' => $embeds['maps'] ?? 0 ) );
		if ( $found && ! $covered['video_facade'] ) {
			$words = array( 'youtube' => 'YouTube', 'vimeo' => 'Vimeo', 'maps' => 'Google Maps' );
			$names = implode( ', ', array_map( static function ( $k, $n ) use ( $words ) { return $n . ' ' . $words[ $k ]; }, array_keys( $found ), $found ) );
			$offer( self::fix( 'Load ' . $names . ' embed(s) only when clicked', 'Each embedded player downloads hundreds of KB before anyone presses play. A preview with a play button looks almost the same. YouTube then uses its privacy-enhanced mode. Autoplaying embeds will wait for a click.', array( 'type' => 'video_facade', 'label' => 'Click-to-load embeds', 'providers' => array_keys( $found ), 'nocookie' => true ) ) );
		}
		if ( ! empty( $embeds['not_lazy'] ) && ! $covered['lazy_iframes'] ) {
			$offer( self::fix( 'Lazy-load ' . $embeds['not_lazy'] . ' embedded frame(s)', 'The browser then loads frames near where the visitor is scrolling, not all at once.', array( 'type' => 'lazy_iframes', 'label' => 'Lazy-load embedded frames' ) ) );
		}
		if ( ! empty( $videos['preloading'] ) && ! $covered['video_preload'] ) {
			$offer( self::fix( 'Stop ' . $videos['preloading'] . ' video(s) downloading before play', 'Videos that play when clicked start downloading anyway. They will still play instantly enough for most visitors.', array( 'type' => 'video_preload', 'label' => 'Do not preload videos' ) ) );
		}
		if ( ! empty( $videos['background'] ) && ! $covered['video_poster_only'] ) {
			$offer( self::fix( 'Show the poster instead of ' . $videos['background'] . ' background video(s) on phones', 'Background videos are heavy on mobile data. Phones get the still image instead, and desktops keep the video. This needs a page cache that keeps separate copies for phones.', array( 'type' => 'video_poster_only', 'label' => 'Poster only for background videos on phones', 'where' => array( 'device' => 'phone' ) ) ) );
		}
		$dupes = (array) ( $hints['duplicates'] ?? array() );
		if ( $dupes && ! $covered['dedupe_files'] ) {
			$names = implode( ', ', array_map( static function ( $u ) { return basename( (string) strtok( $u, '?#' ) ); }, $dupes ) );
			$offer( self::fix( 'Load ' . count( $dupes ) . ' duplicate file' . ( 1 === count( $dupes ) ? '' : 's' ) . ' only once', 'The page asks for ' . $names . ' more than once, so visitors download and run ' . ( 1 === count( $dupes ) ? 'it' : 'them' ) . ' again for nothing. Usually a theme setting and a plugin both add the same file.', array( 'type' => 'dedupe_files', 'label' => 'Load duplicate files only once' ) ) );
		}
		$seen_trackers = (array) ( $hints['trackers'] ?? array() );
		if ( $seen_trackers && ! $covered['delay_tracking'] ) {
			$names = implode( ', ', SSC_Speed_Trackers::names( $seen_trackers ) );
			$offer( self::fix( 'Load analytics and tracking on first interaction', $names . ' load and run while the page is still loading, though visitors never see them. Held back until the first scroll, tap or key press, they no longer slow the page. Visitors who leave without touching the page are then not counted, so compare before turning it on.', array( 'type' => 'delay_tracking', 'label' => 'Delay ' . $names, 'trackers' => $seen_trackers ) ) );
		}
		$block = array_intersect( SSC_Speed_Recipes::BLOCK_STYLES, $handles );
		if ( $block && ! in_array( 'block_css', $covered['recipes'], true ) ) {
			$offer( self::recipe( 'Drop the block editor stylesheets on pages without blocks', 'block_css' ) );
		}
		if ( in_array( 'wp-embed', $handles, true ) && ! in_array( 'wp_embed', $covered['recipes'], true ) ) {
			$offer( self::recipe( 'Remove the WordPress embed script', 'wp_embed' ) );
		}
		$google = array_filter(
			$rows,
			static function ( $r ) {
				return 'css' === $r['kind'] && false !== strpos( (string) $r['url'], 'fonts.googleapis.com' ) && false === strpos( (string) $r['url'], 'display=' );
			}
		);
		if ( $google && ! $covered['font_display'] ) {
			$offer( self::fix( 'Show text while Google Fonts load', 'This page loads Google Fonts without asking for text to show while they download, so headlines can stay invisible for a moment.', array( 'type' => 'font_display', 'label' => 'Show text while fonts load' ) ) );
		}
		// Other sites whose files the page waits on. Connecting early saves a round trip; more than two rarely helps.
		$early = array();
		foreach ( $rows as $r ) {
			$p = wp_parse_url( (string) $r['url'] );
			if ( $r['third_party'] && in_array( $r['state'], array( 'blocking', 'during_load' ), true ) && ! empty( $p['host'] ) && in_array( $p['scheme'] ?? '', array( 'http', 'https' ), true ) ) {
				$early[ $p['scheme'] . '://' . strtolower( $p['host'] ) ] = true;
			}
		}
		// Google's font files come from a second host the page can't see until the stylesheet arrives.
		$google_css = array_filter( $rows, static function ( $r ) { return false !== strpos( (string) $r['url'], 'fonts.googleapis.com' ); } );
		if ( $google_css ) {
			$early['https://fonts.gstatic.com'] = true;
		}
		$early = array_slice( array_keys( $early ), 0, 2 );
		if ( $early && ! $covered['preconnect'] ) {
			$hosts = implode( ', ', array_map( static function ( $o ) { return (string) wp_parse_url( $o, PHP_URL_HOST ); }, $early ) );
			$offer( self::fix( 'Connect early to ' . $hosts, 'The page waits on files from ' . $hosts . '. Connecting as the page starts saves the time it takes to reach that server.', array( 'type' => 'preconnect', 'label' => 'Connect early to ' . $hosts, 'origins' => $early ) ) );
		}
		if ( ! empty( $hints['fonts'] ) && ! $covered['preload_font'] ) {
			$offer( self::fix( 'Fetch the main fonts early', 'Headlines often wait for their font. Fetching the first fonts early can help, but preloading the wrong one wastes data, so compare before applying.', array( 'type' => 'preload_font', 'label' => 'Preload main fonts', 'files' => array_slice( $hints['fonts'], 0, 2 ) ) ) );
		}
		$notes = array();
		foreach ( $taken as $name => $jobs ) {
			$notes[] = array( 'level' => 'advice', 'title' => $name . ' already does some of this', 'why' => 'It ' . implode( ', ', array_unique( $jobs ) ) . ', so the matching fixes are not suggested here.' );
		}
		foreach ( $others as $p ) {
			if ( in_array( 'combine', $p['jobs'], true ) ) {
				$notes[] = array( 'level' => 'advice', 'title' => $p['name'] . ' combines files', 'why' => 'Combined files hide which plugin each script or stylesheet came from, so fewer fixes can be suggested. The weights above count the combined files under ' . $p['name'] . '.' );
			}
		}
		return array_merge( $out, $notes, self::advice( $scan ) );
	}

	private static function recipe( $title, $name ) {
		return self::fix( $title, SSC_Speed_Recipes::what( $name ), array( 'type' => 'recipe', 'label' => $title, 'recipe' => $name ) );
	}

	/** A fix's risk comes from the rule library, so the library and the suggestions never disagree. */
	private static function fix( $title, $why, array $rule ) {
		return array( 'level' => SSC_Speed_Catalog::risk( $rule ), 'title' => $title, 'why' => $why, 'rule' => $rule );
	}

	private static function advice( array $scan ) {
		$t     = $scan['totals'] ?? array();
		$out   = array();
		$cache = $scan['hints']['cache'] ?? null;
		if ( $cache && 'blocked' === $cache['state'] ) {
			$out[] = array( 'level' => 'advice', 'title' => 'This page tells caches not to keep a copy', 'why' => 'Its response says "' . $cache['control'] . '", so no cache plugin or CDN may store it, and WordPress builds every visit from scratch. A plugin usually sends this when it starts a session or treats the page as personal, such as a form, cart or membership plugin. Find which one, or set your cache plugin to cache this page anyway. A page cache is often the biggest speed gain there is.' );
		} elseif ( $cache && 'none' === $cache['state'] ) {
			$out[] = array( 'level' => 'advice', 'title' => 'No page cache found', 'why' => 'WordPress builds this page from scratch for every visitor' . ( $cache['layer'] ? ', and ' . $cache['layer'] . ' only passes it through' : '' ) . '. A page cache serves a ready copy instead, often the biggest speed gain there is. ' . ( $cache['litespeed'] ? 'This server runs LiteSpeed, so the free LiteSpeed Cache plugin is the natural choice.' : 'Your host\'s own cache, LiteSpeed Cache on LiteSpeed servers, or WP Super Cache are good choices.' ) );
		}
		$top = $scan['owners'][0] ?? null;
		if ( ( $t['response_ms'] ?? 0 ) > 1000 ) {
			$out[] = array( 'level' => 'advice', 'title' => 'The server is slow to respond', 'why' => 'It took ' . round( $t['response_ms'] / 1000, 1 ) . ' seconds without a page cache. A cache plugin or better hosting helps here more than any file change.' );
		}
		if ( $top && ! $top['third_party'] && $top['bytes'] > 500 * KB_IN_BYTES ) {
			$out[] = 'WordPress' === $top['owner']
				? array( 'level' => 'advice', 'title' => 'WordPress\'s own files are the heaviest part of this page', 'why' => 'They add ' . size_format( $top['bytes'] ) . '. Visitors rarely need this much from WordPress itself. Usually a plugin asks for it, for example the block editor scripts, so check the file list for which ones and which plugin might load them.' )
				: array( 'level' => 'advice', 'title' => $top['owner'] . ' is the heaviest part of this page', 'why' => 'It adds ' . size_format( $top['bytes'] ) . '. Check whether it has its own settings to load less, or whether this page really needs it.' );
		}
		if ( ( $t['third_party'] ?? 0 ) > 5 ) {
			$out[] = array( 'level' => 'advice', 'title' => $t['third_party'] . ' files come from other sites', 'why' => 'Each one depends on another company\'s server. Remove any tools you no longer use.' );
		}
		$out[] = array( 'level' => 'advice', 'title' => 'Look for plugins you no longer use', 'why' => 'The Clean tab finds them. Removing one is safer and helps more than tuning its files.' );
		return $out;
	}

	/** What enabled rules already handle. */
	private static function covered() {
		$c = array( 'preload_image' => false, 'eager_first_image' => false, 'recipes' => array(), 'preload_font' => false, 'handles' => array(), 'lazy_iframes' => false, 'video_facade' => false, 'video_preload' => false, 'video_poster_only' => false, 'font_display' => false, 'preconnect' => false, 'dedupe_files' => false, 'delay_tracking' => false );
		// On or off: a rule that exists is in the rule list, so suggesting it again would show it twice.
		foreach ( SSC_Speed_Rules::all() as $r ) {
			if ( isset( $c[ $r['type'] ] ) ) {
				$c[ $r['type'] ] = true;
			}
			if ( 'recipe' === $r['type'] ) {
				$c['recipes'][] = $r['recipe'];
			}
			if ( ! empty( $r['handles'] ) ) {
				$c['handles'] = array_merge( $c['handles'], $r['handles'] );
			}
		}
		return $c;
	}

	private static function handles( array $rows, $kind, $pattern, array $states, array $covered ) {
		$out = array();
		foreach ( $rows as $r ) {
			if ( $kind === $r['kind'] && $r['handle'] && in_array( $r['state'], $states, true ) && ! in_array( $r['handle'], $covered, true )
				&& ( preg_match( $pattern, $r['url'] ) || preg_match( $pattern, $r['handle'] ) )
				&& preg_match( '~^[A-Za-z0-9_.-]{1,100}$~', $r['handle'] ) ) {
				$out[] = $r['handle'];
			}
		}
		return array_values( array_unique( $out ) );
	}
}
