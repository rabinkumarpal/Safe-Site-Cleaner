<?php
/**
 * Rule history: every change to the speed rules is kept as a numbered version, with who made it and when,
 * so an earlier set of rules can be put back. Stored apart from the rules and never autoloaded, because
 * visitors' page loads only ever need the current rules.
 */

defined( 'ABSPATH' ) || exit;

final class SSC_Speed_History {

	const OPTION = 'ssc_speed_history';
	const KEEP   = 30;

	/**
	 * Records the rules as they are after a change.
	 *
	 * @param string $note   What changed, in plain words.
	 * @param array  $rules  The rules after the change.
	 * @param array  $before The rules before it. Kept as a starting version the first time anything is recorded.
	 * @param string|null $by Who made it. Null means the signed-in user.
	 * @param string $kind   A marker a later step can find with retitle().
	 */
	public static function record( $note, array $rules, array $before, $by = null, $kind = '' ) {
		$history = self::raw();
		if ( ! $history['entries'] && $before ) {
			$history = self::add( $history, 'Rules as they were before history was kept', $before, '', '' );
		}
		update_option( self::OPTION, self::add( $history, $note, $rules, null === $by ? self::who() : $by, $kind ), false );
	}

	/** Renames the newest version if it has this marker, and clears the marker. */
	public static function retitle( $kind, $note ) {
		$history = self::raw();
		if ( isset( $history['entries'][0] ) && $kind === ( $history['entries'][0]['kind'] ?? '' ) ) {
			$history['entries'][0]['note'] = sanitize_text_field( $note );
			$history['entries'][0]['kind'] = '';
			update_option( self::OPTION, $history, false );
		}
	}

	private static function add( array $history, $note, array $rules, $by, $kind ) {
		array_unshift(
			$history['entries'],
			array(
				'id'    => $history['next'],
				'at'    => time(),
				'by'    => $by,
				'note'  => sanitize_text_field( $note ),
				'kind'  => $kind,
				'rules' => array_values( $rules ),
			)
		);
		$history['next']++;
		$history['entries'] = array_slice( $history['entries'], 0, self::KEEP );
		return $history;
	}

	/** A person's name, or "Automatic" for the timer that ends a test nobody finished. */
	private static function who() {
		$user = wp_get_current_user();
		return $user && $user->exists() ? $user->display_name : 'Automatic';
	}

	private static function raw() {
		$history = get_option( self::OPTION );
		return is_array( $history ) && isset( $history['entries'], $history['next'] ) && is_array( $history['entries'] )
			? $history
			: array( 'next' => 1, 'entries' => array() );
	}

	public static function get( $id ) {
		foreach ( self::raw()['entries'] as $entry ) {
			if ( (int) $id === (int) $entry['id'] ) {
				return $entry;
			}
		}
		return null;
	}

	/** Newest first. Rules are reduced to what the screen shows. */
	public static function view() {
		$entries = self::raw()['entries'];
		$out     = array();
		foreach ( $entries as $i => $entry ) {
			$out[] = array(
				'id'      => (int) $entry['id'],
				'at'      => (int) $entry['at'],
				'by'      => (string) $entry['by'],
				'note'    => (string) $entry['note'],
				'current' => 0 === $i,
				'rules'   => array_map(
					static function ( $r ) {
						return array( 'label' => (string) ( $r['label'] ?? '' ), 'enabled' => ! empty( $r['enabled'] ) );
					},
					(array) $entry['rules']
				),
			);
		}
		return $out;
	}
}
