/* Safe Site Cleaner, Security tab: optional spam protection for WordPress's own forms. Text goes in as text nodes. */
(function () {
	'use strict';
	var ui = window.SSCUI, el = ui.el, api = ui.api, box = ui.box, show = ui.show, icon = ui.icon;

	var FORMS = [
		['login', 'Log in', 'Stops bots guessing passwords on the log-in page. Apps that sign in another way, such as the WordPress mobile app, are not affected.'],
		['lostpassword', 'Lost password', 'Stops bots sending password-reset emails to your users.'],
		['register', 'Registration', 'Stops bots creating accounts.'],
		['comments', 'Comments', 'Stops spam comments. People who are logged in are never asked.']
	];
	var NAMES = { login: 'Log in', lostpassword: 'Lost password', register: 'Registration', comments: 'Comments' };
	var STYLES = [
		['invisible', 'Invisible check', 'Recommended', 'The visitor\'s browser solves a small puzzle in about a second and shows "Verified". Nothing to click or type. If it can\'t run, for example with JavaScript off, a simple sum is asked instead.'],
		['question', 'Simple question', '', 'Visitors answer a sum such as "What is 4 + 7?". Easy for people, though simple bots can solve it too.']
	];

	function fail(e) { show(box('bad', e.message), el('button', { type: 'button', class: 'button', on: { click: load } }, 'Try again')); }

	function badge(on) {
		var b = document.getElementById('ssc-count-security');
		if (b) { b.hidden = !on; }
	}

	function sw(input) { return el('span', { class: 'ssc-switch' }, [input, el('i', {})]); }

	/* Why a form has nothing to protect on this site, if it hasn't. */
	function idle(key, d) {
		if (key === 'register' && !d.can_register) { return 'Registration is closed on this site (Settings > General), so there is nothing to protect yet.'; }
		if (key === 'comments' && !d.open_comments && !d.comments_new) { return 'Comments are closed on every post right now, so this has nothing to protect until you open them.'; }
		return '';
	}

	function settingsCard(d) {
		var s = d.settings, picked = {}, style = s.style;
		s.forms.forEach(function (f) { picked[f] = true; });
		var msg = el('div', {});
		var rows = FORMS.map(function (f) {
			var note = idle(f[0], d);
			var input = el('input', { type: 'checkbox', checked: !!picked[f[0]], 'aria-label': f[1], on: { change: function (e) { picked[f[0]] = e.target.checked; } } });
			var link = f[0] === 'login' ? d.login_url : f[0] === 'lostpassword' ? d.lost_url : null;
			return el('label', { class: 'ssc-opt' }, [
				sw(input),
				el('span', {}, [
					el('b', {}, f[1]),
					el('span', { class: 'muted' }, f[2]),
					note ? el('span', { class: 'ssc-opt-note' }, note) : null
				]),
				link && picked[f[0]] ? el('a', { href: link, target: '_blank', rel: 'noopener', class: 'ssc-opt-link' }, 'See it') : el('span', {})
			]);
		});
		var choices = STYLES.map(function (st) {
			var radio = el('input', { type: 'radio', name: 'ssc-style', value: st[0], checked: style === st[0], on: { change: function () {
				style = st[0];
				choices.forEach(function (c) { c.classList.toggle('is-chosen', c.querySelector('input').checked); });
			} } });
			return el('label', { class: 'ssc-choice' + (style === st[0] ? ' is-chosen' : '') }, [
				radio,
				el('span', {}, [el('b', {}, [st[1], st[2] ? el('span', { class: 'ssc-tag on' }, st[2]) : null]), el('span', { class: 'muted' }, st[3])])
			]);
		});
		var on = s.forms.length && !d.killed;
		return el('div', { class: 'card' }, [
			el('h2', {}, 'Spam and bot protection'),
			el('p', { class: 'muted' }, 'Your own check, run on this server. No Google, no cookies, and nothing is sent to another service. It is all off until you turn a form on.'),
			d.killed ? box('bad', [el('b', {}, 'Turned off in wp-config.php. '), 'SSC_SECURITY_OFF is set, so no form is checked, whatever is chosen here. Remove that line to use these settings.'])
				: on ? box('good', [el('b', {}, 'On for: '), s.forms.map(function (f) { return NAMES[f]; }).join(', ') + '.'])
				: box('info', [el('b', {}, 'Off. '), 'Your forms are exactly as WordPress makes them.']),
			d.others.length ? box('warn', [el('b', {}, 'Also active: ' + d.others.join(', ') + '. '), 'It may guard some of the same forms. Running both is safe, but check that visitors aren\'t asked twice.']) : null,
			el('div', { class: 'section' }, [el('h3', {}, 'Forms to protect'), el('div', { class: 'ssc-opts' }, rows)]),
			el('div', { class: 'section' }, [el('h3', {}, 'How people are checked'), el('div', { class: 'ssc-choices' }, choices)]),
			el('p', { class: 'muted', style: 'margin-top:12px' }, 'Every protected form also gets a hidden trap field that only bots fill in, and comments sent within 3 seconds of the page loading are refused. Logged-in users are never asked.'),
			msg,
			el('div', { class: 'toolbar' }, el('button', { type: 'button', class: 'button button-primary', on: { click: function (e) {
				var forms = FORMS.map(function (f) { return f[0]; }).filter(function (k) { return picked[k]; });
				e.target.disabled = true;
				api('security/save', 'POST', { forms: forms, style: style }).then(function (n) {
					badge(n.settings.forms.length && !n.killed);
					render(n, box('good', (n.settings.forms.length ? 'Saved. Protected now: ' + n.settings.forms.map(function (f) { return NAMES[f]; }).join(', ') + '. ' : 'Saved. Every form is back to how WordPress makes it. ') + (n.cleared && n.cleared.length ? 'Cleared: ' + n.cleared.join(', ') + '. ' : '') + 'If the site uses another cache, such as a CDN, clear it too so comment forms pick up the change.'));
				}).catch(function (err) { e.target.disabled = false; msg.textContent = ''; msg.appendChild(box('bad', err.message)); });
			} } }, 'Save'))
		]);
	}

	function when(ts) { return new Date(ts * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }

	function logCard(d) {
		var log = d.log, counts = log.counts || {}, total = Object.keys(counts).reduce(function (a, k) { return a + counts[k]; }, 0);
		var shown = FORMS.filter(function (f) { return counts[f[0]] || d.settings.forms.indexOf(f[0]) >= 0; });
		return el('div', { class: 'card' }, [
			el('h2', {}, 'Blocked so far'),
			el('p', { class: 'muted' }, total ? total + ' attempt(s) stopped. Addresses are shortened, so no full IP address is kept.' : 'Nothing blocked yet. Counts start when a form is protected.'),
			shown.length ? el('div', { class: 'stats' }, shown.map(function (f) { return el('div', { class: 'stat' }, [el('b', {}, counts[f[0]] || 0), f[1]]); })) : null,
			log.recent.length ? el('div', { class: 'scroll section' }, el('table', { class: 'widefat striped data' }, [
				el('thead', {}, el('tr', {}, [el('th', {}, 'When'), el('th', {}, 'Form'), el('th', {}, 'Why'), el('th', {}, 'From')])),
				el('tbody', {}, log.recent.slice(0, 20).map(function (r) {
					return el('tr', {}, [el('td', {}, when(r.at)), el('td', {}, NAMES[r.form] || r.form), el('td', {}, r.reason), el('td', {}, el('code', {}, r.from || '—'))]);
				}))
			])) : null,
			log.recent.length ? el('div', { class: 'toolbar' }, el('button', { type: 'button', class: 'button-link button-link-delete', on: { click: function () {
				if (window.confirm('Clear the counts and the list of recent blocks?')) { api('security/clear-log', 'POST').then(function (n) { render(n, box('good', 'The list was cleared.')); }).catch(fail); }
			} } }, 'Clear the list')) : null
		]);
	}

	function escapeCard() {
		return el('div', { class: 'card' }, [
			el('h2', {}, 'If a check ever stops you logging in'),
			el('p', { class: 'muted' }, 'The sum always appears if the invisible check can\'t run, so this should not happen. If it does, either of these turns all protection off without the admin screen:'),
			el('p', {}, 'Add this line to wp-config.php, above "That\'s all, stop editing":'),
			el('pre', { class: 'ssc-json' }, "define( 'SSC_SECURITY_OFF', true );"),
			el('p', {}, 'Or run this WP-CLI command:'),
			el('pre', { class: 'ssc-json' }, 'wp ssc security off')
		]);
	}

	function render(d, note) {
		show(note || null, settingsCard(d), logCard(d), escapeCard());
	}

	function load() { return api('security').then(function (d) { render(d); }).catch(fail); }

	load();
}());
