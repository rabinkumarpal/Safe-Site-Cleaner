<?php
/**
 * The rule library: every speed rule the plugin knows, in plain words, and what each means for this site.
 * This is the one place a rule's risk and its explanations are written. Suggestions read their risk from here.
 */

defined( 'ABSPATH' ) || exit;

final class SSC_Speed_Catalog {

	const GROUPS = array(
		'images'   => 'Fonts and images',
		'code'     => 'Stylesheets and scripts',
		'delivery' => 'Delivery and CDN',
		'page'     => 'Page and navigation',
		'video'    => 'Videos and embeds',
		'plugins'  => 'Clean-ups',
	);

	/**
	 * What shared test reports have taught. Shipped with each release, never downloaded, so nothing outside
	 * a release can change what the plugin says. "plugin" limits an entry to sites where that plugin is active.
	 */
	const KNOWN = array(
		array(
			'rule'   => 'delay_tracking',
			'plugin' => '',
			'note'   => 'In a test, a tracker\'s file such as Google\'s gtag.js can fail to load only because the tester\'s browser blocks trackers, for example with an ad blocker. That isn\'t a site problem, so the test now lists it as a note. Test in a private window with extensions off to be sure.',
			'from'   => 'A shared test report, December 2026 (Bricks site on LiteSpeed)',
		),
	);

	/** Popular tricks this plugin leaves out on purpose, and why. Knowing why is part of choosing well. */
	const NOT_OFFERED = array(
		array( 'name' => 'Combine files', 'why' => 'With HTTP/2 and HTTP/3, browsers download many small files at once, so combining saves little. A combined file changes whenever any part of it changes, so visitors download it again and again, and joining scripts often breaks the order they need.' ),
		array( 'name' => 'Remove version numbers from file addresses', 'why' => 'The ?ver= number is how browsers know a file changed after an update. Without it, visitors can keep old, broken copies, and nothing loads faster.' ),
		array( 'name' => 'Remove unused CSS automatically', 'why' => 'Knowing which styles a page never uses means loading every page at every size and in every state, such as open menus and pop-ups. Done automatically, it often removes styles visitors need later.' ),
		array( 'name' => 'Lazy-load every image', 'why' => 'The main image at the top of a page must load at once; lazy-loading it delays what visitors see first. WordPress and page builders already lazy-load images further down.' ),
		array( 'name' => 'Minify CSS and JavaScript', 'why' => 'Themes and plugins already ship minified files, and minifying them again can break code. Where a file isn\'t minified, its theme or plugin is the right place to fix that.' ),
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
		'font_display'              => array(
			'group'    => 'images',
			'name'     => 'Show text while fonts load',
			'risk'     => 'low',
			'needs'    => '',
			'detect'   => false,
			'why'      => 'Some fonts keep text invisible until their file arrives. Asking for a swap shows the text at once in a fallback font, then switches when the web font is ready.',
			'when'     => 'Suggested when a checked page loads Google Fonts without asking for this. It also covers fonts declared in the page itself; fonts declared in a theme\'s stylesheet file keep their own setting.',
			'wrong'    => 'Text may shift slightly when the web font replaces the fallback.',
			'check'    => 'Text is readable at once in the test, and layout shift stays about the same.',
			'template' => array( 'type' => 'font_display', 'label' => 'Show text while fonts load' ),
		),
		'defer_script'              => array(
			'group'  => 'code',
			'name'   => 'Defer scripts',
			'risk'   => 'test',
			'needs'  => 'scripts_defer',
			'detect' => false,
			'why'    => 'A script in the page head stops the browser reading the page until it has downloaded and run. Deferred, it downloads alongside the page and runs, still in order, once the page has been read.',
			'when'   => 'Never suggested by itself, because whether a script can wait depends on the theme. Pick scripts from the pages checked, or type their names.',
			'wrong'  => 'Code in the page that expects the script to be ready at once, such as an inline jQuery call, stops working. WordPress won\'t defer a script that something loaded straight away depends on, which keeps most cases safe.',
			'check'  => 'The test reports new script errors. Also click through menus, sliders and forms.',
		),
		'unload_asset'              => array(
			'group'  => 'code',
			'name'   => 'Don\'t load a file on some pages',
			'risk'   => 'test',
			'needs'  => 'unload',
			'detect' => false,
			'why'    => 'Plugins often load their files on every page, even where their feature isn\'t used, such as a form plugin\'s files on pages without a form.',
			'when'   => 'Never suggested by itself. Choose a stylesheet or script, and the pages that don\'t need it.',
			'wrong'  => 'On a page that does use the feature, it breaks or loses its styling. A file that another loaded file depends on still loads, because WordPress brings dependencies along.',
			'check'  => 'The file disappears from that page\'s file list in a page check, and the page looks and works the same.',
		),
		'preconnect'                => array(
			'group' => 'delivery',
			'name'  => 'Connect early to other sites',
			'risk'  => 'low',
			'needs' => 'origins',
			'why'   => 'Reaching another server takes several round trips before any file arrives. Connecting as the page starts saves that time for files needed early, such as fonts or a booking widget.',
			'when'  => 'Suggested when a checked page waits on files from other sites. At most two are offered, because unused connections are wasted effort.',
			'wrong' => 'Very little. A connection the page doesn\'t use is dropped after a few seconds.',
			'check' => '"Main content appears" can come a little sooner when that site\'s files are needed early.',
		),
		'cdn'                       => array(
			'group'  => 'delivery',
			'name'   => 'Serve files from a CDN',
			'risk'   => 'test',
			'needs'  => 'cdn',
			'detect' => false,
			'why'    => 'A CDN keeps copies of your files on servers near your visitors, so they arrive faster and your own server does less work.',
			'when'   => 'Never suggested by itself, because it needs a CDN set to copy this site, such as a Bunny, KeyCDN or Cloudflare pull zone. You enter its address.',
			'wrong'  => 'If the CDN isn\'t set up, every moved file fails to load and the page breaks; the test catches this before visitors see it. Fonts also need the CDN to allow other sites to use them (CORS), so they are a separate choice.',
			'check'  => 'In the test, files come from the CDN address and none fail to load.',
		),
		'minify_html'               => array(
			'group'    => 'page',
			'name'     => 'Minify HTML',
			'risk'     => 'test',
			'needs'    => '',
			'detect'   => false,
			'why'      => 'Page builders produce HTML with deep indentation and comments. Removing them makes every page a little smaller.',
			'when'     => 'Never suggested by itself: with compression, the saving is usually only a few KB.',
			'wrong'    => 'Very little. Line breaks are kept, and code blocks, scripts and styles are left alone. Comments that caches rely on are kept.',
			'check'    => '"Page HTML" in a page check goes down a little, and the page looks the same.',
			'template' => array( 'type' => 'minify_html', 'label' => 'Minify HTML' ),
		),
		'lazy_render'               => array(
			'group'  => 'page',
			'name'   => 'Lazy-render content below the fold',
			'risk'   => 'test',
			'needs'  => 'selector',
			'detect' => false,
			'why'    => 'On long pages, the browser lays out every section before it shows anything. Letting it skip sections far down until a visitor scrolls near them saves that work.',
			'when'   => 'Never suggested by itself. You choose which sections, usually everything after the first two.',
			'wrong'  => 'Scroll effects that measure sections, such as pinned stories or scroll-scrubbed text, can jump. The scroll bar may resize a little as sections are drawn.',
			'check'  => 'In the test the page height stays about the same, and scroll effects still play smoothly.',
		),
		'speculation'               => array(
			'group'    => 'page',
			'name'     => 'Load the next page early',
			'risk'     => 'low',
			'needs'    => 'speculation',
			'detect'   => false,
			'why'      => 'WordPress already starts loading a page when a link is clicked. Starting when a visitor hovers over or presses a link makes the next page open almost at once.',
			'when'     => 'Never suggested by itself. You choose when to start, and whether to only download the next page or fully prepare it.',
			'wrong'    => 'Visitors download some pages they don\'t open. Fully preparing a page ("prerender") also runs its scripts early, so analytics may count a visit that never happened; downloading only is safer.',
			'check'    => 'Hover over a link, then click: the next page should appear almost at once.',
			'template' => array( 'type' => 'speculation', 'label' => 'Load the next page early', 'mode' => 'prefetch', 'eagerness' => 'moderate' ),
		),
		'dedupe_files'              => array(
			'group'    => 'code',
			'name'     => 'Load duplicate files only once',
			'risk'     => 'low',
			'needs'    => '',
			'why'      => 'When a theme setting and a plugin both add the same script or stylesheet, visitors download and run it twice.',
			'when'     => 'Suggested when a checked page loads the same script or stylesheet address more than once.',
			'wrong'    => 'Very little. The first copy stays where it was; only later copies of exactly the same address are dropped.',
			'check'    => 'One request fewer per duplicate in the test, and no new script errors.',
			'template' => array( 'type' => 'dedupe_files', 'label' => 'Load duplicate files only once' ),
		),
		'delay_tracking'            => array(
			'group' => 'code',
			'name'  => 'Delay analytics and tracking',
			'risk'  => 'test',
			'needs' => 'trackers',
			'why'   => 'Analytics and ad pixels load and run while the page is still loading, though visitors never see them. Held back until the first scroll, tap or key press, they stop slowing the page.',
			'when'  => 'Suggested when a checked page loads Google Analytics or Tag Manager, Meta Pixel, Microsoft Clarity, Hotjar, TikTok, LinkedIn, Rybbit or Plausible.',
			'wrong' => 'Visitors who leave without scrolling, tapping or pressing a key aren\'t counted, so bounce numbers drop. Tag Manager tags that should fire on page load fire on the first interaction instead.',
			'check' => 'Less blocking time in the test, and visits still arrive in your analytics after you scroll.',
		),
		'recipe:block_css'          => array(
			'group'    => 'plugins',
			'name'     => 'Drop block editor styles on pages without blocks',
			'risk'     => 'test',
			'needs'    => '',
			'why'      => 'WordPress loads the block editor\'s stylesheets on every page. Pages built with a page builder, such as Bricks, usually don\'t use them.',
			'when'     => 'Suggested when a checked page loads the block editor\'s stylesheets. They are only dropped on posts and pages whose own content has no blocks.',
			'wrong'    => 'Blocks shown outside the page\'s own content, such as block widgets in a footer, lose their styling.',
			'check'    => 'Compare both versions: widgets, buttons and embeds look the same.',
			'template' => array( 'type' => 'recipe', 'label' => 'Drop block editor styles on pages without blocks', 'recipe' => 'block_css' ),
		),
		'recipe:wp_embed'           => array(
			'group'    => 'plugins',
			'name'     => 'Remove the WordPress embed script',
			'risk'     => 'low',
			'needs'    => '',
			'why'      => 'WordPress adds a script that lets posts from other WordPress sites be embedded in yours.',
			'when'     => 'Suggested when a checked page loads it.',
			'wrong'    => 'Posts embedded from other WordPress sites show as plain links.',
			'check'    => 'One script fewer in the test.',
			'template' => array( 'type' => 'recipe', 'label' => 'Remove the WordPress embed script', 'recipe' => 'wp_embed' ),
		),
		'recipe:head_cleanup'       => array(
			'group'    => 'plugins',
			'name'     => 'Tidy the page head',
			'risk'     => 'low',
			'needs'    => '',
			'detect'   => false,
			'why'      => 'WordPress adds links to the page head that visitors never use. Removing them makes every page slightly smaller and shows less about the site.',
			'when'     => 'Never suggested by itself, because the gain is small.',
			'wrong'    => 'Old blog-editing apps, and tools that find your API or embeds through the page head, stop finding them. The API itself keeps working.',
			'check'    => 'In the page source, the generator tag and those links are gone.',
			'template' => array( 'type' => 'recipe', 'label' => 'Tidy the page head', 'recipe' => 'head_cleanup' ),
		),
	);

	/** Known issues for a rule that apply to this site. */
	public static function known( $key ) {
		if ( ! function_exists( 'is_plugin_active' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}
		$out = array();
		foreach ( self::KNOWN as $k ) {
			$active = '' === $k['plugin'] || array_filter( (array) get_option( 'active_plugins', array() ), static function ( $f ) use ( $k ) { return 0 === strpos( $f, $k['plugin'] . '/' ); } );
			if ( $key === $k['rule'] && $active ) {
				$out[] = array( 'note' => $k['note'], 'from' => $k['from'] );
			}
		}
		return $out;
	}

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
						$sugg[ $k ] = array( 'fix' => class_exists( 'SSC_Speed_Reports' ) ? SSC_Speed_Reports::mark( $fix ) : $fix, 'pages' => array() );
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
				'rules'    => array_map( static function ( $r ) { return array( 'id' => $r['id'], 'label' => $r['label'], 'enabled' => ! empty( $r['enabled'] ), 'failed' => $r['failed'] ?? null ); }, $mine ),
				'fix'      => $sugg[ $key ]['fix'] ?? null,
				'found_on' => $sugg[ $key ]['pages'] ?? array(),
				'picks'    => $item['needs'] ? $picks[ $item['needs'] ] : array(),
				'known'    => self::known( $key ),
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
			} elseif ( false === ( $item['detect'] ?? true ) ) {
				// A page check can't tell whether the site needs it, so it is offered to try, not claimed to fit.
				$entry['status'] = 'optional';
				$entry['note']   = 'A page check can\'t tell whether your site needs this. Try it if it suits your site; the test shows the difference.';
			} elseif ( ! $checked ) {
				$entry['status'] = 'unchecked';
			} elseif ( $item['needs'] && array_filter( $entry['picks'], static function ( $p ) { return ! empty( $p['pages'] ); } ) ) {
				// Only what the checks actually found counts; trackers are all listed so any can be chosen.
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
			'not_offered' => self::NOT_OFFERED,
		);
	}

	/**
	 * Files a rule could target, from the pages checked: font files and hero images in uploads, and
	 * stylesheets and scripts by handle. A caution marks a pick that usually breaks the page.
	 */
	private static function candidates( array $checked ) {
		$out     = array( 'fonts' => array(), 'image' => array(), 'styles' => array(), 'scripts' => array(), 'scripts_defer' => array(), 'unload' => array(), 'origins' => array(), 'cdn' => array(), 'selector' => array(), 'speculation' => array(), 'trackers' => array() );
		// Every tracker can be chosen; the ones the checks found say where.
		foreach ( SSC_Speed_Trackers::LIST as $key => $t ) {
			$out['trackers'][ $key ] = array( 'tracker' => $key, 'label' => $t[0], 'pages' => array() );
		}
		$taken   = array(); // Handles a rule already covers.
		$biggest = array();
		foreach ( SSC_Speed_Rules::all() as $rule ) {
			$taken = array_merge( $taken, (array) ( $rule['handles'] ?? array() ) );
		}
		foreach ( $checked as $c ) {
			$scan  = $c['page']['assets'];
			$hints = $scan['hints'] ?? array();
			foreach ( (array) ( $hints['trackers'] ?? array() ) as $key ) {
				if ( isset( $out['trackers'][ $key ] ) && ! in_array( $c['label'], $out['trackers'][ $key ]['pages'], true ) ) {
					$out['trackers'][ $key ]['pages'][] = $c['label'];
				}
			}
			foreach ( (array) ( $hints['fonts'] ?? array() ) as $file ) {
				self::seen( $out['fonts'], $file, array( 'file' => $file, 'label' => basename( $file ) ), $c['label'] );
			}
			foreach ( (array) ( $hints['hero'] ?? array() ) as $hero ) {
				if ( '' !== ( $hero['file'] ?? '' ) ) {
					self::seen( $out['image'], $hero['file'], array( 'file' => $hero['file'], 'label' => basename( $hero['file'] ), 'bytes' => $hero['bytes'] ?? null, 'note' => ! empty( $hero['preloaded'] ) ? 'Already preloaded by the page.' : '' ), $c['label'] );
				}
			}
			foreach ( $scan['assets'] ?? array() as $r ) {
				$host = (string) wp_parse_url( (string) $r['url'], PHP_URL_HOST );
				if ( $r['third_party'] && '' !== $host ) {
					$origin = (string) wp_parse_url( (string) $r['url'], PHP_URL_SCHEME ) . '://' . strtolower( $host );
					self::seen( $out['origins'], $origin, array( 'origin' => $origin, 'label' => $origin, 'owner' => $r['owner'], 'state' => $r['state'] ), $c['label'] );
				}
				if ( ! $r['handle'] || ! preg_match( '~^[A-Za-z0-9_.-]{1,100}$~', $r['handle'] ) || in_array( $r['handle'], $taken, true ) ) {
					continue;
				}
				$base  = array( 'handle' => $r['handle'], 'label' => $r['handle'], 'file' => $r['file'], 'owner' => $r['owner'], 'bytes' => $r['bytes'], 'state' => $r['state'], 'caution' => '', 'kind' => $r['kind'] );
				$theme = false !== stripos( $r['owner'], '(theme)' );
				$jq    = (bool) preg_match( '~^jquery(-core|-migrate)?$~', $r['handle'] );
				self::seen( $out['unload'], $r['kind'] . ':' . $r['handle'], array( 'caution' => $theme ? 'This belongs to your theme. Pages usually break without it.' : ( $jq ? 'Many scripts need jQuery. Pages that use them break without it.' : '' ) ) + $base, $c['label'] );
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
					if ( 'deferred' !== $r['state'] ) {
						$note = $jq ? 'Code inside the page often needs jQuery at once. Deferring it can break that code.' : ( $theme ? 'Your theme\'s script runs menus and sliders. Deferred, they start once the page has been read; check them in the test.' : '' );
						self::seen( $out['scripts_defer'], $r['handle'], array( 'caution' => $note ) + $base, $c['label'] );
					}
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
