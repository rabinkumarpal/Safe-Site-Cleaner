<?php
/**
 * Analytics and tracking scripts the plugin can hold back until a visitor interacts. Each is known by
 * the address its script loads from, or by the snippet that loads it. Configuration snippets that only
 * queue data, such as gtag('config', …), are left to run, so nothing they record is lost.
 */

defined( 'ABSPATH' ) || exit;

final class SSC_Speed_Trackers {

	/** key => [name, pattern for a script's src, pattern for an inline snippet that loads it ('' for none)] */
	const LIST = array(
		'google'    => array( 'Google Analytics and Tag Manager', '~googletagmanager\.com/(?:gtag/js|gtm\.js)|google-analytics\.com/(?:analytics|ga)\.js~i', '~googletagmanager\.com/gtm\.js~i' ),
		'meta'      => array( 'Meta Pixel', '~connect\.facebook\.net/[^"\'\s]*fbevents\.js~i', '~connect\.facebook\.net/[^"\'\s]*fbevents\.js~i' ),
		'clarity'   => array( 'Microsoft Clarity', '~clarity\.ms/tag/~i', '~clarity\.ms/tag/~i' ),
		'hotjar'    => array( 'Hotjar', '~static\.hotjar\.com/~i', '~static\.hotjar\.com/~i' ),
		'tiktok'    => array( 'TikTok Pixel', '~analytics\.tiktok\.com/~i', '~analytics\.tiktok\.com/~i' ),
		'linkedin'  => array( 'LinkedIn Insight Tag', '~snap\.licdn\.com/~i', '~snap\.licdn\.com/~i' ),
		'rybbit'    => array( 'Rybbit', '~\brybbit\.io/~i', '' ),
		'plausible' => array( 'Plausible', '~\bplausible\.io/js/~i', '' ),
	);

	/** The tracker a script tag loads, or ''. $tag is the opening tag, $body the inline code, if any. */
	public static function detect( $tag, $body ) {
		$src = preg_match( '~\ssrc\s*=\s*(["\']?)([^"\'\s>]+)\1~i', (string) $tag, $m ) ? html_entity_decode( $m[2] ) : '';
		foreach ( self::LIST as $key => $t ) {
			if ( '' !== $src ? (bool) preg_match( $t[1], $src ) : ( '' !== $t[2] && preg_match( $t[2], (string) $body ) ) ) {
				return $key;
			}
		}
		return '';
	}

	public static function names( array $keys ) {
		$out = array();
		foreach ( $keys as $key ) {
			if ( isset( self::LIST[ $key ] ) ) {
				$out[] = self::LIST[ $key ][0];
			}
		}
		return $out;
	}
}
