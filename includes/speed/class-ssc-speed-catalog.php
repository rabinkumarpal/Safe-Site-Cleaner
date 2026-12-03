<?php
/**
 * The rule library: every speed rule the plugin knows, in plain words, and what each means for this site.
 * This is the one place a rule's risk and its explanations are written. Suggestions read their risk from here.
 */

defined( 'ABSPATH' ) || exit;

final class SSC_Speed_Catalog {

	const GROUPS = array(
		'images'  => 'Fonts and images',
		'code'    => 'Stylesheets and scripts',
		'video'   => 'Videos and embeds',
		'plugins' => 'Plugin clean-ups',
	);

	/**
	 * Keyed by rule type, or "recipe:<name>". needs: what the owner chooses before it can run ("" for nothing).
	 * why: what it fixes. when: when it is suggested. wrong: what can go wrong. check: how to tell it worked.
	 */
	const ITEMS = array(
		'preload_font'              => array(
			'group' => 'images',
			'name'  => 'Preload fonts',
			'risk'  => 'test',
			'needs' => 'fonts',
			'why'   => 'Headlines often wait for their font, because the browser only finds the font file after reading the stylesheet. Fetching it early lets text appear sooner.',
			'when'  => 'Suggested when a checked page uses font files from your uploads folder. The first two are offered.',
			'wrong' => 'A font the page doesn\'t use, or too many fonts, wastes data and can delay the first paint. Keep it to the one or two fonts used at the top of the page.',
			'check' => 'In the test, "Main content appears" should come sooner, and the text should look the same.',
		),
		'preload_image'             => array(
			'group' => 'images',
			'name'  => 'Preload the main image',
			'risk'  => 'test',
			'needs' => 'image',
			'why'   => 'Page builders often set the hero image as a CSS background, so the browser only starts it after the stylesheets. Starting it at once, at high priority, shows the top of the page sooner.',
			'when'  => 'Suggested when the first section of a checked page has a background image that isn\'t preloaded yet. When Google has measured the page, its largest element decides.',
			'wrong' => 'Preloading an image that isn\'t at the top of the page slows down the real main content. A very large image stays slow, so a smaller version helps more.',
			'check' => '"Main content appears" should come sooner on the pages with that image.',
		),
		'eager_first_image'         => array(
			'group'    => 'images',
			'name'     => 'Don\'t lazy-load the main image',
			'risk'     => 'low',
			'needs'    => '',
			'why'      => 'WordPress marks the most important image as high priority, but some page builders still lazy-load it, so it waits for a script.',
			'when'     => 'Suggested when a checked page lazy-loads the image WordPress marks as most important.',
			'wrong'    => 'Very little. Only that one image changes.',
			'check'    => '"Main content appears" should come sooner when the main content is that image.',
			'template' => array( 'type' => 'eager_first_image', 'label' => 'Do not lazy-load the main image' ),
		),
		'defer_style'               => array(
			'group' => 'code',
			'name'  => 'Defer stylesheets',
			'risk'  => 'test',
			'needs' => 'styles',
			'why'   => 'A stylesheet in the page head stops the browser drawing anything until it has downloaded. Stylesheets for icon fonts, other sites\' widgets or things further down the page can usually wait.',
			'when'  => 'Suggested for icon-font and web-font stylesheets, and other sites\' stylesheets, that block the first paint. You can also pick your own.',
			'wrong' => 'Deferring a stylesheet the top of the page needs makes the page flash unstyled or jump as it loads. Your theme\'s main stylesheet should almost never be deferred.',
			'check' => 'Compare both versions: the top of the page should look the same straight away, and layout shift shouldn\'t rise.',
		),
		'delay_script'              => array(
			'group' => 'code',
			'name'  => 'Delay scripts until someone interacts',
			'risk'  => 'test',
			'needs' => 'scripts',
			'why'   => 'Chat widgets, captchas and similar scripts are heavy, and nobody needs them until they start using the page.',
			'when'  => 'Suggested for known captcha and chat scripts. You can also pick others.',
			'wrong' => 'A delayed script does nothing until the first scroll, tap or key press. Delaying something the page needs at once, such as jQuery, the menu or a slider, leaves it dead until then.',
			'check' => 'The test reports new script errors and delayed scripts that never started. Also try the feature yourself after scrolling.',
		),
		'lazy_iframes'              => array(
			'group'    => 'video',
			'name'     => 'Lazy-load embedded frames',
			'risk'     => 'low',
			'needs'    => '',
			'why'      => 'Maps, videos and widgets in frames load everything at once, even far down the page. Lazy-loading lets the browser wait until a visitor scrolls near them.',
			'when'     => 'Suggested when a checked page has embedded frames that load straight away.',
			'wrong'    => 'Very little. A frame at the very top of the page may appear a moment later.',
			'check'    => 'Fewer requests and less data in the test, with the page looking the same.',
			'template' => array( 'type' => 'lazy_iframes', 'label' => 'Lazy-load embedded frames' ),
		),
		'video_facade'              => array(
			'group'    => 'video',
			'name'     => 'Click-to-load embeds',
			'risk'     => 'test',
			'needs'    => '',
			'why'      => 'Each YouTube, Vimeo or Google Maps embed downloads hundreds of KB before anyone presses play. A preview with a play button looks almost the same and loads the real player on click.',
			'when'     => 'Suggested when a checked page has YouTube, Vimeo or Google Maps embeds.',
			'wrong'    => 'Autoplaying embeds wait for a click instead. A video without a thumbnail shows a plain preview.',
			'check'    => 'Much less data in the test. The preview should look like the video and play when clicked.',
			'template' => array( 'type' => 'video_facade', 'label' => 'Click-to-load embeds', 'providers' => array( 'youtube', 'vimeo', 'maps' ), 'nocookie' => true ),
		),
		'video_preload'             => array(
			'group'    => 'video',
			'name'     => 'Don\'t preload videos',
			'risk'     => 'low',
			'needs'    => '',
			'why'      => 'Videos that only play when clicked often start downloading as soon as the page opens.',
			'when'     => 'Suggested when a checked page has click-to-play videos that download early.',
			'wrong'    => 'Very little. A video may take a moment longer to start after pressing play.',
			'check'    => 'Less data in the test, and the video still plays when clicked.',
			'template' => array( 'type' => 'video_preload', 'label' => 'Do not preload videos' ),
		),
		'video_poster_only'         => array(
			'group'    => 'video',
			'name'     => 'Poster instead of background video on phones',
			'risk'     => 'test',
			'needs'    => '',
			'why'      => 'Background videos that play by themselves are heavy on mobile data. Phones get the still poster image, and desktops keep the video.',
			'when'     => 'Suggested when a checked page has a muted background video that plays by itself.',
			'wrong'    => 'It needs a page cache that keeps separate copies for phones, or one cached copy is shown on every device. Phones lose the motion.',
			'check'    => 'In a phone-width test, the video is replaced by its poster image.',
			'template' => array( 'type' => 'video_poster_only', 'label' => 'Poster only for background videos on phones', 'where' => array( 'device' => 'phone' ) ),
		),
		'recipe:sureforms_unused'   => array(
			'group'    => 'plugins',
			'name'     => 'Drop unused SureForms Pro files',
			'risk'     => 'low',
			'needs'    => '',
			'why'      => 'SureForms Pro loads files for features such as signatures and repeaters on form pages, even when no form uses them.',
			'when'     => 'Suggested when a checked page loads SureForms Pro files.',
			'wrong'    => 'Very little. The files come back as soon as a form starts using that feature.',
			'check'    => 'Fewer files on pages with forms, and the forms still work. Send one to be sure.',
			'template' => array( 'type' => 'recipe', 'label' => 'Drop unused SureForms Pro files', 'recipe' => 'sureforms_unused' ),
		),
		'recipe:wp_emoji'           => array(
			'group'    => 'plugins',
			'name'     => 'Remove the emoji script',
			'risk'     => 'low',
			'needs'    => '',
			'why'      => 'WordPress adds a script that draws emoji on very old browsers. Current browsers don\'t need it.',
			'when'     => 'Suggested when a checked page still loads the emoji script.',
			'wrong'    => 'On very old browsers, emoji show as the visitor\'s own system emoji instead of WordPress\'s images.',
			'check'    => 'One script fewer in the test.',
			'template' => array( 'type' => 'recipe', 'label' => 'Remove the emoji script', 'recipe' => 'wp_emoji' ),
		),
		'recipe:jquery_migrate'     => array(
			'group'    => 'plugins',
			'name'     => 'Stop loading jQuery Migrate',
			'risk'     => 'test',
			'needs'    => '',
			'why'      => 'jQuery Migrate only helps code written for very old versions of jQuery.',
			'when'     => 'Suggested when a checked page loads jQuery Migrate.',
			'wrong'    => 'An old plugin or theme script that still needs it stops working. The test reports new script errors.',
			'check'    => 'No new script errors in the test, and sliders, menus and forms still work.',
			'template' => array( 'type' => 'recipe', 'label' => 'Stop loading jQuery Migrate', 'recipe' => 'jquery_migrate' ),
		),
		'recipe:dashicons_visitors' => array(
			'group'    => 'plugins',
			'name'     => 'Stop loading Dashicons for visitors',
			'risk'     => 'test',
			'needs'    => '',
			'why'      => 'Dashicons is WordPress\'s admin icon font. Some themes and plugins load it for every visitor without using it.',
			'when'     => 'Suggested when a checked page loads Dashicons for logged-out visitors.',
			'wrong'    => 'If the site shows Dashicons to visitors, those icons disappear. Logged-in users keep them.',
			'check'    => 'Compare both versions for missing icons.',
			'template' => array( 'type' => 'recipe', 'label' => 'Stop loading Dashicons for visitors', 'recipe' => 'dashicons_visitors' ),
		),
	);

	/** The catalog key for a rule, such as "defer_style" or "recipe:wp_emoji". */
	public static function key( array $rule ) {
		return 'recipe' === ( $rule['type'] ?? '' ) ? 'recipe:' . ( $rule['recipe'] ?? '' ) : (string) ( $rule['type'] ?? '' );
	}

	/** "low" when a fix can go live after passing the test, "test" when the owner should compare first. */
	public static function risk( array $rule ) {
		return self::ITEMS[ self::key( $rule ) ]['risk'] ?? 'test';
	}

	public static function what( $key ) {
		return 0 === strpos( $key, 'recipe:' ) ? SSC_Speed_Recipes::what( substr( $key, 7 ) ) : ( SSC_Speed_Rules::WHAT[ $key ] ?? '' );
	}

	/* ---------- What each rule means for this site ---------- */

	/** Checked pages that have a file scan, by address, with their names. */
	private static function checked() {
		$names = array();
		foreach ( SSC_Speed_Results::pages() as $p ) {
			$names[ $p['url'] ] = $names[ $p['url'] ] ?? $p['label'];
		}
		$out = array();
		foreach ( SSC_Speed_Results::all() as $url => $page ) {
			if ( ! empty( $page['assets'] ) ) {
				$out[ $url ] = array( 'label' => $names[ $url ] ?? $url, 'page' => $page );
			}
		}
		return $out;
	}

	public static function view() {
		$checked = self::checked();
		$rows    = array();
		$sugg    = array();
		foreach ( $checked as $url => $c ) {
			$scan = $c['page']['assets'];
			foreach ( $scan['assets'] ?? array() as $row ) {
				$rows[] = $row + array( 'page' => $c['label'] );
			}
			$lcp = $c['page']['psi']['mobile']['lcp'] ?? ( $c['page']['psi']['desktop']['lcp'] ?? null );
			foreach ( SSC_Speed_Suggest::build( $scan, $lcp ) as $fix ) {
				if ( ! empty( $fix['rule'] ) ) {
					$k = self::key( $fix['rule'] );
					if ( ! isset( $sugg[ $k ] ) ) {
						$sugg[ $k ] = array( 'fix' => $fix, 'pages' => array() );
					}
					$sugg[ $k ]['pages'][] = $c['label'];
				}
			}
		}
		$others = SSC_Speed_Others::active( $rows );
		$picks  = self::candidates( $checked );
		$rules  = SSC_Speed_Rules::view();
		$items  = array();
		foreach ( self::ITEMS as $key => $item ) {
			$mine = array_values( array_filter( $rules, static function ( $r ) use ( $key ) { return self::key( $r ) === $key; } ) );
			$tpl  = $item['template'] ?? array( 'type' => $key );
			$job  = SSC_Speed_Others::job_for( $tpl + array( 'providers' => array( 'youtube' ) ) );
			// Lazy images are left to this rule even with another plugin, as the suggestions do.
			$other = $job && 'lazy_images' !== $job ? SSC_Speed_Others::doing( $job, $others ) : '';
			$entry = array(
				'key'      => $key,
				'group'    => self::GROUPS[ $item['group'] ],
				'name'     => $item['name'],
				'risk'     => $item['risk'],
				'needs'    => $item['needs'],
				'what'     => self::what( $key ),
				'why'      => $item['why'],
				'when'     => $item['when'],
				'wrong'    => $item['wrong'],
				'check'    => $item['check'],
				'template' => $item['template'] ?? null,
				'rules'    => array_map( static function ( $r ) { return array( 'id' => $r['id'], 'label' => $r['label'], 'enabled' => ! empty( $r['enabled'] ) ); }, $mine ),
				'fix'      => $sugg[ $key ]['fix'] ?? null,
				'found_on' => $sugg[ $key ]['pages'] ?? array(),
				'picks'    => $item['needs'] ? $picks[ $item['needs'] ] : array(),
				'note'     => '',
			);
			if ( $mine ) {
				$entry['status'] = array_filter( array_column( $entry['rules'], 'enabled' ) ) ? 'on' : 'off';
			} elseif ( 0 === strpos( $key, 'recipe:' ) && ! SSC_Speed_Recipes::available( substr( $key, 7 ) ) ) {
				$entry['status'] = 'unavailable';
				$entry['note']   = 'The plugin this is for isn\'t active on this site.';
			} elseif ( $other ) {
				$entry['status'] = 'other';
				$entry['note']   = $other . ' already does this, so it isn\'t needed twice.';
			} elseif ( $entry['fix'] ) {
				$entry['status'] = 'suggested';
			} elseif ( ! $checked ) {
				$entry['status'] = 'unchecked';
			} elseif ( $item['needs'] && $entry['picks'] ) {
				$entry['status'] = 'manual';
			} else {
				$entry['status'] = 'not_needed';
				$entry['note']   = sprintf( _n( 'The %d page checked doesn\'t need it.', 'None of the %d pages checked needs it.', count( $checked ), 'safe-site-cleaner' ), count( $checked ) );
			}
			$items[] = $entry;
		}
		return array(
			'items'   => $items,
			'checked' => array_values( array_column( $checked, 'label' ) ),
			'groups'  => array_values( self::GROUPS ),
		);
	}

	/**
	 * Files a rule could target, from the pages checked: font files and hero images in uploads, and
	 * stylesheets and scripts by handle. A caution marks a pick that usually breaks the page.
	 */
	private static function candidates( array $checked ) {
		$out     = array( 'fonts' => array(), 'image' => array(), 'styles' => array(), 'scripts' => array() );
		$taken   = array(); // Handles a rule already covers.
		$biggest = array();
		foreach ( SSC_Speed_Rules::all() as $rule ) {
			$taken = array_merge( $taken, (array) ( $rule['handles'] ?? array() ) );
		}
		foreach ( $checked as $c ) {
			$scan  = $c['page']['assets'];
			$hints = $scan['hints'] ?? array();
			foreach ( (array) ( $hints['fonts'] ?? array() ) as $file ) {
				self::seen( $out['fonts'], $file, array( 'file' => $file, 'label' => basename( $file ) ), $c['label'] );
			}
			foreach ( (array) ( $hints['hero'] ?? array() ) as $hero ) {
				if ( '' !== ( $hero['file'] ?? '' ) ) {
					self::seen( $out['image'], $hero['file'], array( 'file' => $hero['file'], 'label' => basename( $hero['file'] ), 'bytes' => $hero['bytes'] ?? null, 'note' => ! empty( $hero['preloaded'] ) ? 'Already preloaded by the page.' : '' ), $c['label'] );
				}
			}
			foreach ( $scan['assets'] ?? array() as $r ) {
				if ( ! $r['handle'] || ! preg_match( '~^[A-Za-z0-9_.-]{1,100}$~', $r['handle'] ) || in_array( $r['handle'], $taken, true ) ) {
					continue;
				}
				$base = array( 'handle' => $r['handle'], 'label' => $r['handle'], 'file' => $r['file'], 'owner' => $r['owner'], 'bytes' => $r['bytes'], 'state' => $r['state'], 'caution' => '' );
				if ( 'css' === $r['kind'] && 'blocking' === $r['state'] ) {
					self::seen( $out['styles'], $r['handle'], $base, $c['label'] );
					if ( false !== stripos( $r['owner'], '(theme)' ) && ( $r['bytes'] ?? 0 ) >= ( $biggest[ $r['owner'] ] ?? 0 ) ) {
						$biggest[ $r['owner'] ] = $r['bytes'] ?? 0;
					}
				} elseif ( 'js' === $r['kind'] && in_array( $r['state'], array( 'blocking', 'during_load', 'deferred' ), true ) ) {
					if ( preg_match( '~^jquery(-core|-migrate)?$~', $r['handle'] ) ) {
						$base['caution'] = 'Many scripts need jQuery as soon as the page loads. Delaying it usually breaks them.';
					} elseif ( false !== stripos( $r['owner'], '(theme)' ) ) {
						$base['caution'] = 'Your theme\'s script runs menus, sliders and forms. Delayed, they stay dead until the visitor scrolls or taps.';
					}
					self::seen( $out['scripts'], $r['handle'], $base, $c['label'] );
				}
			}
		}
		foreach ( $out['styles'] as &$s ) {
			if ( isset( $biggest[ $s['owner'] ] ) && ( $s['bytes'] ?? 0 ) === $biggest[ $s['owner'] ] ) {
				$s['caution'] = 'This is your theme\'s main stylesheet. Deferred, the page shows unstyled for a moment.';
			}
		}
		unset( $s );
		return array_map( 'array_values', $out );
	}

	private static function seen( array &$list, $key, array $item, $page ) {
		if ( ! isset( $list[ $key ] ) ) {
			$list[ $key ] = $item + array( 'pages' => array() );
		}
		if ( ! in_array( $page, $list[ $key ]['pages'], true ) ) {
			$list[ $key ]['pages'][] = $page;
		}
	}
}
